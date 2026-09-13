import type { Cell } from '../model/types';

export interface TileBox {
  readonly cell: Cell;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * How far from the middle of a tile the pointer may stray and still count as
 * being on it, as a share of the tile's width.
 *
 * This is what makes diagonals work on a touchscreen. Dragging corner to
 * corner runs along the *edge* of the two tiles in between, so "whichever tile
 * is under the finger" picks one of those up first. A straight diagonal passes
 * their middles at about 0.71 of the tile pitch, comfortably outside this.
 */
export const TOUCH_RADIUS = 0.48;

/** Anywhere in the tile: forgiving, for the square a trace starts on. */
export function tileUnder(boxes: readonly TileBox[], { x, y }: Point): Cell | null {
  for (const box of boxes) {
    if (x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height) {
      return box.cell;
    }
  }
  return null;
}

/** Near enough the middle of a tile: strict, for dragging through one. */
export function tileNear(boxes: readonly TileBox[], { x, y }: Point): Cell | null {
  let best: Cell | null = null;
  let bestDistance = Infinity;
  for (const box of boxes) {
    const dx = x - (box.left + box.width / 2);
    const dy = y - (box.top + box.height / 2);
    const distance = dx * dx + dy * dy;
    const radius = box.width * TOUCH_RADIUS;
    if (distance <= radius * radius && distance < bestDistance) {
      bestDistance = distance;
      best = box.cell;
    }
  }
  return best;
}

/**
 * Points along the gap between two pointer events. Without this a fast drag
 * jumps over tiles and the trace stops following the finger.
 */
export function sampleBetween(from: Point, to: Point, step: number): Point[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / Math.max(1, step)));
  return Array.from({ length: steps }, (_, i) => ({
    x: from.x + (dx * (i + 1)) / steps,
    y: from.y + (dy * (i + 1)) / steps,
  }));
}

/** Extend a trace, or undo a step by dragging back over the previous tile. */
export function extendTrace(
  path: readonly Cell[],
  cell: Cell,
  neighbours: readonly (readonly Cell[])[],
): readonly Cell[] {
  if (path.length >= 2 && path[path.length - 2] === cell) return path.slice(0, -1);
  if (path.includes(cell)) return path;
  if (path.length && !neighbours[path[path.length - 1]].includes(cell)) return path;
  return [...path, cell];
}
