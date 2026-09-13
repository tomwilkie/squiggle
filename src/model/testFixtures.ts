import { difficultyById } from './difficulties';
import { generate } from './generator';
import type { DifficultyId, Puzzle } from './types';

/** Fixed seeds: the suites have to be deterministic. */
export const SEEDS = Array.from({ length: 8 }, (_, i) => (i * 2654435761) >>> 0);

/** A grid, or a failure that says which one would not build. */
export function buildPuzzle(difficultyId: DifficultyId, seed: number): Puzzle {
  const puzzle = generate(difficultyById(difficultyId), seed);
  if (!puzzle) throw new Error(`no grid for ${difficultyId}-${String(seed)}`);
  return puzzle;
}
