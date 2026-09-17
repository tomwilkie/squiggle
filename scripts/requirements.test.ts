import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The requirement tags are a registry every branch in flight writes to (see
 * _Requirements_ in DESIGN.md). A row filed under the wrong document, a number
 * taken twice, or prose citing a tag no table defines are all mistakes a reader
 * cannot see and a reviewer has no reason to look for: under the single `R`
 * numbering this replaced, one tag was taken by two branches at once and then
 * mis-cited by forty-odd comments for several changes running.
 */

const DIR = 'docs/design';

/**
 * One prefix per document, which is the whole point of them: two branches
 * adding a requirement to different documents can no longer take the same
 * number, because there is no longer a number they share.
 */
const PREFIXES: Record<string, string> = {
  'architecture.md': 'ARCH',
  'gameplay.md': 'PLAY',
  'interface.md': 'UX',
  'workflow.md': 'WF',
};

const ROW = /^\| ([A-Z]+-\d+) +\|/gm;
const CITATION = /\b(?:ARCH|PLAY|UX|WF)-\d+\b/g;
/**
 * What the tags read before the prefixes; see _The numbers before these_ in
 * DESIGN.md. Deliberately not a global pattern: `test` on one of those carries
 * `lastIndex` from call to call and answers differently every other time.
 */
const SHARED_NUMBERING = /\bR\d+\b/;
/** The source column the tables used to carry, one tag a round of feedback. */
const SOURCE_TAGS = /\bF\d+\b/;

const DOCS = readdirSync(DIR)
  .filter((f) => f.endsWith('.md'))
  .map((f) => ({
    file: f,
    prefix: PREFIXES[f],
    tags: [...readFileSync(`${DIR}/${f}`, 'utf8').matchAll(ROW)].map(([, tag]) => tag),
  }));

/**
 * Every file that could carry a citation. The generated word lists are skipped
 * because they are megabytes of string literal with no prose in them, and
 * `package-lock.json` because it is neither prose nor code anybody writes.
 */
const SKIP = new Set(['node_modules', '.git', 'dist', 'dist-single', 'coverage', 'data']);
const TEXT = /\.(?:ts|tsx|css|md|mjs|js|json|jsonc|yml|yaml|html|py)$/;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (SKIP.has(entry.name)) return [];
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return walk(path);
    return TEXT.test(entry.name) && entry.name !== 'package-lock.json' ? [path] : [];
  });
}

const PROSE = ['src', 'e2e', 'worker', 'scripts', 'docs', '.claude', '.github']
  .flatMap(walk)
  .concat(
    readdirSync('.', { withFileTypes: true })
      .filter((e) => e.isFile() && TEXT.test(e.name) && e.name !== 'package-lock.json')
      .map((e) => e.name),
  )
  .map((file) => ({ file, text: readFileSync(file, 'utf8') }));

const defined = new Set(DOCS.flatMap(({ tags }) => tags));

describe('the requirements registry', () => {
  it('has tables to read', () => {
    expect(DOCS.map(({ file }) => file).sort()).toEqual(Object.keys(PREFIXES).sort());
    for (const { file, tags } of DOCS) expect([file, tags.length > 0]).toEqual([file, true]);
  });

  it('files every requirement under its own document', () => {
    const misfiled = DOCS.flatMap(({ file, prefix, tags }) =>
      tags.filter((tag) => !tag.startsWith(`${prefix}-`)).map((tag) => `${file}: ${tag}`),
    );
    expect(misfiled).toEqual([]);
  });

  it('numbers each document from 1 with no gaps', () => {
    for (const { file, prefix, tags } of DOCS) {
      const numbers = tags.map((tag) => Number(tag.slice(prefix.length + 1)));
      expect([file, [...numbers].sort((a, b) => a - b)]).toEqual([
        file,
        numbers.map((_, i) => i + 1),
      ]);
    }
  });

  it('defines every tag the prose cites', () => {
    const undefinedTags = new Set<string>();
    for (const { text } of PROSE) {
      for (const [tag] of text.matchAll(CITATION)) if (!defined.has(tag)) undefinedTags.add(tag);
    }
    expect([...undefinedTags]).toEqual([]);
  });

  it('has nothing left citing the numbering the prefixes replaced', () => {
    const left = PROSE.filter(
      ({ file, text }) => file !== 'DESIGN.md' && SHARED_NUMBERING.test(text),
    ).map(({ file }) => file);
    expect(left).toEqual([]);
  });

  it('has nothing left citing the source tags the tables used to carry', () => {
    const left = PROSE.filter(
      ({ file, text }) => file !== 'DESIGN.md' && SOURCE_TAGS.test(text),
    ).map(({ file }) => file);
    expect(left).toEqual([]);
  });
});
