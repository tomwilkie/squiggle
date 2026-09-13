#!/usr/bin/env node
/**
 * Fold a built dist/ into one self-contained HTML file.
 *
 * The normal build is the deployable one: hashed assets, the dictionary in its
 * own cacheable chunk. This is for contexts that can only take a single file —
 * publishing the game as an Artifact, or handing someone an index.html to open
 * from disk.
 *
 * Usage: node scripts/inline.mjs [dist-dir] [out-file]
 */
import { readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const out = process.argv[3] ?? join(dist, 'squiggle-gb.html');

const html = await readFile(join(dist, 'index.html'), 'utf8');
const read = (src) => readFile(join(dist, src.replace(/^\.?\//, '')), 'utf8');

let page = html;
const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g)];
const styles = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/g)];

/* Every replacement goes through a function: bundled code is full of $&-style
   sequences, which String.replace would otherwise treat as patterns. */
const swap = (haystack, needle, replacement) => haystack.replace(needle, () => replacement);

/* Modules keep their order and their semantics; only the fetch goes away. */
for (const [tag, src] of scripts) {
  if (/^https?:/.test(src)) continue;
  const code = await read(src);
  page = swap(page, tag, `<script type="module">\n${code}\n</script>`);
}

for (const [tag, href] of styles) {
  if (/^https?:/.test(href)) continue;
  const css = await read(href);
  page = swap(page, tag, `<style>\n${css}\n</style>`);
}

/* Preload hints point at files that are no longer fetched. */
page = page.replace(/\s*<link\b[^>]*\brel="modulepreload"[^>]*>/g, '');

const leftover = /<(?:script|link)\b[^>]*\b(?:src|href)="(?!https?:|data:)([^"]+)"/.exec(page);
if (leftover) throw new Error(`still referencing ${leftover[1]}: nothing was inlined for it`);

await writeFile(out, page);
const size = Buffer.byteLength(page);
console.log(
  `wrote ${out} (${(size / 1024 / 1024).toFixed(2)} MB, ${basename(out)} is self-contained)`,
);
