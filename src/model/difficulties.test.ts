import { describe, expect, it } from 'vitest';
import { DEFAULT_DIFFICULTY, DIFFICULTIES, difficultyById, isDifficultyId } from './difficulties';

describe('the difficulty table (PLAY-2)', () => {
  it('names each of its own ids, and nothing else', () => {
    for (const difficulty of DIFFICULTIES) expect(isDifficultyId(difficulty.id)).toBe(true);
    expect(isDifficultyId('tricky')).toBe(false);
    expect(isDifficultyId('')).toBe(false);
    expect(DIFFICULTIES.map((d) => d.id)).toContain(DEFAULT_DIFFICULTY);
  });

  it('falls back to the default rather than handing back nothing', () => {
    // A stale saved game or a hand-typed code can name a difficulty that has
    // since gone; the game still has to open a grid.
    expect(difficultyById('tricky')).toBe(difficultyById(DEFAULT_DIFFICULTY));
    expect(difficultyById('medium').id).toBe('medium');
  });

  it('gets harder in every direction at once (PLAY-13, PLAY-14)', () => {
    // A harder board is a bigger grid *and* a longer word to build it around,
    // not simply a bigger pile of four-letter words.
    for (let i = 1; i < DIFFICULTIES.length; i++) {
      const easier = DIFFICULTIES[i - 1];
      const harder = DIFFICULTIES[i];
      expect(harder.size).toBeGreaterThan(easier.size);
      expect(harder.anchorMin).toBeGreaterThan(easier.anchorMin);
      expect(harder.anchorMax).toBeGreaterThan(easier.anchorMax);
      expect(harder.minWords).toBeGreaterThan(easier.minWords);
      expect(harder.maxWords).toBeGreaterThan(easier.maxWords);
    }
  });

  it('asks for a band a grid can actually land in', () => {
    for (const d of DIFFICULTIES) {
      expect(d.anchorMin).toBeLessThanOrEqual(d.anchorMax);
      expect(d.minWords).toBeLessThan(d.maxWords);
      // The word the grid is laid out around has to fit on it.
      expect(d.anchorMax).toBeLessThanOrEqual(d.size * d.size - d.holes);
    }
  });
});
