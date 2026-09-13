import type { Difficulty, DifficultyId } from './types';

/**
 * Difficulty is the shape of the board and how much of it is blanked out. Every
 * British word on a grid is on its list whatever the difficulty, so the word
 * count is steered by the band rather than by hiding words from you.
 */
export const DIFFICULTIES: readonly Difficulty[] = [
  {
    id: 'easy',
    label: 'Easy',
    size: 3,
    holes: 0,
    anchorTier: 20,
    minWords: 12,
    maxWords: 28,
    blurb: '3×3 grid · a quick one · around 20 words to find',
  },
  {
    id: 'medium',
    label: 'Medium',
    size: 4,
    holes: 0,
    anchorTier: 35,
    minWords: 45,
    maxWords: 80,
    blurb: '4×4 grid · a proper sitting · 45 to 80 words',
  },
  {
    id: 'hard',
    label: 'Hard',
    size: 5,
    holes: 4,
    anchorTier: 35,
    minWords: 90,
    maxWords: 150,
    blurb: '5×5 grid with gaps · 90 to 150 words',
  },
  {
    id: 'expert',
    label: 'Expert',
    size: 6,
    holes: 6,
    anchorTier: 35,
    minWords: 150,
    maxWords: 260,
    blurb: '6×6 grid with gaps · 150 words and up',
  },
];

export const DEFAULT_DIFFICULTY: DifficultyId = 'medium';

export function difficultyById(id: string): Difficulty {
  return DIFFICULTIES.find((d) => d.id === id) ?? difficultyById(DEFAULT_DIFFICULTY);
}

export function isDifficultyId(id: string): id is DifficultyId {
  return DIFFICULTIES.some((d) => d.id === id);
}
