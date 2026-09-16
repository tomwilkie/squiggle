/**
 * A two-player match over one board (R30).
 *
 * The relay is deliberately ignorant: what crosses the wire is an *index*
 * into the puzzle, never a word, because both sides rebuilt the identical
 * puzzle from the grid code and can look it up themselves. So the rules —
 * who owns what, what it scored, who takes the crown — all live here, as a
 * fold over an append-only log, and are unit-testable without a network.
 */
import type { Puzzle } from './types';
import { findValue, wordScore } from './scoring';
import type { Aid, Claim, MatchEvent, PlayerId, WordKind } from './wire';

export type { Aid, Claim, MatchEvent, PlayerId, WordKind };

export interface MatchState {
  /** The highest sequence number applied. */
  readonly seq: number;
  /** Word to whoever got there first. */
  readonly owners: ReadonlyMap<string, PlayerId>;
  /**
   * Word to what help it was found with. It has to come off the log rather
   * than out of local state, because half of it is the *other* player's help
   * and this side never sees their hints.
   */
  readonly aids: ReadonlyMap<string, Aid>;
}

export const emptyMatch: MatchState = { seq: 0, owners: new Map(), aids: new Map() };

/**
 * `puzzle.bonus` is a `Set`, and a set has no index to send. Sorting it gives
 * both sides the same order without either of them having to agree on
 * anything but the grid code. Cached because it is asked for per event.
 */
const bonusOrders = new WeakMap<Puzzle, readonly string[]>();

export function bonusOrder(puzzle: Puzzle): readonly string[] {
  let order = bonusOrders.get(puzzle);
  if (!order) {
    order = [...puzzle.bonus].sort();
    bonusOrders.set(puzzle, order);
  }
  return order;
}

function wordsOf(puzzle: Puzzle, kind: WordKind): readonly string[] {
  return kind === 'listed' ? puzzle.required : bonusOrder(puzzle);
}

/** The word an index names, or null if the index is not one this grid has. */
export function wordAt(puzzle: Puzzle, kind: WordKind, index: number): string | null {
  return wordsOf(puzzle, kind)[index] ?? null;
}

/** The claim to send for a word, or null if the grid does not have it. */
export function claimFor(puzzle: Puzzle, word: string, aid: Aid): Claim | null {
  const listed = puzzle.required.indexOf(word);
  if (listed >= 0) return { kind: 'listed', index: listed, aid };
  const bonus = bonusOrder(puzzle).indexOf(word);
  if (bonus >= 0) return { kind: 'bonus', index: bonus, aid };
  return null;
}

/**
 * Fold events in. Anything already applied is ignored, so replaying a tail is
 * safe and a relay that repeats itself cannot double-count.
 *
 * A *gap* stops the fold rather than skipping over it: a hole would silently
 * lose whoever owned the words in it, and every consequence of that (the
 * score, the crown, which slots are gone) would be quietly wrong. The caller
 * sees the returned `seq` fall short and asks the relay again from there.
 */
export function applyEvents(
  state: MatchState,
  puzzle: Puzzle,
  events: readonly MatchEvent[],
): MatchState {
  let next = state;
  for (const event of [...events].sort((a, b) => a.seq - b.seq)) {
    if (event.seq <= next.seq) continue;
    if (event.seq !== next.seq + 1) break;

    const word = wordAt(puzzle, event.kind, event.index);
    // An index this grid does not have still advances the sequence: refusing
    // to would wedge the fold on one bad event for ever.
    if (!word || next.owners.has(word)) {
      next = { ...next, seq: event.seq };
      continue;
    }
    next = {
      seq: event.seq,
      owners: new Map(next.owners).set(word, event.player),
      aids: new Map(next.aids).set(word, event.aid),
    };
  }
  return next;
}

/* --------------------------------------------------------------- scoring */

export interface PlayerScore {
  readonly player: PlayerId;
  /** Listed words taken, which is the race; bonus words are counted apart. */
  readonly words: number;
  readonly bonus: number;
  readonly base: number;
  /** The crown, if this player took it, and nothing if they did not. */
  readonly crown: number;
  readonly total: number;
  /** This player's own longest word found cold, crown or no crown. */
  readonly longest: string | null;
}

interface Taken {
  readonly word: string;
  readonly kind: WordKind;
  readonly aid: Aid;
  readonly player: PlayerId;
}

function taken(puzzle: Puzzle, state: MatchState): Taken[] {
  const found: Taken[] = [];
  for (const kind of ['listed', 'bonus'] as const) {
    for (const word of wordsOf(puzzle, kind)) {
      const player = state.owners.get(word);
      if (player !== undefined) {
        found.push({ word, kind, aid: state.aids.get(word) ?? 'none', player });
      }
    }
  }
  return found;
}

/**
 * Both players' scores, from the log alone.
 *
 * The crown goes to whoever holds the **strictly** longest word found cold.
 * Where two players tie at that length nobody takes it — the rule is "the
 * longest word wins", and a draw is not a win. Bonus words never qualify
 * (R15), the same as in a solo game.
 */
export function scoreboard(
  puzzle: Puzzle,
  state: MatchState,
  players: readonly PlayerId[],
): PlayerScore[] {
  const found = taken(puzzle, state);
  const cold = found.filter((one) => one.kind === 'listed' && one.aid === 'none');

  const best = cold.reduce((length, one) => Math.max(length, one.word.length), 0);
  const holders = new Set(cold.filter((one) => one.word.length === best).map((one) => one.player));
  const crowned = best > 0 && holders.size === 1 ? [...holders][0] : null;

  return players.map((player) => {
    const mine = found.filter((one) => one.player === player);
    const base = mine.reduce((sum, one) => sum + findValue(one.kind, one.word, one.aid), 0);
    const longest =
      cold
        .filter((one) => one.player === player)
        .reduce<string | null>(
          (top, one) => (top && top.length >= one.word.length ? top : one.word),
          null,
        ) ?? null;
    const crown = player === crowned ? wordScore(best) : 0;

    return {
      player,
      words: mine.filter((one) => one.kind === 'listed').length,
      bonus: mine.filter((one) => one.kind === 'bonus').length,
      base,
      crown,
      total: base + crown,
      longest,
    };
  });
}

/** Whether every word the board asks for has been taken by somebody (R30). */
export function cleared(puzzle: Puzzle, state: MatchState): boolean {
  return puzzle.required.every((word) => state.owners.has(word));
}
