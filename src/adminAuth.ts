/**
 * UnfilteredHub — Admin Authentication Module
 * Hardened auth: header-only API key, constant-time compare,
 * optional HMAC signed requests, IP whitelist, replay protection.
 */

import { readBounded } from './resolver';

export function adminBodyLimit(url: URL) {
  return url.pathname === '/admin/rules/import' ? 8 * 1024 * 1024 : 1024 * 1024;
}

/* ── Constant-time string comparison ────────────────────── */

/**
 * Compare two strings in constant time to prevent timing attacks.
 * Uses Web Crypto subtle.timingSafeEqual emulation via XOR accumulation.
 */
export function secureCompare(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;

  const encA = new TextEncoder().encode(a);
  const encB = new TextEncoder().encode(b);

  // Length mismatch — still iterate max length to avoid length oracle
  const len = Math.max(encA.length, encB.length);
  let mismatch = encA.length !== encB.length ? 1 : 0;

  for (let i = 0; i < len; i++) {
    const byteA = i < encA.length ? encA[i] : 0;
    const byteB = i < encB.length ? encB[i] : 0;
    mismatch |= byteA ^ byteB;
  }

  return mismatch === 0;
}

/* ── IP Whitelist ───────────────────────────────────────── */

/**
 * Parse ADMIN_ALLOWED_IPS env var (comma-separated) into a Set.
 * Returns null if not configured (= all IPs allowed).
 */
export function parseAllowedIps(envValue?: string): Set<string> | null {
  if (!envValue || envValue.trim() === '') return null;
  const ips = envValue
    .split(',')
    .map((ip) => ip.trim())
    .filter((ip) => ip.length > 0);
  // A nonempty but malformed restriction must not widen access.
  return new Set(ips);
}

/**
 * Check whether clientIp is in the whitelist.
 * If whitelist is null (not configured), all IPs are allowed.
 */
export function isIpAllowed(clientIp: string, whitelist: Set<string> | null): boolean {
  if (!whitelist) return true;
  return whitelist.has(clientIp);
}

/* ── HMAC Signature Verification ────────────────────────── */

const HMAC_MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Import a secret key for HMAC-SHA256.
 */
async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

/**
 * Compute HMAC-SHA256 of a message and return hex-encoded string.
 */
