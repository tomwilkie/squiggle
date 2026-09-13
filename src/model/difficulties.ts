import type { Difficulty, DifficultyId } from './types';

/**
 * Difficulty is the shape of the board and how much of it is blanked out. The
 * vocabulary does not vary with it: the list is the British dictionary up to
 * one fixed commonness level, and the band steers how long a sitting is.
 */
export const DIFFICULTIES: readonly Difficulty[] = [
  {
    id: 'easy',
    label: 'Easy',
    size: 3,
    holes: 0,
    anchorTier: 20,
    minWords: 12,
    maxWords: 24,
    blurb: '3×3 grid · a quick one · around 20 words to find',
  },
  {
    id: 'medium',
    label: 'Medium',
    size: 4,
    holes: 0,
    anchorTier: 35,
    minWords: 35,
    maxWords: 55,
    blurb: '4×4 grid · a proper sitting · 35 to 55 words',
  },
  {
    id: 'hard',
    label: 'Hard',
    size: 5,
    holes: 4,
    anchorTier: 35,
    minWords: 60,
    maxWords: 100,
    blurb: '5×5 grid with gaps · 60 to 100 words',
  },
  {
    id: 'expert',
    label: 'Expert',
    size: 6,
    holes: 6,
    anchorTier: 35,
    minWords: 110,
    maxWords: 170,
    blurb: '6×6 grid with gaps · 110 words and up',
  },
];

export const DEFAULT_DIFFICULTY: DifficultyId = 'medium';

export function difficultyById(id: string): Difficulty {
  return DIFFICULTIES.find((d) => d.id === id) ?? difficultyById(DEFAULT_DIFFICULTY);
}

export function isDifficultyId(id: string): id is DifficultyId {
  return DIFFICULTIES.some((d) => d.id === id);
}
