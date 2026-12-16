/** Optional single writer. No domain, IP, client id or individual query enters this object. */
import { addBatch, INTERVAL_MS, RETENTION_SEC, utcDate, type Batch, type DailyStats } from './stats';

type Row = { day: string; totals: string; revision: number; published: number; nextWrite: number };
const oldestDay = () => utcDate(Date.now() - (RETENTION_SEC - 86400) * 1000);

function validBatch(b: Batch) {
  const counts = [b.total, b.blocked, b.cached, b.abused, b.failed];
  return typeof b.id === 'string' && /^[0-9a-f-]{36}$/i.test(b.id)
    && typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date)
    && b.date >= oldestDay() && b.date <= utcDate() && b.total > 0
    && counts.every(n => Number.isSafeInteger(n) && n >= 0 && n <= b.total);
}

export class StatsStore {
  private readonly storage: DurableObjectStorage;
  private readonly kv?: KVNamespace;

  constructor(ctx: DurableObjectState, env: { BLOCKLIST?: KVNamespace }) {
    this.storage = ctx.storage;
    this.kv = env.BLOCKLIST;
    const sql = this.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS daily (day TEXT PRIMARY KEY, totals TEXT, revision INTEGER, published INTEGER, nextWrite INTEGER)');
    sql.exec('CREATE TABLE IF NOT EXISTS receipts (id TEXT PRIMARY KEY, day TEXT)');
    sql.exec('CREATE INDEX IF NOT EXISTS by_day ON receipts(day)');
    ctx.blockConcurrencyWhile(() => this.schedule());
  }

  private async schedule() {
    const sql = this.storage.sql;
    const row = sql.exec<{ due: number | null }>('SELECT min(nextWrite) AS due FROM daily WHERE revision > published').one();
    const oldest = sql.exec<{ day: string | null }>('SELECT min(day) AS day FROM daily').one().day;
    if (!oldest) return;
    // Retention must also apply to an idle object with no further traffic.
    const expiry = Date.parse(oldest + 'T00:00:00Z') + RETENTION_SEC * 1000;
    const due = this.kv && row.due !== null ? Math.min(expiry, row.due) : expiry;
    const alarm = await this.storage.getAlarm();
    if (alarm === null || alarm > due) await this.storage.setAlarm(due);
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST' || new URL(request.url).pathname !== '/batch') {
      return new Response(null, { status: 404 });
    }
    const batch = await request.json<Batch>().catch(() => null);
    if (!batch || !validBatch(batch)) return new Response(null, { status: 400 });
    const sql = this.storage.sql;
    const read = () => sql.exec<Row>('SELECT * FROM daily WHERE day=?', batch.date).toArray()[0];
    // Continue the previous KV-only day on first activation. Re-read SQLite in
    // the transaction in case another isolate initialized it during KV I/O.
    const seed = !read() && this.kv ? await this.kv.get<DailyStats>('stats:' + batch.date, 'json') : null;
    const duplicate = this.storage.transactionSync(() => {
      if (sql.exec('SELECT 1 FROM receipts WHERE id=?', batch.id).toArray().length) return true;
      const row = read();
      const totals = addBatch(row ? JSON.parse(row.totals) : seed, batch);
      sql.exec('INSERT INTO receipts VALUES(?,?)', batch.id, batch.date);
      sql.exec(`INSERT INTO daily VALUES(?,?,1,0,?)
        ON CONFLICT(day) DO UPDATE SET totals=excluded.totals, revision=revision+1`,
        batch.date, JSON.stringify(totals), Date.now() + 1000);
      return false;
    });
    await this.schedule();
    return Response.json({ duplicate });
  }

  async alarm() {
    const sql = this.storage.sql;
    const cutoff = oldestDay();
    sql.exec('DELETE FROM receipts WHERE day<?', cutoff);
    sql.exec('DELETE FROM daily WHERE day<?', cutoff);
    if (this.kv) {
      const ready = sql.exec<Row>('SELECT * FROM daily WHERE revision > published AND nextWrite <= ?', Date.now()).toArray();
      for (const row of ready) {
        // Reserve an interval before yielding. A newer revision arriving during
        // publication must remain dirty and will be included next time.
        sql.exec('UPDATE daily SET nextWrite=? WHERE day=?', Date.now() + INTERVAL_MS, row.day);
        try {
          await this.kv.put('stats:' + row.day, row.totals, { expirationTtl: RETENTION_SEC });
          sql.exec('UPDATE daily SET published=? WHERE day=?', row.revision, row.day);
        } catch { /* Keep the dirty revision scheduled for retry. */ }
      }
    }
    await this.schedule();
  }
}
