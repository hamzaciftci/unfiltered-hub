/** Auth is enforced by admin.ts before this router. Management calls alone use
 * the SQLite Durable Object. DNS reads a single compiled snapshot from KV. */
import {
  SNAPSHOT_KEY,
  decodeRules,
  encodeRules,
  editRules,
  refreshSnapshot,
  mutateSnapshot,
} from './blocker';
import { personalDomains, prepareImport, RuleError, sha256 } from './listImport';
import { adminBodyLimit } from './adminAuth';
import { readBounded } from './resolver';
import {
  compilePolicy,
  configure,
  defaultState,
  nextTransition,
  STRICT_DOMAINS,
  type RuleState,
} from './policy';

interface Bindings {
  BLOCKLIST?: KVNamespace;
  RULE_STORE?: DurableObjectNamespace;
  RULE_SEED_SHA256?: string;
}
type Input = Record<string, unknown>;
interface Rules {
  state: RuleState;
  previous?: RuleState;
  published: number;
  publicationConflict?: boolean;
  save?: (next: RuleState) => Promise<void>;
  legacy?: KVNamespace;
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}
function problem(error: unknown): Response {
  return error instanceof RuleError
    ? json({ error: error.message }, error.status)
    : json({ error: 'Rule storage unavailable' }, 503);
}

async function readInput(request: Request): Promise<Input> {
  if (request.method === 'GET') return {};
  if (!['POST', 'DELETE'].includes(request.method)) throw new RuleError('Method not allowed', 405);
  if (!request.body) return {};
  let text: string;
  try {
    text = new TextDecoder().decode(await readBounded(request, adminBodyLimit(new URL(request.url))));
  } catch {
    throw new RuleError('Request too large', 413);
  }
  if (!text) return {};
  try {
    const obj = JSON.parse(text);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj;
  } catch {
    /* invalid input */
  }
  throw new RuleError('Expected a JSON object');
}

function metadata({ state, previous, published, publicationConflict, save }: Rules) {
  const { revision, profile, custom, focus, sources } = state;
  return {
    revision,
    published,
    publicationConflict: !!publicationConflict,
    coordinated: !!save,
    canUndo: !!previous,
    profile,
    custom,
    focus,
    sources,
    nextTransition: nextTransition(focus),
    strictDomains: [...STRICT_DOMAINS],
    importCount: state.imported.length,
  };
}

function checkRevision(body: Input, revision: number) {
  if (body.revision !== revision)
    throw new RuleError('Revision conflict. Refresh and preview again.', 409);
}

function changes(before: RuleState, after: RuleState, samples: string[]) {
  const a = compilePolicy(before),
    b = compilePolicy(after),
    now = Date.now();
  return {
    revision: before.revision,
    changes: samples.map((domain) => ({ domain, before: a(domain, now), after: b(domain, now) })),
  };
}

function validatedList(input: unknown) {
  if (input !== undefined && input !== 'block' && input !== 'allow' && input !== 'import')
    throw new RuleError('Unknown list');
  return input ?? 'block';
}

