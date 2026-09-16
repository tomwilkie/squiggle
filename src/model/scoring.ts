import { MIN_WORD_LENGTH, type GameState } from './game';
import type { Aid } from './wire';

/**
 * Scoring (R31).
 *
 * Length is what the game is about — the house rule this was built for was
 * simply "longest word wins" — so the curve is superlinear: every extra
 * letter is worth more than the one before it. Each step up adds one more
 * than the last step did, which makes the run 1, 2, 4, 7, 11, 16, 22 … so a
 * nine-letter word is worth eight four-letter ones without being worth the
 * whole board.
 */
export function wordScore(length: number): number {
  if (length < MIN_WORD_LENGTH) return 0;
  const steps = length - MIN_WORD_LENGTH;
  return 1 + (steps * (steps + 1)) / 2;
}

/** A bonus word is off the list, so it pays a flat rate rather than rivalling it. */
export const BONUS_WORD_SCORE = 2;

/**
 * What help a word was found with — `none` found cold, `hinted` worth half,
 * `given` (handed over by _Reveal a word_) worth nothing though it still
 * clears its slot. Defined with the protocol, because a match sends it.
 */
export type { Aid };

export interface ScoredWord {
  readonly word: string;
  readonly kind: 'listed' | 'bonus';
  readonly aid: Aid;
  readonly points: number;
}

export interface Scorecard {
  /** Every find that scored or could have, best first. */
  readonly words: readonly ScoredWord[];
  /** The words alone, before the crown. */
  readonly base: number;
  /** The longest listed word found with no help at all. */
  readonly longest: string | null;
  /** What the crown is worth: the longest unaided word counts twice. */
  readonly crown: number;
  readonly total: number;
}

/**
 * The automatic opening (R11) arrives on its own and is the same for
 * everybody, so it never counts as help. Pressing Hint does.
 */
export function aidFor(state: GameState, word: string): Aid {
  if (state.given.has(word)) return 'given';
  return state.hinted.has(word) ? 'hinted' : 'none';
}

/**
 * What one find is worth. A match scores the same finds as a solo game, so
 * this is the single place the rule lives and both of them call it (R30).
 */
export function findValue(kind: ScoredWord['kind'], word: string, aid: Aid): number {
  if (kind === 'bonus') return BONUS_WORD_SCORE;
  if (aid === 'given') return 0;
  const full = wordScore(word.length);
  // Rounded up, so a hint never leaves a word worth nothing — it is a
  // penalty, not a forfeit. A four-letter word is too cheap to halve and
  // comes out unscathed.
  return aid === 'hinted' ? Math.ceil(full / 2) : full;
}

/**
 * The longest listed word found cold. Bonus words are outside the list —
 * slang, names, American spellings — so they never take the crown. Ties go
 * to whichever comes first in the puzzle's own word order, which is fixed
 * for a given grid.
 */
export function longestUnaided(state: GameState): string | null {
  let best: string | null = null;
  for (const word of state.puzzle.required) {
    if (!state.found.has(word) || aidFor(state, word) !== 'none') continue;
    if (!best || word.length > best.length) best = word;
  }
  return best;
}

export interface ScoreOptions {
  /**
   * Whether this player takes the longest-word crown. Always true on your
   * own; in a match only the player with the strictly longest unaided word
   * takes it (R30).
   */
  readonly crown?: boolean;
}

export function scoreGame(state: GameState, { crown = true }: ScoreOptions = {}): Scorecard {
  const words: ScoredWord[] = [];

  for (const word of state.puzzle.required) {
    if (!state.found.has(word)) continue;
    const aid = aidFor(state, word);
    words.push({ word, kind: 'listed', aid, points: findValue('listed', word, aid) });
  }
  for (const word of state.bonusFound) {
    words.push({ word, kind: 'bonus', aid: 'none', points: findValue('bonus', word, 'none') });
  }

  words.sort(
    (a, b) => b.points - a.points || b.word.length - a.word.length || a.word.localeCompare(b.word),
  );

  const base = words.reduce((sum, scored) => sum + scored.points, 0);
  const longest = longestUnaided(state);
  const awarded = crown && longest ? wordScore(longest.length) : 0;

  return { words, base, longest, crown: awarded, total: base + awarded };
}
