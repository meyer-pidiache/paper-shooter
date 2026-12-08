import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const gitExecutable = '/usr/bin/git';

const buildInputs = [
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

function affectsApiBuild(path) {
  return buildInputs.some((input) =>
    input.endsWith('/') ? path.startsWith(input) : path === input,
  );
}

export function getVercelIgnoreDecision({
  apiOnly,
  previous,
  current,
  runGit = (file, args) => execFileSync(file, args, { encoding: 'utf8' }),
}) {
  if (!apiOnly) return { skip: false, reason: 'frontend-api-profile' };
  if (!previous || !current) return { skip: false, reason: 'missing-revision' };

  let changed;
  try {
    runGit(gitExecutable, ['cat-file', '-e', `${previous}^{commit}`]);
    runGit(gitExecutable, ['cat-file', '-e', `${current}^{commit}`]);
    changed = runGit(gitExecutable, ['diff', '--name-only', previous, current])
      .split('\n')
      .filter(Boolean);
  } catch {
    return { skip: false, reason: 'git-history-unavailable' };
  }

  const relevant = changed.filter(affectsApiBuild);
  if (relevant.length > 0) return { skip: false, reason: 'api-inputs-changed', changed: relevant };

  return { skip: true, reason: 'api-inputs-unchanged' };
}

export function runVercelIgnore({ env = process.env, log = console.log, runGit } = {}) {
  const decision = getVercelIgnoreDecision({
    apiOnly: env.PAPER_SHOOTER_VERCEL_API_ONLY === '1',
    previous: env.VERCEL_GIT_PREVIOUS_SHA,
    current: env.VERCEL_GIT_COMMIT_SHA,
    ...(runGit ? { runGit } : {}),
  });
  const messages = {
    'frontend-api-profile': 'Frontend/API profile: build normally.',
    'missing-revision': 'API-only profile: deployment revisions are unavailable; build.',
    'git-history-unavailable': 'API-only profile: Git history is incomplete; build.',
    'api-inputs-changed': `API-only profile: API build inputs changed (${decision.changed?.join(', ') ?? ''}); build.`,
    'api-inputs-unchanged': 'API-only profile: frontend/docs-only change set; skip build.',
  };
  log(messages[decision.reason]);
  return decision.skip ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]))
  process.exitCode = runVercelIgnore();
