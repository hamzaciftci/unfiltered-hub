/** DNS hot path. Versioned snapshots retain v1 line syntax for older readers.
 * Only the management path depends on the single writer in ruleStore.ts. */
import { buildLocalWireResponse } from './dnsWire';
import { CORE_BLOCKLIST } from './blocklist';
import { compilePolicy, defaultState, type Decision, type RuleState } from './policy';
import { personalDomains, RuleError, sha256 } from './listImport';
export { parseDomainFromWire } from './dnsWire';

export const SNAPSHOT_KEY = 'bl:snapshot:v1';
const SNAPSHOT_TTL_MS = 5 * 60_000;
const HEADER = '# unfilteredhub-v2 ';
const IMPORT_MARKER = '# imported';
export interface BlocklistSnapshot {
  block: Set<string>;
  allow: Set<string>;
}

export function parseSnapshotText(text: string): BlocklistSnapshot {
  const block = new Set<string>(),
    allow = new Set<string>();
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim().toLowerCase();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('@')) {
      const d = line.slice(1).trim();
      if (d) allow.add(d);
    } else block.add(line);
  }
  return { block, allow };
}

export function serializeSnapshot(snapshot: BlocklistSnapshot): string {
  return [...[...snapshot.allow].sort().map((d) => '@' + d), ...[...snapshot.block].sort()].join('\n');
}

/** One atomic KV value: v1 readers ignore the digest, metadata and section comments. */
export async function encodeRules(state: RuleState): Promise<string> {
  const { manual, allow, imported, ...metadata } = state;
  const body = [
    '# ' + JSON.stringify(metadata),
    serializeSnapshot({ block: new Set(manual), allow: new Set(allow) }),
    IMPORT_MARKER,
    imported.join('\n'),
  ].join('\n');
  return HEADER + (await sha256(body)) + '\n' + body;
}

export async function decodeRules(value: string | null): Promise<RuleState> {
  if (!value?.startsWith(HEADER)) {
    if (value?.includes('\n' + IMPORT_MARKER + '\n')) throw new Error('Missing snapshot header');
    const legacy = parseSnapshotText(value ?? '');
    return { ...defaultState(), manual: [...legacy.block], allow: [...legacy.allow] };
  }
  const boundary = value.indexOf('\n');
  const body = value.slice(boundary + 1);
  if (boundary < 0 || (await sha256(body)) !== value.slice(HEADER.length, boundary))
    throw new Error('Invalid snapshot digest');
  const metaEnd = body.indexOf('\n');
  const marker = '\n' + IMPORT_MARKER + '\n';
  const i = body.indexOf(marker);
  if (!body.startsWith('# ') || metaEnd < 0 || i < metaEnd) throw new Error('Invalid snapshot sections');
  const meta = JSON.parse(body.slice(2, metaEnd));
  if (!Number.isSafeInteger(meta?.revision) || meta.revision < 1)
    throw new Error('Invalid snapshot version');
  const { block, allow } = parseSnapshotText(body.slice(metaEnd + 1, i));
  const imported = body.slice(i + marker.length);
  return {
    ...meta,
    manual: [...block],
    allow: [...allow],
    imported: imported ? imported.split('\n') : [],
  };
}

function compile(state: RuleState) {
  return {
    revision: state.revision,
    decide: compilePolicy(state),
    block: new Set([...state.manual, ...state.imported]),
    allow: new Set(state.allow),
  };
}
type Compiled = ReturnType<typeof compile>;
const EMPTY = compile(defaultState());
interface Entry {
  current?: Compiled;
  expires: number;
  inflight?: Promise<Compiled>;
}
let entries = new WeakMap<KVNamespace, Entry>();

export function invalidateBlocklistCache(): void {
  entries = new WeakMap();
}

async function load(kv: KVNamespace, entry: Entry): Promise<Compiled> {
  try {
    const value = await kv.get(SNAPSHOT_KEY);
    const state = await decodeRules(value);
    // Do not regress to a stale KV replica, an empty record or corrupt contents.
    if ((entry.current?.revision ?? 0) > state.revision || (entry.current && !value)) {
      entry.expires = Date.now() + 30_000;
      return entry.current!;
    }
    entry.current = compile(state);
    entry.expires = Date.now() + SNAPSHOT_TTL_MS;
  } catch {
    entry.expires = Date.now() + 30_000;
  } finally {
    entry.inflight = undefined;
  }
  return entry.current ?? EMPTY;
}

