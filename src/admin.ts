/** Public shell and authenticated, same-origin management APIs. */
import { getStats, getWeeklyStats } from './stats';
import { generateDashboard } from './dashboard';
import { checkRateLimit } from './rateLimiter';
import { adminBodyLimit, adminClientKey, authenticateAdmin, parseAllowedIps } from './adminAuth';
import { detectLang } from './utils';
import { getBlocklistCounts } from './blocker';
import { getBestLatency, getUpstreams } from './resolver';
import { handleRuleAdmin } from './ruleStore';

export interface AdminEnv {
  BLOCKLIST?: KVNamespace;
  RULE_STORE?: DurableObjectNamespace;
  ADMIN_LIMITER?: RateLimit;
  ADMIN_KEY?: string;
  ADMIN_ALLOWED_IPS?: string;
  UPSTREAM?: string;
  UPSTREAM_STRICT?: string;
}

const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

export async function handleAdmin(
  request: Request,
  url: URL,
  env: AdminEnv,
  _ctx: ExecutionContext,
): Promise<Response> {
  if (url.pathname === '/admin/dashboard' && request.method === 'GET') {
    return new Response(generateDashboard(detectLang(url, request, 'en')), {
      headers: { ...privateHeaders, 'Content-Type': 'text/html; charset=utf-8' },
    });
  }
  // An IP allowlist must depend only on the platform-provided address.
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const write =
    request.method !== 'GET' &&
    !['/admin/rules/compare', '/admin/rules/preview', '/admin/rules/explain'].includes(url.pathname);
  const key = await adminClientKey(ip, env.ADMIN_KEY);
  const limit = await checkRateLimit(key, env.ADMIN_LIMITER, write);
  if (!limit.allowed) return limit.response!;
  const max = adminBodyLimit(url);
  if (Number(request.headers.get('content-length')) > max)
    return Response.json({ error: 'Request too large' }, { status: 413 });
  const auth = await authenticateAdmin(
    request,
    url,
    env.ADMIN_KEY,
    ip,
    parseAllowedIps(env.ADMIN_ALLOWED_IPS),
  );
  limit.recordOutcome(auth.authAttemptFailed);
  if (!auth.authenticated) {
    const res = auth.response!;
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  }
  if (url.pathname === '/admin/stats') {
    if (request.method !== 'GET') return Response.json({ error: 'Method not allowed' }, { status: 405 });
    const [counts, today, weekly] = await Promise.all([
      getBlocklistCounts(env.BLOCKLIST),
      getStats(env.BLOCKLIST),
      getWeeklyStats(env.BLOCKLIST, 7),
    ]);
    return Response.json(
      {
        blocklist: {
          coreSize: counts.core,
          kvSize: counts.kvBlock,
          allowSize: counts.kvAllow,
          kvAvailable: !!env.BLOCKLIST,
        },
        queries: { today, weekly },
        avgLatencyMs: getBestLatency(getUpstreams(env.UPSTREAM, env.UPSTREAM_STRICT === 'true')),
      },
      { headers: privateHeaders },
    );
  }
  return handleRuleAdmin(request, env);
}
