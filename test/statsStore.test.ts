import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StatsStore } from '../src/statsStore';
import { INTERVAL_MS, utcDate } from '../src/stats';
import { MockKV } from './helpers';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

// Execute real SQLite queries, replacing only the Durable Object host and alarm clock.
function harness() {
  const db = new DatabaseSync(':memory:');
  const kv = new MockKV();
  let alarmAt: number | null = null;
  const storage = {
    sql: {
      exec(statement: string, ...params: (number | string)[]) {
        const values = db.prepare(statement).all(...params);
        return { one: () => values[0], toArray: () => values };
      },
    },
    getAlarm: async () => alarmAt,
    setAlarm: async (t: number) => { alarmAt = t; },
    transactionSync: <T>(fn: () => T): T => {
      db.exec('BEGIN');
      try { const result = fn(); db.exec('COMMIT'); return result; }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
  const ctx = { storage, blockConcurrencyWhile: (fn: () => Promise<void>) => fn() };
  const writer = new StatsStore(ctx as unknown as DurableObjectState, { BLOCKLIST: kv as unknown as KVNamespace });
  const post = async (data: object) => writer.fetch(new Request('https://stats.internal/batch', {
    method: 'POST', body: JSON.stringify(data),
  }));
  const runAlarm = async () => {
    expect(alarmAt).not.toBeNull();
    vi.setSystemTime(alarmAt!);
    alarmAt = null;
    await writer.alarm();
  };
  return { kv, db, post, runAlarm, due: () => alarmAt };
}

function batch() {
  return { id: crypto.randomUUID(), date: utcDate(), total: 2, blocked: 0, cached: 1, abused: 0, failed: 1 };
}

it('deduplicates simultaneous batches, preserves the migration baseline and limits KV writes', async () => {
  const { post, kv, runAlarm, due, db } = harness();
  const b = batch();
  const key = 'stats:' + b.date;
  kv.store.set(key, JSON.stringify({ total: 5, blocked: 1, cached: 0, date: b.date }));
  const results = await Promise.all(Array.from({ length: 10 }, () => post(b).then(r => r.json())));
  expect(results.filter(r => r.duplicate)).toHaveLength(9);
  await runAlarm();
  expect(await kv.get(key, 'json')).toMatchObject({ total: 7, failed: 1, blocked: 1 });
  for (let i = 0; i < 10; i++) await post(batch());
  expect(kv.writes).toBe(1);
  expect(due()).toBe(Date.now() + INTERVAL_MS);
  await runAlarm();
  expect(await kv.get(key, 'json')).toMatchObject({ total: 27, failed: 11, blocked: 1 });
  expect(kv.writes).toBe(2);
  await runAlarm();
  expect(db.prepare('SELECT * FROM daily').all()).toHaveLength(0);
  expect(db.prepare('SELECT * FROM receipts').all()).toHaveLength(0);
  db.close();
});

it('reschedules a failed KV publication without duplicating the same id', async () => {
  const { post, kv, runAlarm, due, db } = harness();
  const b = batch();
  await post(b);
  vi.spyOn(kv, 'put').mockRejectedValueOnce(Error('KV unavailable'));
  await runAlarm();
  expect(due()).toBe(Date.now() + INTERVAL_MS);
  await post(b);
  await runAlarm();
  expect(await kv.get('stats:' + b.date, 'json')).toMatchObject({ total: 2, failed: 1 });
  expect(kv.writes).toBe(1);
  db.close();
});

it('rejects expired or nonsensical counters and keeps different days separate', async () => {
  const { post, kv, runAlarm, db } = harness();
  expect((await post({ ...batch(), failed: -1 })).status).toBe(400);
  expect((await post({ ...batch(), date: '2024-01-01' })).status).toBe(400);
  await post(batch());
  await post({ ...batch(), date: '2026-12-14' });
  await runAlarm();
  expect(await kv.get('stats:2026-12-14', 'json')).toMatchObject({ date:'2026-12-14', total: 2 });
  expect(await kv.get('stats:2026-12-15', 'json')).toMatchObject({ date:'2026-12-15', total: 2 });
  db.close();
});
