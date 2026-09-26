import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cellAtDisplay } from '../model/grid';
import type { TileInfo } from '../model/game';
import type { TraceFrame } from '../model/opponentTrace';
import type { Cell, Puzzle, Turns } from '../model/types';
import type { Flash } from '../controller/useFlash';
import { Toast } from './Chrome';
import styles from './Board.module.css';

/* Tiles are deliberately a little under the space available: a smaller letter
   with more air around it is easier to trace diagonally and leaves room to
   scroll past the board on a phone. */
const BOARD_SIZES: Record<number, { max: string; font: string }> = {
  3: { max: '290px', font: 'clamp(26px, 12vw, 46px)' },
  4: { max: '360px', font: 'clamp(21px, 9.5vw, 36px)' },
  5: { max: '420px', font: 'clamp(17px, 7.5vw, 30px)' },
  6: { max: '470px', font: 'clamp(14px, 6vw, 27px)' },
};

const TURN_MS = 320;

const SPIN_CLASSES = {
  cw: styles.turnClockwise,
  acw: styles.turnAnticlockwise,
} as const;

/**
 * Which way the board is on its way round: the difference between the turn
 * being shown and the turn asked for, derived rather than stored.
 */
function spinOf(turns: Turns, shown: Turns): keyof typeof SPIN_CLASSES | null {
  if (turns === shown) return null;
  return (turns - shown + 4) % 4 === 1 ? 'cw' : 'acw';
}

/* The line joining the letters is drawn as a fraction of the tile it runs
   between, so it reads the same weight on a big 3×3 tile as on a small 6×6 one
   (UX-12). The ceiling is the width of the diagonal channel the tiles' 10px
   rounded corners leave at the 8px desktop gap — 8·√2 + 2·10·(√2−1) ≈ 19.6px —
   past which a diagonal starts eating the straight edges of the tiles it
   passes. The floor is what the line used to be at every size. */
const TRACE_OF_TILE = 0.3;
const TRACE_MIN = 11;
const TRACE_MAX = 20;

interface Props {
  readonly puzzle: Puzzle;
  readonly turns: Turns;
  readonly tiles: TileInfo;
  readonly showCounts: { readonly starts: boolean; readonly uses: boolean };
  readonly traced: readonly Cell[];
  /** The other player's word, playing itself out across the grid (UX-15). */
  readonly rival: TraceFrame | null;
  readonly flash: Flash | null;
  readonly building: boolean;
  /** Shown over the board, where the player is already looking. */
  readonly toast: string | null;
  readonly registerTile: (cell: Cell) => (element: HTMLElement | null) => void;
  readonly onPointerDown: (event: React.PointerEvent) => void;
}

