import type { Difficulty, DifficultyId } from './types';

/** Difficulty sets the grid, how much of it is blanked out, and how obscure a
    word may be before it drops off the list and becomes a bonus. */
export const DIFFICULTIES: readonly Difficulty[] = [
  {
    id: 'easy',
    label: 'Easy',
    size: 4,
    holes: 0,
    tier: 20,
    minWords: 10,
    maxWords: 28,
    blurb: '4×4 grid · everyday words only · around 20 to find',
  },
  {
    id: 'medium',
    label: 'Medium',
    size: 4,
    holes: 0,
    tier: 35,
    minWords: 22,
    maxWords: 45,
    blurb: '4×4 grid · the wider vocabulary · around 35 to find',
  },
  {
    id: 'hard',
    label: 'Hard',
    size: 5,
    holes: 4,
    tier: 35,
    minWords: 45,
    maxWords: 90,
    blurb: '5×5 grid with gaps · around 60 to find',
  },
  {
    id: 'expert',
    label: 'Expert',
    size: 6,
    holes: 9,
    tier: 35,
    minWords: 80,
    maxWords: 200,
    blurb: '6×6 grid with gaps · well over 100 to find',
  },
];

export const DEFAULT_DIFFICULTY: DifficultyId = 'medium';

export function difficultyById(id: string): Difficulty {
  return DIFFICULTIES.find((d) => d.id === id) ?? difficultyById(DEFAULT_DIFFICULTY);
}

export function isDifficultyId(id: string): id is DifficultyId {
  return DIFFICULTIES.some((d) => d.id === id);
}
