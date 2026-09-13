import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Two builds from one config:
 *
 *  - the default is the deployable one — hashed assets, sourcemaps, and the
 *    dictionary in its own chunk so a code change does not invalidate a
 *    megabyte of cached words;
 *  - `--mode single` produces one bundle with nothing split out, which
 *    scripts/inline.mjs folds into a single self-contained HTML file.
 */
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    plugins: [react()],
    // Relative asset URLs, so a build can be served from any path.
    base: './',
    build: {
      target: 'es2022',
      outDir: single ? 'dist-single' : 'dist',
      cssMinify: true,
      sourcemap: !single,
      // The dictionary alone is a megabyte; warning about it every build is noise.
      chunkSizeWarningLimit: 1500,
      rollupOptions: {
        output: single
          ? { inlineDynamicImports: true }
          : { manualChunks: (id: string) => (id.includes('src/data/') ? 'words' : undefined) },
      },
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  };
});
