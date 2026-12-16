import { inspectJsonAnswer, type JsonInfo, type JsonQuery } from './dnsJson';
import { encodeDnsParam, inspectWireAnswer, MAX_DNS_BYTES, type WireQuery, type WireAnswer } from './dnsWire';

/**
 * UnfilteredHub — Adaptive Multi-Upstream DNS Resolver
 *
 * Smart resolver selection with in-memory scoring:
 *   - Tracks per-resolver latency (exponential moving average)
 *   - Tracks success/failure ratios
 *   - Sorts by computed score before each query
 *   - Resets stats every 10 minutes to adapt to changing conditions
 *   - Exposes scores via getScoreHeader() for X-Resolver-Score
 *
 * Scoring formula:
 *   score = (avgLatency * 0.7) + (failureRatio * 300)
 *
 * Lower score = better resolver = tried first.
 */

/* ── Types ─────────────────────────────────────────────── */

export interface DnsUpstream {
  name: string;
  url: string;
  jsonUrl?: string;
  /** Static priority: lower = preferred. Used as tiebreaker. */
  priority: number;
}

interface ResolverStats {
  successCount: number;
  failureCount: number;
  /** Exponential moving average of latency in ms */
  avgLatency: number;
  lastFailureTime: number;
  lastSuccessTime: number;
  /** Unix-ms when this stats window started */
  windowStart: number;
}

export interface ResolveResult<T> {
  info: T;
  age: number;
  response: Response;
  resolver: string;
  /** Formatted score header value */
  scoreHeader: string;
}

/* ── Constants ─────────────────────────────────────────── */

/** Built-in upstream DNS providers */
export const UPSTREAMS: DnsUpstream[] = [
  { name: 'Cloudflare', url: 'https://cloudflare-dns.com/dns-query', jsonUrl: 'https://cloudflare-dns.com/dns-query', priority: 1 },
  { name: 'Google', url: 'https://dns.google/dns-query', jsonUrl: 'https://dns.google/resolve', priority: 2 },
  { name: 'Quad9', url: 'https://dns.quad9.net/dns-query', priority: 3 },
];

const UPSTREAM_TIMEOUT = 3000;
const EMA_ALPHA = 0.3;          // Weight for new latency samples
const STATS_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const DEFAULT_LATENCY = 50;     // Initial assumed latency

/* ── In-memory scoring state (module-level singleton) ── */

const statsMap = new Map<string, ResolverStats>();

/** Test helper — clear adaptive scoring state. */
export function resetResolverStats(): void {
  statsMap.clear();
  failures.clear();
}

function getStats(name: string): ResolverStats {
  let s = statsMap.get(name);
  const now = Date.now();

  // Create fresh stats if absent or window expired
  if (!s || now - s.windowStart > STATS_WINDOW_MS) {
    s = {
      successCount: 0,
      failureCount: 0,
      avgLatency: DEFAULT_LATENCY,
      lastFailureTime: 0,
      lastSuccessTime: 0,
      windowStart: now,
    };
    statsMap.set(name, s);
  }

  return s;
}

function recordSuccess(name: string, latencyMs: number): void {
  const s = getStats(name);
  s.successCount++;
  s.lastSuccessTime = Date.now();
  // Exponential moving average
  s.avgLatency = s.successCount === 1 ? latencyMs : s.avgLatency * (1 - EMA_ALPHA) + latencyMs * EMA_ALPHA;
}

function recordFailure(name: string): void {
  const s = getStats(name);
  s.failureCount++;
  s.lastFailureTime = Date.now();
  // Failures affect the failure ratio, never the measured latency.
}

/**
 * Compute score for a resolver. Lower = better.
 *   score = (avgLatency * 0.7) + (failureRatio * 300)
 */
function computeScore(name: string): number {
  const s = getStats(name);
  const total = s.successCount + s.failureCount;
  const failureRatio = total > 0 ? s.failureCount / total : 0;
  return s.avgLatency * 0.7 + failureRatio * 300;
}

/**
 * Sort upstreams by adaptive score (lowest first).
 * Static priority is used as tiebreaker for identical scores.
 */
function ranked(upstreams: DnsUpstream[]): DnsUpstream[] {
  return [...upstreams].sort((a, b) => {
    const diff = computeScore(a.name) - computeScore(b.name);
    return diff !== 0 ? diff : a.priority - b.priority;
  });
}

/**
 * Return the average latency (EMA) of the best-scoring resolver in ms.
 * Used by the impact widget. No synthetic readings.
 */
export function getBestLatency(upstreams: DnsUpstream[]): number | null {
  const best = ranked(upstreams).find(u => getStats(u.name).successCount > 0);
  return best ? Math.round(getStats(best.name).avgLatency) : null;
}

/**
 * Build X-Resolver-Score header value.
 * Format: "cloudflare=12,google=20,quad9=45"
 */
export function getScoreHeader(upstreams: DnsUpstream[]): string {
  return upstreams
    .map(u => `${u.name.toLowerCase()}=${Math.round(computeScore(u.name))}`)
    .join(',');
}


