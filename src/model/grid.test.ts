import { describe, expect, it } from 'vitest';
import { cellAtDisplay, neighbours, placeWord } from './grid';
import { mulberry32 } from './rng';
import type { Turns } from './types';

const SIZES = [3, 4, 5, 6];
const TURNS: Turns[] = [0, 1, 2, 3];

describe('laying a word along a walk', () => {
  const size = 4;
  const live = Array<boolean>(size * size).fill(true);
  const around = neighbours(size, live);

  it('comes back as a self-avoiding path of touching squares', () => {
    const path = placeWord('anchor', size, live, around, mulberry32(7)) ?? [];
    expect(path).toHaveLength('anchor'.length);
    expect(new Set(path).size).toBe('anchor'.length);
    for (let i = 1; i < path.length; i++) {
      expect(around[path[i - 1]]).toContain(path[i]);
    }
  });

  it('gives up rather than forcing a word that will not fit', () => {
    // Four squares cannot hold five letters without reusing one, which is the
    // case the walk's budget exists for: generation passes over the candidate.
    const small = Array<boolean>(4).fill(true);
    expect(placeWord('fives', 2, small, neighbours(2, small), mulberry32(7))).toBeNull();
  });
});

describe('turning the board (UX-3)', () => {
  it('shows the puzzle as it is when the board has not been turned', () => {
    for (const size of SIZES) {
      for (let display = 0; display < size * size; display++) {
        expect(cellAtDisplay(display, 0, size)).toBe(display);
      }
    }
  });

  it('puts the foot of the left column at the top left, so a word downwards reads across', () => {
    // A 3×3 turned once: the bottom left square (6) is now the first one on
    // screen, and the column it headed is now the top row.
    expect([0, 1, 2].map((display) => cellAtDisplay(display, 1, 3))).toEqual([6, 3, 0]);
  });

  it('only ever re-lays the squares it already had', () => {
    for (const size of SIZES) {
      for (const turns of TURNS) {
        const shown = Array.from({ length: size * size }, (_, d) => cellAtDisplay(d, turns, size));
        expect([...shown].sort((a, b) => a - b)).toEqual(
          Array.from({ length: size * size }, (_, i) => i),
        );
      }
    }
  });

  it('is a quarter turn: two of them are the half turn, and the other way undoes it', () => {
    for (const size of SIZES) {
      for (let display = 0; display < size * size; display++) {
        expect(cellAtDisplay(cellAtDisplay(display, 1, size), 1, size)).toBe(
          cellAtDisplay(display, 2, size),
        );
        expect(cellAtDisplay(display, 2, size)).toBe(size * size - 1 - display);
        expect(cellAtDisplay(cellAtDisplay(display, 1, size), 3, size)).toBe(display);
      }
    }
  });
});
