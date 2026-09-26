import { shuffle, type Rng } from './rng';
import type { Cell, Turns } from './types';
import { turnOrientation } from './wire';

/** Eight-way neighbours of every live square. */
export function neighbours(size: number, live: readonly boolean[]): Cell[][] {
  const table: Cell[][] = [];
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const around: Cell[] = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const r = row + dr;
          const c = col + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const cell = r * size + c;
          if (live[cell]) around.push(cell);
        }
      }
      table.push(around);
    }
  }
  return table;
}

/** Blank out squares, keeping the letters that remain in one connected blob. */
export function punchHoles(size: number, holes: number, rng: Rng): boolean[] {
  const count = size * size;
  const live = Array<boolean>(count).fill(true);
  if (!holes) return live;

  for (let attempt = 0; attempt < 200; attempt++) {
    live.fill(true);
    const order = shuffle(
      Array.from({ length: count }, (_, i) => i),
      rng,
    );
    for (const cell of order.slice(0, holes)) live[cell] = false;

    /* Flood out from one live square; the array iterator picks up the squares
       pushed onto the end of the queue as it goes. */
    const around = neighbours(size, live);
    const queue = [live.indexOf(true)];
    const seen = new Set<Cell>(queue);
    for (const cell of queue) {
      for (const next of around[cell]) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    if (seen.size === count - holes) return live;
  }
  return live;
}

/**
 * Lay a word along a self-avoiding walk, so the grid has a long word in it.
 * The walk is bounded: a word that will not fit sends the search exponential.
 */
export function placeWord(
  word: string,
  size: number,
  live: readonly boolean[],
  around: readonly (readonly Cell[])[],
  rng: Rng,
): Cell[] | null {
  let budget = 20_000;
  const starts = shuffle(
    Array.from({ length: size * size }, (_, i) => i).filter((cell) => live[cell]),
    rng,
  );

  const walk = (path: Cell[], used: Set<Cell>): boolean => {
    if (path.length === word.length) return true;
    if (budget-- <= 0) return false;
    for (const next of shuffle([...around[path[path.length - 1]]], rng)) {
      if (used.has(next)) continue;
      used.add(next);
      path.push(next);
      if (walk(path, used)) return true;
      path.pop();
      used.delete(next);
    }
    return false;
  };

  for (const start of starts) {
    const path = [start];
    if (walk(path, new Set([start]))) return path;
  }
  return null;
}

/**
 * Turning the board is a view trick: the puzzle never moves, its squares are
 * just laid out somewhere else, and the letters stay upright.
 * Maps a position on screen to the square of the puzzle shown there.
 */
export function cellAtDisplay(display: number, turns: Turns, size: number): Cell {
  const dr = Math.floor(display / size);
  const dc = display % size;
  switch (turns) {
    case 1:
      return (size - 1 - dc) * size + dr;
    case 2:
      return (size - 1 - dr) * size + (size - 1 - dc);
    case 3:
      return dc * size + (size - 1 - dr);
    default:
      return dr * size + dc;
  }
}

/** A quarter turn of the board. The rule is shared with the relay (PLAY-28). */
export function turnBy(turns: Turns, direction: 1 | -1): Turns {
  return turnOrientation(turns, direction);
}
