import { dictionary } from './dictionary';
import { helpState, maskWord, opening, type HelpState, type HelpTierKey } from './help';
import { turnBy } from './grid';
import type { Cell, Puzzle, Turns } from './types';
import { COUNTDOWN_MS, type Aid } from './wire';

export { COUNTDOWN_MS };
export const MIN_WORD_LENGTH = 4;
/** Words longer than this are the puzzle, and are never given away. */
export const MAX_REVEAL_LENGTH = 6;
export const COUNTDOWN_SECONDS = COUNTDOWN_MS / 1000;

/**
 * How a board ended. `gaveUp` is the player at this screen giving up, on their
 * own or by conceding a match; `conceded` is the other player having done it,
 * which ends this board too and hands it the match (PLAY-26).
 */
export type GameStatus = 'playing' | 'cleared' | 'gaveUp' | 'conceded';

export type SubmitOutcome =
  | 'found'
  | 'bonus'
  /** A word, and on the grid, but too rare for the list. */
  | 'notListed'
  /** In a match: right, but the other player reached it first (PLAY-16). */
  | 'taken'
  | 'duplicate'
  | 'tooShort'
  | 'notOnGrid'
  | 'notAWord';

export interface Feedback {
  /** Rises on every submission, so repeats still register in the view. */
  readonly id: number;
  readonly outcome: SubmitOutcome;
  readonly word: string;
  readonly cells: readonly Cell[];
}

export interface GameState {
  readonly puzzle: Puzzle;
  readonly found: ReadonlySet<string>;
  readonly bonusFound: ReadonlySet<string>;
  /** Words handed over by "Reveal a word" rather than found. */
  readonly given: ReadonlySet<string>;
  /**
   * Words found while the list was already showing how each remaining word
   * opens, which is worth half (PLAY-21). Stamped as each find lands, because by
   * the time a grid is scored the openings are showing for every word and
   * there is nothing left to read the answer off.
   */
  readonly opened: ReadonlySet<string>;
  readonly turns: Turns;
  readonly status: GameStatus;
  /** Seconds banked before the clock was last started. */
  readonly elapsed: number;
  /** When the clock was last started, or null if it is stopped. */
  readonly runningSince: number | null;
  /**
   * When the match was paused, or null when play is running (PLAY-19). The clock
   * reads to this moment rather than to now, so paused time counts against
   * neither player, and nothing that changes the game is accepted while it is
   * set.
   */
  readonly pausedSince: number | null;
  /**
   * When the countdown a match opens behind runs out, or null when there is
   * none (PLAY-22). Those seconds are nobody's either: the clock reads to this
   * moment rather than to now while it lasts, the way a pause reads to its
   * start, and the clock begins here rather than where the board was dealt.
   */
  readonly countdownUntil: number | null;
  /**
   * When the board ended — cleared, given up on or conceded — by this device's
   * clock, or null while it is still being played. It is what tells a bare
   * visit whether the last board is one to come back to or one that was
   * finished with a while ago (PLAY-31).
   */
  readonly finishedAt: number | null;
  readonly helpSeen: ReadonlySet<HelpTierKey>;
  readonly feedback: Feedback | null;
}

/**
 * The count a match's clock starts behind, dated by the relay rather than by
 * this page loading (PLAY-30): a player who reloads or rejoins joins the count
 * where it has got to, and one who comes back after it has run out goes
 * straight to the board.
 */
export interface CountIn {
  /** When the latest count began, by this device's clock. */
  readonly since: number;
  /** The play the match had banked when it did, which is what the clock resumes from. */
  readonly playedMs: number;
}