async function hmacSign(key: CryptoKey, message: string): Promise<string> {
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface HmacVerifyResult {
  valid: boolean;
  error?: string;
}

// Bounded replay guard for this isolate. Timestamp alone is not a nonce.
const usedNonces = new Map<string, number>();
export async function verifyHmac(
  request: Request,
  url: URL,
  adminKey: string,
): Promise<HmacVerifyResult> {
  const timestamp = request.headers.get('X-Timestamp');
  const signature = request.headers.get('X-Signature');
  const nonce = request.headers.get('X-Nonce');
  if (!timestamp && !signature && !nonce) return { valid: false, error: 'no_hmac_headers' };
  const denied = { valid: false, error: 'Invalid or expired signature' };
  if (
    !timestamp ||
    !/^\d{10}$/.test(timestamp) ||
    !nonce ||
    !/^[A-Za-z0-9_-]{16,64}$/.test(nonce) ||
    !signature ||
    !/^[0-9a-f]{64}$/.test(signature)
  )
    return denied;
  const now = Date.now();
  const signedAt = Number(timestamp) * 1000;
  if (Math.abs(now - signedAt) > HMAC_MAX_AGE_MS) return denied;
  const key = await importHmacKey(adminKey);
  let body: ArrayBuffer;
  try {
    body = request.body ? await readBounded(request.clone(), adminBodyLimit(url)) : new ArrayBuffer(0);
  } catch {
    return denied;
  }
  const digest = await crypto.subtle.digest('SHA-256', body);
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const msg = [request.method.toUpperCase(), url.pathname + url.search, timestamp, nonce, hash].join(':');
  if (!secureCompare(signature, await hmacSign(key, msg))) return denied;
  for (const [id, expires] of usedNonces) if (expires < now) usedNonces.delete(id);
  if (usedNonces.size >= 4096 || usedNonces.has(nonce)) return denied;
  usedNonces.set(nonce, signedAt + HMAC_MAX_AGE_MS);
  return { valid: true };
}

/** The platform limiter receives only a service-scoped pseudonym, never a raw IP. */
export async function adminClientKey(ip: string, adminKey?: string): Promise<string> {
  if (!adminKey || isWeakAdminKey(adminKey)) return 'disabled';
  return hmacSign(await importHmacKey(adminKey), 'admin-limit:' + ip);
}

/* ── Weak key rejection ─────────────────────────────────── */

const MIN_KEY_LENGTH = 16;

/** Known default/placeholder values that must never protect production. */
const WEAK_KEYS = new Set([
  'test-secret-123',
  'changeme',
  'change-me',
  'admin',
  'password',
  'secret',
  'letmein',
  '123456',
  '12345678',
  'admin123',
  'your-secret-key',
  'your-admin-key',
]);

/**
 * Reject default/short admin keys. Fail closed: a weak key means the
 * admin API stays disabled until a real secret is configured via
 * `wrangler secret put ADMIN_KEY`.
 */
export function isWeakAdminKey(key: string): boolean {
  return (
    key.trim().length < MIN_KEY_LENGTH ||
    key.trim() !== key ||
    new Set(key).size < 5 ||
    WEAK_KEYS.has(key.toLowerCase()) ||
    /^(?:changeme|password|test-secret|your-admin-key|replace[-_ ]?me)/i.test(key)
  );
}

/* ── Auth result type ───────────────────────────────────── */

export interface AdminAuthResult {
  authenticated: boolean;
  /** HTTP Response to return immediately if auth failed */
  response?: Response;
  /** Whether auth was attempted but failed (for rate limiter) */
  authAttemptFailed: boolean;
}

/**
 * Full admin authentication pipeline:
 *   1. Reject if API key sent via query parameter (400)
 *   2. Check IP whitelist (403)
 *   3. Try X-API-Key header (constant-time compare)
 *   4. Try HMAC signed request (X-Timestamp + X-Nonce + X-Signature)
 *   5. Reject if neither method succeeded (401)
 */
export async function authenticateAdmin(
  request: Request,
  url: URL,
  adminKey: string | undefined,
  clientIp: string,
  allowedIps: Set<string> | null,
): Promise<AdminAuthResult> {
  // ── 0. No ADMIN_KEY configured — reject all ─────────
  if (!adminKey) {
    return {
      authenticated: false,
      authAttemptFailed: false,
      response: Response.json(
        { error: 'Admin API not configured. Set ADMIN_KEY secret.' },
        { status: 503 },
      ),
    };
  }

  // ── 0b. Weak/default ADMIN_KEY — fail closed ────────
  if (isWeakAdminKey(adminKey)) {
    return {
      authenticated: false,
      authAttemptFailed: false,
      response: Response.json(
        {
          error:
            'ADMIN_KEY is too weak (default or under 16 chars). ' +
            'Set a strong secret: npx wrangler secret put ADMIN_KEY',
        },
        { status: 503 },
      ),
    };
  }

  // ── 1. Reject query-param auth attempts ─────────────
  if ([...url.searchParams.keys()].some((k) => /^(api[-_]?)?key$/i.test(k))) {
    return {
      authenticated: false,
      authAttemptFailed: true,
      response: Response.json(
        { error: 'API key in URL is not allowed. Use X-API-Key header instead.' },
        { status: 400 },
      ),
    };
  }

  // ── 2. IP whitelist ─────────────────────────────────
  if (!isIpAllowed(clientIp, allowedIps)) {
    return {
      authenticated: false,
      authAttemptFailed: false,
      response: Response.json({ error: 'Forbidden' }, { status: 403 }),
    };
  }

  // ── 3. X-API-Key header auth ────────────────────────
  const apiKeyHeader = request.headers.get('X-API-Key');
  if (apiKeyHeader) {
    if (secureCompare(apiKeyHeader, adminKey)) {
      return { authenticated: true, authAttemptFailed: false };
    }
    // Key was provided but wrong — don't fall through to HMAC
    return {
      authenticated: false,
      authAttemptFailed: true,
      response: Response.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }

  // ── 4. HMAC signed request ──────────────────────────
  const hmac = await verifyHmac(request, url, adminKey);
  if (hmac.valid) {
    return { authenticated: true, authAttemptFailed: false };
  }

  // HMAC headers were present but invalid
  if (hmac.error && hmac.error !== 'no_hmac_headers') {
    return {
      authenticated: false,
      authAttemptFailed: true,
      response: Response.json({ error: hmac.error }, { status: 401 }),
    };
  }

  // ── 5. No auth method provided ──────────────────────
  return {
    authenticated: false,
    authAttemptFailed: true,
    response: Response.json({ error: 'Unauthorized. Provide X-API-Key header.' }, { status: 401 }),
  };
}
