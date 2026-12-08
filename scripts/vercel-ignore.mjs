import { execFileSync } from 'node:child_process';

const apiOnly = process.env.PAPER_SHOOTER_VERCEL_API_ONLY === '1';
if (!apiOnly) {
  console.log('Frontend/API profile: build normally.');
  process.exit(1);
}

const previous = process.env.VERCEL_GIT_PREVIOUS_SHA;
const current = process.env.VERCEL_GIT_COMMIT_SHA || 'HEAD';
if (!previous) {
  console.log('API-only profile: no previous deployed revision is available; build.');
  process.exit(1);
}

let changed;
try {
  execFileSync('git', ['cat-file', '-e', `${previous}^{commit}`], { stdio: 'ignore' });
  execFileSync('git', ['cat-file', '-e', `${current}^{commit}`], { stdio: 'ignore' });
  changed = execFileSync('git', ['diff', '--name-only', previous, current], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean);
} catch {
  console.log('API-only profile: Git history is incomplete or comparison failed; build.');
  process.exit(1);
}

const buildPrefixes = [
  'api/',
  'server/',
  'src/shared/',
  'deploy/api-only/',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'package-lock.json',
  'yarn.lock',
  '.nvmrc',
  'vercel.json',
  'vite.server.config.ts',
];

const relevant = changed.filter((path) =>
  buildPrefixes.some((prefix) =>
    prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix,
  ),
);

if (relevant.length > 0) {
  console.log(`API-only profile: API build inputs changed (${relevant.join(', ')}); build.`);
  process.exit(1);
}

console.log('API-only profile: frontend/docs-only change set; skip build.');
