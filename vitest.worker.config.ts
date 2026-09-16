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
  },
});
