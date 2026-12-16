import { linkedAnswers, validName, type AnswerLifetime } from './dnsWire';

const TYPES: Record<string, number> = {
  A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, HINFO: 13, MX: 15, TXT: 16,
  RP: 17, AFSDB: 18, SIG: 24, KEY: 25, AAAA: 28, LOC: 29, SRV: 33, NAPTR: 35,
  KX: 36, CERT: 37, DNAME: 39, DS: 43, SSHFP: 44, IPSECKEY: 45, RRSIG: 46,
  NSEC: 47, DNSKEY: 48, DHCID: 49, NSEC3: 50, NSEC3PARAM: 51, TLSA: 52,
  SMIMEA: 53, CDS: 59, CDNSKEY: 60, OPENPGPKEY: 61, CSYNC: 62, ZONEMD: 63,
  SVCB: 64, HTTPS: 65, SPF: 99, ANY: 255, URI: 256, CAA: 257, DLV: 32769,
};

export function typeCode(type: string): number | undefined {
  if (/^[1-9]\d{0,4}$/.test(type)) {
    const n = Number(type);
    if (n < 65535 && n !== 41) return n;
  }
  return Object.hasOwn(TYPES, type) ? TYPES[type] : undefined;
}

export interface JsonQuery {
  name: string;
  type: string;
  dnssecOk: boolean;
  cdFlag: boolean;
}

function hostname(s: string) {
  return s === '.' ? '.' : s.toLowerCase().replace(/\.$/, '');
}

export function parseJsonQuery(p: URLSearchParams): JsonQuery | null {
  const name = p.get('name');
  const type = (p.get('type') ?? 'A').toUpperCase();
  if (!name || !validName(name) || !typeCode(type)) return null;
  for (const key of ['do', 'cd']) {
    if (!/^(0|1|false|true)?$/.test(p.get(key) ?? '')) return null;
  }
  const flag = (key: string) => p.get(key) === '1' || p.get(key) === 'true';
  return { name: hostname(name), type, dnssecOk: flag('do'), cdFlag: flag('cd') };
}

interface RecordData {
  name: string;
  type: number;
  TTL: number;
  data: string;
}

interface JsonAnswer {
  Status: number;
  Question: { name: string; type: number }[];
  Answer?: RecordData[];
  Authority?: RecordData[];
  Additional?: RecordData[];
  TC?: boolean;
  AD?: boolean;
  RD?: boolean;
  RA?: boolean;
  CD?: boolean;
}

function validRecord(r: RecordData): boolean {
  if (!r || typeof r.name !== 'string' || !validName(r.name)
      || !Number.isInteger(r.TTL) || r.TTL < 0 || r.TTL > 0x7fffffff
      || !Number.isInteger(r.type) || r.type < 1 || r.type === 41 || r.type >= 65535
      || typeof r.data !== 'string') return false;
  if (r.type === 1) {
    return r.data.split('.').length === 4
      && r.data.split('.').every(n => /^(0|[1-9]\d{0,2})$/.test(n) && +n <= 255);
  }
  if (r.type === 28) {
    if (!/^[a-f0-9:.]+$/i.test(r.data)) return false;
    try { new URL('http://[' + r.data + ']/'); } catch { return false; }
  }
  if (r.type === 5 && !validName(r.data)) return false;
  return true;
}

export interface JsonInfo extends AnswerLifetime { message: JsonAnswer }
const sections = ['Answer', 'Authority', 'Additional'] as const;

/** Rebuild the public payload from known DNS fields. Private metadata, e.g.
 * Google ClientSubnet or a provider's diagnostic string, is never reused. */
export function inspectJsonAnswer(body: string, query: JsonQuery): JsonInfo | null {
  let parsed: JsonAnswer;
  try { parsed = JSON.parse(body); } catch { return null; }
  if (!parsed || ![0, 3].includes(parsed.Status) || parsed.TC
      || !Array.isArray(parsed.Question) || parsed.Question.length !== 1) return null;
  const q = parsed.Question[0];
  if (!q || typeof q.name !== 'string' || hostname(q.name) !== hostname(query.name)
      || q.type !== typeCode(query.type)) return null;
  const message: JsonAnswer = { Status: parsed.Status, Question: [{ name: q.name, type: q.type }] };
  for (const key of ['TC', 'AD', 'RD', 'RA', 'CD'] as const) {
    if (parsed[key] === undefined) continue;
    if (typeof parsed[key] !== 'boolean') return null;
    message[key] = parsed[key];
  }
  let minTtl = Infinity;
  let soa: number | undefined;
  const owners = new Set<string>();
  const aliases = new Map<string, string>();
  for (const section of sections) {
    const records = parsed[section];
    if (records === undefined) continue;
    if (!Array.isArray(records)) return null;
    const clean: RecordData[] = [];
    for (const r of records) {
      if (!validRecord(r)) return null;
      if (section === 'Answer') {
        const name = hostname(r.name);
        owners.add(name);
        if (r.type === 5) {
          const next = hostname(r.data);
          if (aliases.has(name) && aliases.get(name) !== next) return null;
          aliases.set(name, next);
        }
        if (![q.type, 5, 39, 46].includes(r.type)) return null;
      }
      if (section === 'Authority' && r.type === 6) {
        const fields = r.data.trim().split(/\s+/);
        if (fields.length !== 7 || !fields.slice(2).every(n => /^\d+$/.test(n))) return null;
        soa = Math.min(r.TTL, Number(fields[6]));
      }
      minTtl = Math.min(minTtl, r.TTL);
      clean.push({ name: r.name, type: r.type, TTL: r.TTL, data: r.data });
    }
    message[section] = clean;
  }
  if (!linkedAnswers(hostname(q.name), owners, aliases)) return null;
  const negative = message.Status === 3 || !message.Answer?.some(r => r.type === q.type);
  return { message, minTtl, soa, negative, shareable: true };
}

export function ageJson(info: JsonInfo, age: number): string {
  const message = { ...info.message };
  for (const section of sections) {
    const records = message[section];
    if (records) message[section] = records.map(r => ({
      ...r, TTL: Math.max(0, Math.min(r.TTL, info.negative ? info.soa ?? r.TTL : r.TTL) - age),
    }));
  }
  return JSON.stringify(message);
}
