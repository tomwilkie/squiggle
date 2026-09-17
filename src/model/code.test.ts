import { describe, expect, it } from 'vitest';
import {
  formatGridCode,
  formatRoomCode,
  parseGridCode,
  parseRoom,
  randomRoom,
  randomSeed,
} from './code';
import { DIFFICULTIES } from './difficulties';

describe('a grid code (UX-2)', () => {
  it('is the difficulty and the seed in base 36', () => {
    expect(formatGridCode({ difficultyId: 'medium', seed: 20_260_231 })).toBe('medium-c28w7');
  });

  it('round trips every difficulty', () => {
    for (const difficulty of DIFFICULTIES) {
      const ref = { difficultyId: difficulty.id, seed: 1_234_567 };
      expect(parseGridCode(formatGridCode(ref))).toEqual(ref);
    }
  });

  it('round trips a seed at either end of the range a seed can take', () => {
    for (const seed of [0, 1, 0x7fffffff, 0xffffffff]) {
      const ref = { difficultyId: 'expert' as const, seed };
      expect(parseGridCode(formatGridCode(ref))).toEqual(ref);
    }
  });

  it('reads the code out of a fragment, which is how a shared link arrives', () => {
    expect(parseGridCode('#medium-c28w7')).toEqual({ difficultyId: 'medium', seed: 20_260_231 });
  });

  it('reads a code typed by hand, whatever the case and spacing', () => {
    expect(parseGridCode('  MEDIUM C28W7 ')).toEqual({ difficultyId: 'medium', seed: 20_260_231 });
  });

  it('reads the grid out of a fragment carrying a room as well (PLAY-16)', () => {
    // A client that ignores the room still has to open the right board.
    expect(parseGridCode('#medium-c28w7/7k3qz')).toEqual({
      difficultyId: 'medium',
      seed: 20_260_231,
    });
  });

  it('refuses a difficulty the game does not have', () => {
    expect(parseGridCode('tricky-c28w7')).toBeNull();
  });

  it('refuses something that is not a code at all', () => {
    expect(parseGridCode('')).toBeNull();
    expect(parseGridCode('!!!')).toBeNull();
    expect(parseGridCode('hello')).toBeNull();
  });
});

describe('a room code (PLAY-16)', () => {
  it('hangs on the end of the grid code, so one link does both jobs', () => {
    expect(formatRoomCode('medium-c28w7', '7k3qz')).toBe('medium-c28w7/7k3qz');
  });

  it('is read back out of a link, with or without a trailing slash', () => {
    expect(parseRoom('https://squiggle.cmp.mov/#medium-c28w7/7k3qz')).toBe('7k3qz');
    expect(parseRoom('#medium-c28w7/7k3qz/')).toBe('7k3qz');
    expect(parseRoom('#MEDIUM-C28W7/7K3QZ')).toBe('7k3qz');
  });

  it('is absent from an ordinary grid code, which is what keeps solo play solo', () => {
    expect(parseRoom('#medium-c28w7')).toBeNull();
    expect(parseRoom('medium-c28w7')).toBeNull();
  });

  it('round trips the codes the game deals itself', () => {
    for (let i = 0; i < 100; i++) {
      const room = randomRoom();
      expect(room).toMatch(/^[a-z0-9]{6}$/);
      expect(parseRoom(`#medium-c28w7/${room}`)).toBe(room);
    }
  });
});

describe('a dealt seed', () => {
  it('is an unsigned 32-bit integer, so it always formats back to a code', () => {
    for (let i = 0; i < 100; i++) {
      const seed = randomSeed();
      expect(Number.isInteger(seed)).toBe(true);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThanOrEqual(0xffffffff);
      expect(parseGridCode(formatGridCode({ difficultyId: 'easy', seed }))).toEqual({
        difficultyId: 'easy',
        seed,
      });
    }
  });
});
