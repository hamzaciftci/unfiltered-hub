import { createHash, createHmac, randomUUID } from 'node:crypto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { handleAdmin } from '../src/admin';
import { isWeakAdminKey } from '../src/adminAuth';
import { checkRateLimit, resetAdminLimits } from '../src/rateLimiter';
import { MockKV, makeCtx, STRONG_ADMIN_KEY } from './helpers';

const origin = 'https://worker.example';
const admin = { ADMIN_KEY: STRONG_ADMIN_KEY };
const headers = { 'X-API-Key': STRONG_ADMIN_KEY, 'CF-Connecting-IP': '192.0.2.44' };
function send(path: string, env: any = admin, init: RequestInit = { headers }) {
  const url = new URL(path, origin);
  return handleAdmin(new Request(url, init), url, env, makeCtx() as any);
}

beforeEach(resetAdminLimits);
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
describe('bounded administration', () => {
  it('serves 288 periodic refreshes over 24 hours without KV writes or leaking the raw IP to the limiter', async () => {
    const kv = new MockKV();
    const limiter = { limit: vi.fn().mockResolvedValue({ success: true }) };
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now');
    for (let i = 0; i < 288; i++) {
      clock.mockReturnValue(now + i * 300_000);
      const res = await send('/admin/stats', { ...admin, BLOCKLIST: kv, ADMIN_LIMITER: limiter });
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toContain('no-store');
    }
    expect(kv.writes).toBe(0);
    expect(limiter.limit).toHaveBeenCalledTimes(288);
    expect(limiter.limit.mock.calls[0][0].key).toMatch(/^read:[a-f0-9]{64}$/);
  });

  it('counts reads and writes separately, respects the extra binding, and recovers after 5 minutes', async () => {
    const start = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(start);
    for (let i = 0; i < 100; i++) expect((await checkRateLimit('a')).allowed).toBe(true);
    expect((await checkRateLimit('a')).response?.status).toBe(429);
    expect((await checkRateLimit('a', undefined, true)).allowed).toBe(true);
    for (let i = 0; i < 10; i++) (await checkRateLimit('b')).recordOutcome(true);
    expect((await checkRateLimit('b')).response?.headers.get('Retry-After')).toBe('300');
    clock.mockReturnValue(start + 300000);
    expect((await checkRateLimit('b')).allowed).toBe(true);
    expect((await checkRateLimit('c', { limit: async () => ({ success: false }) })).allowed).toBe(false);
    expect(
      (
        await checkRateLimit('d', {
          limit: async () => {
            throw new Error('unavailable');
          },
        })
      ).allowed,
    ).toBe(true);
  });

  it('keeps metrics unavailable without storage, rejects ambiguous IP restrictions and weak keys', async () => {
    const stats = await send('/admin/stats');
    expect(await stats.json()).toMatchObject({ queries: { today: null, weekly: [] } });
    expect(isWeakAdminKey(' '.repeat(32))).toBe(true);
    expect(isWeakAdminKey('a'.repeat(32))).toBe(true);
    expect(isWeakAdminKey('replace-me-with-a-secure-key')).toBe(true);
    const env = { ...admin, ADMIN_ALLOWED_IPS: '192.0.2.44' };
    expect((await send('/admin/stats', env)).status).toBe(200);
    expect(
      (
        await send('/admin/stats', env, {
          headers: { 'X-API-Key': STRONG_ADMIN_KEY, 'X-Forwarded-For': '192.0.2.44' },
        })
      ).status,
    ).toBe(403);
    expect((await send('/admin/stats', { ...admin, ADMIN_ALLOWED_IPS: ', ,' })).status).toBe(403);
    const page = await send('/admin/dashboard?lang=tr', {}, {});
    expect(page.headers.get('x-frame-options')).toBe('DENY');
    expect(page.headers.get('Cache-Control')).toContain('no-store');
  });

  it('binds HMAC to content and query, and rejects expired signatures and reused nonces', async () => {
    const path = '/admin/rules/explain?lang=en';
    const body = JSON.stringify({ domain: 'doubleclick.net' });
    function signed(at = Date.now()) {
      const timestamp = String(Math.floor(at / 1000));
      const nonce = randomUUID();
      const hash = createHash('sha256').update(body).digest('hex');
      const signature = createHmac('sha256', STRONG_ADMIN_KEY)
        .update(['POST', path, timestamp, nonce, hash].join(':'))
        .digest('hex');
      return {
        method: 'POST',
        headers: { 'X-Nonce': nonce, 'X-Timestamp': timestamp, 'X-Signature': signature },
        body,
      };
    }
    const req = signed();
    expect((await send(path, admin, { ...req, body: body + ' ' })).status).toBe(401);
    expect((await send(path.replace('en', 'tr'), admin, req)).status).toBe(401);
    expect((await send(path, admin, signed(Date.now() - 310000))).status).toBe(401);
    expect((await send(path, admin, req)).status).toBe(200);
    expect((await send(path, admin, req)).status).toBe(401);
  });
});
