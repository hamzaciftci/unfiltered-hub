/** DNS messages shared by GET, POST, local policy and Cache API. */
export const DNS_HEADER_SIZE = 12;
export const MAX_DNS_BYTES = 65535;
const OPT = 41;
const ECS = 8;

export interface WireQuestion {
  qname: string;
  qtype: number;
  qclass: number;
  endOffset: number;
}

export function validName(name: string): boolean {
  if (name === '.') return true;
  const bare = name.replace(/\.$/, '');
  return bare.length <= 253 && bare.split('.').every(label => /^[a-z0-9_*-]{1,63}$/i.test(label));
}

export function parseQuestion(buffer: ArrayBuffer): WireQuestion | null {
  const view = new DataView(buffer);
  if (view.byteLength < 17 || view.byteLength > MAX_DNS_BYTES || view.getUint16(4) !== 1) return null;
  let offset = DNS_HEADER_SIZE;
  const labels: string[] = [];
  while (offset < view.byteLength) {
    const len = view.getUint8(offset++);
    if (len === 0) break;
    if (len > 63 || offset + len > view.byteLength) return null;
    const label = String.fromCharCode(...new Uint8Array(buffer, offset, len));
    if (!/^[a-z0-9_*-]+$/i.test(label)) return null;
    labels.push(label);
    offset += len;
  }
  if (offset + 4 > view.byteLength || offset - DNS_HEADER_SIZE > 255) return null;
  const qtype = view.getUint16(offset);
  const qclass = view.getUint16(offset + 2);
  if (!qtype || !qclass || qtype === OPT) return null;
  return { qname: labels.join('.').toLowerCase(), qtype, qclass, endOffset: offset + 4 };
}

export function parseDomainFromWire(buffer: ArrayBuffer): string | null {
  return parseQuestion(buffer)?.qname || null;
}

export function parseQueryMeta(buffer: ArrayBuffer) {
  const q = parseQuestion(buffer);
  return q && { qtype: q.qtype, qclass: q.qclass, querySize: buffer.byteLength };
}

export interface WireQuery extends WireQuestion {
  buffer: ArrayBuffer;
  edns: boolean;
  dnssecOk: boolean;
  cdFlag: boolean;
  flags: number;
  privateOptions: boolean;
}

// Validate the complete TLV sequence before copying anything. An ECS option
// includes family, source/scope prefix widths and the truncated address.
function readOptions(v: DataView, start: number, end: number, query: boolean) {
  let ecs: { start: number; end: number } | undefined;
  for (let p = start; p < end;) {
    if (p + 4 > end) return null;
    const code = v.getUint16(p);
    const size = v.getUint16(p + 2);
    const next = p + 4 + size;
    if (next > end) return null;
    if (code === ECS) {
      if (size < 4 || ecs) return null;
      const family = v.getUint16(p + 4);
      const width = family === 1 ? 32 : family === 2 ? 128 : -1;
      const prefix = v.getUint8(p + 6);
      const scope = v.getUint8(p + 7);
      if (prefix > width || scope > width || (query && scope !== 0)
          || size !== 4 + Math.ceil(prefix / 8)) return null;
      if (prefix % 8 && (v.getUint8(next - 1) & (255 >> (prefix % 8)))) return null;
      ecs = { start: p, end: next };
    }
    p = next;
  }
  return { ecs };
}

export function parseWireQuery(input: ArrayBuffer, privacy = true): WireQuery | null {
  const q = parseQuestion(input);
  if (!q) return null;
  const v = new DataView(input);
  const flags = v.getUint16(2);
  // Standard query, only RD, AD and CD flags. Permit one optional EDNS0 OPT.
  if ((flags & ~0x0130) || v.getUint32(6) !== 0 || v.getUint16(10) > 1) return null;
  const edns = v.getUint16(10) === 1;
  const p = q.endOffset;
  let buffer = input;
  let dnssecOk = false;
  let privateOptions = false;
  if (!edns) {
    if (p !== input.byteLength) return null;
  } else {
    if (p + 11 > input.byteLength || v.getUint8(p) !== 0 || v.getUint16(p + 1) !== OPT
        || v.getUint16(p + 5) !== 0 || p + 11 + v.getUint16(p + 9) !== input.byteLength) return null;
    const options = readOptions(v, p + 11, input.byteLength, true);
    if (!options) return null;
    dnssecOk = !!(v.getUint16(p + 7) & 0x8000);
    privateOptions = input.byteLength > p + 11 || !!(v.getUint16(p + 7) & 0x7fff);
    if (privacy && options.ecs) {
      const { start, end } = options.ecs;
      buffer = new ArrayBuffer(input.byteLength - (end - start));
      const dest = new Uint8Array(buffer);
      dest.set(new Uint8Array(input, 0, start));
      dest.set(new Uint8Array(input, end), start);
      new DataView(buffer).setUint16(p + 9, buffer.byteLength - p - 11);
    }
  }
  return { ...q, edns, dnssecOk, cdFlag: !!(flags & 16), flags, buffer, privateOptions };
}

