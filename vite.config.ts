import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Two builds from one config:
 *
 *  - the default is the deployable one — hashed assets, sourcemaps (unless
 *    `NO_SOURCEMAPS` is set, as it is for the builds CI publishes), and the
 *    dictionary in its own chunk so a code change does not invalidate a
 *    megabyte of cached words;
 *  - `--mode single` produces one bundle with nothing split out, which
 *    scripts/inline.mjs folds into a single self-contained HTML file.
 */
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  // Deployed builds leave the sourcemaps behind: the repo is private and the
  // preview URLs are not, so shipping them would publish the source.
  const sourcemap = !single && !process.env.NO_SOURCEMAPS;
  return {
    plugins: [react()],
    // Relative asset URLs, so a build can be served from any path.
    base: './',
    build: {
      target: 'es2022',
      outDir: single ? 'dist-single' : 'dist',
      cssMinify: true,
      sourcemap,
      // The dictionary and the definitions are large by design, and both are
      // in chunks of their own; warning about them every build is noise.
      chunkSizeWarningLimit: 3500,
      rolldownOptions: {
        output: single
          ? { codeSplitting: false }
          : {
              codeSplitting: {
                groups: [
                  {
                    name: (id: string) => {
                      // Definitions are loaded only when one is asked for, so
                      // they must not be swept in with the dictionary.
                      if (id.includes('src/data/definitions')) return 'definitions';
                      if (id.includes('src/data/')) return 'words';
                      return null;
                    },
                  },
                ],
              },
            },
      },
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
      /**
       * Coverage is a ratchet, not a target (WF-5). The thresholds below are
       * today's measured numbers rounded down to whole percent, so `npm test`
       * — and therefore CI, which runs it — fails the moment coverage drops.
       * They are raised as coverage improves and never lowered to turn a red
       * build green; see _Coverage_ in docs/design/workflow.md.
       */
      coverage: {
        provider: 'v8',
        // `text` for whoever is running it, `json-summary` and `lcov` for
        // anything that wants to read the run back afterwards.
        reporter: ['text', 'json-summary', 'lcov'],
        include: ['src/**/*.{ts,tsx}', 'scripts/**/*.mjs'],
        exclude: [
          '**/*.test.ts',
          '**/*.d.ts',
          // Types, generated word lists and fixtures: nothing to execute, and
          // a megabyte of string literal would drown everything else.
          'src/model/types.ts',
          'src/model/testFixtures.ts',
          'src/data/**',
          // The one line that mounts the app.
          'src/main.tsx',
          // The view takes props and renders, and the Playwright suite is what
          // exercises it. Vitest cannot see a browser run, so measuring it here
          // would report 0% for code that is covered — untested is not what it
          // would mean.
          'src/view/**',
          // The same again for the hooks and modules whose bodies only run
          // against a real DOM, socket or clipboard. Named one by one on
          // purpose: a new hook is measured until somebody decides otherwise.
          'src/controller/clipboard.ts',
          'src/controller/matchSocket.ts',
          'src/controller/storage.ts',
          'src/controller/useCountdown.ts',
          'src/controller/useDefinition.ts',
          // A document keydown listener and a counter of taps on the
          // wordmark: both ways into the developer menu only fire against a
          // real DOM, and the e2e suite presses them both (ARCH-3).
          'src/controller/useDevMenu.ts',
          'src/controller/useEntry.ts',
          'src/controller/useFlash.ts',
          'src/controller/useGame.ts',
          'src/controller/useHash.ts',
          'src/controller/useMatch.ts',
          // Reads the page's visibility and listens for the first gesture of a
          // match; `notices.ts` and `model/notice.ts` hold what it decides with.
          'src/controller/useMatchNotices.ts',
          'src/controller/useMenu.ts',
          'src/controller/useOpponentTrace.ts',
          'src/controller/useRoom.ts',
          'src/controller/useToast.ts',
        ],
        thresholds: {
          // Measured 2026-12-13: 91.07 / 91.42 / 89.11 / 91.6.
          statements: 91,
          branches: 91,
          functions: 89,
          lines: 91,
          // The model is the game and it is plain TypeScript, so it carries a
          // floor of its own well above the global one. Measured the same day:
          // 98.11 / 95.91 / 100 / 99.32 — every function in the model is
          // covered, so that one is pinned at 100 rather than rounded down.
          'src/model/**': {
            statements: 98,
            branches: 95,
            functions: 100,
            lines: 99,
          },
        },
      },
    },
  };
});
