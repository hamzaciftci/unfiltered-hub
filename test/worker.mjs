// Exercise the deployable bundle, including real Cache API, alarms, KV and SQLite.
// No network DNS, account, credentials, persistent state, or shared port.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import pkg from '../package.json' with { type: 'json' };

function runtime(t, options = {}) {
  const worker = new Miniflare(convertV4MiniflareOptions({
    scriptPath: 'dist/index.js', modules: true, compatibilityDate: '2024-12-01',
    host: '127.0.0.1', cf: false, kvPersist: false, durableObjectsPersist: false,
    outboundService: () => new Response(null, { status: 503 }), ...options,
  }));
  t.after(() => worker.dispose());
  return worker;
}

test('No bindings: private by default, explicit diagnostics and correct fallback TTL', async t => {
  const calls = [];
  const worker = runtime(t, { outboundService: req => {
    const url = new URL(req.url);
    calls.push(url);
    if (url.hostname !== 'dns.google' || url.pathname !== '/resolve') {
      return new Response(null, { status: 503 });
    }
    const name = url.searchParams.get('name') + '.';
    return Response.json({ Status: 0, Question: [{ name, type: 1 }],
      Answer: [{ name, type: 1, TTL: 10, data: '192.0.2.1' }] },
    { headers: { 'Content-Type': 'application/dns-json', Age: '4' } });
  }});
  const get = path => worker.dispatchFetch('https://worker.example' + path);
  assert.equal((await get('/health')).status, 200);
  assert.equal((await get('/admin/stats')).status, 503);
  assert.equal((await (await get('/whoami?format=json')).json()).using_unfilteredhub, null);
  assert.equal((await (await get('/transparency?format=json')).json()).version, pkg.version);
  assert.equal((await (await get('/dns-query?name=doubleclick.net')).json()).Status, 3);
  assert.equal(calls.length, 0);
  const query = '/dns-query?name=example.com&type=A';
  const answer = await get(query);
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get('X-Cache-TTL'), '6');
  assert.equal((await answer.json()).Answer[0].TTL, 6);
  await pause(120);
  const cached = await get(query);
  assert.equal(cached.headers.get('X-Cache'), 'HIT');
  assert.equal(calls.length, 2);
});

test('SQLite single writer: preserve v1, concurrent changes, preview, rollback and publish', { timeout: 40000 }, async t => {
  const key = randomUUID();
  const worker = runtime(t, {
    kvNamespaces: ['BLOCKLIST'], bindings: { ADMIN_KEY: key },
    durableObjects: {
      RULE_STORE: { className: 'RuleStore', useSQLite: true },
      STATS_STORE: { className: 'StatsStore', useSQLite: true },
    },
  });
  const kv = await worker.getKVNamespace('BLOCKLIST');
  const ns = await worker.getDurableObjectNamespace('STATS_STORE');
  const stats = ns.get(ns.idFromName('daily-stats'));
  const batch = { id:randomUUID(), date:new Date().toISOString().slice(0,10),
    total:5, cached:2, blocked:1, abused:0, failed:1 };
  for (const duplicate of [false,true]) {
    const response = await stats.fetch('https://stats.internal/batch', {
      method:'POST', body:JSON.stringify(batch),
    });
    assert.equal((await response.json()).duplicate, duplicate);
  }
  const record = 'bl:snapshot:v1';
  await kv.put(record, 'legacy.example\n@doubleclick.net');
  async function admin(path, data, expected = 200) {
    const res = await worker.dispatchFetch('https://worker.example/admin/' + path, {
      method: data ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': key },
      body: data ? JSON.stringify(data) : undefined,
    });
    const text = await res.text();
    assert.equal(res.status, expected, path + ': ' + text.slice(0, 140));
    return JSON.parse(text);
  }
  const explain = domain => admin('rules/explain', { domain });
  assert.equal((await explain('doubleclick.net')).source, 'allow');
  const edits = await Promise.all(Array.from({length:100}, (_,i) =>
    admin('blocklist', { domains: ['item' + i + '.example'] })));
  assert.equal(new Set(edits.map(r => r.revision)).size, 100);
  const list = await admin('blocklist?limit=200');
  assert.equal(list.total, 101);
  assert.ok(list.domains.includes('legacy.example'));
  const { revision } = await admin('rules');
  await admin('rules/import', { revision, apply: true, sources: [] }, 400);
  await admin('rules/config', { revision: revision-1, profile: 'strict' }, 409);
  const change = { list: 'allow', domains: ['legacy.example'], revision };
  const preview = await admin('rules/preview', { ...change, action:'add', samples:['www.legacy.example'] });
  assert.equal(preview.changes[0].after.blocked, false);
  assert.equal((await explain('www.legacy.example')).blocked, true);
  await admin('blocklist', change);
  assert.equal((await explain('www.legacy.example')).blocked, false);
  await admin('rules/undo', { revision:revision + 1 });
  assert.equal((await explain('www.legacy.example')).blocked, true);
  for (let i=0; i<60; i++) {
    if ((await admin('rules')).published === revision + 2) break;
    await pause(300);
  }
  assert.equal((await admin('rules')).published, revision + 2);
  assert.equal((await kv.get('stats:' + batch.date, 'json')).total, 5);
  const privateStats = await worker.dispatchFetch('https://worker.example/api/impact');
  assert.deepEqual(await privateStats.json(), { available:false });
  const snapshot = await kv.get(record);
  assert.match(snapshot, /^@doubleclick\.net$/m);
  assert.match(snapshot, /^legacy\.example$/m);
  assert.equal(snapshot.match(/^item\d+\.example$/gm)?.length, 100);
  const res = await worker.dispatchFetch('https://worker.example/dns-query?name=item43.example');
  assert.equal((await res.json()).Status, 3);
});
