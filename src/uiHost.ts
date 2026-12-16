/** One target for all download formats. Accept only a DNS hostname or its exact DoH URL. */
export function normalizeHost(input: string | null): string | null {
  const host = input?.trim().toLowerCase().replace(/^https:\/\//, '').replace(/(?:\/dns-query)?\/?$/, '');
  if (!host || host.length > 253 || !/^[a-z0-9.-]+$/.test(host)) return null;
  const labels = host.split('.');
  if (labels.length < 2 || !/^[a-z]/.test(labels.at(-1)!)) return null;
  if (labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
  try {
    return new URL(`https://${host}`).hostname === host ? host : null;
  } catch {
    return null;
  }
}

export function requireHost(input: string): string {
  const host = normalizeHost(input);
  if (!host) throw new TypeError('Invalid DNS hostname');
  return host;
}

export function dohUrl(input: string): string {
  return `https://${requireHost(input)}/dns-query`;
}

/** DNS Stamp, DoH without unverified DNSSEC, logging or filtering promises. */
export function generateDnsStamp(input: string): string {
  const host = new TextEncoder().encode(requireHost(input));
  const path = new TextEncoder().encode('/dns-query');
  const bytes = [2, ...Array(8).fill(0), 0, 0, host.length, ...host, path.length, ...path];
  return 'sdns://' + btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
