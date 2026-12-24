import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  formatFragment,
  FULL_BOARDS,
  formatGridCode,
  formatRoomCode,
  parseGridCode,
  parseRoom,
  randomRoom,
  randomSeed,
  rematchCode,
  rematchTarget,
} from './code';
import { DIFFICULTIES } from './difficulties';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a grid code (UX-2)', () => {
  it('is the difficulty and the seed in base 36', () => {
    expect(formatGridCode({ difficultyId: 'medium', seed: 20_260_231 })).toBe('medium-c28w7');
  });

  it.each(DIFFICULTIES)('round trips $id', ({ id }) => {
    const ref = { difficultyId: id, seed: 1_234_567 };
    expect(parseGridCode(formatGridCode(ref))).toEqual(ref);
  });

  it.each([0, 1, 0x7fffffff, 0xffffffff, FULL_BOARDS, FULL_BOARDS + 0xffffffff])(
    'round trips seed %i, at an end of the range',
    (seed) => {
      const ref = { difficultyId: 'expert' as const, seed };
      expect(parseGridCode(formatGridCode(ref))).toEqual(ref);
    },
  );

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

  it('reads a number past the last seed as a full board, not an older one (PLAY-36)', () => {
    expect(parseGridCode('hard-zzzzzzzz')?.seed).toBeGreaterThanOrEqual(FULL_BOARDS);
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

  // Math.random is the boundary: the lowest and highest draws it can make.
  it.each([
    [0, '000000'],
    [0.9999999999, 'zik0zi'],
  ])('deals six characters that read back, from a draw of %d', (draw, room) => {
    vi.spyOn(Math, 'random').mockReturnValue(draw);
    expect(randomRoom()).toBe(room);
    expect(parseRoom(`#medium-c28w7/${room}`)).toBe(room);
  });
});

describe('a dealt seed', () => {
  it.each([
    [0, FULL_BOARDS],
    [0.9999999999, FULL_BOARDS + 4_294_967_294],
  ])('names a full board and formats back to a code, from a draw of %d (PLAY-36)', (draw, seed) => {
    vi.spyOn(Math, 'random').mockReturnValue(draw);
    expect(randomSeed()).toBe(seed);
    expect(parseGridCode(formatGridCode({ difficultyId: 'easy', seed }))).toEqual({
      difficultyId: 'easy',
      seed,
    });
  });
});

describe('a rematch (PLAY-27)', () => {
  it('deals the same difficulty with a new seed', () => {
    expect(rematchCode({ difficultyId: 'hard', seed: 1234 }, 9999)).toBe('hard-7pr');
  });

  it('keeps the room, so the other player comes along', () => {
    expect(rematchTarget('easy-7', 'easy-1', '7k3qz')).toBe('easy-7/7k3qz');
    expect(parseRoom(rematchTarget('easy-7', 'easy-1', '7k3qz') ?? '')).toBe('7k3qz');
  });

  it('has no room to keep on a board played alone', () => {
    expect(rematchTarget('easy-7', 'easy-1', null)).toBe('easy-7');
  });

  it('leaves the screen where it is when there is no rematch to follow', () => {
    expect(rematchTarget(null, 'easy-1', '7k3qz')).toBe(null);
  });

  it('leaves it where it is when the rematch names the board already on screen', () => {
    expect(rematchTarget('easy-1', 'easy-1', '7k3qz')).toBe(null);
  });

  /* The code arrives over a socket, so it is read rather than believed: only
     something this build can turn into a grid reaches the address bar. */
  it.each(['', 'rubbish', 'wizard-1', '../../elsewhere', 'https://example.com'])(
    'refuses %j, which is not a grid code',
    (nonsense) => {
      expect(rematchTarget(nonsense, 'easy-1', '7k3qz')).toBe(null);
    },
  );
});

describe('a fragment', () => {
  it('carries the room where there is one, and the code alone where there is not', () => {
    expect(formatFragment('medium-c28w2', '7k3qz')).toBe('medium-c28w2/7k3qz');
    expect(formatFragment('medium-c28w2', null)).toBe('medium-c28w2');
  });

  it('reads back as the board and the room it was built from', () => {
    const fragment = formatFragment(formatGridCode({ difficultyId: 'expert', seed: 42 }), 'ab12cd');
    expect(parseGridCode(fragment)).toEqual({ difficultyId: 'expert', seed: 42 });
    expect(parseRoom(fragment)).toBe('ab12cd');
  });
});
