import { describe, it, expect, vi } from 'vitest';
import { compilePolicy, configure, defaultState, nextTransition, type Focus } from '../src/policy';
import { MockKV } from './helpers';
import {
  SNAPSHOT_KEY,
  decodeRules,
  encodeRules,
  explainDomain,
  getSnapshot,
  isBlocked,
  mutateSnapshot,
} from '../src/blocker';
import { handleRuleAdmin } from '../src/ruleStore';

const late: Focus = {
  enabled: true,
  timeZone: 'Europe/Istanbul',
  pausedUntil: 0,
  windows: [
    { days: [1], start: '22:00', end: '01:00', domains: ['media.example'] },
    { days: [2], start: '00:30', end: '02:00', domains: ['media.example'] },
  ],
};

describe('local policy and focus', () => {
  it('preserves personal rules between balanced, strict and custom profiles', () => {
    const state = {
      ...defaultState(),
      manual: ['personal.example'],
      allow: ['allowed.hotjar.com', 'doubleclick.net'],
      imported: ['other.example'],
    };
    const normal = compilePolicy(state);
    const strict = compilePolicy({ ...state, profile: 'strict' });
    expect(normal('images.hotjar.com').blocked).toBe(false);
    expect(strict('images.hotjar.com')).toMatchObject({
      source: 'core',
      matched: 'hotjar.com',
      blocked: true,
    });
    expect(strict('sub.allowed.hotjar.com')).toMatchObject({
      source: 'allow',
      priority: 1,
      blocked: false,
    });
    expect(normal('other.example').source).toBe('import');
    const custom = compilePolicy({
      ...state,
      profile: 'custom',
      custom: { core: false, imported: false, domains: ['extra.example'] },
    });
    expect(custom('other.example').blocked).toBe(false);
    expect(custom('extra.example').source).toBe('manual');
    for (const policy of [normal, strict, custom]) {
      expect(policy('sub.personal.example')).toMatchObject({
        matched: 'personal.example',
        blocked: true,
      });
      expect(policy('doubleclick.net').blocked).toBe(false);
    }
  });

  it('matches across midnight, overlap, pauses, and allow overrides without network requests', () => {
    const now = Date.parse('2026-12-14T23:00:00+03:00');
    const base = { ...defaultState(), focus: late, allow: ['ok.media.example'] };
    const decide = compilePolicy(base);
    expect(decide('media.example', now).source).toBe('focus');
    expect(decide('ok.media.example', now).source).toBe('allow');
    expect(decide('media.example', now + 2 * 3600e3).source).toBe('focus');
    expect(decide('media.example', now + 3 * 3600e3).source).toBe('none');
    expect(nextTransition(late, now)).toBe('2026-12-14T23:00:00.000Z');
    const paused = { ...late, pausedUntil: now + 90_000 };
    expect(compilePolicy({ ...base, focus: paused })('media.example', now).blocked).toBe(false);
    expect(nextTransition(paused, now)).toBe(new Date(paused.pausedUntil).toISOString());
  });

  it('handles skipped and repeated hours at DST boundaries', () => {
    const focus = {
      ...late,
      timeZone: 'America/New_York',
      windows: [{ ...late.windows[0], days: [0], start: '01:30', end: '02:30' }],
    };
    const decide = compilePolicy({ ...defaultState(), focus });
    expect(nextTransition(focus, Date.parse('2026-03-08T06:45Z'))).toBe('2026-03-08T07:00:00.000Z');
    expect(nextTransition(focus, Date.parse('2026-11-01T05:45Z'))).toBe('2026-11-01T06:00:00.000Z');
    expect(decide('media.example', Date.parse('2026-11-01T06:05Z')).blocked).toBe(false);
    expect(decide('media.example', Date.parse('2026-11-01T06:35Z')).blocked).toBe(true);
  });

  it('rejects invalid schedules and injection into a newline-delimited snapshot', () => {
    expect(() => configure(defaultState(), { focus: { ...late, timeZone: 'not/a-zone' } })).toThrow();
    expect(() =>
      configure(defaultState(), {
        focus: { ...late, windows: [{ ...late.windows[0], start: '25:00' }] },
      }),
    ).toThrow();
    expect(() =>
      configure(defaultState(), {
        custom: { core: true, imported: true, domains: ['bad.example\n@ok.example'] },
      }),
    ).toThrow();
  });
});

describe('wire-compatible versioned KV snapshots', () => {
  it('retains personal legacy rules, checks digest, and refuses to flatten managed snapshots', async () => {
    const kv = new MockKV();
    const state = {
      ...(await decodeRules('manual.test\n@allow.test')),
      revision: 1,
      imported: ['feed.test'],
    };
    const text = await encodeRules(state);
    expect(await decodeRules(text)).toEqual(state);
    await expect(decodeRules(text.replace('feed.test', 'altered.test'))).rejects.toThrow('digest');
    kv.store.set(SNAPSHOT_KEY, text);
    await expect(mutateSnapshot(kv as any, { addAllow: ['foo.example'] })).rejects.toThrow(/RULE_STORE/);
    expect(kv.writes).toBe(0);
    for (let n = 0; n < 100; n++)
      expect((await explainDomain('sub.feed.test', kv as any)).source).toBe('import');
    expect(await isBlocked('manual.test')).toBe(false);
    expect(kv.reads).toBe(2); // attempted legacy edit + cold DNS read
  });

  it('retains last good data on stale replicas and backs off after KV failure', async () => {
    const kv = new MockKV();
    const state = { ...defaultState(), revision: 3, manual: ['a.example'] };
    const good = await encodeRules(state);
    kv.store.set(SNAPSHOT_KEY, good);
    const now = vi.spyOn(Date, 'now').mockReturnValue(0);
    try {
      expect((await getSnapshot(kv as any)).block.has('a.example')).toBe(true);
      for (const [i, value] of [
        good + 'extra',
        await encodeRules({ ...state, revision: 2, manual: [] }),
      ].entries()) {
        kv.store.set(SNAPSHOT_KEY, value);
        now.mockReturnValue((i + 1) * 600_000);
        const waitUntil = vi.fn();
        await explainDomain('a.example', kv as any, { waitUntil } as any);
        await waitUntil.mock.calls[0][0];
        expect(await isBlocked('a.example', kv as any)).toBe(true);
      }
      const failed = { get: vi.fn().mockRejectedValue(new Error('down')) };
      for (let i = 0; i < 20; i++) expect(await isBlocked('doubleclick.net', failed as any)).toBe(true);
      expect(failed.get).toHaveBeenCalledTimes(1);
    } finally {
      now.mockRestore();
    }
  });

  it('explains a core decision without KV or a DNS call', async () => {
    const res = await handleRuleAdmin(
      new Request('https://test/admin/rules/explain', {
        method: 'POST',
        body: JSON.stringify({ domain: 'img.doubleclick.net' }),
      }),
      {},
    );
    expect(await res.json()).toMatchObject({ blocked: true, source: 'core', matched: 'doubleclick.net' });
  });
});
