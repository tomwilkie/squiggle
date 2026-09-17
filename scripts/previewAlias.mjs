#!/usr/bin/env node
/**
 * A Workers preview alias from a Git branch name (WF-1).
 *
 * Cloudflare Pages sanitised branch names into hostnames for us. Workers does
 * not: an alias takes lowercase letters, numbers and dashes, has to begin with
 * a letter, and together with the Worker name and a joining dash has to fit in
 * a DNS label. An alias that breaks a rule fails the upload, so this runs on
 * every pull request and is the reason the branch this arrived on — which has
 * a slash in it — gets a preview at all.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** A DNS label, which is what `<alias>-<worker>.<subdomain>.workers.dev` starts with. */
const LABEL_LIMIT = 63;

/**
 * Read from wrangler.jsonc rather than repeated here, so the two cannot drift.
 *
 * @param {string} [source]
 * @returns {string}
 */
export function workerName(
  source = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'),
) {
  const matches = [...source.matchAll(/^\s*"name":\s*"([^"]+)"/gm)];
  if (matches.length !== 1) {
    throw new Error(`expected one "name" in wrangler.jsonc, found ${matches.length}`);
  }
  return matches[0][1];
}

/**
 * @param {string} branch
 * @param {string} [name]
 * @returns {string}
 */
export function previewAlias(branch, name = workerName()) {
  const limit = LABEL_LIMIT - 1 - name.length;
  const cleaned = branch
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) throw new Error(`no usable alias in branch name ${JSON.stringify(branch)}`);

  const started = /^[a-z]/.test(cleaned) ? cleaned : `b-${cleaned}`;
  // Two long branches sharing a prefix share a preview URL once truncated.
  // Pages had the same property at 28 characters and it never bit; this is
  // the branch name plus room for the Worker's own.
  return started.slice(0, limit).replace(/-+$/, '');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(previewAlias(process.argv[2] ?? ''));
}