export type GameAction =
  | {
      readonly type: 'submit';
      readonly word: string;
      readonly cells: readonly Cell[];
      readonly now: number;
    }
  /**
   * A find the relay has confirmed, which is the only way a word lands in a
   * match: a submission is sent and nothing commits until the one order says
   * whose it is, so a word is never taken back off the screen (PLAY-16).
   */
  | {
      readonly type: 'claimed';
      readonly word: string;
      readonly mine: boolean;
      /** What help it was found with, so a revealed word stays revealed. */
      readonly aid: Aid;
      /** The path to flash, when it was this player who traced it. */
      readonly cells: readonly Cell[] | null;
      readonly now: number;
    }
  /**
   * Whether the clock should be running. A match's board is hidden until the
   * second player arrives, and a clock that ran while nobody could see the
   * letters would be wrong for both of them (PLAY-20). Idempotent on purpose, so
   * the caller can say what it wants rather than track what it last said.
   *
   * `countdown` says whether a board that is starting opens behind one (PLAY-22):
   * a match does, and a solo grid has nobody to be fair to and starts at once.
   */
  | {
      readonly type: 'clock';
      readonly running: boolean;
      readonly countdown: boolean;
      readonly now: number;
      /**
       * The relay's dating of that count, when it has one (PLAY-30). Without it
       * the count begins now, which is right for a player who has just heard
       * the room fill and for a relay too old to say.
       */
      readonly dated?: CountIn | null;
    }
  /**
   * The relay's word on a pause, which is the only thing that starts or ends
   * one: both screens hide and come back on the same message (PLAY-19). `now` is
   * when the pause began *by this device's clock* — a player who rejoins
   * mid-pause is told how long it has run and counts back from that.
   */
  | { readonly type: 'pause'; readonly now: number }
  | { readonly type: 'resume'; readonly now: number }
  | { readonly type: 'reveal'; readonly word: string; readonly now: number }
  | { readonly type: 'turn'; readonly direction: 1 | -1 }
  | { readonly type: 'giveUp'; readonly now: number }
  /**
   * The relay's word on a concession, which is how a match ends when somebody
   * gives up (PLAY-26). `mine` is whether it was this player who gave up: their
   * board reads as given up on and the other player's as won. `now` is when it
   * was conceded *by this device's clock*, counted back from how long ago the
   * relay said it was, so a player who rejoins to a finished match reads the
   * time the match took rather than the time they were away.
   */
  | { readonly type: 'conceded'; readonly mine: boolean; readonly now: number }
  | { readonly type: 'helpSeen'; readonly keys: readonly HelpTierKey[] };

export interface GameSnapshot {
  readonly found: readonly string[];
  readonly bonusFound: readonly string[];
  readonly given: readonly string[];
  readonly opened: readonly string[];
  readonly turns: Turns;
  readonly elapsed: number;
  readonly gaveUp: boolean;
  readonly finishedAt: number | null;
}

export function createGame(puzzle: Puzzle, now: number): GameState {
  return {
    puzzle,
    found: new Set(),
    bonusFound: new Set(),
    given: new Set(),
    opened: new Set(),
    turns: 0,
    status: 'playing',
    elapsed: 0,
    runningSince: now,
    pausedSince: null,
    countdownUntil: null,
    finishedAt: null,
    helpSeen: new Set(),
    feedback: null,
  };
}

export function restoreGame(puzzle: Puzzle, snapshot: GameSnapshot, now: number): GameState {
  /* A find that is only a bonus word now (PLAY-35) moves over to the bonuses:
     among the finds it would stand in for a word still to be found. */
  const found = new Set(snapshot.found.filter((word) => puzzle.listed.has(word)));
  const bonuses = [...snapshot.bonusFound, ...snapshot.found];
  const state: GameState = {
    ...createGame(puzzle, now),
    found,
    bonusFound: new Set(bonuses.filter((word) => puzzle.bonus.has(word))),
    given: new Set(snapshot.given.filter((word) => found.has(word))),
    opened: new Set(snapshot.opened.filter((word) => found.has(word))),
    turns: snapshot.turns,
    elapsed: snapshot.elapsed,
    /* A board that ended keeps the moment it ended. A snapshot written before
       the stamp existed has none, and `settle` and the branch below read a
       finished board with no stamp as finished now — the first time the
       question can be answered (PLAY-31). */
    finishedAt: snapshot.finishedAt,
    // Help already unlocked before a reload should not be announced again.
    helpSeen: new Set<HelpTierKey>(['starts', 'uses', 'opens']),
  };
  if (snapshot.gaveUp) {
    return { ...state, status: 'gaveUp', runningSince: null, finishedAt: state.finishedAt ?? now };
  }
  return settle(state, now);
}

export function toSnapshot(state: GameState, now: number): GameSnapshot {
  return {
    found: [...state.found],
    bonusFound: [...state.bonusFound],
    given: [...state.given],
    opened: [...state.opened],
    turns: state.turns,
    elapsed: elapsedSeconds(state, now),
    gaveUp: state.status === 'gaveUp',
    finishedAt: state.finishedAt,
  };
}

/** Stop the clock and call it cleared once every listed word is in. */
function settle(state: GameState, now: number): GameState {
  if (state.status !== 'playing' || foundCount(state) < state.puzzle.required.length) return state;
  return {
    ...state,
    status: 'cleared',
    elapsed: elapsedSeconds(state, now),
    runningSince: null,
    countdownUntil: null,
    finishedAt: state.finishedAt ?? now,
  };
}

