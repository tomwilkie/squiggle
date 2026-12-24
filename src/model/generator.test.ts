import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from './difficulties';
import { LIST_CEILING, dictionary } from './dictionary';
import { findPath } from './solver';
import { FULL_BOARDS } from './code';
import { generate } from './generator';
import { buildPuzzle, FULL_SEEDS, routesOf, SEEDS } from './testFixtures';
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

/** Every promise about a grid holds for both kinds: the full boards dealt now,
    and the ones older codes still name (PLAY-36). */
const KINDS = DIFFICULTIES.flatMap((difficulty) => [
  { name: `${difficulty.label} grids`, difficulty, seeds: FULL_SEEDS },
  { name: `${difficulty.label} grids from an older code`, difficulty, seeds: SEEDS },
]);

describe.each(KINDS)('$name', ({ difficulty, seeds }) => {
  /** buildPuzzle throws if a grid cannot be built, which is the first check. */
  const puzzles = seeds.map((seed) => buildPuzzle(difficulty.id, seed));

  it('lands inside the word-count band', () => {
    const outside = puzzles
      .map((puzzle) => puzzle.required.length)
      .filter((count) => count < difficulty.minWords || count > difficulty.maxWords);
    expect(outside).toEqual([]);
  });

  it('lists only words that can really be traced', () => {
    const untraceable = puzzles.flatMap((puzzle) =>
      puzzle.required.filter(
        (word) =>
          word.length < 4 ||
          !traceable(puzzle, word, puzzle.paths.get(word)) ||
          !dictionary().has(word),
      ),
    );
    expect(untraceable).toEqual([]);
  });

  it('leaves no letter out of the list', () => {
    const missed = puzzles.flatMap((puzzle) => {
      const covered = new Set(puzzle.required.flatMap((word) => puzzle.paths.get(word) ?? []));
      return puzzle.live
        .map((live, cell) => ({ live, cell }))
        .filter(
          ({ live, cell }) => live !== (puzzle.grid[cell] !== null) || (live && !covered.has(cell)),
        )
        .map(({ cell }) => cell);
    });
    expect(missed).toEqual([]);
  });

  it('builds every grid around a long word, and lists it', () => {
    const wrong = puzzles.filter(
      (puzzle) =>
        puzzle.anchor.length < Math.min(difficulty.anchorMin, puzzle.live.filter(Boolean).length) ||
        puzzle.anchor.length > difficulty.anchorMax ||
        !puzzle.listed.has(puzzle.anchor) ||
        // The longest word to find is at least as long as that anchor.
        puzzle.required[puzzle.required.length - 1].length < difficulty.anchorMin,
    );
    expect(wrong.map((puzzle) => puzzle.anchor)).toEqual([]);
  });

  it('never asks for a word too rare to be worth asking for', () => {
    const dict = dictionary();
    const tierOf = new Map(dict.words.map((word, i) => [word, dict.tiers[i]]));
    const tooRare = puzzles.flatMap((puzzle) =>
      puzzle.required.filter((word) => (tierOf.get(word) ?? Infinity) > LIST_CEILING),
    );
    expect(tooRare).toEqual([]);
  });

  it('leaves the rarer words on the grid, but not asked for', () => {
    const dict = dictionary();
    const tierOf = new Map(dict.words.map((word, i) => [word, dict.tiers[i]]));
    const misplaced = puzzles.flatMap((puzzle) =>
      [...puzzle.unlisted].filter(
        (word) =>
          (tierOf.get(word) ?? 0) <= LIST_CEILING ||
          puzzle.listed.has(word) ||
          puzzle.bonus.has(word) ||
          !traceable(puzzle, word, puzzle.paths.get(word)),
      ),
    );
    expect(misplaced).toEqual([]);
  });

  it('keeps bonus words off the list, and traceable', () => {
    const misplaced = puzzles.flatMap((puzzle) =>
      [...puzzle.bonus].filter(
        (word) =>
          puzzle.required.includes(word) || !traceable(puzzle, word, puzzle.paths.get(word)),
      ),
    );
    expect(misplaced).toEqual([]);
  });

  it('counts the squares of one route per word, the route it traces (PLAY-25)', () => {
    const miscounted = puzzles.flatMap((puzzle) =>
      puzzle.required.filter((word) => {
        const path = puzzle.paths.get(word) ?? [];
        const starts = puzzle.starts.get(word) ?? [];
        const uses = [...(puzzle.uses.get(word) ?? [])].sort().join();
        return starts.join() !== String(path[0]) || uses !== [...path].sort().join();
      }),
    );
    expect(miscounted).toEqual([]);
  });

  // Brute-forcing every route is affordable up to a 4×4, and a grid that small
  // spells several of its words more than one way, so the narrowing is tested
  // rather than assumed.
  it.runIf(difficulty.size <= 4)('leaves a word’s other routes uncounted (PLAY-25)', () => {
    const strays = puzzles.flatMap((puzzle) =>
      puzzle.required.map((word) => ({ puzzle, word, stray: strayCells(puzzle, word) })),
    );
    expect(strays.some(({ stray }) => stray.length > 0)).toBe(true);
    const counted = strays.filter(({ puzzle, word, stray }) =>
      stray.some(
        (cell) =>
          (puzzle.uses.get(word) ?? []).includes(cell) ||
          (puzzle.starts.get(word) ?? []).includes(cell),
      ),
    );
    expect(counted.map(({ word }) => word)).toEqual([]);
  });

  it('rebuilds the same grid from the same seed', () => {
    const again = seeds.slice(0, 3).map((seed) => buildPuzzle(difficulty.id, seed));
    expect(again.map((puzzle) => puzzle.grid)).toEqual(puzzles.slice(0, 3).map((p) => p.grid));
    expect(again.map((puzzle) => puzzle.required)).toEqual(
      puzzles.slice(0, 3).map((p) => p.required),
    );
  });

  it('agrees with a fresh path search on the anchor', () => {
    const lost = puzzles.filter(
      (puzzle) =>
        !traceable(
          puzzle,
          puzzle.anchor,
          findPath(puzzle.grid, puzzle.size, puzzle.neighbours, puzzle.anchor),
        ),
    );
    expect(lost.map((puzzle) => puzzle.anchor)).toEqual([]);
  });

  it('finds no path for a word the grid cannot spell', () => {
    const found = puzzles.filter(
      (puzzle) => findPath(puzzle.grid, puzzle.size, puzzle.neighbours, 'zzzzq') !== null,
    );
    expect(found.map((puzzle) => puzzle.anchor)).toEqual([]);
  });
});

