#!/usr/bin/env node
/**
 * The preview URLs wrangler recorded for the version it has just uploaded.
 *
 * `wrangler versions upload` prints them but has no machine-readable output,
 * and `cloudflare/wrangler-action` exposes only the versioned one. Both are
 * written to the file `WRANGLER_OUTPUT_FILE_PATH` names, as one JSON object
 * per line, so they are read from there rather than scraped from stdout.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * @param {string} ndjson
 * @returns {{ alias: string, version: string }}
 */
export function previewUrls(ndjson) {
  const uploads = ndjson
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line))
    .filter((entry) => entry.type === 'version-upload');

  const last = uploads.at(-1);
  if (!last) throw new Error('wrangler recorded no version-upload');
  if (!last.preview_url) throw new Error('wrangler recorded no preview URL');
  return {
    // The alias follows the branch; the versioned one is pinned to this commit.
    alias: last.preview_alias_url ?? last.preview_url,
    version: last.preview_url,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = process.env.WRANGLER_OUTPUT_FILE_PATH;
  if (!path) throw new Error('WRANGLER_OUTPUT_FILE_PATH is not set');
  const { alias, version } = previewUrls(readFileSync(path, 'utf8'));
  process.stdout.write(`alias-url=${alias}\nversion-url=${version}\n`);
}
