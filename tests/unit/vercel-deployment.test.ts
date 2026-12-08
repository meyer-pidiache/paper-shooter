// @vitest-environment node
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const config: {
  framework: string;
  installCommand: string;
  buildCommand: string;
  outputDirectory: string;
} = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));

function withBuild(apiOnly: boolean, verify: (project: string) => void) {
  const project = mkdtempSync(join(tmpdir(), 'paper-shooter-vercel-'));
  try {
    // Stand in for the client build so this tests command selection without installing or deploying.
    writeFileSync(
      join(project, 'corepack'),
      `#!/bin/sh
[ "$#" -eq 2 ] && [ "$1" = pnpm ] && [ "$2" = build:client ] || exit 2
mkdir -p dist && printf '%s\\n' 'client build' > dist/index.html
`,
      { mode: 0o755 },
    );
    mkdirSync(join(project, 'deploy', 'api-only'), { recursive: true });
    copyFileSync(
      new URL('../../deploy/api-only/index.html', import.meta.url),
      join(project, 'deploy', 'api-only', 'index.html'),
    );
    const result = spawnSync(config.buildCommand, {
      cwd: project,
      encoding: 'utf8',
      shell: true,
      env: {
        PATH: `${project}:${process.env.PATH ?? '/usr/bin:/bin'}`,
        ...(apiOnly ? { PAPER_SHOOTER_VERCEL_API_ONLY: '1' } : {}),
      },
    });
    expect([result.status, result.stdout, result.stderr]).toEqual([0, '', '']);
    expect(readdirSync(project).sort()).toEqual(['corepack', 'deploy', 'dist']);
    verify(project);
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
}

test('the default Vercel build retains the Vite frontend and frozen Corepack install', () => {
  withBuild(false, (project) => {
    expect(config.framework).toBe('vite');
    expect(config.installCommand).toBe('corepack pnpm install --frozen-lockfile');
    expect(config.outputDirectory).toBe('dist');
    expect(readFileSync(join(project, config.outputDirectory, 'index.html'), 'utf8')).toBe(
      'client build\n',
    );
  });
});

test('the API-only Vercel build publishes a nonempty placeholder artifact', () => {
  withBuild(true, (project) => {
    expect(readdirSync(join(project, config.outputDirectory))).toEqual(['index.html']);
    const page = readFileSync(join(project, config.outputDirectory, 'index.html'), 'utf8');
    expect(page).toContain('Paper Shooter API');
    expect(page).toContain('/api/ice-servers');
    expect(page).toContain('/api/turn-credentials');
  });
});
