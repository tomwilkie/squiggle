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
      rollupOptions: {
        output: single
          ? { inlineDynamicImports: true }
          : {
              manualChunks: (id: string) => {
                // Definitions are loaded only when one is asked for, so they
                // must not be swept in with the dictionary.
                if (id.includes('src/data/definitions')) return 'definitions';
                if (id.includes('src/data/')) return 'words';
                return undefined;
              },
            },
      },
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    },
  };
});