// The grid pinned here is the one the code dealt when `gonna` was still on the
// list, so it also says that a shared code keeps its board (PLAY-35).
it('deals the same board, with a contraction on it as a bonus', () => {
  const puzzle = buildPuzzle('medium', 41);
  expect(puzzle.grid.map((letter) => letter ?? '.').join('')).toBe('icogldanuoinad..');
  expect(puzzle.anchor).toBe('clouding');
  expect(puzzle.required).toHaveLength(25); // 26 with gonna
  expect(puzzle.required).not.toContain('gonna');
  expect(puzzle.bonus.has('gonna')).toBe(true);
});

describe('full boards (PLAY-36)', () => {
  it.each(DIFFICULTIES)('leaves no square of $id blank', (difficulty) => {
    const blanks = FULL_SEEDS.map((seed) => buildPuzzle(difficulty.id, seed)).filter(
      (puzzle) => puzzle.live.includes(false) || puzzle.grid.includes(null),
    );
    expect(blanks).toEqual([]);
  });

  it.each(DIFFICULTIES.filter((d) => d.full))('keeps $id to its limits', (difficulty) => {
    const { maxRepeats = 0, maxRare = 0 } = difficulty.full ?? {};
    const over = FULL_SEEDS.map((seed) => buildPuzzle(difficulty.id, seed)).filter((puzzle) => {
      const count = (letter: string | null, text: Iterable<string | null>): number =>
        [...text].filter((other) => other === letter).length;
      const repeated = puzzle.grid.some(
        (letter) => count(letter, puzzle.grid) > Math.max(maxRepeats, count(letter, puzzle.anchor)),
      );
      return repeated || puzzle.unlisted.size > maxRare;
    });
    expect(over.map((puzzle) => puzzle.grid.join(''))).toEqual([]);
  });

  /* These are the boards behind codes people have shared. If one moves, so has
     every code: that needs a third kind of seed, not a new figure here. */
  it.each([
    ['easy', 41, 'eenozsoda'],
    ['medium', 41, 'icogldanuoinad..'],
    ['hard', 41, '.ufidng.priiesp.cdy..ies.'],
    ['expert', 41, 'avsen.ess..o..umneticodo..no.pnomis.'],
    ['hard', FULL_BOARDS + 41, 'adlluatlaiiihttygvtsedssa'],
    ['medium', FULL_BOARDS + 41, 'niifuennccdshsid'],
    ['expert', FULL_BOARDS + 41, 'cumizecrcsslilnrniylfnioyaseymtdaeow'],
  ] as const)('always deals the same %s board for seed %i', (id, seed, letters) => {
    expect(
      buildPuzzle(id, seed)
        .grid.map((letter) => letter ?? '.')
        .join(''),
    ).toBe(letters);
  });

  it('deals Easy the same board for an old seed and a new one, as it never had blanks', () => {
    expect(FULL_SEEDS.map((seed) => buildPuzzle('easy', seed).grid)).toEqual(
      SEEDS.map((seed) => buildPuzzle('easy', seed).grid),
    );
  });

  it('gives up rather than deal a board outside its limits', () => {
    const [, medium] = DIFFICULTIES;
    // No board spells exactly this many words from sixteen squares.
    const impossible = { ...medium, minWords: 5000, maxWords: 5001 };
    expect(generate(impossible, FULL_BOARDS)).toBeNull();
  });

  it('gives up when no long word fits', () => {
    const [, medium] = DIFFICULTIES;
    expect(generate({ ...medium, anchorMin: 16, anchorMax: 15 }, FULL_BOARDS)).toBeNull();
  });
});
