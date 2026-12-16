import { it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

it('runs the real offline importer with two files, a missing file and an unusable source', () => {
  const prefix = 'test/import-fixture-' + randomUUID();
  const hosts = prefix + '-hosts.ts',
    adguard = prefix + '-adguard.ts';
  const files: string[] = [];
  function cli(...extra: string[]) {
    return spawnSync(
      process.execPath,
      [
        '--experimental-strip-types',
        'scripts/import-blocklist.ts',
        '--hosts',
        hosts,
        '--adguard',
        adguard,
        ...extra,
      ],
      {
        encoding: 'utf8',
        env: { SystemRoot: process.env.SystemRoot, NODE_NO_WARNINGS: '1' },
      },
    );
  }
  try {
    writeFileSync(hosts, '0.0.0.0 first.example\n127.0.0.1 shared.example\n', { flag: 'wx' });
    files.push(hosts);
    expect(cli().status).toBe(1);
    writeFileSync(adguard, '||second.example^\n||shared.example^\n@@||allowed.example^\n', {
      flag: 'wx',
    });
    files.push(adguard);
    const result = cli();
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      mode: 'offline',
      countsAgainstEmptyList: {
        added: 3,
        skipped: 1,
        addedExamples: ['first.example', 'second.example', 'shared.example'],
      },
    });
    expect(cli('--apply').status).toBe(1);
    expect(cli('--url', 'http://invalid.example').status).toBe(1);
    writeFileSync(adguard, '<html>503</html>');
    const failed = cli();
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain('empty or unsupported');
  } finally {
    for (const file of files) unlinkSync(file);
  }
}, 15000);