export function Board({
  puzzle,
  turns,
  tiles,
  showCounts,
  traced,
  rival,
  flash,
  building,
  toast,
  registerTile,
  onPointerDown,
}: Props) {
  /* The tiles are re-laid only once the turn animation has played, so the board
     appears to turn rather than jumping to its new arrangement. */
  const [shown, setShown] = useState<Turns>(turns);
  const spin = spinOf(turns, shown);
  const boardRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef(new Map<Cell, HTMLElement>());
  const [points, setPoints] = useState('');
  const [rivalPoints, setRivalPoints] = useState('');
  const [stroke, setStroke] = useState(TRACE_MAX);

  useEffect(() => {
    if (turns === shown) return;
    const timer = window.setTimeout(() => {
      setShown(turns);
    }, TURN_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [turns, shown]);

  /* The path lines are drawn in the board's own coordinates, and the width of
     the stroke comes off the same measurement: a tile is only as wide as the
     viewport allows, so the one figure that scales with it is the tile itself.
     Yours and theirs are separate lines, so a word of theirs arriving mid-swipe
     cannot join itself onto what you are tracing. */
  const rivalCells = rival?.cells;
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    let tile = 0;
    const line = (cells: readonly Cell[]): string =>
      cells
        .map((cell) => {
          const element = cellRefs.current.get(cell);
          if (!element) return null;
          tile = element.offsetWidth;
          const x = element.offsetLeft + element.offsetWidth / 2;
          const y = element.offsetTop + element.offsetHeight / 2;
          return `${String(x)},${String(y)}`;
        })
        .filter((point): point is string => point !== null)
        .join(' ');
    setPoints(line(traced));
    setRivalPoints(line(rivalCells ?? []));
    if (tile > 0) {
      setStroke(Math.min(TRACE_MAX, Math.max(TRACE_MIN, tile * TRACE_OF_TILE)));
    }
  }, [traced, rivalCells, shown, puzzle]);

  const size = puzzle.size;
  const layout = BOARD_SIZES[size] ?? BOARD_SIZES[5];
  const litByFlash = new Set(flash?.cells ?? []);
  const traceSet = new Set(traced);
  const rivalSet = new Set(rivalCells ?? []);

  return (
    <div
      className={styles.wrap}
      style={{ ['--board-max' as string]: layout.max }}
      onPointerDown={onPointerDown}
    >
      {/* Which way up the tiles are laid, and which way the board is on its
          way round, as attributes: in a match the turn arrives from the other
          player's press, and a test has to see it land and see it play
          (PLAY-28). */}
      <div
        className={`${styles.stage} ${spin ? SPIN_CLASSES[spin] : ''}`}
        data-turns={shown}
        data-spin={spin ?? undefined}
      >
        <div
          ref={boardRef}
          className={styles.board}
          role="application"
          aria-label="Letter grid"
          style={{
            gridTemplateColumns: `repeat(${String(size)}, 1fr)`,
            ['--tile-font' as string]: layout.font,
          }}
        >
          {Array.from({ length: size * size }, (_, display) => {
            const cell = cellAtDisplay(display, shown, size);
            const letter = puzzle.grid[cell];
            if (letter === null) {
              return <div key={display} className={`${styles.tile} ${styles.blank}`} />;
            }
            const classes = [styles.tile];
            if (tiles.spent[cell]) classes.push(styles.spent);
            /* Theirs first: yours wins the tile if a word of theirs runs
               through a letter you are holding. */
            if (rivalSet.has(cell)) classes.push(styles.rival);
            if (traceSet.has(cell)) classes.push(styles.on);
            if (flash && litByFlash.has(cell)) classes.push(styles[flash.kind]);

            const starts = showCounts.starts && tiles.starts[cell] ? tiles.starts[cell] : undefined;
            const uses = showCounts.uses && tiles.uses[cell] ? tiles.uses[cell] : undefined;

            return (
              <div
                key={display}
                ref={(element) => {
                  if (element) cellRefs.current.set(cell, element);
                  else cellRefs.current.delete(cell);
                  registerTile(cell)(element);
                }}
                className={classes.join(' ')}
                data-cell={cell}
                data-starts={starts}
                data-uses={uses}
                data-spent={tiles.spent[cell] ? 'true' : undefined}
                /* State as attributes as well as classes: CSS module class
                   names are hashed, so tests have nothing stable to hold. */
                data-lit={traceSet.has(cell) ? 'true' : undefined}
                data-flash={litByFlash.has(cell) ? flash?.kind : undefined}
                data-rival={rivalSet.has(cell) ? 'true' : undefined}
              >
                {letter.toUpperCase()}
              </div>
            );
          })}
        </div>
        <svg
          className={styles.trace}
          aria-hidden="true"
          data-trace=""
          style={{ ['--trace-width' as string]: `${String(stroke)}px` }}
        >
          <polyline className={styles.rivalLine} data-line="rival" points={rivalPoints} />
          <polyline data-line="own" points={points} />
        </svg>
      </div>
      <Toast message={toast} />
      {building && <div className={styles.loading}>Building a grid…</div>}
    </div>
  );
}
