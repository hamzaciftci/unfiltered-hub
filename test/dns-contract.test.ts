import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import worker, { type Env } from '../src/index';
import { resetAbuseState } from '../src/abuse';
import { invalidateBlocklistCache } from '../src/blocker';
import { resetResolverStats } from '../src/resolver';
import { resetStatsState } from '../src/stats';
import {
  buildWireQuery, buildWireAnswer, toBase64Url, makeCtx, MockKV,
  dnsGetRequest, dnsPostRequest, installMockCaches, makeWireUpstreamFetch,
} from './helpers';

const name = 'example.com';
const question = [{ name: name + '.', type: 1 }];
const record = { ...question[0], TTL: 10, data: '1.2.3.4' };
const good = { Status: 0, Question: question, Answer: [record] };
const negative = { Status: 3, Question: question };
const json = (data: unknown = good, age = 0) =>
  Response.json(data, { headers: { Age: String(age), 'Content-Type': 'application/dns-json' } });
const wire = (data: Uint8Array, age = 0) =>
  new Response(data.slice().buffer, { headers: { Age: String(age), 'Content-Type': 'application/dns-message' } });
const outbound = vi.fn<typeof fetch>();
const strict = { UPSTREAM: 'google', UPSTREAM_STRICT: 'true' };

async function send(request = dnsGetRequest({ name }), env: Env = {}) {
  const ctx = makeCtx();
  const res = await worker.fetch(request, env, ctx as unknown as ExecutionContext);
  await ctx.drain();
  return res;
}
const getWire = (bytes: Uint8Array) => dnsGetRequest({ dns: toBase64Url(bytes) });
const raw = async (r: Response) => new Uint8Array(await r.arrayBuffer());

