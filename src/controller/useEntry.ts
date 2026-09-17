import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { findPath } from '../model/solver';
import type { Cell, Puzzle } from '../model/types';
import {
  extendTrace,
  sampleBetween,
  tileNear,
  tileUnder,
  type Point,
  type TileBox,
} from './hitTest';

/** How long each letter of a revealed word holds before the next. */
const STEP_MS = 130;
const HOLD_MS = 700;

export type EntryMode = 'idle' | 'tracing' | 'typing' | 'showing';

/** What is being entered, and which grid it belongs to. Tying the two together
    means a new grid simply invalidates whatever was half-entered. */
interface EntryState {
  readonly puzzle: Puzzle | null;
  readonly cells: readonly Cell[];
  readonly typed: string;
  readonly showing: string | null;
}

export interface Entry {
  readonly cells: readonly Cell[];
  readonly word: string;
  readonly mode: EntryMode;
  readonly showing: string | null;
  registerTile: (cell: Cell) => (element: HTMLElement | null) => void;
  onPointerDown: (event: React.PointerEvent) => void;
  showWord: (word: string) => void;
  clear: () => void;
}

interface Options {
  readonly puzzle: Puzzle | null;
  /** False while a dialog is open or the grid is over. */
  readonly enabled: boolean;
  readonly onSubmit: (word: string, cells: readonly Cell[]) => void;
  readonly onTurn: (direction: 1 | -1) => void;
}

const EMPTY = { cells: [], typed: '', showing: null } as const;

/** What a traced path spells out on a grid. */
function spell(puzzle: Puzzle, cells: readonly Cell[]): string {
  return cells.map((cell) => puzzle.grid[cell] ?? '').join('');
}

function entryMode(entry: EntryState): EntryMode {
  if (entry.showing) return 'showing';
  if (entry.typed) return 'typing';
  if (entry.cells.length) return 'tracing';
  return 'idle';
}

export function useEntry({ puzzle, enabled, onSubmit, onTurn }: Options): Entry {
  const [stored, setStored] = useState<EntryState>({ puzzle, ...EMPTY });
  const entry: EntryState = stored.puzzle === puzzle ? stored : { puzzle, ...EMPTY };

  const tiles = useRef(new Map<Cell, HTMLElement>());
  const geometry = useRef<TileBox[]>([]);
  const dragging = useRef(false);
  const lastPoint = useRef<Point | null>(null);
  const animation = useRef(0);

  /* Document-level handlers are registered once and read the latest props from
     here, so a trace keeps following the pointer and typing needs no focus. */
  const live = useRef({ puzzle, enabled, onSubmit, onTurn, entry });
  useEffect(() => {
    live.current = { puzzle, enabled, onSubmit, onTurn, entry };
  });

  const word = useMemo(() => {
    if (entry.typed) return entry.typed;
    if (!puzzle) return '';
    return spell(puzzle, entry.cells);
  }, [entry.cells, entry.typed, puzzle]);

  const set = useCallback((next: Omit<EntryState, 'puzzle'>) => {
    setStored({ puzzle: live.current.puzzle, ...next });
  }, []);

  const stopAnimation = useCallback(() => {
    window.clearTimeout(animation.current);
    animation.current = 0;
  }, []);

  const clear = useCallback(() => {
    stopAnimation();
    set(EMPTY);
  }, [set, stopAnimation]);

  const measure = useCallback(() => {
    geometry.current = [...tiles.current.entries()].map(([cell, element]) => {
      const box = element.getBoundingClientRect();
      return { cell, left: box.left, top: box.top, width: box.width, height: box.height };
    });
  }, []);

  const registerTile = useCallback(
    (cell: Cell) => (element: HTMLElement | null) => {
      if (element) tiles.current.set(cell, element);
      else tiles.current.delete(cell);
    },
    [],
  );

  /** Walk a word out across the board, the way the original hands you one. */
  const showWord = useCallback(
    (target: string) => {
      const path = live.current.puzzle?.paths.get(target);
      if (!path) return;
      stopAnimation();
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (reduced) {
        set({ cells: path, typed: '', showing: target });
        animation.current = window.setTimeout(clear, HOLD_MS + STEP_MS);
        return;
      }
      const step = (upto: number): void => {
        set({ cells: path.slice(0, upto), typed: '', showing: target });
        if (upto < path.length) {
          animation.current = window.setTimeout(() => {
            step(upto + 1);
          }, STEP_MS);
        } else {
          animation.current = window.setTimeout(clear, HOLD_MS);
        }
      };
      step(1);
    },
    [clear, set, stopAnimation],
  );

  const submit = useCallback(() => {
    const { puzzle: grid, entry: current, onSubmit: send } = live.current;
    if (!grid) return;
    const text = current.typed || spell(grid, current.cells);
    if (!text) return;
    send(text, current.cells);
    set(EMPTY);
  }, [set]);

  const onPointerDown = useCallback(
    (event: React.PointerEvent) => {
      const { puzzle: grid, enabled: on } = live.current;
      if (!grid || !on) return;
      stopAnimation();
      measure();
      const cell = tileUnder(geometry.current, { x: event.clientX, y: event.clientY });
      if (cell === null) return;
      event.preventDefault();
      dragging.current = true;
      lastPoint.current = { x: event.clientX, y: event.clientY };
      set({ cells: [cell], typed: '', showing: null });
    },
    [measure, set, stopAnimation],
  );

  useEffect(() => {
    const onMove = (event: PointerEvent): void => {
      const { puzzle: grid, entry: current } = live.current;
      if (!dragging.current || !grid) return;
      event.preventDefault();
      const to = { x: event.clientX, y: event.clientY };
      const from = lastPoint.current ?? to;
      const step = (geometry.current[0]?.width ?? 40) * 0.3;

      let path = current.cells;
      for (const point of sampleBetween(from, to, step)) {
        const cell = tileNear(geometry.current, point);
        if (cell !== null) path = extendTrace(path, cell, grid.neighbours);
      }
      lastPoint.current = to;
      if (path !== current.cells) set({ cells: path, typed: '', showing: null });
    };

    const onUp = (): void => {
      if (!dragging.current) return;
      dragging.current = false;
      lastPoint.current = null;
      submit();
    };

    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
    };
  }, [set, submit]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const { puzzle: grid, enabled: on, onTurn: turn, entry: current } = live.current;
      if (!grid || !on || event.ctrlKey || event.metaKey || event.altKey) return;

      const typedNow = current.typed || spell(grid, current.cells);
      const withText = (text: string): void => {
        set({
          cells: text ? (findPath(grid.grid, grid.size, grid.neighbours, text) ?? []) : [],
          typed: text,
          showing: null,
        });
      };

      if (/^[a-zA-Z]$/.test(event.key)) {
        event.preventDefault();
        stopAnimation();
        withText(typedNow + event.key.toLowerCase());
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        withText(typedNow.slice(0, -1));
      } else if (event.key === 'Enter') {
        event.preventDefault();
        submit();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        clear();
      } else if (event.key === '[' || event.key === ']') {
        event.preventDefault();
        turn(event.key === ']' ? 1 : -1);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [clear, set, stopAnimation, submit]);

  useEffect(() => stopAnimation, [stopAnimation]);

  return {
    cells: entry.cells,
    word,
    mode: entryMode(entry),
    showing: entry.showing,
    registerTile,
    onPointerDown,
    showWord,
    clear,
  };
}