/** What a word would be, without submitting it: a match asks before it sends. */
export function classify(state: GameState, word: string): SubmitOutcome {
  if (word.length < MIN_WORD_LENGTH) return 'tooShort';
  if (state.found.has(word) || state.bonusFound.has(word)) return 'duplicate';
  if (state.puzzle.listed.has(word)) return 'found';
  if (state.puzzle.bonus.has(word)) return 'bonus';
  if (state.puzzle.unlisted.has(word)) return 'notListed';
  return dictionary().has(word) ? 'notOnGrid' : 'notAWord';
}

function plus(set: ReadonlySet<string>, word: string): ReadonlySet<string> {
  return new Set(set).add(word);
}

/** The next feedback, numbered so a repeat of the last word still registers. */
function feedbackFor(
  state: GameState,
  outcome: SubmitOutcome,
  word: string,
  cells: readonly Cell[],
): Feedback {
  return { id: (state.feedback?.id ?? 0) + 1, outcome, word, cells };
}

/**
 * A listed word landing on the board, however it got there: found, confirmed by
 * the relay or given away. `opened` stamps a find made while the openings were
 * showing, and nothing else (PLAY-21); `patch` is whatever else the landing
 * changes.
 */
function land(
  state: GameState,
  word: string,
  opened: boolean,
  now: number,
  patch: Partial<GameState>,
): GameState {
  return settle(
    {
      ...state,
      ...patch,
      found: plus(state.found, word),
      opened: opened ? plus(state.opened, word) : state.opened,
    },
    now,
  );
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'submit': {
      if (state.status !== 'playing' || state.pausedSince !== null) return state;
      const outcome = classify(state, action.word);
      const feedback = feedbackFor(state, outcome, action.word, action.cells);
      if (outcome === 'found') {
        return land(state, action.word, help(state).opens, action.now, { feedback });
      }
      if (outcome === 'bonus') {
        return { ...state, bonusFound: plus(state.bonusFound, action.word), feedback };
      }
      return { ...state, feedback };
    }

    case 'claimed': {
      if (state.status !== 'playing') return state;
      const listed = state.puzzle.listed.has(action.word);
      if (!listed && !state.puzzle.bonus.has(action.word)) return state;
      if (state.found.has(action.word) || state.bonusFound.has(action.word)) return state;

      // How a confirmed find reads: your own word, or one the other player took.
      const outcome = !action.mine ? 'taken' : listed ? 'found' : 'bonus';
      const feedback = feedbackFor(state, outcome, action.word, action.cells ?? []);
      if (!listed) {
        return { ...state, bonusFound: plus(state.bonusFound, action.word), feedback };
      }
      // Both players' finds go into the one set, because every selector on a
      // shared board asks what is *left* on it (PLAY-16). The relay's stamp is
      // the authority on whether the openings were showing, so both boards
      // record the same find the same way (PLAY-21).
      const given =
        action.mine && action.aid.asked === 'given' ? plus(state.given, action.word) : state.given;
      return land(state, action.word, action.aid.opened, action.now, { given, feedback });
    }

    case 'clock': {
      // A finished grid's clock stays stopped: it is the time it took.
      if (state.status !== 'playing') return state;
      if (action.running) {
        if (state.runningSince !== null) return state;
        /* A count the relay dated is joined where it has got to, and the
           clock is the match's rather than this page's: it starts where the
           count runs out from the play the relay banked, whatever this device
           had saved. That is what makes a reload neither a way round the count
           nor a way to move the clock (PLAY-30). Never from a moment this
           device has not reached, which would be a count longer than five. */
        if (action.countdown && action.dated) {
          const start = Math.min(action.dated.since, action.now) + COUNTDOWN_MS;
          return {
            ...state,
            elapsed: Math.floor(action.dated.playedMs / 1000),
            runningSince: start,
            countdownUntil: start > action.now ? start : null,
          };
        }
        /* A match's board arrives behind a countdown, and the clock starts
           when that runs out rather than when the board is dealt (PLAY-22). */
        const until = action.countdown ? action.now + COUNTDOWN_MS : null;
        return { ...state, runningSince: until ?? action.now, countdownUntil: until };
      }
      if (state.runningSince === null) return state;
      // Bank what has run so far, so pausing a grid mid-play never loses it.
      return {
        ...state,
        elapsed: elapsedSeconds(state, action.now),
        runningSince: null,
        countdownUntil: null,
      };
    }

    case 'reveal': {
      if (state.status !== 'playing' || state.pausedSince !== null) return state;
      // One word a grid: the second ask is refused rather than granted quietly
      // (PLAY-23).
      if (revealSpent(state)) return state;
      if (!state.puzzle.paths.has(action.word)) return state;
      return land(state, action.word, false, action.now, { given: plus(state.given, action.word) });
    }

    case 'pause': {
      if (state.status !== 'playing' || state.pausedSince !== null) return state;
      /* A pause called mid-countdown cancels it: the board comes back behind
         a fresh one when the pause lifts, not behind the remains of this one
         (PLAY-22). */
      return { ...state, pausedSince: action.now, countdownUntil: null };
    }

    case 'resume': {
      if (state.pausedSince === null) return state;
      /* The clock picks up where it stopped: the start is pushed forward by
         however long the pause lasted and by the countdown the board comes
         back behind, so the seconds in between are nobody's (PLAY-22).
         Never past the end of that countdown, which is what a player rejoining
         mid-pause needs — their clock started after the pause did, so the
         shift would otherwise land further in the future and stall them for
         the rest of it. */
      const until = action.now + COUNTDOWN_MS;
      const shift = Math.max(0, action.now - state.pausedSince) + COUNTDOWN_MS;
      const runningSince =
        state.runningSince === null ? null : Math.min(until, state.runningSince + shift);
      return {
        ...state,
        pausedSince: null,
        countdownUntil: runningSince === null ? null : until,
        runningSince,
      };
    }

    case 'turn':
      return { ...state, turns: turnBy(state.turns, action.direction) };

    case 'giveUp':
      if (state.status !== 'playing') return state;
      return {
        ...state,
        status: 'gaveUp',
        elapsed: elapsedSeconds(state, action.now),
        runningSince: null,
        countdownUntil: null,
        finishedAt: action.now,
      };

    case 'conceded':
      if (state.status !== 'playing') return state;
      /* Both boards end, and the list opens on both of them: the match is
         over, so there is nothing left for either player to hunt (PLAY-26). A
         pause goes with it, because a board behind the pause panel has ended
         where nobody can see that it has. */
      return {
        ...state,
        status: action.mine ? 'gaveUp' : 'conceded',
        elapsed: elapsedSeconds(state, action.now),
        runningSince: null,
        pausedSince: null,
        countdownUntil: null,
        finishedAt: action.now,
      };

    case 'helpSeen': {
      const seen = new Set(state.helpSeen);
      for (const key of action.keys) seen.add(key);
      return { ...state, helpSeen: seen };
    }
  }
}