beforeEach(() => {
  vi.useFakeTimers();
  resetAbuseState();
  resetResolverStats();
  resetStatsState();
  invalidateBlocklistCache();
  installMockCaches();
  vi.stubGlobal('fetch', outbound.mockReset());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('uses Google JSON /resolve after a 503 and preserves DO/CD', async () => {
  outbound.mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(json());
  const res = await send(dnsGetRequest({ name, do: '1', cd: '1' }));
  expect(res.status).toBe(200);
  const urls = outbound.mock.calls.map(([s]) => new URL(String(s)));
  expect(urls.map(u => u.origin + u.pathname)).toEqual([
    'https://cloudflare-dns.com/dns-query', 'https://dns.google/resolve',
  ]);
  expect(urls.every(u => u.searchParams.get('do') === '1' && u.searchParams.get('cd') === '1')).toBe(true);
  expect(urls[1].searchParams.get('edns_client_subnet')).toBe('0.0.0.0/0');
});

it('never uses Quad9 for JSON or an unlisted resolver, even when a different policy was cached', async () => {
  outbound.mockResolvedValueOnce(json());
  await send();
  for (const UPSTREAM of ['quad9', 'unknown', '']) {
    expect((await send(undefined, { ...strict, UPSTREAM })).status).toBe(502);
  }
  expect(outbound).toHaveBeenCalledTimes(1);
});

it('allows wire to Quad9 alone and never follows redirects', async () => {
  outbound.mockImplementation(makeWireUpstreamFetch());
  const req = dnsPostRequest(buildWireQuery(name));
  expect((await send(req, { ...strict, UPSTREAM: 'quad9' })).status).toBe(200);
  expect(outbound).toHaveBeenCalledWith('https://dns.quad9.net/dns-query', expect.objectContaining({ redirect: 'manual' }));
});

it('rejects redirects without following them or changing a strict policy', async () => {
  outbound.mockResolvedValueOnce(Response.redirect('https://other.example/resolve', 302));
  expect((await send(undefined, strict)).status).toBe(502);
  expect(outbound).toHaveBeenCalledTimes(1);
  expect(outbound.mock.calls[0][1]?.redirect).toBe('manual');
});

it.each([
  () => json({ ...good, Status: 2 }), () => json({ ...good, TC: true }),
  () => new Response('{', { headers: { 'Content-Type': 'application/json' } }),
  () => new Response(JSON.stringify(good), { headers: { 'Content-Type': 'text/html' } }),
  () => json({ ...good, Question: [{ name: 'another.test', type: 1 }] }),
  () => json({ ...good, Answer: [{ ...record, name: 'another.test' }] }),
  () => json({ ...good, Answer: [{ ...record, data: 'invalid' }] }),
  () => json({ ...good, Additional: [{ ...record, type: 41 }] }),
])('does not cache or accept a broken upstream JSON response %#', async bad => {
  outbound.mockResolvedValueOnce(bad()).mockResolvedValueOnce(json());
  expect((await send()).headers.get('X-Resolver')).toBe('Google');
  expect(await (await send()).json()).toEqual(good);
  expect(outbound).toHaveBeenCalledTimes(2);
});

it('backs off only failed questions for five seconds then recovers', async () => {
  outbound.mockImplementation(async () => json({ ...good, Status: 2 }));
  expect((await send()).status).toBe(502);
  vi.advanceTimersByTime(4999);
  expect((await send()).status).toBe(502);
  expect(outbound).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(1);
  outbound.mockResolvedValueOnce(json());
  expect((await send()).status).toBe(200);
  expect(outbound).toHaveBeenCalledTimes(3);
});

it('limits total elapsed time including stalled response bodies', async () => {
  outbound.mockImplementation(async () => new Response(new ReadableStream(), {
    headers: { 'Content-Type': 'application/dns-json' },
  }));
  const req = send();
  await vi.advanceTimersByTimeAsync(5001);
  expect((await Promise.race([req, Promise.resolve(null)]))?.status).toBe(502);
  expect(outbound).toHaveBeenCalledTimes(2);
});

it('caps positive TTL by upstream age, decrements on HIT and expires exactly on time', async () => {
  outbound.mockImplementation(async () => json(good, 4));
  const first = await send();
  expect(first.headers.get('X-Cache-TTL')).toBe('6');
  vi.advanceTimersByTime(2000);
  const second = await send();
  expect(second.headers.get('X-Cache-TTL')).toBe('4');
  expect((await second.json() as typeof good).Answer[0].TTL).toBe(4);
  vi.advanceTimersByTime(4000);
  expect((await send()).headers.get('X-Cache')).toBe('MISS');
});

it.each([negative, { ...good, Answer: [{ ...record, TTL: 0 }] }])('skips JSON caching for TTL zero and no SOA %#', async data => {
  outbound.mockImplementation(async () => json(data));
  expect((await send()).status).toBe(200);
  expect(outbound).toHaveBeenCalledTimes(1);
  expect((await send()).headers.get('X-Cache')).toBe('MISS');
});

it('caps negative JSON cache at SOA MINIMUM', async () => {
  outbound.mockImplementation(async () => json({ ...negative, Authority: [
    { name: 'com.', type: 6, TTL: 120, data: 'ns.example.com. hostmaster.example.com. 1 2 3 4 20' },
  ] }));
  await send();
  expect((await send()).headers.get('X-Cache-TTL')).toBe('20');
});

it('isolates DO/CD in JSON cache', async () => {
  outbound.mockImplementation(async () => json());
  for (const cd of ['0', '1']) for (const flag of ['0', '1']) await send(dnsGetRequest({ name, cd, do: flag }));
  expect(outbound).toHaveBeenCalledTimes(4);
});

const query = buildWireQuery(name);
const edns = buildWireQuery(name, { dnssecOk: true });
const ecs = [0, 8, 0, 7, 0, 1, 24, 0, 192, 0, 2];
const withOptions = (options: number[]) => new Uint8Array([...edns.slice(0, -1), options.length, ...options]);

it('rejects bad requests locally before resolution', async () => {
  const truncated = query.slice(0, -1);
  const extra = new Uint8Array([...query, 0]);
  const two = query.slice(); two[5] = 2;
  const response = buildWireAnswer(query);
  for (const bytes of [truncated, extra, two, response, withOptions([0, 8, 0, 4])]) {
    for (const req of [getWire(bytes), dnsPostRequest(bytes)]) expect((await send(req)).status).toBe(400);
  }
  for (const params of [{ dns: '*bad' }, { name: 'a..test' }, { name, cd: '2' }, { name, type: 'x/2' }]) {
    expect((await send(dnsGetRequest(params as Record<string, string>))).status).toBe(400);
  }
  expect(outbound).not.toHaveBeenCalled();
});

it.each([getWire, dnsPostRequest])('removes ECS before sending and bypasses cache for private EDNS options %#', async request => {
  outbound.mockImplementation(makeWireUpstreamFetch());
  const msg = withOptions(ecs);
  await send(request(msg));
  const [url, init] = outbound.mock.calls[0];
  if (init?.body) expect(new Uint8Array(init.body as ArrayBuffer)).toEqual(edns);
  else expect(new URL(String(url)).searchParams.get('dns')).toBe(toBase64Url(edns));
  await send(request(msg));
  await send(request(msg), { DNS_PRIVACY: 'false' });
  expect(outbound).toHaveBeenCalledTimes(3);
});

it('never caches response OPT data or shares a CD entry', async () => {
  const answer = buildWireAnswer(edns);
  const opt = withOptions([0, 12, 0, 1, 0]).slice(query.length);
  const msg = new Uint8Array([...answer, ...opt]);
  msg[11] = 1;
  outbound.mockImplementationOnce(async () => wire(msg)).mockImplementation(makeWireUpstreamFetch());
  await send(getWire(edns));
  await send(dnsPostRequest(edns));
  await send(getWire(buildWireQuery(name, { cd: true, dnssecOk: true })));
  expect(outbound).toHaveBeenCalledTimes(3);
});

it('rejects mismatched or invalid wire responses, keeping only a valid result', async () => {
  const bad = buildWireAnswer(buildWireQuery(name, { id: 5 }));
  const broken = buildWireAnswer(query).slice(0, -1);
  outbound.mockResolvedValueOnce(wire(bad)).mockResolvedValueOnce(wire(broken)).mockImplementation(makeWireUpstreamFetch());
  expect((await send(getWire(query))).headers.get('X-Resolver')).toBe('Quad9');
});

it('rejects an unrelated owner but accepts an address linked through compressed CNAME', async () => {
  const answer = buildWireAnswer(query);
  const namePointer = [3,119,119,119,192,12]; // www.example.com
  const rr = [...answer.slice(query.length + 2)];
  const unrelated = new Uint8Array([...answer.slice(0, query.length), ...namePointer, ...rr]);
  const linked = new Uint8Array([...answer.slice(0, query.length), 192,12,0,5,0,1,0,0,0,120,0,6,
    ...namePointer,192,query.length + 12,...rr]);
  linked[7] = 2;
  outbound.mockResolvedValueOnce(wire(unrelated)).mockResolvedValueOnce(wire(linked));
  expect(await raw(await send(getWire(query)))).toEqual(linked);
  expect(await raw(await send(dnsPostRequest(query)))).toEqual(linked);
  expect(outbound).toHaveBeenCalledTimes(2);
});

it('can suspend statistics including failures while continuing to filter with KV', async () => {
  const kv = new MockKV();
  kv.store.set('bl:snapshot:v1', name);
  const env = { STATS_ENABLED: 'false', PUBLIC_STATS: 'true', BLOCKLIST: kv as unknown as KVNamespace };
  outbound.mockImplementation(async () => new Response(null, { status: 503 }));
  expect((await (await send(undefined, env)).json() as any).Status).toBe(3);
  vi.advanceTimersByTime(310000);
  expect((await send(dnsGetRequest({name:'service.example'}), env)).status).toBe(502);
  vi.advanceTimersByTime(310000);
  await send(undefined, env);
  expect(kv.writes).toBe(0);
  expect(await (await send(new Request('https://worker.example/api/impact'), env)).json()).toEqual({available:false});
  expect(await (await send(new Request('https://worker.example/'), env)).text()).not.toContain('/api/impact');
});

it('ages binary records, limits lifetime and does not cache zero TTL', async () => {
  outbound.mockResolvedValueOnce(wire(buildWireAnswer(query, { ttl: 10 }), 4))
    .mockImplementation(makeWireUpstreamFetch({ ttl: 0 }));
  const r = await send(getWire(query));
  expect(r.headers.get('X-Cache-TTL')).toBe('6');
  vi.advanceTimersByTime(4000);
  const hit = await raw(await send(dnsPostRequest(query)));
  expect(new DataView(hit.buffer).getUint32(query.length + 6)).toBe(2);
  vi.advanceTimersByTime(2000);
  await send(getWire(query));
  await send(getWire(query));
  expect(outbound).toHaveBeenCalledTimes(3);
});

it('uses SOA.MINIMUM for wire NXDOMAIN and leaves true NXDOMAIN unmarked', async () => {
  const answer = buildWireAnswer(query, { answers: 0, rcode: 3 });
  answer[9] = 1;
  const msg = new Uint8Array([...answer, 192, 12, 0, 6, 0, 1, 0, 0, 0, 120,
    0, 24, 192, 12, 192, 12, ...Array(19).fill(0), 20]);
  outbound.mockResolvedValueOnce(wire(msg));
  const first = await send(getWire(query), { EXTENDED_ERRORS: 'true' });
  const expected = msg.slice();
  new DataView(expected.buffer).setUint32(query.length + 6, 20);
  expect(await raw(first)).toEqual(expected);
  expect((await send(dnsPostRequest(query))).headers.get('X-Cache-TTL')).toBe('20');
  expect(outbound).toHaveBeenCalledTimes(1);
});

it('treats incomplete CNAME chains as NODATA, including when DNSSEC signatures are present', async () => {
  const cname = { ...record, type: 5, TTL: 120, data: 'www.example.com.' };
  const Authority = [{ name: 'com.', type: 6, TTL: 120, data: 'ns.example.com. a.com. 1 2 3 4 20' }];
  outbound.mockResolvedValueOnce(json({ ...good, Answer: [cname, { ...cname, type: 46 }], Authority }));
  expect((await send()).headers.get('X-Cache-TTL')).toBe('20');
  const header = buildWireAnswer(query, { answers: 0 });
  header[7] = 1;
  const alias = [192,12,0,5,0,1,0,0,0,120,0,6,3,119,119,119,192,12];
  outbound.mockResolvedValueOnce(wire(new Uint8Array([...header, ...alias])));
  expect((await send(getWire(query))).headers.get('X-Cache-TTL')).toBe('0');
  header[9] = 1;
  const soa = [192,12,0,6,0,1,0,0,0,120,0,24,192,12,192,12,...Array(19).fill(0),20];
  outbound.mockResolvedValueOnce(wire(new Uint8Array([...header, ...alias, ...soa])));
  expect((await send(getWire(query))).headers.get('X-Cache-TTL')).toBe('20');
});

it('does not expose out-of-range unsigned TTLs to the client', async () => {
  outbound.mockImplementation(makeWireUpstreamFetch({ ttl: 0xffffffff }));
  const msg = await raw(await send(getWire(query)));
  expect(new DataView(msg.buffer).getUint32(query.length + 6)).toBe(0);
});

it('builds a fresh OPT record only for EDNS clients, no private data or text', async () => {
  const opt = buildWireQuery('doubleclick.net', { dnssecOk: true });
  const plain = buildWireQuery('doubleclick.net');
  const active = { EXTENDED_ERRORS: 'true' };
  for (const request of [getWire, dnsPostRequest]) {
    const blocked = await raw(await send(request(opt), active));
    expect(blocked[11]).toBe(1);
    expect([...blocked.slice(-6)]).toEqual([0, 15, 0, 2, 0, 15]);
    expect((await raw(await send(request(plain), active))).length).toBe(plain.length);
    expect((await raw(await send(request(opt)))).length).toBe(opt.length);
  }
  expect(outbound).not.toHaveBeenCalled();
});

it('distinguishes a manual user policy with EDE 17', async () => {
  const kv = new MockKV();
  kv.store.set('bl:snapshot:v1', name);
  const msg = await raw(await send(getWire(edns), {
    EXTENDED_ERRORS: 'true', BLOCKLIST: kv as unknown as KVNamespace,
  }));
  expect([...msg.slice(-6)]).toEqual([0, 15, 0, 2, 0, 17]);
  expect(outbound).not.toHaveBeenCalled();
});

const matrix = [
  { type: 'A', code: 1, data: '192.0.2.1', bytes: [192, 0, 2, 1] },
  { type: 'AAAA', code: 28, data: '2001:db8::1', bytes: [32,1,13,184,...Array(11).fill(0),1] },
  { type: 'CNAME', code: 5, data: 'www.example.com.', bytes: [3,119,119,119,192,12] },
  { type: 'TXT', code: 16, data: '"abc"', bytes: [3,97,98,99] },
  { type: 'DNSKEY', code: 48, data: '257 3 13 AQID', bytes: [1,1,3,13,1,2,3] },
];
it.each(matrix)('keeps $type intact across JSON, GET and POST', async ({ type, code, data, bytes }) => {
  const jsonAnswer = {
    Status: 0, AD: true, Question: [{ name, type: code }],
    Answer: [{ name, type: code, data, TTL: 42 }],
  };
  outbound.mockResolvedValueOnce(json(jsonAnswer));
  expect(await (await send(dnsGetRequest({ name, type, do: '1' }))).json()).toEqual(jsonAnswer);
  const q = buildWireQuery(name, { qtype: code, dnssecOk: true });
  const msg = new Uint8Array([...buildWireAnswer(q, { answers: 0 }),
    192, 12, 0, code, 0, 1, 0, 0, 0, 42, 0, bytes.length, ...bytes]);
  msg[7] = 1;
  msg[3] |= 32;
  for (const req of [getWire(q), dnsPostRequest(q)]) {
    installMockCaches();
    outbound.mockResolvedValueOnce(wire(msg));
    expect(await raw(await send(req))).toEqual(msg);
  }
  expect(outbound).toHaveBeenCalledTimes(3);
});

it.each([0, 3, 2])('handles NODATA, NXDOMAIN and SERVFAIL separately (RCODE %i)', async rcode => {
  outbound.mockImplementation(async () => json({ ...negative, Status: rcode }));
  expect((await send()).status).toBe(rcode === 2 ? 502 : 200);
  expect(outbound).toHaveBeenCalledTimes(rcode === 2 ? 2 : 1);
  for (const request of [getWire, dnsPostRequest]) {
    resetResolverStats();
    outbound.mockClear().mockImplementation(makeWireUpstreamFetch({ answers: 0, rcode }));
    const result = await send(request(query));
    expect(result.status).toBe(rcode === 2 ? 502 : 200);
    expect(result.headers.get('Cache-Control')).toBe('no-store');
    expect(outbound).toHaveBeenCalledTimes(rcode === 2 ? 3 : 1);
  }
});

it('checks POST metadata and enforces DNS wire size before upstream resolution', async () => {
  const req = dnsPostRequest(query);
  req.headers.set('Content-Type', 'application/json');
  expect((await send(req)).status).toBe(415);
  expect((await send(dnsPostRequest(new Uint8Array(65536)))).status).toBe(413);
  expect(outbound).not.toHaveBeenCalled();
});
