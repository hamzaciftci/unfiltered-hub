/**
 * UnfilteredHub — DNS-over-HTTPS Proxy
 * Cloudflare Worker entry point.
 *
 * Deploy: npx wrangler deploy
 * Test:   curl 'https://YOUR-WORKER.workers.dev/dns-query?name=example.com&type=A'
 */

import { generateLandingPage } from './landing';
import { version } from '../package.json';
import { generateMobileConfig } from './apple-profile';
import { generateAndroidGuide, generateAndroidConfig } from './android-profile';
import { explainDomain, buildBlockedJsonResponse } from './blocker';
import { handleAdmin } from './admin';
import { cacheKey, cachedAnswer, dnsReply, lifetime, storeAnswer } from './cache';
import { recordQuery } from './stats';
import { resolveJson, resolveWire, getUpstreams, getScoreHeader, readBounded, type DnsUpstream } from './resolver';
import { checkJsonAbuse, checkWireAbuse } from './abuse';
import { handleWhoAmI } from './whoami';
import { handleBlocklistPage, handleBlocklistTxt, handleBlocklistJson } from './blocklistViewer';
import { handleTransparency } from './transparency';
import { generateSetupPage } from './setup';
import { handleImpactApi } from './impactWidget';
import { getClientIp, detectLang } from './utils';
import { decodeDnsParam, parseWireQuery, ageWire, buildLocalWireResponse, MAX_DNS_BYTES, type WireQuery } from './dnsWire';
import { ageJson, parseJsonQuery, type JsonQuery } from './dnsJson';
import { normalizeHost } from './uiHost';
export { RuleStore } from './ruleStore';
export { StatsStore } from './statsStore';