/* --------------------------------------------------------------- history */

/**
 * How many states back the developer menu can step (ARCH-3). The reducer is
 * pure, so the cheapest honest undo is the state before each action rather
 * than an inverse of it; the bound is what stops an hour-long grid holding
 * every state it ever had.
 */
export const HISTORY_LIMIT = 20;

/** The game, and the states a step back returns to, most recent first. */
export interface GameHistory {
  readonly present: GameState;
  readonly past: readonly GameState[];
}

/**
 * The actions a step back undoes: the ones a player takes. Everything else is
 * the game keeping itself straight — the clock, the relay's pause, the help
 * already announced, a find the relay confirmed — and stepping back over one
 * of those would undo nothing anybody did.
 */
const UNDOABLE = new Set<GameAction['type']>(['submit', 'reveal', 'turn', 'giveUp']);

export function createHistory(present: GameState): GameHistory {
  return { present, past: [] };
}

/** `gameReducer`, with the state before each undoable action kept. */
export function historyReducer(history: GameHistory, action: GameAction): GameHistory {
  const present = gameReducer(history.present, action);
  // An action the reducer refused changed nothing, so there is nothing to
  // come back to: it would cost a step and move the screen not at all.
  if (present === history.present) return history;
  if (!UNDOABLE.has(action.type)) return { ...history, present };
  return { present, past: [history.present, ...history.past].slice(0, HISTORY_LIMIT) };
}

/**
 * A pause is the one thing a step back must not lift: the state behind it was
 * running, and restoring that would put the board back on screen while the
 * other player is away from theirs (PLAY-19).
 */
export function canUndo(history: GameHistory): boolean {
  return history.past.length > 0 && history.present.pausedSince === null;
}

export function undo(history: GameHistory): GameHistory {
  if (!canUndo(history)) return history;
  const [previous, ...rest] = history.past;
  return { present: previous, past: rest };
}

/* ------------------------------------------------------------- selectors */

export function foundCount(state: GameState): number {
  return state.puzzle.required.filter((word) => state.found.has(word)).length;
}

