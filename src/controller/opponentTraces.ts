/**
 * The clock that walks the other player's word across your board (UX-15).
 *
 * A plain class rather than a hook, for the same reason `matchSocket.ts` is
 * one: an animation queue is a little machine with a timer in it, and a
 * machine is testable in milliseconds while a hook full of timers is not. It
 * is also what lets the screen take this through `useSyncExternalStore` — an
 * animation in flight is an external source, not model state copied into a
 * component and reconciled in an effect.
 *
 * What it decides is nothing: the *choosing* is `model/opponentTrace.ts`.
 * This only feeds it the log, ticks it, and says what is on screen now.
 */
import {
  advance,
  noTrace,
  playing,
  takeEvents,
  traceFrame,
  type TraceFrame,
  type TraceState,
} from '../model/opponentTrace';
import type { Puzzle } from '../model/types';
import type { MatchEvent, PlayerId } from '../model/wire';

/** Per letter, and the beat before a word starts — a revealed word's timings
    (PLAY-4), because this is meant to look like a word being handed to you. */
const STEP_MS = 130;
const LEAD_MS = 120;
/** How long a finished word holds before the board takes it back. */
const HOLD_MS = 700;

export interface TraceOptions {
  readonly me: PlayerId;
  /** Swappable so the tests need no browser; the default asks the device. */
  readonly reduced?: () => boolean;
}

export class OpponentTraces {
  private state: TraceState = noTrace;
  private frame: TraceFrame | null = null;
  private puzzle: Puzzle | null = null;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly reduced: () => boolean;

  constructor(private readonly options: TraceOptions) {
    this.reduced = options.reduced ?? asksForLessMotion;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): TraceFrame | null => this.frame;

  /**
   * The log as it stands. Offering the same events again is free: the model
   * keeps a high-water mark, so nothing is ever queued twice.
   *
   * A different puzzle is a different match — the sequence starts again — so
   * whatever was playing is dropped rather than carried across.
   */
  offer(puzzle: Puzzle, events: readonly MatchEvent[], history: number): void {
    if (puzzle !== this.puzzle) {
      this.puzzle = puzzle;
      this.stop();
      this.state = noTrace;
    }
    this.put(takeEvents(this.state, puzzle, events, { me: this.options.me, history }));
  }

  close(): void {
    this.stop();
    this.put(noTrace);
  }

  private stop(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private put(state: TraceState): void {
    this.state = state;
    const frame = traceFrame(state);
    if (!same(frame, this.frame)) {
      this.frame = frame;
      for (const listener of this.listeners) listener();
    }
    this.schedule();
  }

  private schedule(): void {
    if (this.timer !== null || !playing(this.state)) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.put(advance(this.state, this.reduced()));
    }, this.delay());
  }

  private delay(): number {
    if (this.state.lit === 0) return LEAD_MS;
    const head = this.state.held[0];
    return this.state.lit < head.path.length ? STEP_MS : HOLD_MS;
  }
}

/** Two frames the board would draw identically. */
function same(a: TraceFrame | null, b: TraceFrame | null): boolean {
  if (a === null || b === null) return a === b;
  // A word's route is fixed, so how much of it is lit says the whole of it.
  return a.word === b.word && a.cells.length === b.cells.length;
}

function asksForLessMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