/** Local answers copy only the single question. Never echo client options. */
export function buildLocalWireResponse(query: ArrayBuffer, rcode: 3 | 5, ede?: 15 | 17): Response {
  const parsed = parseWireQuery(query);
  if (!parsed) return new Response('Invalid DNS query', { status: 400 });
  const { endOffset, edns, dnssecOk, flags } = parsed;
  const reply = new Uint8Array(endOffset + (edns ? 11 + (ede ? 6 : 0) : 0));
  reply.set(new Uint8Array(query, 0, endOffset));
  const v = new DataView(reply.buffer);
  v.setUint16(2, 0x8080 | (flags & 0x0110) | rcode);
  if (edns) {
    const p = endOffset;
    v.setUint16(p + 1, OPT);
    v.setUint16(p + 3, 1232);
    if (dnssecOk) v.setUint16(p + 7, 0x8000);
    if (ede) {
      v.setUint16(p + 9, 6);
      v.setUint16(p + 11, 15); // RFC 8914 OPTION-CODE
      v.setUint16(p + 13, 2);
      v.setUint16(p + 15, ede);
    }
  }
  return new Response(reply.buffer, { headers: {
    'Content-Type': 'application/dns-message', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store',
  } });
}

// Skip a DNS name and validate compressed references. Pointers can only
// target earlier labels. Limit traversal even on pathological packets.
function nameEnd(v: DataView, start: number, labels?: string[]): number {
  let p = start;
  let afterPointer = 0;
  let limit = start;
  let expanded = 1;
  for (let i = 0; i < 160 && p < v.byteLength; i++) {
    const n = v.getUint8(p++);
    if (!n) return afterPointer || p;
    if ((n & 192) === 192 && p < v.byteLength) {
      const target = ((n & 63) << 8) | v.getUint8(p++);
      if (target < 12 || target >= limit) return -1;
      afterPointer ||= p;
      limit = p = target;
    } else {
      if (n > 63 || p + n > v.byteLength || (expanded += n + 1) > 255) return -1;
      if (labels) {
        const label = String.fromCharCode(...new Uint8Array(v.buffer, p, n));
        if (!/^[a-z0-9_*-]+$/i.test(label)) return -1;
        labels.push(label.toLowerCase());
      }
      p += n;
    }
  }
  return -1;
}

/** Check the complete chain after parsing. RRsets need not be in alias order. */
export function linkedAnswers(question: string, owners: Set<string>, aliases: Map<string, string>): boolean {
  let name: string | undefined = question;
  const visited = new Set<string>();
  while (name !== undefined) {
    if (visited.has(name)) return false;
    visited.add(name);
    owners.delete(name);
    name = aliases.get(name);
  }
  return owners.size === 0;
}

export interface AnswerLifetime {
  negative: boolean;
  minTtl: number;
  soa?: number;
  shareable: boolean;
}

export interface WireAnswer extends AnswerLifetime {
  ttlOffsets: number[];
  rcode: number;
}

