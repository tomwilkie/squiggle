import type { Difficulty, DifficultyId } from './types';

/**
 * Difficulty is the shape of the board and the long word it is built around. The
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
    anchorMin: 6,
    anchorMax: 7,
    minWords: 8,
    maxWords: 16,
    blurb: '3×3 grid · a quick one · around a dozen words',
  },
  {
    id: 'medium',
    label: 'Medium',
    size: 4,
    holes: 2,
    full: { maxRepeats: 3, maxRare: 8 },
    anchorTier: 35,
    anchorMin: 8,
    anchorMax: 10,
    minWords: 20,
    maxWords: 32,
    blurb: '4×4 grid · 20 to 32 words, one of them eight letters or more',
  },
  {
    id: 'hard',
    label: 'Hard',
    size: 5,
    holes: 6,
    full: { maxRepeats: 4, maxRare: 16 },
    anchorTier: 35,
    anchorMin: 10,
    anchorMax: 12,
    minWords: 32,
    maxWords: 50,
    blurb: '5×5 grid · 32 to 50 words, one of them ten letters or more',
  },
  {
    id: 'expert',
    label: 'Expert',
    size: 6,
    holes: 9,
    full: { maxRepeats: 4, maxRare: 25 },
    anchorTier: 35,
    anchorMin: 12,
    anchorMax: 14,
    minWords: 50,
    maxWords: 80,
    blurb: '6×6 grid · 50 to 80 words, one of them twelve letters or more',
  },
];

export const DEFAULT_DIFFICULTY: DifficultyId = 'medium';

export function difficultyById(id: string): Difficulty {
  return DIFFICULTIES.find((d) => d.id === id) ?? difficultyById(DEFAULT_DIFFICULTY);
}

export function isDifficultyId(id: string): id is DifficultyId {
  return DIFFICULTIES.some((d) => d.id === id);
}
