/** Read, write and failed-auth limits have independent windows. Raw client
 * identifiers never go to KV. The optional location-level binding supplements
 * the bounded in-memory counters, which continue working on binding errors. */
interface Counter {
  since: number;
  count: number;
}
interface Bucket {
  reads: Counter;
  writes: Counter;
  failures: Counter;
  blockedUntil: number;
}
const WINDOW = 600_000;
const FAILED_WINDOW = 300_000;
const buckets = new Map<string, Bucket>();
export function resetAdminLimits() {
  buckets.clear();
}
function counter(now: number): Counter {
  return { since: now, count: 0 };
}
function resetExpired(value: Counter, now: number, period: number) {
  if (now - value.since >= period) {
    value.count = 0;
    value.since = now;
  }
}
function denied(ms: number) {
  return {
    allowed: false,
    response: Response.json(
      { error: 'Rate limit exceeded' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil(ms / 1000))),
          'Cache-Control': 'no-store',
        },
      },
    ),
    recordOutcome: () => {},
  };
}

export async function checkRateLimit(key: string, limiter?: RateLimit, write = false) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b) {
    if (buckets.size >= 2048) buckets.delete(buckets.keys().next().value!);
    b = { reads: counter(now), writes: counter(now), failures: counter(now), blockedUntil: 0 };
    buckets.set(key, b);
  }
  if (now < b.blockedUntil) return denied(b.blockedUntil - now);
  const group = write ? b.writes : b.reads;
  resetExpired(group, now, WINDOW);
  if (++group.count > (write ? 120 : 100)) return denied(group.since + WINDOW - now);
  if (limiter) {
    try {
      const result = await limiter.limit({ key: (write ? 'write:' : 'read:') + key });
      if (!result.success) return denied(60_000);
    } catch {
      /* local caps still apply */
    }
  }
  return {
    allowed: true,
    response: undefined,
    recordOutcome: (failed: boolean) => {
      if (!failed) return;
      const t = Date.now();
      resetExpired(b.failures, t, FAILED_WINDOW);
      if (++b.failures.count >= 10) b.blockedUntil = t + FAILED_WINDOW;
    },
  };
}