/** Reject malformed frames and mismatched answers before reporting success. */
export function inspectWireAnswer(buffer: ArrayBuffer, query: WireQuery, cached = false): WireAnswer | null {
  const q = parseQuestion(buffer);
  if (!q || q.qname !== query.qname || q.qclass !== query.qclass || q.qtype !== query.qtype) return null;
  const v = new DataView(buffer);
  if (!cached && v.getUint16(0) !== new DataView(query.buffer).getUint16(0)) return null;
  if ((v.getUint16(2) & 0xfa40) !== 0x8000) return null; // QR, opcode, TC, reserved
  const rcode = v.getUint8(3) & 15;
  if (rcode !== 0 && rcode !== 3) return null;

  const an = v.getUint16(6);
  const ns = v.getUint16(8);
  const count = an + ns + v.getUint16(10);
  let p = q.endOffset;
  let sawOpt = false;
  let hasRequestedType = false;
  let minTtl = Infinity;
  let soa: number | undefined;
  const ttlOffsets: number[] = [];
  const owners = new Set<string>();
  const aliases = new Map<string, string>();
  for (let i = 0; i < count; i++) {
    const owner = p;
    const labels = i < an ? [] as string[] : undefined;
    p = nameEnd(v, p, labels);
    if (p < 0 || p + 10 > buffer.byteLength) return null;
    const type = v.getUint16(p);
    const size = v.getUint16(p + 8);
    const start = p + 10;
    const end = start + size;
    if (!type || end > buffer.byteLength) return null;
    if (type === OPT) {
      if (!query.edns || sawOpt || i < an + ns || v.getUint8(owner) !== 0
          || v.getUint16(p + 4) !== 0 || !readOptions(v, start, end, false)) return null;
      sawOpt = true;
    } else {
      if (v.getUint16(p + 2) !== query.qclass) return null;
      if (labels) {
        const name = labels.join('.');
        owners.add(name);
        if (type === 5) {
          const target: string[] = [];
          if (nameEnd(v, start, target) !== end) return null;
          const value = target.join('.');
          if (aliases.has(name) && aliases.get(name) !== value) return null;
          aliases.set(name, value);
        }
        if (type === query.qtype) hasRequestedType = true;
        else if (![5, 39, 46].includes(type)) return null;
      }
      const ttl = v.getUint32(p + 4);
      ttlOffsets.push(p + 4);
      minTtl = Math.min(minTtl, ttl > 0x7fffffff ? 0 : ttl);
      if ((type === 1 && size !== 4) || (type === 28 && size !== 16)) return null;
      if ((type === 2 || type === 5 || type === 12) && nameEnd(v, start) !== end) return null;
      if (type === 16) {
        if (!size) return null;
        for (let j = start; j < end;) {
          j += 1 + v.getUint8(j);
          if (j > end) return null;
        }
      }
      if (type === 6) {
        const mnameEnd = nameEnd(v, start);
        if (mnameEnd < 0 || mnameEnd >= end || nameEnd(v, mnameEnd) !== end - 20) return null;
        if (i >= an && i < an + ns) soa = Math.min(ttl, v.getUint32(end - 4));
      }
    }
    p = end;
  }
  if (p !== buffer.byteLength || !linkedAnswers(query.qname, owners, aliases)) return null;
  return {
    rcode, ttlOffsets, minTtl, soa, negative: rcode === 3 || !hasRequestedType,
    shareable: !sawOpt && !query.privateOptions,
  };
}

export function ageWire(buffer: ArrayBuffer, info: WireAnswer, query: WireQuery, age: number): ArrayBuffer {
  const out = buffer.slice(0);
  const v = new DataView(out);
  v.setUint16(0, new DataView(query.buffer).getUint16(0));
  for (const offset of info.ttlOffsets) {
    const raw = v.getUint32(offset);
    const ttl = raw > 0x7fffffff ? 0 : raw;
    const limit = info.negative ? info.soa ?? ttl : ttl;
    v.setUint32(offset, Math.max(0, Math.min(ttl, limit) - age));
  }
  return out;
}

export function encodeDnsParam(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let raw = '';
  for (let p = 0; p < bytes.length; p += 8192) raw += String.fromCharCode(...bytes.subarray(p, p + 8192));
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeDnsParam(value: string): ArrayBuffer | null {
  if (value.length > 87380 || !/^[a-zA-Z0-9_-]+$/.test(value)) return null;
  try {
    const raw = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
    const out = new ArrayBuffer(raw.length);
    const bytes = new Uint8Array(out);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return encodeDnsParam(out) === value ? out : null;
  } catch {
    return null;
  }
}