export interface Env {
  BLOCKLIST?: KVNamespace;
  ADMIN_KEY?: string;
  ADMIN_ALLOWED_IPS?: string;
  UPSTREAM?: string;
  UPSTREAM_STRICT?: string;
  DNS_PRIVACY?: string;
  EXTENDED_ERRORS?: string;
  PUBLIC_STATS?: string;
  STATS_ENABLED?: string;
  RULE_SEED_SHA256?: string;
  RULE_STORE?: DurableObjectNamespace;
  STATS_STORE?: DurableObjectNamespace;
  ADMIN_LIMITER?: RateLimit;
  VERSION?: string;
  BUILD_TIME?: string;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      // CORS preflight is only meaningful for the public DoH endpoint.
      // Admin/dashboard calls are same-origin and need no CORS.
      if (url.pathname === '/dns-query') {
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Accept',
            'Access-Control-Max-Age': '86400',
          },
        });
      }
      return new Response(null, { status: 204, headers: { Allow: 'GET, POST, OPTIONS' } });
    }

    const upstreams = getUpstreams(env.UPSTREAM, env.UPSTREAM_STRICT === 'true');

    // ── Lightweight endpoints (no KV, no DNS) ──

    if (url.pathname === '/health') {
      return Response.json({
        status: 'ok',
        service: 'unfilteredhub-doh',
        version,
        adblock: true,
        cache: true,
        resolvers: upstreams.map(u => u.name),
      });
    }

    const publicStats = env.PUBLIC_STATS === 'true' && env.STATS_ENABLED !== 'false';
    if (url.pathname === '/api/impact') {
      return handleImpactApi(publicStats ? env.BLOCKLIST : undefined, upstreams, publicStats);
    }
    if (url.pathname === '/whoami') return handleWhoAmI(request, upstreams);
    if (url.pathname === '/transparency') return handleTransparency(request, url, upstreams, {
      ...env, PUBLIC_STATS: String(publicStats),
    });

    if (url.pathname === '/setup') {
      const lang = detectLang(url, request, 'en');
      if (url.searchParams.has('domain') && !normalizeHost(url.searchParams.get('domain'))) {
        return Response.json({ error: 'Invalid DNS hostname' }, { status: 400 });
      }
      return new Response(generateSetupPage(lang, url.host, url.searchParams), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    if (url.pathname === '/blocklist') return handleBlocklistPage(request, url);
    if (url.pathname === '/blocklist.txt') return handleBlocklistTxt();
    if (url.pathname === '/blocklist.json') return handleBlocklistJson();

    if (url.pathname === '/') {
      const lang = detectLang(url, request, 'tr');
      return new Response(generateLandingPage(lang, publicStats, url.host), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    // ── Profile generators ──

    if (url.pathname === '/apple-profile') {
      const domain = normalizeHost(url.searchParams.get('domain'));
      if (!domain) return Response.json({ error: 'Missing or invalid "domain" parameter' }, { status: 400 });
      return new Response(generateMobileConfig(domain), {
        headers: {
          'Content-Type': 'application/x-apple-asn1-config',
          'Content-Disposition': 'attachment; filename="unfilteredhub-doh.mobileconfig"',
        },
      });
    }

    if (url.pathname === '/android') {
      const domain = normalizeHost(url.searchParams.get('domain'));
      if (!domain) return Response.json({ error: 'Missing or invalid "domain" parameter' }, { status: 400 });
      const lang = detectLang(url, request, 'tr');
      return new Response(generateAndroidGuide(domain, lang), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    if (url.pathname === '/android-config') {
      const domain = normalizeHost(url.searchParams.get('domain'));
      if (!domain) return Response.json({ error: 'Missing or invalid "domain" parameter' }, { status: 400 });
      return new Response(JSON.stringify(generateAndroidConfig(domain), null, 2), {
        headers: {
          'Content-Type': 'application/json',
          'Content-Disposition': 'attachment; filename="unfilteredhub-doh.json"',
        },
      });
    }

    // ── Admin ──

    if (url.pathname.startsWith('/admin')) return handleAdmin(request, url, env, ctx);

    // ── DNS query handler ──

    if (url.pathname !== '/dns-query') {
      return new Response('UnfilteredHub DoH — /dns-query endpoint aktif', { status: 404 });
    }

    if (request.method !== 'GET' && request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405 });
    }
    const privacy = env.DNS_PRIVACY !== 'false';
    const query = await readQuery(request, url, privacy);
    if (query instanceof Response) return query;
    if (!query) return new Response('Invalid DNS query', { status: 400 });
    try {
      return await serveQuery(query, request, upstreams, privacy, env, ctx);
    } catch {
      if (env.STATS_ENABLED !== 'false') {
        ctx.waitUntil(recordQuery(env.BLOCKLIST, { blocked: false, cached: false, failed: true }, env.STATS_STORE));
      }
      return Response.json({ error: 'DNS resolution failed' }, {
        status: 502, headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' },
      });
    }
  },
};

async function readQuery(request: Request, url: URL, privacy: boolean): Promise<JsonQuery | WireQuery | Response | null> {
  if (request.method === 'POST') {
    const mime = request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
    if (mime !== 'application/dns-message') return new Response('Unsupported Media Type', { status: 415 });
    try {
      return parseWireQuery(await readBounded(request, MAX_DNS_BYTES), privacy);
    } catch {
      return new Response('Invalid DNS message size', { status: 413 });
    }
  }
  const p = url.searchParams;
  for (const key of ['name', 'type', 'dns', 'do', 'cd']) if (p.getAll(key).length > 1) return null;
  const param = p.get('dns');
  if (param === null) return parseJsonQuery(p);
  if (p.has('name') || p.has('type') || p.has('do') || p.has('cd')) return null;
  const message = decodeDnsParam(param);
  return message && parseWireQuery(message, privacy);
}

async function serveQuery(
  query: JsonQuery | WireQuery, request: Request, upstreams: DnsUpstream[],
  privacy: boolean, env: Env, ctx: ExecutionContext,
): Promise<Response> {
  const clientIp = getClientIp(request);
  const wire = 'buffer' in query;
  const domain = wire ? query.qname : query.name;
  const abuse = wire ? checkWireAbuse(clientIp, domain, query.buffer) : checkJsonAbuse(clientIp, domain, query.type);
  function count(blocked: boolean, cached: boolean, abused = false) {
    if (env.STATS_ENABLED === 'false') return;
    ctx.waitUntil(recordQuery(env.BLOCKLIST, { blocked, cached, abused }, env.STATS_STORE));
  }
  if (!abuse.allowed) {
    count(false, false, true);
    return abuse.response!;
  }

  const decision = domain && domain !== '.' && await explainDomain(domain, env.BLOCKLIST, ctx);
  if (decision && decision.blocked) {
    count(true, false);
    const ede = decision.source === 'manual' || decision.source === 'focus' ? 17 : 15;
    const blocked = wire
      ? buildLocalWireResponse(query.buffer, 3, env.EXTENDED_ERRORS === 'true' ? ede : undefined)
      : buildBlockedJsonResponse();
    blocked.headers.set('Cache-Control', 'no-store');
    blocked.headers.set('X-Cache', 'BYPASS');
    blocked.headers.set('X-Abuse-Flag', abuse.flag);
    return blocked;
  }

  const key = cacheKey(query, upstreams, privacy);
  const hit = await cachedAnswer(key, query, getScoreHeader(upstreams), abuse.flag);
  if (hit) {
    count(false, true);
    return hit;
  }

  let body: string | ArrayBuffer;
  let ttl: number;
  let resolver: string;
  let score: string;
  if (wire) {
    const r = await resolveWire(query, request.method === 'POST', upstreams, key);
    body = ageWire(r.info.bytes, r.info.metadata, query, r.age);
    ttl = lifetime(r.info.metadata, r.age, r.response);
    resolver = r.resolver;
    score = r.scoreHeader;
  } else {
    const r = await resolveJson(query.name, query.type, upstreams, query.dnssecOk, query.cdFlag, privacy, key);
    body = ageJson(r.info, r.age);
    ttl = lifetime(r.info, r.age, r.response);
    resolver = r.resolver;
    score = r.scoreHeader;
  }
  if (ttl > 0) ctx.waitUntil(storeAnswer(key, body, ttl, resolver));
  count(false, false);
  return dnsReply(body, ttl, resolver, score, abuse.flag);
}
