import { describe, expect, it } from 'vitest';
import { cellAtDisplay, neighbours, placeWord } from './grid';
import { mulberry32 } from './rng';
import type { Turns } from './types';

const SIZES = [3, 4, 5, 6];
const DISPLAY_3 = [0, 1, 2, 3, 4, 5, 6, 7, 8];

describe('laying a word along a walk', () => {
  const size = 4;
  const live = Array<boolean>(size * size).fill(true);
  const around = neighbours(size, live);

  it('comes back as a self-avoiding path of touching squares', () => {
    const path = placeWord('anchor', size, live, around, mulberry32(7)) ?? [];
    expect(path).toHaveLength('anchor'.length);
    expect(new Set(path).size).toBe('anchor'.length);
    // Each step from the square before it to a neighbour of that square.
    expect(path.slice(1).filter((cell, i) => !around[path[i]].includes(cell))).toEqual([]);
  });

  it('gives up rather than forcing a word that will not fit', () => {
    // Four squares cannot hold five letters without reusing one, which is the
    // case the walk's budget exists for: generation passes over the candidate.
    const small = Array<boolean>(4).fill(true);
    expect(placeWord('fives', 2, small, neighbours(2, small), mulberry32(7))).toBeNull();
  });
});

describe('turning the board (UX-3)', () => {
  /* A 3×3 read off the screen a square at a time. Turned once, the bottom left
     square (6) is the first one on screen, and the column it headed is now the
     top row, so a word downwards reads across. */
  it.each([
    [0, [0, 1, 2, 3, 4, 5, 6, 7, 8]],
    [1, [6, 3, 0, 7, 4, 1, 8, 5, 2]],
    [2, [8, 7, 6, 5, 4, 3, 2, 1, 0]],
    [3, [2, 5, 8, 1, 4, 7, 0, 3, 6]],
  ] as [Turns, number[]][])('lays a 3×3 out turned %i times', (turns, cells) => {
    expect(DISPLAY_3.map((display) => cellAtDisplay(display, turns, 3))).toEqual(cells);
  });

  it.each(SIZES)(
    'is a quarter turn on a %i-square board: two make the half turn, and the other way undoes one',
    (size) => {
      const displays = Array.from({ length: size * size }, (_, display) => display);
      const turned = (turns: Turns) =>
        displays.map((display) => cellAtDisplay(display, turns, size));

      expect(turned(0)).toEqual(displays);
      expect(turned(1).map((cell) => cellAtDisplay(cell, 1, size))).toEqual(turned(2));
      expect(turned(2)).toEqual([...displays].reverse());
      expect(turned(1).map((cell) => cellAtDisplay(cell, 3, size))).toEqual(displays);
    },
  );
});