export function elapsedSeconds(state: GameState, now: number): number {
  if (state.runningSince === null) return state.elapsed;
  // A pause freezes the face where it stood: the reading is taken at the
  // moment the pause began, so the wait costs neither player (PLAY-19). A
  // countdown freezes it the same way, at the moment it runs out — which is
  // where the clock starts from, so the face holds still through it (PLAY-22).
  const at =
    state.pausedSince ??
    (state.countdownUntil !== null && now < state.countdownUntil ? state.countdownUntil : now);
  // now is floored to whole seconds by useElapsed but runningSince is not, so
  // a grid started mid-second can see `now` fall a second behind it: a
  // running clock still never reads less than what was already banked.
  return state.elapsed + Math.max(0, Math.floor((at - state.runningSince) / 1000));
}

/**
 * Seconds still to run on the countdown, or 0 when the board is there to play
 * (PLAY-22).
 *
 * The ceiling is what makes it read 5 the instant it starts and 1 through the
 * last second of it; the cap keeps a device whose clock jumps backwards from
 * putting a longer one on the screen. A grid that ends mid-countdown — the
 * other player clearing the board on a resume — has nothing left to count for.
 */
export function countdownLeft(state: GameState, now: number): number {
  if (state.countdownUntil === null || state.status !== 'playing') return 0;
  if (state.pausedSince !== null) return 0;
  const left = state.countdownUntil - now;
  return left <= 0 ? 0 : Math.min(COUNTDOWN_SECONDS, Math.ceil(left / 1000));
}

export function help(state: GameState): HelpState {
  return helpState(foundCount(state), state.puzzle.required.length, state.status !== 'playing');
}

/** True after this grid's one reveal has been used (PLAY-23). */
export function revealSpent(state: GameState): boolean {
  return state.given.size > 0;
}

/** A grid gives one word away and no more, so the button spends itself (PLAY-23). */
export function canReveal(state: GameState): boolean {
  return !revealSpent(state) && revealableWords(state).length > 0;
}

/** Words short enough to be given away: the long ones are the puzzle. */
export function revealableWords(state: GameState): string[] {
  if (state.status !== 'playing') return [];
  return state.puzzle.required.filter(
    (word) => word.length <= MAX_REVEAL_LENGTH && !state.found.has(word),
  );
}

export interface TileInfo {
  /** Unfound words counted once each, at the square their counted route starts
      on, so the total across the board equals the words left to find. */
  readonly starts: readonly number[];
  /** Unfound words whose counted route runs through each square (PLAY-25). */
  readonly uses: readonly number[];
  /** Squares no unfound word's route runs through: the list is done with them. */
  readonly spent: readonly boolean[];
}

export function tileInfo(state: GameState): TileInfo {
  const cells = state.puzzle.size * state.puzzle.size;
  const starts = Array<number>(cells).fill(0);
  const uses = Array<number>(cells).fill(0);

  for (const word of state.puzzle.required) {
    if (state.found.has(word)) continue;
    const path = state.puzzle.paths.get(word);
    if (path && path.length > 0) starts[path[0]]++;
    for (const cell of state.puzzle.uses.get(word) ?? []) uses[cell]++;
  }

  return {
    starts,
    uses,
    spent: Array.from({ length: cells }, (_, cell) => state.puzzle.live[cell] && uses[cell] === 0),
  };
}

export type SlotKind = 'found' | 'given' | 'exposed' | 'pending';

export interface Slot {
  readonly word: string;
  readonly kind: SlotKind;
  /** What to print: the word, or its revealed letters padded with dots. */
  readonly text: string;
}

export function slotFor(state: GameState, word: string): Slot {
  if (state.found.has(word)) {
    return { word, kind: state.given.has(word) ? 'given' : 'found', text: word };
  }
  if (state.status !== 'playing') {
    return { word, kind: 'exposed', text: word };
  }
  const auto = opening(word, help(state).opens);
  return { word, kind: 'pending', text: maskWord(word, auto.lead, auto.tail) };
}

/** The word list, grouped by length, shortest group first. */
export function slotGroups(state: GameState): { length: number; slots: Slot[]; found: number }[] {
  const groups = new Map<number, Slot[]>();
  for (const word of state.puzzle.required) {
    const slots = groups.get(word.length) ?? [];
    slots.push(slotFor(state, word));
    groups.set(word.length, slots);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([length, slots]) => ({
      length,
      slots,
      found: slots.filter((slot) => slot.kind === 'found' || slot.kind === 'given').length,
    }));
}

export function bonusSlots(state: GameState): string[] {
  return [...state.bonusFound].sort((a, b) => a.length - b.length || a.localeCompare(b));
}
