import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from './difficulties';
import { LIST_CEILING, dictionary } from './dictionary';
import { findPath } from './solver';
import { buildPuzzle, routesOf, SEEDS } from './testFixtures';
import type { Cell, Puzzle } from './types';

function traceable(
  puzzle: Puzzle,
  word: string,
  path: readonly Cell[] | null | undefined,
): boolean {
  if (path?.length !== word.length) return false;
  const seen = new Set<Cell>();
  for (let i = 0; i < path.length; i++) {
    if (seen.has(path[i])) return false; // a square is used once
    seen.add(path[i]);
    if (puzzle.grid[path[i]] !== word[i]) return false;
    if (i > 0 && !puzzle.neighbours[path[i - 1]]?.includes(path[i])) return false; // must touch
  }
  return true;
}

/** The squares a word's other routes reach and its counted route does not. */
function strayCells(puzzle: Puzzle, word: string): Cell[] {
  const counted = new Set(puzzle.paths.get(word) ?? []);
  return [...new Set(routesOf(puzzle, word).flat())].filter((cell) => !counted.has(cell));
}

describe.each(DIFFICULTIES)('$label grids', (difficulty) => {
  /** buildPuzzle throws if a grid cannot be built, which is the first check. */
  const puzzles = SEEDS.map((seed) => buildPuzzle(difficulty.id, seed));

  it('lands inside the word-count band', () => {
    for (const puzzle of puzzles) {
      expect(puzzle.required.length).toBeGreaterThanOrEqual(difficulty.minWords);
      expect(puzzle.required.length).toBeLessThanOrEqual(difficulty.maxWords);
    }
  });

  it('lists only words that can really be traced', () => {
    for (const puzzle of puzzles) {
      for (const word of puzzle.required) {
        expect(word.length).toBeGreaterThanOrEqual(4);
        expect(traceable(puzzle, word, puzzle.paths.get(word))).toBe(true);
        expect(dictionary().has(word)).toBe(true);
      }
    }
  });

  it('leaves no letter out of the list', () => {
    for (const puzzle of puzzles) {
      const covered = new Set<Cell>();
      for (const word of puzzle.required) {
        for (const cell of puzzle.paths.get(word) ?? []) covered.add(cell);
      }
      for (let cell = 0; cell < puzzle.size * puzzle.size; cell++) {
        expect(puzzle.live[cell]).toBe(puzzle.grid[cell] !== null);
        if (puzzle.live[cell]) expect(covered.has(cell)).toBe(true);
      }
    }
  });

  it('builds every grid around a long word, and lists it', () => {
    for (const puzzle of puzzles) {
      expect(puzzle.anchor.length).toBeGreaterThanOrEqual(
        Math.min(difficulty.anchorMin, puzzle.live.filter(Boolean).length),
      );
      expect(puzzle.anchor.length).toBeLessThanOrEqual(difficulty.anchorMax);
      expect(puzzle.listed.has(puzzle.anchor)).toBe(true);
      // The longest word to find is at least as long as that anchor.
      const longest = puzzle.required[puzzle.required.length - 1];
      expect(longest.length).toBeGreaterThanOrEqual(difficulty.anchorMin);
    }
  });

  it('never asks for a word too rare to be worth asking for', () => {
    const dict = dictionary();
    const tierOf = new Map<string, number>();
    dict.words.forEach((word, i) => tierOf.set(word, dict.tiers[i]));
    for (const puzzle of puzzles) {
      for (const word of puzzle.required) {
        expect(tierOf.get(word), word).toBeLessThanOrEqual(LIST_CEILING);
      }
      // Those rarer words are still on the grid, just not asked for.
      for (const word of puzzle.unlisted) {
        expect(tierOf.get(word), word).toBeGreaterThan(LIST_CEILING);
        expect(puzzle.listed.has(word)).toBe(false);
        expect(puzzle.bonus.has(word)).toBe(false);
        expect(traceable(puzzle, word, puzzle.paths.get(word))).toBe(true);
      }
    }
  });

  it('keeps bonus words off the list, and traceable', () => {
    for (const puzzle of puzzles) {
      const required = new Set(puzzle.required);
      for (const word of puzzle.bonus) {
        expect(required.has(word)).toBe(false);
        expect(traceable(puzzle, word, puzzle.paths.get(word))).toBe(true);
      }
    }
  });

  it('counts the squares of one route per word, the route it traces (PLAY-25)', () => {
    for (const puzzle of puzzles) {
      for (const word of puzzle.required) {
        const path = puzzle.paths.get(word) ?? [];
        expect(puzzle.starts.get(word)).toEqual([path[0]]);
        expect([...(puzzle.uses.get(word) ?? [])].sort()).toEqual([...path].sort());
      }
    }
  });

  // Brute-forcing every route is affordable up to a 4×4, and a grid that small
  // spells several of its words more than one way, so the narrowing is tested
  // rather than assumed.
  it.runIf(difficulty.size <= 4)('leaves a word’s other routes uncounted (PLAY-25)', () => {
    let redundant = 0;
    for (const puzzle of puzzles) {
      for (const word of puzzle.required) {
        const stray = strayCells(puzzle, word);
        if (stray.length) redundant++;
        for (const cell of stray) {
          expect(puzzle.uses.get(word), word).not.toContain(cell);
          expect(puzzle.starts.get(word), word).not.toContain(cell);
        }
      }
    }
    expect(redundant).toBeGreaterThan(0);
  });

  it('rebuilds the same grid from the same seed', () => {
    for (const [index, seed] of SEEDS.slice(0, 3).entries()) {
      const again = buildPuzzle(difficulty.id, seed);
      expect(again.grid).toEqual(puzzles[index].grid);
      expect(again.required).toEqual(puzzles[index].required);
    }
  });

  it('agrees with a fresh path search on the anchor', () => {
    for (const puzzle of puzzles) {
      const path = findPath(puzzle.grid, puzzle.size, puzzle.neighbours, puzzle.anchor);
      expect(traceable(puzzle, puzzle.anchor, path)).toBe(true);
      expect(findPath(puzzle.grid, puzzle.size, puzzle.neighbours, 'zzzzq')).toBeNull();
    }
  });
});
