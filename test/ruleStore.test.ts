import { DatabaseSync } from 'node:sqlite';
import { describe, it, expect, vi } from 'vitest';
import { RuleStore } from '../src/ruleStore';
import { parseList, sha256 } from '../src/listImport';
import { SNAPSHOT_KEY, decodeRules, encodeRules } from '../src/blocker';
import { MockKV } from './helpers';

// Run real SQL in memory. Miniflare separately exercises the Worker binding.
async function fixture(seed: string | null = 'personal.example\n@ok.doubleclick.net', pin?: string) {
  const db = new DatabaseSync(':memory:');
  const kv = new MockKV();
  if (seed !== null) kv.store.set(SNAPSHOT_KEY, seed);
  let alarm: number | null = null;
  let initialization: Promise<void> | undefined;
  const storage = {
    sql: {
      exec: (query: string, ...args: any[]) => {
        const rows = db.prepare(query).all(...args);
        return { toArray: () => rows, one: () => rows[0] };
      },
    },
    transactionSync: (fn: () => void) => {
      db.exec('BEGIN');
      try {
        fn();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    getAlarm: async () => alarm,
    setAlarm: async (t: number) => {
      alarm = t;
    },
  };
  const open = () => new RuleStore(
    {
      storage,
      blockConcurrencyWhile: (cb: any) => {
        initialization = cb();
      },
    } as any,
    { BLOCKLIST: kv as any, RULE_SEED_SHA256: pin },
  );
  let store = open();
  await initialization;
  const request = async (
    path: string,
    input?: unknown,
    method = input === undefined ? 'GET' : 'POST',
  ) => {
    const res = await store.fetch(
      new Request('https://rules/admin/' + path, { method, body: JSON.stringify(input) }),
    );
    return { status: res.status, ...((await res.json()) as any) };
  };
  return {
    kv,
    request,
    restart: async () => {
      store = open();
      await initialization;
    },
    alarm: async () => {
      expect(alarm).toBeTruthy();
      alarm = null;
      await store.alarm();
    },
    close: () => db.close(),
  };
}

describe('SQLite rule coordinator', () => {
  it('waits for the pinned legacy snapshot after missing or stale reads', async () => {
    const baseline = 'personal.example\n@trusted.example\n';
    const { kv, request, alarm, restart, close } = await fixture(null, await sha256(baseline));
    try {
      expect(await request('rules')).toMatchObject({ status: 409 });
      kv.store.set(SNAPSHOT_KEY, 'stale.example');
      expect(await request('blocklist', { domains: ['new.example'] })).toMatchObject({ status: 409 });
      expect(kv.writes).toBe(0);
      kv.store.set(SNAPSHOT_KEY, baseline);
      expect(await request('blocklist', { domains: ['new.example'] })).toMatchObject({ revision: 1 });
      await alarm();
      await restart();
      expect(await request('rules')).toMatchObject({ published: 1, revision: 1 });
      expect(await decodeRules(kv.store.get(SNAPSHOT_KEY)!)).toMatchObject({
        manual: ['new.example', 'personal.example'], allow: ['trusted.example'],
      });
    } finally { close(); }
  });

  it('detects a late legacy value and never overwrites a foreign revision', async () => {
    const { kv, request, alarm, close } = await fixture(null);
    try {
      expect(await request('blocklist', { domains: ['new.example'] })).toMatchObject({ revision: 1 });
      kv.store.set(SNAPSHOT_KEY, 'late.example');
      await alarm();
      expect(kv.writes).toBe(0);
      expect(await request('rules')).toMatchObject({ publicationConflict: true, published: 0 });
      expect(await request('blocklist', { domains: ['other.example'] })).toMatchObject({ status: 409 });
      kv.store.delete(SNAPSHOT_KEY);
      await alarm();
      const first = kv.store.get(SNAPSHOT_KEY)!;
      expect(await request('rules')).toMatchObject({ publicationConflict: false, published: 1 });
      expect(await request('blocklist', { domains: ['next.example'] })).toMatchObject({ revision: 2 });
      const other = await encodeRules({ ...(await decodeRules(first)), manual: ['foreign.example'] });
      kv.store.set(SNAPSHOT_KEY, other);
      await alarm();
      expect(kv.store.get(SNAPSHOT_KEY)).toBe(other);
      expect(await request('rules')).toMatchObject({ publicationConflict: true, published: 1 });
      kv.store.set(SNAPSHOT_KEY, first);
      await alarm();
      expect(await request('rules')).toMatchObject({ publicationConflict: false, published: 2 });
    } finally { close(); }
  });

  it('resumes after a lost KV acknowledgement, stale reads and an intervening edit', async () => {
    const { kv, request, alarm, restart, close } = await fixture(null);
    try {
      const write = kv.put.bind(kv);
      vi.spyOn(kv, 'put').mockImplementationOnce(async (key, value) => {
        await write(key, value);
        throw Error('lost acknowledgement');
      });
      await request('blocklist', { domains: ['first.example'] });
      await alarm();
      await restart();
      await request('blocklist', { domains: ['next.example'] });
      await alarm();
      expect(await request('rules')).toMatchObject({ published: 1, revision: 2 });
      vi.spyOn(kv, 'get').mockResolvedValueOnce(null);
      await alarm();
      expect(kv.writes).toBe(1);
      await alarm();
      expect(await request('rules')).toMatchObject({ published: 2, publicationConflict: false });
      expect(kv.writes).toBe(2);
    } finally { close(); }
  });

  it('explains, previews and removes retained DNS service rules without relaxing imports', async () => {
    const { request, alarm, kv, close } = await fixture('_service.example\n@_tcp.example');
    try {
      for (const [list, domain] of [['block', '_service.example'], ['allow', '_tcp.example']]) {
        const edit = { list, domains: [domain] };
        expect(await request('rules/explain', { domain })).toMatchObject({ matched: domain });
        const preview = await request('rules/preview', {
          ...edit, action: 'remove', samples: [domain, 'a.' + domain],
        });
        expect(preview.changes.map((c: any) => c.after.matched)).toEqual([null, null]);
        expect(await request('blocklist', edit, 'DELETE')).toMatchObject({ removed: 1 });
      }
      await alarm();
      expect(await decodeRules(kv.store.get(SNAPSHOT_KEY)!)).toMatchObject({ manual: [], allow: [] });
      await expect(parseList('hosts', '0.0.0.0 _tcp.example', 'fixture', '2026-01-01')).rejects.toThrow();
    } finally { close(); }
  });
  it('coalesces 100 independent edits, detects stale writes, recovers a failed publish', async () => {
    const { request, alarm, kv, close } = await fixture();
    try {
      const all = await Promise.all(
        Array.from({ length: 100 }, (_, i) => request('blocklist', { domains: [i + '.example'] })),
      );
      expect(all.every((r) => r.status === 200 && r.added === 1)).toBe(true);
      expect(await request('blocklist?limit=200')).toMatchObject({ total: 101, revision: 100 });
      expect(await request('blocklist', { revision: 0, domains: ['late.example'] })).toMatchObject({
        status: 409,
      });
      expect(kv.writes).toBe(0);
      vi.spyOn(kv, 'put').mockRejectedValueOnce(new Error('down'));
      await alarm();
      expect(kv.store.get(SNAPSHOT_KEY)).toBe('personal.example\n@ok.doubleclick.net');
      await alarm();
      expect(kv.writes).toBe(1);
      const snap = await decodeRules(kv.store.get(SNAPSHOT_KEY)!);
      expect(snap.manual).toHaveLength(101);
      expect(snap.allow).toEqual(['ok.doubleclick.net']);
      expect(await request('rules')).toMatchObject({ revision: 100, published: 100 });
    } finally {
      close();
    }
  });

  it('rejects empty, incomplete and unapproved shrunken imports, restores previous feed and private rules', async () => {
    const { request, alarm, kv, close } = await fixture();
    try {
      const date = '2026-12-01T00:00:00Z';
      const hosts = await parseList(
        'hosts',
        '0.0.0.0 a.test\n0.0.0.0 b.test\n0.0.0.0 c.test\ninvalid',
        'fixture',
        date,
      );
      const ad = await parseList('adguard', '||d.test^\n@@||except.test^\n||*.example^', 'fixture', date);
      const input = { sources: [hosts, ad] };
      expect(await request('rules/import', input)).toMatchObject({
        revision: 0,
        diff: { added: 4, removed: 0, skipped: 3 },
      });
      expect(kv.writes).toBe(0);
      expect(await request('rules/import', { ...input, revision: 0, apply: true })).toMatchObject({
        revision: 1,
      });
      await alarm();
      const before = kv.store.get(SNAPSHOT_KEY);
      const small = await parseList('hosts', '127.0.0.1 a.test', 'fixture', date);
      for (const sources of [
        [],
        [ad],
        [{ ...hosts, domains: [] }, ad],
        [{ ...hosts, license: '' }, ad],
        [small, ad],
      ]) {
        const response = await request('rules/import', { revision: 1, sources, apply: true });
        expect([400, 409]).toContain(response.status);
        expect(kv.store.get(SNAPSHOT_KEY)).toEqual(before);
      }
      expect(
        await request('rules/import', {
          revision: 1,
          sources: [small, ad],
          apply: true,
          confirmShrink: true,
        }),
      ).toMatchObject({ revision: 2 });
      await alarm();
      expect((await decodeRules(kv.store.get(SNAPSHOT_KEY)!)).imported).toEqual(['a.test', 'd.test']);
      expect(await request('rules/undo', { revision: 2 })).toMatchObject({ revision: 3 });
      await alarm();
      expect(await decodeRules(kv.store.get(SNAPSHOT_KEY)!)).toEqual({
        ...(await decodeRules(before!)),
        revision: 3,
      });
    } finally {
      close();
    }
  });

  it('matches preview, real decisions and undo across a subtree, without DNS requests', async () => {
    const { request, kv, close } = await fixture();
    try {
      const domain = 'sub.ads.doubleclick.net';
      const edit = { list: 'allow', domains: ['ads.doubleclick.net'] };
      const preview = await request('rules/preview', { ...edit, action: 'add', samples: [domain] });
      expect(preview.changes[0].before.blocked).toBe(true);
      expect(preview.changes[0].after.source).toBe('allow');
      expect(await request('blocklist', { ...edit, revision: preview.revision })).toMatchObject({
        added: 1,
      });
      expect(await request('rules/explain', { domain })).toMatchObject(preview.changes[0].after);
      await request('rules/undo', { revision: 1 });
      expect(await request('rules/explain', { domain })).toMatchObject(preview.changes[0].before);
      const profile = { profile: 'strict', samples: ['img.hotjar.com'] };
      const comparison = await request('rules/compare', profile);
      expect(comparison.changes[0].before.blocked).toBe(false);
      expect(comparison.changes[0].after.blocked).toBe(true);
      expect(await request('rules/config', { ...profile, revision: 2 })).toMatchObject({
        profile: 'strict',
        revision: 3,
      });
      expect(await request('rules/explain', { domain: 'img.hotjar.com' })).toMatchObject(
        comparison.changes[0].after,
      );
      expect(await request('rules/explain', { domain: 'ok.doubleclick.net' })).toMatchObject({
        source: 'allow',
      });
      expect(kv.writes).toBe(0);
    } finally {
      close();
    }
  });

  it('fails offline when a source is empty or unsupported', async () => {
    for (const input of [
      '',
      '<html>503 service unavailable</html>',
      '||unsupported.example^$third-party',
    ]) {
      await expect(parseList('adguard', input, 'fixture', '2026-01-01')).rejects.toThrow();
    }
  });
});
