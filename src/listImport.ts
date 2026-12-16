/** Shared by the offline CLI and Worker. No filesystem, account or network access. */
export type SourceKind = 'hosts' | 'adguard';
export interface SourceInfo {
  name: SourceKind;
  version: string; // SHA-256 of the source file
  license: string;
  updatedAt: string;
  count: number;
  skipped: number;
}
export interface ListInput extends SourceInfo {
  domains: string[];
  ignoredExamples: string[];
}

export class RuleError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function normalizeRule(value: unknown, serviceLabels = false): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim().toLowerCase().replace(/\.$/, '');
  if (name.length > 253 || !name.includes('.') || /^[0-9.]+$/.test(name)) return null;
  // Personal DNS names can include service labels such as _sip._tcp.
  // Imported hosts and AdGuard feeds retain the stricter hostname grammar.
  const pattern = serviceLabels
    ? /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/
    : /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  return name.split('.').every((label) => pattern.test(label)) ? name : null;
}

export function personalDomains(values: unknown, max = 10000, min = 1) {
  return domains(values, max, min, true);
}

export function domains(values: unknown, max = 10000, min = 1, serviceLabels = false): string[] {
  if (!Array.isArray(values) || values.length < min) throw new RuleError('Expected a domain list');
  if (values.length > max) throw new RuleError('Too many domains, maximum ' + max, 413);
  return [
    ...new Set(
      values.map((value) => {
        const d = normalizeRule(value, serviceLabels);
        if (!d) throw new RuleError('Invalid domain, use an ASCII or Punycode hostname');
        return d;
      }),
    ),
  ];
}

export async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function parseList(
  name: SourceKind,
  text: string,
  license: string,
  updatedAt: string,
): Promise<ListInput> {
  const unique = new Set<string>();
  let skipped = 0;
  const ignoredExamples: string[] = [];
  for (const row of text.split('\n')) {
    const line = row.trim();
    if (!line || /^[#!\[]/.test(line)) continue;
    // Do not convert exceptions, paths, wildcards or modifier-specific rules to blanket blocks.
    const match =
      name === 'hosts'
        ? /^(?:0\.0\.0\.0|127\.0\.0\.1|::1?)\s+([^\s#]+)\s*(?:#.*)?$/.exec(line)
        : /^\|\|([a-z0-9.-]+)\^$/i.exec(line);
    const domain = normalizeRule(match?.[1]);
    if (domain && !unique.has(domain)) unique.add(domain);
    else {
      skipped++;
      if (ignoredExamples.length < 10) ignoredExamples.push(line.slice(0, 180));
    }
  }
  if (!unique.size) throw new RuleError(name + ' is empty or unsupported');
  return {
    name,
    version: await sha256(text),
    license,
    updatedAt,
    count: unique.size,
    skipped,
    ignoredExamples,
    domains: [...unique].sort(),
  };
}

export function prepareImport(inputs: unknown, current: readonly string[], applying: boolean) {
  if (!Array.isArray(inputs) || inputs.length !== 2) throw new RuleError('Both sources are required');
  const merged = new Set<string>();
  const sources: SourceInfo[] = [];
  for (const name of ['hosts', 'adguard'] as const) {
    const entry = inputs.find((row) => row?.name === name);
    if (
      !entry ||
      typeof entry.version !== 'string' ||
      !/^[a-f0-9]{64}$/.test(entry.version) ||
      !Number.isSafeInteger(entry.skipped) ||
      entry.skipped < 0 ||
      typeof entry.updatedAt !== 'string' ||
      entry.updatedAt.length > 40 ||
      !Number.isFinite(Date.parse(entry.updatedAt)) ||
      typeof entry.license !== 'string' ||
      entry.license.length > 256 ||
      (applying && !entry.license.trim())
    )
      throw new RuleError('Missing or invalid source metadata or license for ' + name);
    const validated = domains(entry.domains, 500_000);
    if (validated.length !== entry.count) throw new RuleError('Source count mismatch');
    for (const d of validated) merged.add(d);
    sources.push({
      name,
      version: entry.version,
      license: entry.license.trim(),
      updatedAt: entry.updatedAt,
      count: validated.length,
      skipped: entry.skipped,
    });
  }
  const imported = [...merged].sort();
  const prior = new Set(current);
  const added = imported.filter((d) => !prior.has(d));
  const removed = current.filter((d) => !merged.has(d));
  return {
    imported,
    sources,
    diff: {
      added: added.length,
      removed: removed.length,
      total: imported.length,
      addedExamples: added.slice(0, 100),
      removedExamples: removed.slice(0, 100),
      skipped: sources.reduce((sum, item) => sum + item.skipped, 0),
      needsConfirmation: imported.length < prior.size * 0.75,
    },
  };
}
