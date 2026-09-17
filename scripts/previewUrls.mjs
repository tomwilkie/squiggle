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

  // The alias follows the branch; the versioned one is pinned to this commit.
  // Either alone is still a link worth posting, so neither is required as
  // long as one of them turned up.
  const alias = last.preview_alias_url ?? last.preview_url;
  const version = last.preview_url ?? last.preview_alias_url;
  // Either alone is still a link worth posting, so neither is required as long
  // as one of them turned up. None at all is not an error: a Worker that
  // implements a Durable Object never gets one, and the upload itself
  // succeeded — see UNAVAILABLE.
  if (!alias || !version) return { alias: null, version: null };
  return { alias, version };
}

/**
 * Why there is no link, in the words the pull request comment uses.
 *
 * Cloudflare does not generate preview URLs for a Worker that implements a
 * Durable Object, and the relay (PLAY-16) is one. It is a platform limitation
 * rather than anything wrong here, so the deploy still succeeds and the
 * comment says this instead of carrying a link.
 */
export const UNAVAILABLE =
  'No preview for this branch: Cloudflare does not generate preview URLs for a Worker that ' +
  'implements a Durable Object, and the match relay is one.';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = process.env.WRANGLER_OUTPUT_FILE_PATH;
  if (!path) throw new Error('WRANGLER_OUTPUT_FILE_PATH is not set');
  const { alias, version } = previewUrls(readFileSync(path, 'utf8'));
  process.stdout.write(
    alias && version
      ? `alias-url=${alias}\nversion-url=${version}\n`
      : `alias-url=\nversion-url=\nunavailable=${UNAVAILABLE}\n`,
  );
}
