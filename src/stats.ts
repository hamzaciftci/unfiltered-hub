/**
 * Approximate, query-free daily totals. A short-lived isolate can lose a
 * pending interval. STATS_STORE makes acknowledged batches idempotent across
 * isolates. KV-only writes stay best effort for existing deployments.
 */
export interface DailyStats {
  date: string;
  total: number;
  blocked: number;
  cached: number;
  abused: number;
  failed?: number;
  lastFlushAt?: string;
}
export type Batch = Required<Omit<DailyStats, 'lastFlushAt'>> & { id: string };
export const INTERVAL_MS = 300_000;
export const RETENTION_SEC = 8 * 86400;
export const utcDate = (time = Date.now()) => new Date(time).toISOString().slice(0, 10);
const buckets = new Map<string, Batch>();
let pending: Batch | undefined;
let lastFlush: number | undefined;
let flushing = false;

export function resetStatsState() {
  buckets.clear();
  pending = undefined;
  lastFlush = undefined;
  flushing = false;
}

export async function recordQuery(
  kv: KVNamespace | undefined,
  event: { blocked: boolean; cached: boolean; abused?: boolean; failed?: boolean },
  store?: DurableObjectNamespace,
) {
  if (!kv && !store) return;
  const now = Date.now();
  lastFlush ??= now;
  const date = utcDate(now);
  let batch = buckets.get(date);
  if (!batch) {
    batch = { date, id: crypto.randomUUID(), total: 0, blocked: 0, cached: 0, abused: 0, failed: 0 };
    buckets.set(date, batch);
  }
  batch.total++;
  if (event.blocked) batch.blocked++;
  if (event.cached) batch.cached++;
  if (event.abused) batch.abused++;
  if (event.failed) batch.failed++;
  if (now - lastFlush >= INTERVAL_MS) await flushStats(kv, store);
}

export function addBatch(existing: DailyStats | null, batch: Batch): DailyStats {
  return {
    date: batch.date,
    total: (existing?.total ?? 0) + batch.total,
    blocked: (existing?.blocked ?? 0) + batch.blocked,
    cached: (existing?.cached ?? 0) + batch.cached,
    abused: (existing?.abused ?? 0) + batch.abused,
    failed: (existing?.failed ?? 0) + batch.failed,
    lastFlushAt: new Date().toISOString(),
  };
}

async function submit(batch: Batch, kv?: KVNamespace, store?: DurableObjectNamespace) {
  if (store) {
    const writer = store.get(store.idFromName('daily-stats'));
    const res = await writer.fetch('https://stats.internal/batch', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(batch),
    });
    if (!res.ok) throw Error('Stats unavailable');
    await res.text();
  } else if (kv) {
    const key = 'stats:' + batch.date;
    const existing = await kv.get<DailyStats & { lastBatch?: string }>(key, 'json');
    if (existing?.lastBatch === batch.id) return;
    const totals = { ...addBatch(existing, batch), lastBatch: batch.id };
    await kv.put(key, JSON.stringify(totals), { expirationTtl: RETENTION_SEC });
  }
}

export async function flushStats(kv?: KVNamespace, store?: DurableObjectNamespace) {
  if (flushing || (!kv && !store) || (!pending && !buckets.size)) return;
  flushing = true;
  lastFlush = Date.now();
  try {
    const oldest = utcDate(lastFlush - (RETENTION_SEC - 86400) * 1000);
    if (pending && pending.date < oldest) pending = undefined;
    if (pending) {
      await submit(pending, kv, store);
      pending = undefined;
    }
    // Snapshot keys to avoid draining a bucket created while a submission runs.
    for (const date of [...buckets.keys()]) {
      const batch = buckets.get(date)!;
      buckets.delete(date);
      if (date < oldest) continue;
      pending = batch;
      await submit(batch, kv, store);
      pending = undefined;
    }
  } catch {
    // Keep the exact same id and payload even if only the acknowledgement was lost.
    // New queries continue in a separate bucket. Retry on the next interval.
  } finally {
    flushing = false;
  }
}

export async function getStats(kv: KVNamespace | undefined, date = utcDate()): Promise<DailyStats | null> {
  if (!kv) return null;
  try {
    const value = await kv.get<DailyStats & { lastBatch?: string }>('stats:' + date, 'json');
    if (!value) return null;
    const { lastBatch, ...stats } = value;
    return stats;
  } catch { return null; }
}

export async function getWeeklyStats(kv: KVNamespace | undefined, days = 7): Promise<DailyStats[]> {
  if (!kv) return [];
  const now = Date.now();
  const values = await Promise.all(Array.from({ length: days }, (_, i) =>
    getStats(kv, utcDate(now - i * 86400000))));
  return values.filter((day): day is DailyStats => day !== null);
}