async function route(request: Request, body: Input, rules: Rules) {
  const url = new URL(request.url);
  const path = url.pathname,
    method = request.method;
  const { state, save, previous, legacy } = rules;
  const { revision } = state;
  if (path === '/admin/rules' && method === 'GET') return json(metadata(rules));
  if (path === '/admin/rules/explain' && method === 'POST') {
    const [domain] = personalDomains([body.domain]);
    return json({ ...compilePolicy(state)(domain), revision });
  }
  if (path === '/admin/rules/compare' && method === 'POST') {
    if (body.revision !== undefined) checkRevision(body, revision);
    const updated = { ...state, ...configure(state, body) };
    return json(changes(state, updated, personalDomains(body.samples, 100)));
  }

  if (path === '/admin/blocklist' && method === 'GET') {
    if (!save && !legacy) throw new RuleError('KV not configured', 503);
    const list = validatedList(url.searchParams.get('list') ?? undefined);
    const all = [
      ...(list === 'block' ? state.manual : list === 'allow' ? state.allow : state.imported),
    ].sort();
    const start = Math.max(0, Number.parseInt(url.searchParams.get('cursor') || '', 10) || 0);
    const limit = Math.max(
      1,
      Math.min(1000, Number.parseInt(url.searchParams.get('limit') || '', 10) || 100),
    );
    const page = all.slice(start, start + limit),
      end = start + page.length;
    return json({
      revision,
      domains: page,
      total: all.length,
      cursor: end >= all.length ? null : String(end),
      complete: end >= all.length,
    });
  }

  if (path === '/admin/blocklist' || path === '/admin/rules/preview') {
    const preview = path === '/admin/rules/preview';
    if (method !== 'POST' && (preview || method !== 'DELETE'))
      throw new RuleError('Method not allowed', 405);
    if (!preview && !save && !legacy) throw new RuleError('KV not configured', 503);
    const list = validatedList(body.list);
    if (list === 'import') throw new RuleError('Imported rules are read-only');
    const action = preview ? body.action : method === 'POST' ? 'add' : 'remove';
    if (action !== 'add' && action !== 'remove') throw new RuleError('Unknown preview action');
    const items = personalDomains(body.domains);
    const mutation =
      action === 'add'
        ? list === 'allow'
          ? { addAllow: items }
          : { addBlock: items }
        : list === 'allow'
          ? { removeAllow: items }
          : { removeBlock: items };
    if (body.revision !== undefined) checkRevision(body, revision);
    const edit = editRules(state, mutation);
    if (preview)
      return json({
        ...changes(
          state,
          edit.state,
          body.samples === undefined ? items.slice(0, 100) : personalDomains(body.samples, 100),
        ),
        changed: edit.changed,
        scope: 'including-subdomains',
      });
    if (save && edit.changed) await save(edit.state);
    const result = save
      ? { changed: edit.changed, block: edit.state.manual.length, allow: edit.state.allow.length }
      : await mutateSnapshot(legacy!, mutation);
    return json({
      [action === 'add' ? 'added' : 'removed']: result.changed,
      block: result.block,
      allow: result.allow,
      revision: save && edit.changed ? revision + 1 : revision,
    });
  }

  if (
    method === 'POST' &&
    ['/admin/rules/undo', '/admin/rules/config', '/admin/rules/import'].includes(path)
  ) {
    if (!save) throw new RuleError('Configure BLOCKLIST and RULE_STORE for versioned changes', 503);
    if (path === '/admin/rules/import') {
      const apply = body.apply === true;
      const { imported, sources, diff } = prepareImport(body.sources, state.imported, apply);
      if (!apply) return json({ revision, sources, diff });
      checkRevision(body, revision);
      if (diff.needsConfirmation && body.confirmShrink !== true)
        throw new RuleError('Confirm shrink over 25% explicitly', 409);
      await save({ ...state, imported, sources });
      return json({ revision: revision + 1, sources, diff });
    }
    checkRevision(body, revision);
    if (path === '/admin/rules/undo' && !previous) throw new RuleError('No previous revision', 409);
    if (path === '/admin/rules/config' && !['profile', 'custom', 'focus'].some((k) => k in body))
      throw new RuleError('No configuration supplied');
    const next = path === '/admin/rules/undo' ? previous! : { ...state, ...configure(state, body) };
    await save(next);
    return json(metadata({ ...rules, state: { ...next, revision: revision + 1 }, previous: state }));
  }
  throw new RuleError('Unknown rule endpoint', 404);
}

/** Called only after authentication. No credentials are forwarded to storage. */
export async function handleRuleAdmin(request: Request, env: Bindings): Promise<Response> {
  try {
    const { BLOCKLIST: kv, RULE_STORE: ns } = env;
    const url = new URL(request.url);
    if (url.pathname === '/admin/blocklist/refresh') {
      if (request.method !== 'POST') throw new RuleError('Method not allowed', 405);
      if (!kv) throw new RuleError('KV not configured', 503);
      const snap = await refreshSnapshot(kv);
      return json({
        refreshed: true,
        block: snap.block.size,
        allow: snap.allow.size,
        note: 'Refresh affects this isolate only.',
      });
    }
    if (ns && kv) {
      const stub = ns.get(ns.idFromName('rules'));
      const headers = new Headers({ 'Content-Type': 'application/json' });
      const length = request.headers.get('content-length');
      if (length) headers.set('Content-Length', length);
      return await stub.fetch('https://rules.internal' + url.pathname + url.search, {
        method: request.method,
        headers,
        body: request.body,
      });
    }
    const body = await readInput(request);
    const state = kv ? await decodeRules(await kv.get(SNAPSHOT_KEY)) : defaultState();
    return await route(request, body, { state, published: state.revision, legacy: kv });
  } catch (error) {
    return problem(error);
  }
}

