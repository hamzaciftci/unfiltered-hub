/** Shared TTL policy for DNS wire and JSON. Never extend an upstream lifetime. */
import { ageJson, inspectJsonAnswer, type JsonQuery } from './dnsJson';
import { ageWire, inspectWireAnswer, type AnswerLifetime, type WireQuery } from './dnsWire';
import type { DnsUpstream } from './resolver';

type Query = JsonQuery | WireQuery;

export function cacheKey(query: Query, providers: DnsUpstream[], privacy: boolean): string {
  const policy = providers.map(u => u.name).join('-') || 'none';
  const parts = 'buffer' in query
    ? ['wire', query.qname, query.qtype, query.qclass, +query.edns, query.flags, +query.privateOptions]
    : ['json', query.name === '.' ? '_root.' : query.name, query.type];
  return 'https://dns-cache.unfilteredhub.com/v3/' +
    [policy, +privacy, ...parts, +query.dnssecOk, +query.cdFlag].map(String).map(encodeURIComponent).join('/');
}

export function lifetime(info: AnswerLifetime, age: number, response: Response): number {
  if (!info.shareable || !Number.isFinite(info.minTtl)) return 0;
  const cc = response.headers.get('Cache-Control') ?? '';
  if (/\b(?:no-store|no-cache|private)\b/i.test(cc)) return 0;
  const httpLimit = cc.match(/\bs-maxage=(\d+)/i) ?? cc.match(/\bmax-age=(\d+)/i);
  const cap = info.negative ? Math.min(info.soa ?? 0, 300) : 3600;
  return Math.max(0, Math.min(cap, info.minTtl, Number(httpLimit?.[1] ?? Infinity)) - age);
}

export function dnsReply(
  body: string | ArrayBuffer, ttl: number, resolver: string, score: string, flag: string, hit = false,
): Response {
  return new Response(body, { headers: {
    'Content-Type': typeof body === 'string' ? 'application/dns-json' : 'application/dns-message',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': ttl ? 'max-age=' + ttl : 'no-store',
    'X-Cache': hit ? 'HIT' : 'MISS',
    'X-Cache-TTL': String(ttl),
    'X-Resolver': resolver,
    'X-Resolver-Score': score,
    'X-Abuse-Flag': flag,
  } });
}

export async function storeAnswer(key: string, body: string | ArrayBuffer, ttl: number, resolver: string) {
  if (ttl <= 0) return;
  try {
    await caches.default.put(key, new Response(body, { headers: {
      'Cache-Control': 's-maxage=' + ttl,
      'X-Cache-TTL': String(ttl),
      'X-Stored-At': String(Date.now()),
      'X-Resolver': resolver,
    } }));
  } catch { /* The upstream response is still usable when Cache API is unavailable. */ }
}

export async function cachedAnswer(key: string, query: Query, score: string, flag: string): Promise<Response | null> {
  if ('buffer' in query && query.privateOptions) return null;
  try {
    const cached = await caches.default.match(key);
    if (!cached) return null;
    const ttl = Number(cached.headers.get('X-Cache-TTL'));
    const resolver = cached.headers.get('X-Resolver');
    const stored = Number(cached.headers.get('X-Stored-At'));
    const age = Math.max(Math.floor((Date.now() - stored) / 1000), Number(cached.headers.get('Age')));
    if (!resolver || !Number.isSafeInteger(ttl) || !Number.isSafeInteger(age)
        || age < 0 || ttl <= age || stored > Date.now()) return null;
    let body: string | ArrayBuffer;
    if ('buffer' in query) {
      const bytes = await cached.arrayBuffer();
      const info = inspectWireAnswer(bytes, query, true);
      if (!info?.shareable) return null;
      body = ageWire(bytes, info, query, age);
    } else {
      const info = inspectJsonAnswer(await cached.text(), query);
      if (!info) return null;
      body = ageJson(info, age);
    }
    return dnsReply(body, ttl - age, resolver, score, flag, true);
  } catch { return null; }
}
