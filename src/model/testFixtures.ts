import { difficultyById } from './difficulties';
import { generate } from './generator';
import type { Cell, DifficultyId, Puzzle } from './types';

/** Fixed seeds: the suites have to be deterministic. */
export const SEEDS = Array.from({ length: 8 }, (_, i) => (i * 2654435761) >>> 0);

/** A grid, or a failure that says which one would not build. */
export function buildPuzzle(difficultyId: DifficultyId, seed: number): Puzzle {
  const puzzle = generate(difficultyById(difficultyId), seed);
  if (!puzzle) throw new Error(`no grid for ${difficultyId}-${String(seed)}`);
  return puzzle;
}

/**
 * Every route that spells a word on a grid, brute-forced. The solver keeps one
 * route per word and the board counts that one (PLAY-25), so a test that cares
 * which one has the rest to compare against.
 */
export function routesOf(puzzle: Puzzle, word: string): Cell[][] {
  const routes: Cell[][] = [];
  const used = new Set<Cell>();
  const path: Cell[] = [];

  const walk = (cell: Cell, depth: number): void => {
    if (puzzle.grid[cell] !== word[depth]) return;
    used.add(cell);
    path.push(cell);
    if (depth === word.length - 1) routes.push([...path]);
    else for (const next of puzzle.neighbours[cell]) if (!used.has(next)) walk(next, depth + 1);
    used.delete(cell);
    path.pop();
  };

  for (let cell = 0; cell < puzzle.size * puzzle.size; cell++) {
    if (puzzle.grid[cell] !== null) walk(cell, 0);
  }
  return routes;
}