// Single writer: SQLite history retains the current and previous versions.
// The potentially large feed is immutable and shared across personal edits.
type Row = { revision: number; data: string; feed: number; imported: string };
type Guard = {
  digest: string;
  outgoing: string | null;
  revision: number | null;
  conflict: number;
};
const PUBLISH_DELAY = 5_000;
export class RuleStore {
  private readonly storage: DurableObjectStorage;
  private readonly kv: KVNamespace;
  private readonly seedPin?: string;
  private initializing?: Promise<void>;
  constructor(ctx: DurableObjectState, env: Bindings) {
    this.storage = ctx.storage;
    if (!env.BLOCKLIST) throw new Error('Missing BLOCKLIST');
    this.kv = env.BLOCKLIST;
    this.seedPin = env.RULE_SEED_SHA256?.trim().toLowerCase();
    const sql = this.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS feeds (id INTEGER PRIMARY KEY, domains TEXT NOT NULL)');
    sql.exec(
      'CREATE TABLE IF NOT EXISTS revisions (revision INTEGER PRIMARY KEY, data TEXT NOT NULL, feed INTEGER NOT NULL)',
    );
    sql.exec(
      'CREATE TABLE IF NOT EXISTS publication (id INTEGER PRIMARY KEY, published INTEGER NOT NULL)',
    );
    sql.exec(
      'CREATE TABLE IF NOT EXISTS publication_guard (id INTEGER PRIMARY KEY, digest TEXT NOT NULL, outgoing TEXT, revision INTEGER, conflict INTEGER NOT NULL DEFAULT 0)',
    );
    sql.exec(
      'CREATE TABLE IF NOT EXISTS write_budget (id INTEGER PRIMARY KEY, since INTEGER NOT NULL, changes INTEGER NOT NULL)',
    );
    if (sql.exec('SELECT 1 FROM publication').toArray().length)
      ctx.blockConcurrencyWhile(() => this.ensureAlarm());
  }

  // A stale or missing replica must not become the permanent baseline during
  // migration. Pin the SHA-256 of the original, unmodified KV text before cutover.
  private async initialize() {
    const sql = this.storage.sql;
    if (sql.exec('SELECT 1 FROM publication_guard').toArray().length) return;
    const raw = await this.kv.get(SNAPSHOT_KEY);
    const digest = await sha256(raw ?? '');
    if (this.seedPin !== undefined && this.seedPin !== digest)
      throw new RuleError('Initial KV snapshot differs from RULE_SEED_SHA256. Retry after propagation.', 409);
    const state = await decodeRules(raw);
    const prior = sql.exec<{ published: number }>('SELECT published FROM publication').toArray()[0];
    if (prior && this.seedPin === undefined) {
      // Upgrade a coordinator created before publication_guard. Never trust an
      // arbitrary KV value if its corresponding SQLite revision has been pruned.
      const saved = this.versions().find(v => v.state.revision === prior.published);
      if (!saved || (await encodeRules(saved.state)) !== (await encodeRules(state)))
        throw new RuleError('Cannot verify the previous publication. Check the backup and seed digest.', 409);
    }
    this.storage.transactionSync(() => {
      if (!prior) {
        this.insert(state);
        sql.exec('INSERT INTO publication VALUES(1,?)', state.revision);
      }
      sql.exec('INSERT INTO publication_guard (id,digest) VALUES(1,?)', digest);
    });
  }

  private ready() {
    // Share first-load I/O between concurrent editors. On conflict, the next
    // request retries instead of persisting an empty or stale SQLite snapshot.
    return this.initializing ??= this.initialize().catch(error => {
      this.initializing = undefined;
      throw error;
    });
  }

  private insert(state: RuleState, feed?: number) {
    const sql = this.storage.sql;
    const { imported, ...personal } = state;
    if (feed === undefined) {
      feed = state.revision;
      const data = imported.join('\n');
      if (data.length > 1_900_000)
        throw new RuleError('Feed exceeds storage budget. Limit each source explicitly.', 413);
      sql.exec('INSERT INTO feeds VALUES(?,?)', feed, data);
    }
    const data = JSON.stringify(personal);
    if (new TextEncoder().encode(data).length > 1_900_000)
      throw new RuleError('Personal rules exceed storage budget', 413);
    sql.exec('INSERT INTO revisions VALUES(?,?,?)', state.revision, data, feed);
    sql.exec('DELETE FROM revisions WHERE revision < ?', state.revision - 1);
    sql.exec('DELETE FROM feeds WHERE id NOT IN (SELECT feed FROM revisions)');
  }

