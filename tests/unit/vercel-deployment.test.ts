// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';

test('the Vercel API build publishes no static frontend files', () => {
  const config: { framework: string | null; buildCommand: string; outputDirectory: string } =
    JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  expect(config.framework).toBeNull();

  const project = mkdtempSync(join(tmpdir(), 'paper-shooter-vercel-'));
  try {
    const result = spawnSync(config.buildCommand, { cwd: project, encoding: 'utf8', shell: true });
    expect([result.status, result.stdout, result.stderr]).toEqual([0, '', '']);
    expect(readdirSync(join(project, config.outputDirectory))).toEqual([]);
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});
