/**
 * The other player's words, played out on your board (UX-15).
 *
 * A find crosses the wire as an index (see `wire.ts`), so the screen it lands
 * on knows the word, and knows a route through the grid that spells it: both
 * sides rebuilt the identical puzzle from the grid code, `puzzle.paths` holds
 * one route per word, and it is the same route on both machines. So the other
 * player's find can be drawn the way your own trace is drawn, tile by tile.
 *
 * Which events deserve that, and in what order, is the whole of this module,
 * and it is a plain fold plus a two-step state machine so it can be tested in
 * milliseconds rather than through a browser.
 */
import { wordAt } from './match';
import type { Cell, Puzzle } from './types';
import type { MatchEvent, PlayerId } from './wire';

/**
 * How many of their words are held at once, the one on screen included. A
 * flurry is coalesced by dropping the *stalest* waiting words rather than by
 * overlapping them: two traces on one board at once is mush, and a word that
 * never animates is still on the word list a glance away.
 */
export const MAX_HELD = 4;

/** One of their finds, with the route that spells it. */
export interface OpponentPlay {
  readonly seq: number;
  readonly player: PlayerId;
  readonly word: string;
  readonly path: readonly Cell[];
}

export interface TraceState {
  /** Highest sequence already looked at, so nothing is queued twice. */
  readonly seen: number;
  /** The word being played out, then the ones waiting behind it. */
  readonly held: readonly OpponentPlay[];
  /** How many tiles of the leading word are lit; 0 before it starts. */
  readonly lit: number;
}

export const noTrace: TraceState = { seen: 0, held: [], lit: 0 };

export interface Watching {
  readonly me: PlayerId;
  /**
   * The highest sequence handed over as *history* rather than as live play:
   * the backlog in a `welcome`, which is everything a reconnecting client
   * missed. None of it is animated. Without this, a phone coming back from
   * being locked would replay the whole round as a storm of traces.
   */
  readonly history: number;
}

/**
 * Queue whatever in `events` is new, theirs, and traceable on this grid.
 *
 * Every event is *looked at* once, including my own and including the
 * backlog, so the high-water mark moves past them and a later pass cannot
 * change its mind about one. A gap does not stop this fold the way it stops
 * the ownership fold in `match.ts`: a missed event costs an animation, not a
 * word, and stopping would strand the queue behind the hole for ever.
 */
export function takeEvents(
  state: TraceState,
  puzzle: Puzzle,
  events: readonly MatchEvent[],
  { me, history }: Watching,
): TraceState {
  let seen = state.seen;
  const fresh: OpponentPlay[] = [];

  for (const event of [...events].sort((a, b) => a.seq - b.seq)) {
    if (event.seq <= seen) continue;
    seen = event.seq;
    if (event.player === me) continue;
    if (event.seq <= history) continue;

    const word = wordAt(puzzle, event.kind, event.index);
    if (word === null) continue;
    const path = puzzle.paths.get(word);
    if (!path?.length) continue;
    fresh.push({ seq: event.seq, player: event.player, word, path });
  }

  if (!fresh.length) return seen === state.seen ? state : { ...state, seen };
  return { seen, held: coalesce([...state.held, ...fresh], state.lit), lit: state.lit };
}

/**
 * Keep the queue bounded. The word already on screen is never dropped —
 * taking a half-drawn trace away mid-stroke looks like a fault — so it is the
 * oldest *waiting* words that go.
 */
function coalesce(held: readonly OpponentPlay[], lit: number): readonly OpponentPlay[] {
  if (held.length <= MAX_HELD) return held;
  if (lit === 0) return held.slice(held.length - MAX_HELD);
  return [held[0], ...held.slice(held.length - (MAX_HELD - 1))];
}

/**
 * One step on: light the next tile of the leading word, or — once it is whole
 * and has had its moment — drop it and let the next one start.
 *
 * `whole` lights the lot in one go, which is what `prefers-reduced-motion`
 * gets: the word still appears, it simply does not travel.
 */
export function advance(state: TraceState, whole = false): TraceState {
  if (!state.held.length) return state;
  const head = state.held[0];
  if (state.lit >= head.path.length) return { ...state, held: state.held.slice(1), lit: 0 };
  return { ...state, lit: whole ? head.path.length : state.lit + 1 };
}

/** What the board should draw, or null when nothing of theirs is playing. */
export interface TraceFrame {
  readonly word: string;
  readonly player: PlayerId;
  readonly cells: readonly Cell[];
  /** True once every letter is lit: the word settling into the board. */
  readonly complete: boolean;
}

export function traceFrame(state: TraceState): TraceFrame | null {
  if (!state.held.length || state.lit === 0) return null;
  const head = state.held[0];
  return {
    word: head.word,
    player: head.player,
    cells: head.path.slice(0, state.lit),
    complete: state.lit >= head.path.length,
  };
}

/** Whether anything is queued, animating or waiting. */
export function playing(state: TraceState): boolean {
  return state.held.length > 0;
}
