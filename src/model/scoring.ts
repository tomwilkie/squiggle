import { help, MIN_WORD_LENGTH, type GameState } from './game';
import { UNAIDED, type Aid, type AskedHelp } from './wire';

/**
 * Scoring (PLAY-17).
 *
 * Length is what the game is about — the house rule this was built for was
 * simply "longest word wins" — so the curve is superlinear: every extra
 * letter is worth more than the one before it. Each step up adds one more
 * than the last step did, which makes the run 1, 2, 4, 7, 11, 16, 22 … so a
 * nine-letter word is worth eight four-letter ones without being worth the
 * whole board. The curve carries the house rule on its own: there is no
 * longest-word bonus on top of it (F20).
 */
export function wordScore(length: number): number {
  if (length < MIN_WORD_LENGTH) return 0;
  const steps = length - MIN_WORD_LENGTH;
  return 1 + (steps * (steps + 1)) / 2;
}

/** A bonus word is off the list, so it pays a flat rate rather than rivalling it. */
export const BONUS_WORD_SCORE = 2;

/**
 * What help a word was found with: help asked for — `none` found cold, `given`
 * (handed over by _Reveal a word_) worth nothing though it still clears its
 * slot — and whether the list was already showing how each remaining word opens
 * when the find landed (PLAY-21). Defined with the protocol, because a match
 * sends it.
 */
export type { Aid };
export { UNAIDED };

export interface ScoredWord {
  readonly word: string;
  readonly kind: 'listed' | 'bonus';
  readonly aid: Aid;
  readonly points: number;
}

export interface Scorecard {
  /** Every find that scored or could have, best first. */
  readonly words: readonly ScoredWord[];
  readonly total: number;
}

/**
 * The help a find was made with: the list already showing how each remaining
 * word opens (PLAY-21) — which is why `opened` is a set on the game rather than
 * something read off the board at the end: by the time a grid is scored the
 * openings are showing for every word, and what the score turns on is what was
 * showing when the word went in.
 */
export function aidFor(state: GameState, word: string): Aid {
  return { asked: askedFor(state, word), opened: state.opened.has(word) };
}

/**
 * What a find of `word` would be made with, as the board stands. This is the
 * stamp that goes on a claim as it is sent, because in a match nothing is
 * recorded locally until the relay says whose it is (PLAY-16) — so the openings
 * have to be read off the board at the moment the word is traced, not off a
 * find that has not happened yet.
 */
export function aidNow(state: GameState, word: string): Aid {
  return { asked: askedFor(state, word), opened: help(state).opens };
}

/* Nothing here stamps a find `hinted` any more (PLAY-23). The value survives in
   the protocol, and `findValue` still halves for it, so a claim already in a
   room when the removal shipped keeps the score it was sent with. */
function askedFor(state: GameState, word: string): AskedHelp {
  return state.given.has(word) ? 'given' : 'none';
}

/**
 * What one find is worth. A match scores the same finds as a solo game, so
 * this is the single place the rule lives and both of them call it (PLAY-16).
 */
export function findValue(kind: ScoredWord['kind'], word: string, aid: Aid): number {
  if (kind === 'bonus') return BONUS_WORD_SCORE;
  if (aid.asked === 'given') return 0;
  let points = wordScore(word.length);
  // Each halving rounds up, so help never leaves a word worth nothing — it is
  // a penalty, not a forfeit. A four-letter word is too cheap to halve and
  // comes out unscathed either way. The two stack, so a word stamped `hinted`
  // by a build that still had hints and found after the openings showed is
  // worth a quarter (PLAY-21, PLAY-23).
  if (aid.opened) points = Math.ceil(points / 2);
  if (aid.asked === 'hinted') points = Math.ceil(points / 2);
  return points;
}

export function scoreGame(state: GameState): Scorecard {
  const words: ScoredWord[] = [];

  for (const word of state.puzzle.required) {
    if (!state.found.has(word)) continue;
    const aid = aidFor(state, word);
    words.push({ word, kind: 'listed', aid, points: findValue('listed', word, aid) });
  }
  for (const word of state.bonusFound) {
    words.push({ word, kind: 'bonus', aid: UNAIDED, points: findValue('bonus', word, UNAIDED) });
  }

  words.sort(
    (a, b) => b.points - a.points || b.word.length - a.word.length || a.word.localeCompare(b.word),
  );

  return { words, total: words.reduce((sum, scored) => sum + scored.points, 0) };
}
