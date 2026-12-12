import { availableParallelism } from 'node:os';
import { defineConfig } from 'vitest/config';

// Local Git hooks opt into a CPU-aware policy. CI and direct Vitest runs keep the upstream default,
// and an explicit VITEST_MAX_WORKERS override always wins.
function localHookWorkers(): number | undefined {
  if (process.env.PAPER_SHOOTER_LOCAL_HOOK !== '1') return undefined;
  if (process.env.VITEST_MAX_WORKERS) return undefined;
  const cpus = availableParallelism();
  if (cpus === 1) return 1;
  if (cpus === 2) return 2;
  return undefined;
}

const hookWorkers = localHookWorkers();

export default defineConfig({
  test: {
    setupFiles: ['./tests/support/setup.ts'],
    include: ['tests/unit/**/*.test.{js,ts}', 'tests/integration/**/*.test.{js,ts}'],
    ...(hookWorkers === undefined ? {} : { maxWorkers: hookWorkers }),
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,ts}', 'server/**/*.ts', 'api/**/*.ts', 'scripts/**/*.mjs'],
      exclude: ['**/*.d.ts'],
      reporter: ['text', 'json-summary', 'lcov', 'html'],
      thresholds: { statements: 80, lines: 80, functions: 80, branches: 70 },
    },
  },
});