function current(kv?: KVNamespace, ctx?: ExecutionContext): Compiled | Promise<Compiled> {
  if (!kv) return EMPTY;
  let entry = entries.get(kv);
  if (!entry) {
    entry = { expires: 0 };
    entries.set(kv, entry);
  }
  if (entry.expires > Date.now()) return entry.current ?? EMPTY;
  if (!entry.inflight) {
    entry.inflight = load(kv, entry);
    if (entry.current) ctx?.waitUntil(entry.inflight);
  }
  return entry.current ?? entry.inflight;
}
export function getSnapshot(kv?: KVNamespace): BlocklistSnapshot | Promise<BlocklistSnapshot> {
  return current(kv);
}

/** An explicit refresh may fail. Never discard a working version first. */
export async function refreshSnapshot(kv: KVNamespace) {
  const value = await kv.get(SNAPSHOT_KEY);
  const next = compile(await decodeRules(value));
  const active = entries.get(kv)?.current;
  if (active && (active.revision > next.revision || (!value && active.block.size + active.allow.size))) {
    throw new RuleError('Stale snapshot. Retry after KV propagation.', 409);
  }
  entries.set(kv, { current: next, expires: Date.now() + SNAPSHOT_TTL_MS });
  return next;
}
export async function getBlocklistCounts(kv?: KVNamespace) {
  const snap = await current(kv);
  return { core: CORE_BLOCKLIST.size, kvBlock: snap.block.size, kvAllow: snap.allow.size };
}
export async function explainDomain(
  domain: string,
  kv?: KVNamespace,
  ctx?: ExecutionContext,
): Promise<Decision> {
  return (await current(kv, ctx)).decide(domain);
}
export async function isBlocked(domain: string, kv?: KVNamespace): Promise<boolean> {
  return (await explainDomain(domain, kv)).blocked;
}

export interface SnapshotMutation {
  addBlock?: string[];
  removeBlock?: string[];
  addAllow?: string[];
  removeAllow?: string[];
}

export function editRules(state: RuleState, mutation: SnapshotMutation) {
  const block = new Set(state.manual),
    allow = new Set(state.allow);
  let changed = 0;
  for (const [set, additions, removals] of [
    [block, mutation.addBlock, mutation.removeBlock],
    [allow, mutation.addAllow, mutation.removeAllow],
  ] as const) {
    for (const d of personalDomains(additions ?? [], 10000, 0))
      if (!set.has(d)) {
        set.add(d);
        changed++;
      }
    for (const d of personalDomains(removals ?? [], 10000, 0)) if (set.delete(d)) changed++;
  }
  return { state: { ...state, manual: [...block], allow: [...allow] }, changed };
}

// Compatibility for pre-coordinator installations only. Never flatten a managed snapshot.
export async function mutateSnapshot(kv: KVNamespace, mutation: SnapshotMutation) {
  const prior = await decodeRules(await kv.get(SNAPSHOT_KEY));
  if (prior.revision) throw new RuleError('Reattach RULE_STORE before editing a versioned list', 409);
  const { state, changed } = editRules(prior, mutation);
  const snap = compile(state);
  if (changed) await kv.put(SNAPSHOT_KEY, serializeSnapshot(snap));
  entries.set(kv, { current: snap, expires: Date.now() + SNAPSHOT_TTL_MS });
  return { block: snap.block.size, allow: snap.allow.size, changed };
}

/* ── Blocked DNS response builders ─────────────────────── */

/**
 * Build a blocked DNS response in JSON format (application/dns-json).
 * Returns NXDOMAIN (Status: 3) with no answers.
 */
export function buildBlockedJsonResponse(): Response {
  return new Response(
    JSON.stringify({
      Status: 3, // NXDOMAIN
      TC: false,
      RD: true,
      RA: true,
      AD: false,
      CD: false,
      Question: [],
      Answer: [],
      Comment: 'Blocked by UnfilteredHub',
    }),
    {
      headers: {
        'Content-Type': 'application/dns-json',
        'Access-Control-Allow-Origin': '*',
      },
    },
  );
}

export function buildBlockedWireResponse(queryBuffer: ArrayBuffer, ede?: 15 | 17): Response {
  return buildLocalWireResponse(queryBuffer, 3, ede);
}
