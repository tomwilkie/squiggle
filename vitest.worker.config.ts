import { defineConfig } from 'vitest/config';

/**
 * The relay's own suite. Separate from `npm test` because it starts a real
 * Worker — `wrangler dev` wants the built site next to it, so this runs after
 * `npm run build` rather than before it.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['worker/**/*.test.ts'],
    // One dev server for the file, started once and shared.
    testTimeout: 30_000,
    hookTimeout: 120_000,
    fileParallelism: false,
    /* What the relay suite runs of the Worker, read out of workerd by
       `worker/relayCoverage.ts` (WF-5). Istanbul rather than V8, because
       workerd keeps the inspector's Profiler domain for its own CPU profiler
       and V8's coverage cannot be taken through it. The thresholds are the
       Worker's own, so it neither props up nor drags down the unit figure:
       measured 2026-12-13 and rounded down, and they only ever go up. Only
       `worker/index.ts` is measured; the rest of `worker/` is the suite, its
       coverage reader and the Worker's config. */
    coverage: {
      provider: 'istanbul',
      include: ['worker/index.ts'],
      reporter: ['text', 'json-summary', 'lcov'],
      reportsDirectory: 'coverage/worker',
      // Measured 95.8 / 91.74 / 90.47 / 99.34.
      thresholds: { statements: 95, branches: 91, functions: 90, lines: 99 },
    },
  },
});
