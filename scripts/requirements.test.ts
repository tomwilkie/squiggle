import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The requirement tags are a registry shared by four documents and by every
 * branch in flight (see _Requirements_ in DESIGN.md). A row in two tables, a
 * number taken twice, or prose citing a tag that no table defines are all
 * mistakes a reader cannot see and a reviewer has no reason to look for — R36
 * was taken by two branches at once and went uncorrected for several changes.
 */

const DIR = 'docs/design';
const DOCS = readdirSync(DIR)
  .filter((f) => f.endsWith('.md'))
  .map((f) => ({ file: `${DIR}/${f}`, text: readFileSync(`${DIR}/${f}`, 'utf8') }));

const ROW = /^\| (R\d+) +\|/gm;
const CITATION = /\bR(\d+)\b/g;

const rows = new Map<string, string[]>();
for (const { file, text } of DOCS) {
  for (const [, tag] of text.matchAll(ROW)) rows.set(tag, [...(rows.get(tag) ?? []), file]);
}

describe('the requirements registry', () => {
  it('has tables to read', () => {
    expect(DOCS.length).toBe(4);
    expect(rows.size).toBeGreaterThan(40);
  });

  it('gives every requirement exactly one home', () => {
    const shared = [...rows].filter(([, files]) => files.length > 1);
    expect(shared).toEqual([]);
  });

  it('numbers them from R1 with no gaps', () => {
    const numbers = [...rows.keys()].map((t) => Number(t.slice(1))).sort((a, b) => a - b);
    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
  });

  it('defines every tag the prose cites', () => {
    const undefinedTags = new Set<string>();
    for (const { text } of [...DOCS, { text: readFileSync('DESIGN.md', 'utf8') }]) {
      for (const [, n] of text.matchAll(CITATION)) {
        if (!rows.has(`R${n}`)) undefinedTags.add(`R${n}`);
      }
    }
    expect([...undefinedTags]).toEqual([]);
  });
});