  private pending() {
    const { current, published } = this.storage.sql
      .exec<{ current: number; published: number }>(
        'SELECT (SELECT max(revision) FROM revisions) AS current, published FROM publication',
      )
      .one();
    return current > published;
  }
  private async ensureAlarm() {
    if (this.pending() && (await this.storage.getAlarm()) === null)
      await this.storage.setAlarm(Date.now() + PUBLISH_DELAY);
  }
  private versions() {
    const rows = this.storage.sql
      .exec<Row>(
        'SELECT revision, data, feed, domains AS imported FROM revisions JOIN feeds ON feed=feeds.id ORDER BY revision DESC LIMIT 2',
      )
      .toArray();
    return rows.map((row) => ({
      feed: row.feed,
      state: {
        ...JSON.parse(row.data),
        imported: row.imported ? row.imported.split('\n') : [],
      } as RuleState,
    }));
  }

  async fetch(request: Request): Promise<Response> {
    try {
      const body = await readInput(request);
      await this.ready();
      const [head, prev] = this.versions();
      const { published, conflict } = this.storage.sql
        .exec<{ published: number; conflict: number }>(
          'SELECT published, conflict FROM publication JOIN publication_guard USING(id)',
        ).one();
      // route() does not yield before save(). Changes and version checks share a synchronous SQLite turn.
      const save = async (next: RuleState) => {
        if (conflict) throw new RuleError('KV snapshot conflict. Check the active writer and backup.', 409);
        const revision = head.state.revision + 1;
        const feed =
          next.imported === head.state.imported
            ? head.feed
            : next.imported === prev?.state.imported
              ? prev?.feed
              : undefined;
        this.storage.transactionSync(() => {
          const now = Date.now(),
            sql = this.storage.sql;
          const prior = sql
            .exec<{ since: number; changes: number }>('SELECT since,changes FROM write_budget')
            .toArray()[0];
          const window = prior && now - prior.since < 600_000 ? prior : { since: now, changes: 0 };
          if (window.changes >= 120) throw new RuleError('Management write limit reached', 429);
          sql.exec('INSERT OR REPLACE INTO write_budget VALUES(1,?,?)', window.since, window.changes + 1);
          this.insert({ ...next, revision }, feed);
        });
        await this.ensureAlarm();
      };
      return await route(request, body, {
        state: head.state, previous: prev?.state, published, publicationConflict: !!conflict, save,
      });
    } catch (error) {
      return problem(error);
    }
  }

  async alarm() {
    if (!this.pending()) return;
    try {
      await this.ready();
      const sql = this.storage.sql;
      const [{ state }] = this.versions();
      const payload = await encodeRules(state);
      const digest = await sha256(payload);
      const guard = sql.exec<Guard>('SELECT * FROM publication_guard').one();
      // KV has no atomic conditional PUT. Freeze all other writers before
      // migration. Reject changed content even if the revision number matches.
      const observed = await sha256((await this.kv.get(SNAPSHOT_KEY)) ?? '');
      let revision = state.revision;
      let confirmed = digest;
      if (observed === guard.outgoing && guard.revision !== null) {
        // A previous PUT succeeded but its acknowledgement was lost.
        revision = guard.revision;
        confirmed = observed;
      } else if (observed !== guard.digest) {
        // An old replica can look like a foreign writer. Never overwrite either.
        sql.exec('UPDATE publication_guard SET conflict=1 WHERE id=1');
        await this.storage.setAlarm(Date.now() + 300_000);
        return;
      } else {
        sql.exec('UPDATE publication_guard SET outgoing=?, revision=? WHERE id=1', digest, revision);
        await this.kv.put(SNAPSHOT_KEY, payload);
      }
      this.storage.transactionSync(() => {
        sql.exec('UPDATE publication SET published=? WHERE id=1', revision);
        sql.exec('UPDATE publication_guard SET digest=?, outgoing=NULL, revision=NULL, conflict=0 WHERE id=1', confirmed);
      });
    } catch {
      await this.storage.setAlarm(Date.now() + 300_000);
      return;
    }
    if (this.pending()) await this.storage.setAlarm(Date.now() + PUBLISH_DELAY);
  }
}