const TIME_BUDGET = 5000;
const RETRY_DELAY = 5000;
// Only failures, bounded per isolate. No client identifiers or packet contents.
const failures = new Map<string, number>();

/** Limit both declared and streamed sizes so a missing Content-Length is safe. */
export async function readBounded(message: Request | Response, limit: number): Promise<ArrayBuffer> {
  if (!message.body || Number(message.headers.get('Content-Length')) > limit) throw Error('Invalid size');
  const reader = message.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      void reader.cancel().catch(() => {});
      throw Error('Invalid size');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let off = 0;
  for (const chunk of chunks) {
    out.set(chunk, off);
    off += chunk.length;
  }
  return out.buffer;
}

async function tryProviders<T>(
  upstreams: DnsUpstream[], key: string,
  attempt: (u: DnsUpstream, signal: AbortSignal) => Promise<{ response: Response; info: T | null }>,
): Promise<ResolveResult<T>> {
  const deadline = Date.now() + TIME_BUDGET;
  for (const [k, until] of failures) {
    if (until > Date.now()) break;
    failures.delete(k);
  }
  const error = () => new Error('All upstream DNS resolvers failed');
  if (failures.has(key)) throw error();
  for (const upstream of ranked(upstreams)) {
    const start = Date.now();
    const budget = Math.min(UPSTREAM_TIMEOUT, deadline - start);
    if (budget <= 0) break;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(error());
      }, budget);
    });
    try {
      // A fetch can return headers and then stall. Include body read and validation.
      const { response, info } = await Promise.race([attempt(upstream, controller.signal), timeout]);
      if (!info || Date.now() > deadline) throw error();
      const age = Number(response.headers.get('Age'));
      if (!Number.isSafeInteger(age) || age < 0) throw error();
      recordSuccess(upstream.name, Date.now() - start);
      return { response, info, age, resolver: upstream.name, scoreHeader: getScoreHeader(upstreams) };
    } catch {
      controller.abort();
      recordFailure(upstream.name);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }
  if (failures.size >= 1024) failures.delete(failures.keys().next().value!);
  failures.set(key, Date.now() + RETRY_DELAY);
  throw error();
}

function checkType(response: Response, types: string[]) {
  const mime = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if (response.status !== 200 || !mime || !types.includes(mime)) throw Error('Invalid DNS response');
}

export function resolveJson(
  name: string, type: string, upstreams = UPSTREAMS, dnssecOk = false, cdFlag = false,
  privacy = true, key?: string,
): Promise<ResolveResult<JsonInfo>> {
  const query: JsonQuery = { name, type, dnssecOk, cdFlag };
  const candidates = upstreams.filter(u => !!u.jsonUrl);
  return tryProviders(candidates, key ?? JSON.stringify([query, candidates, privacy]), async (u, signal) => {
    const url = new URL(u.jsonUrl!);
    url.searchParams.set('name', name);
    url.searchParams.set('type', type);
    if (dnssecOk) url.searchParams.set('do', '1');
    if (cdFlag) url.searchParams.set('cd', '1');
    if (privacy && u.name === 'Google') url.searchParams.set('edns_client_subnet', '0.0.0.0/0');
    const response = await fetch(url.toString(), {
      headers: { Accept: 'application/dns-json' }, redirect: 'manual', signal,
    });
    checkType(response, ['application/dns-json', 'application/json']);
    const body = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(await readBounded(response, 1024 * 1024));
    return { response, info: inspectJsonAnswer(body, query) };
  });
}

export interface WireResult {
  bytes: ArrayBuffer;
  metadata: WireAnswer;
}

export function resolveWire(query: WireQuery, post: boolean, upstreams: DnsUpstream[], key: string) {
  return tryProviders<WireResult>(upstreams, key, async (u, signal) => {
    const url = post ? u.url : u.url + '?dns=' + encodeDnsParam(query.buffer);
    const headers = new Headers({ Accept: 'application/dns-message' });
    if (post) headers.set('Content-Type', 'application/dns-message');
    const response = await fetch(url, {
      method: post ? 'POST' : 'GET', body: post ? query.buffer.slice(0) : undefined, headers, signal, redirect: 'manual',
    });
    checkType(response, ['application/dns-message']);
    const bytes = await readBounded(response, MAX_DNS_BYTES);
    const metadata = inspectWireAnswer(bytes, query);
    return { response, info: metadata ? { bytes, metadata } : null };
  });
}

/** Preference by default. Strict mode deliberately fails closed on an empty list. */
export function getUpstreams(envUpstream?: string, strict = false): DnsUpstream[] {
  if (!envUpstream && !strict) return UPSTREAMS;
  const names = new Set((envUpstream ?? '').toLowerCase().split(',').map(s => s.trim()));
  if (!strict) for (const u of UPSTREAMS) names.add(u.name.toLowerCase());
  const selected: DnsUpstream[] = [];
  for (const name of names) {
    const found = UPSTREAMS.find(u => u.name.toLowerCase() === name);
    if (found) selected.push({ ...found, priority: selected.length + 1 });
  }
  return selected;
}
