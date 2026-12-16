/**
 * Offline by default. No Cloudflare API token or direct KV writes.
 * node --experimental-strip-types scripts/import-blocklist.ts --hosts hosts.txt --adguard filter.txt
 * Add --url https://<worker> (ADMIN_KEY in environment) to preview the actual diff.
 * To publish, also supply --apply --revision N, both license names and, only
 * after reviewing large removals, --confirm-shrink. No automatic truncation.
 */
import { readFile, stat } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { parseList, prepareImport, type SourceKind } from '../src/listImport.ts';

async function main() {
  const { values: args } = parseArgs({
    options: {
      hosts: { type: 'string' },
      adguard: { type: 'string' },
      url: { type: 'string' },
      revision: { type: 'string' },
      'hosts-license': { type: 'string' },
      'adguard-license': { type: 'string' },
      'max-per-source': { type: 'string' },
      apply: { type: 'boolean' },
      'confirm-shrink': { type: 'boolean' },
    },
  });
  if (!args.hosts || !args.adguard) throw new Error('Supply both --hosts and --adguard files');
  const limit = Number(args['max-per-source'] ?? 500000);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500000)
    throw new Error('Invalid --max-per-source (1–500000)');
  const revision = args.revision;
  if (args.apply && (!args.url || !revision || !/^\d+$/.test(revision)))
    throw new Error('Publishing requires --url and reviewed --revision N');
  async function source(name: SourceKind) {
    const file = args[name]!;
    const info = await stat(file);
    if (!info.isFile() || info.size > 64 * 1024 * 1024)
      throw new Error('Expected a regular file up to 64 MiB');
    const list = await parseList(
      name,
      await readFile(file, 'utf8'),
      args[name === 'hosts' ? 'hosts-license' : 'adguard-license'] ?? '',
      info.mtime.toISOString(),
    );
    if (list.count > limit) {
      if (!args['max-per-source'])
        throw new Error('Source too large. Review and supply --max-per-source.');
      list.ignoredExamples.push(...list.domains.slice(limit, limit + 5));
      list.skipped += list.count - limit;
      list.domains = list.domains.slice(0, limit);
      list.count = limit;
    }
    return list;
  }
  const sources = [await source('hosts'), await source('adguard')];
  const { imported, diff, sources: metadata } = prepareImport(sources, [], !!args.apply);
  const bytes = Buffer.byteLength(imported.join('\n'));
  const ignoredExamples = sources.map((s) => ({ name: s.name, ignoredExamples: s.ignoredExamples }));
  console.log(
    JSON.stringify(
      { mode: 'offline', bytes, sources: metadata, ignoredExamples, countsAgainstEmptyList: diff },
      null,
      2,
    ),
  );
  if (bytes > 1_900_000)
    throw new Error('Feed exceeds the storage budget. Review and specify --max-per-source.');
  if (!args.url) return;
  const url = new URL(args.url);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error('Use only the HTTPS origin of your Worker');
  const key = process.env.ADMIN_KEY;
  if (!key) throw new Error('Missing ADMIN_KEY environment variable');
  const res = await fetch(new URL('/admin/rules/import', url), {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
    headers: { 'X-API-Key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sources,
      apply: !!args.apply,
      revision: revision === undefined ? undefined : Number(revision),
      confirmShrink: !!args['confirm-shrink'],
    }),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) throw new Error('Admin API ' + res.status + ': ' + (data.error ?? 'Request failed'));
  console.log(JSON.stringify({ mode: args.apply ? 'queued' : 'preview', ...data }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Unable to import');
  process.exitCode = 1;
});
