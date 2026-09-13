import { describe, expect, it } from 'vitest';
import { extendTrace, sampleBetween, tileNear, tileUnder, type TileBox } from './hitTest';
import { neighbours } from '../model/grid';

/** A 4x4 board of 100px tiles with 6px gaps, laid out at the origin. */
const SIZE = 4;
const TILE = 100;
const GAP = 6;
const boxes: TileBox[] = Array.from({ length: SIZE * SIZE }, (_, cell) => ({
  cell,
  left: (cell % SIZE) * (TILE + GAP),
  top: Math.floor(cell / SIZE) * (TILE + GAP),
  width: TILE,
  height: TILE,
}));
const centre = (cell: number) => ({
  x: boxes[cell].left + TILE / 2,
  y: boxes[cell].top + TILE / 2,
});

describe('starting a trace', () => {
  it('takes a touch anywhere in the tile', () => {
    expect(tileUnder(boxes, { x: 2, y: 2 })).toBe(0);
    expect(tileUnder(boxes, { x: 98, y: 98 })).toBe(0);
  });

  it('ignores the gaps', () => {
    expect(tileUnder(boxes, { x: 103, y: 103 })).toBeNull();
  });
});

describe('dragging through tiles', () => {
  it('only takes a tile near its middle', () => {
    expect(tileNear(boxes, centre(0))).toBe(0);
    expect(tileNear(boxes, { x: 95, y: 95 })).toBeNull(); // inside tile 0, but a corner
  });

  it('never picks up the neighbours on a corner-to-corner drag', () => {
    const collected = new Set<number>();
    for (const point of sampleBetween(centre(0), centre(5), TILE * 0.3)) {
      const cell = tileNear(boxes, point);
      if (cell !== null) collected.add(cell);
    }
    expect([...collected].sort()).toEqual([0, 5]); // not 1 or 4
  });

  it('does pick up a tile dragged through on purpose', () => {
    const collected = new Set<number>();
    for (const leg of [
      sampleBetween(centre(0), centre(1), 30),
      sampleBetween(centre(1), centre(5), 30),
    ]) {
      for (const point of leg) {
        const cell = tileNear(boxes, point);
        if (cell !== null) collected.add(cell);
      }
    }
    expect([...collected].sort()).toEqual([0, 1, 5]);
  });

  it('samples the gap between two far-apart pointer events', () => {
    // One event, three tiles away: every tile on the way must still register.
    const points = sampleBetween(centre(0), centre(3), TILE * 0.3);
    const collected = new Set(points.map((p) => tileNear(boxes, p)).filter((c) => c !== null));
    expect([...collected].sort()).toEqual([0, 1, 2, 3]);
  });
});

describe('building the path', () => {
  const around = neighbours(SIZE, Array<boolean>(SIZE * SIZE).fill(true));

  it('adds touching tiles only', () => {
    expect(extendTrace([0], 5, around)).toEqual([0, 5]);
    expect(extendTrace([0], 10, around)).toEqual([0]);
  });

  it('undoes a step when dragged back', () => {
    expect(extendTrace([0, 5], 0, around)).toEqual([0]);
  });

  it('refuses to use a tile twice', () => {
    expect(extendTrace([0, 5, 6], 0, around)).toEqual([0, 5, 6]);
  });
});
