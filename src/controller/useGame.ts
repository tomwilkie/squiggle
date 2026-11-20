import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  formatGridCode,
  parseGridCode,
  randomSeed,
  rematchCode,
  type GridRef,
} from '../model/code';
import { DEFAULT_DIFFICULTY, difficultyById, isDifficultyId } from '../model/difficulties';
import {
  canUndo,
  classify,
  createGame,
  createHistory,
  gameReducer,
  help,
  historyReducer,
  restoreGame,
  revealSpent,
  revealableWords,
  toSnapshot,
  undo,
  type GameAction,
  type GameHistory,
  type GameState,
} from '../model/game';
import { claimFor, wordAt } from '../model/match';
import { aidNow } from '../model/scoring';
import type { MatchController } from './useMatch';
import { HELP_TIERS } from '../model/help';
import { generate } from '../model/generator';
import type { Cell, Difficulty, DifficultyId, Turns } from '../model/types';
import { lastDifficulty, lastGrid, loadGrid, saveGrid } from './storage';

/**
 * The state and the grid it belongs to, held together. Keeping them apart is
 * how a new grid used to inherit the last one's clock: `ref` changed a render
 * before the state built from it arrived, and the save below wrote the
 * outgoing game under the incoming grid's code, for the load to read straight
 * back in.
 */
interface Loaded {
  readonly ref: GridRef;
  readonly history: GameHistory;
}

type RootAction =
  | GameAction
  | { readonly type: 'load'; readonly ref: GridRef; readonly state: GameState }
  /** A step back for the developer menu, which is the only thing that sends it (ARCH-3). */
  | { readonly type: 'undo' };

function rootReducer(loaded: Loaded | null, action: RootAction): Loaded | null {
  /* A new grid starts a new history: the states behind it belong to a board
     that is no longer on the screen, and the stack goes with it (PLAY-15). */
  if (action.type === 'load') return { ref: action.ref, history: createHistory(action.state) };
  if (!loaded) return null;
  const history =
    action.type === 'undo' ? undo(loaded.history) : historyReducer(loaded.history, action);
  return history === loaded.history ? loaded : { ...loaded, history };
}

export interface GameController {
  readonly state: GameState | null;
  readonly building: boolean;
  readonly difficulty: Difficulty;
  readonly code: string;
  /**
   * Moves to a fresh grid, at the difficulty asked for or the one being
   * played, and returns its code: starting a match needs to name the new
   * board in the same gesture that mints it (PLAY-20).
   */
  newGrid: (difficultyId?: DifficultyId) => string;
  /**
   * The board a rematch would deal — the same difficulty, a new seed — named
   * rather than moved to (PLAY-27). In a match the other player has to be
   * carried to it, so the relay settles it before either screen leaves the
   * board it is on.
   */
  rematchCode: () => string;
  playRef: (ref: GridRef) => void;
  submit: (word: string, cells: readonly Cell[]) => void;
  /** Picks a word to give away and returns it, so the view can trace it out. */
  reveal: () => string | null;
  /**
   * Which way up the board is on this screen. In a match that is the relay's
   * word, the same for both players (PLAY-28); otherwise it is this game's own.
   */
  readonly turns: Turns;
  turn: (direction: 1 | -1) => void;
  /** Ends this board, and in a match concedes it to the other player (PLAY-26). */
  giveUp: () => void;
  /**
   * Whether there is a step back to take (ARCH-3). It is false in a match: the
   * relay log is append-only and the other player has already been told, so an
   * undo would put this screen out of step with the board both are playing.
   */
  readonly canUndo: boolean;
  undo: () => void;
}

/** Whether an outcome is a word worth claiming in a match. */
function counts(outcome: ReturnType<typeof classify>): boolean {
  return outcome === 'found' || outcome === 'bonus';
}

/** The grid code in the address bar, without its leading '#'. */
function hashCode(): string {
  return window.location.hash.replace(/^#/, '');
}

/**
 * The grid to open on first load: the URL wins, then whatever was last played —
 * unless that board was finished a while ago, when a fresh grid at the same
 * level is dealt instead (PLAY-31).
 */
function openingRef(): GridRef {
  const fromUrl = parseGridCode(hashCode());
  if (fromUrl) return fromUrl;
  const previous = lastGrid(Date.now());
  if (previous) return previous;
  const previousDifficulty = lastDifficulty();
  return {
    difficultyId:
      previousDifficulty !== null && isDifficultyId(previousDifficulty)
        ? previousDifficulty
        : DEFAULT_DIFFICULTY,
    seed: randomSeed(),
  };
}

export function useGame(
  announce: (message: string) => void,
  match: MatchController,
): GameController {
  const [loaded, dispatch] = useReducer(rootReducer, null);
  const state = loaded?.history.present ?? null;
  const [ref, setRef] = useState<GridRef>(openingRef);
  const [building, setBuilding] = useState(true);
  const announceRef = useRef(announce);
  const inMatch = useRef(match.active);
  useEffect(() => {
    announceRef.current = announce;
    inMatch.current = match.active;
  });

  /** Every route to a different grid goes through here. */
  const changeGrid = useCallback((next: GridRef) => {
    setBuilding(true);
    setRef(next);
  }, []);

  /* Building a grid blocks the thread for a moment, so let the "building"
     state paint first. A worker would need its own copy of the dictionary. */
  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(() => {
      if (!live) return;
      const difficulty = difficultyById(ref.difficultyId);
      const puzzle = generate(difficulty, ref.seed);
      if (!puzzle) {
        announceRef.current('That grid would not come out — try again');
        setBuilding(false);
        return;
      }
      const snapshot = loadGrid(ref);
      const now = Date.now();
      const built = snapshot ? restoreGame(puzzle, snapshot, now) : createGame(puzzle, now);
      /* A grid built inside a match arrives with its clock stopped, and the
         clock effect below is what starts it: that is what puts a reload
         behind the same countdown as everybody else — the one the relay dated,
         where it has got to — rather than handing the board straight back to
         whoever reloaded (PLAY-22, PLAY-30). Read from a ref
         because whether there is a match is not a reason to rebuild a grid. */
      dispatch({
        type: 'load',
        ref,
        state: inMatch.current
          ? gameReducer(built, { type: 'clock', running: false, countdown: false, now })
          : built,
      });
      setBuilding(false);
    }, 20);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [ref]);

  /* Keep the address bar on the grid being played, and follow it when a
     shared link is opened in a tab that already has the game running. */
  const code = formatGridCode(ref);
  useEffect(() => {
    /* Compare the grid code rather than the whole fragment: a match hangs a
       room on the end of it, and rewriting the fragment whole would throw the
       room away the moment the board finished building. */
    const current = parseGridCode(hashCode());
    if (!current || formatGridCode(current) !== code) window.location.hash = code;
  }, [code]);

  useEffect(() => {
    const onHashChange = (): void => {
      const target = parseGridCode(hashCode());
      if (target && formatGridCode(target) !== formatGridCode(ref)) changeGrid(target);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [changeGrid, ref]);

  /* Saved against the grid the state was built from, never the one being
     moved to: `ref` runs ahead of the state while the next grid is built. */
  useEffect(() => {
    if (loaded) saveGrid(loaded.ref, toSnapshot(loaded.history.present, Date.now()));
  }, [loaded]);

  /* Announce each tier of help the first time it opens up. */
  useEffect(() => {
    if (!state) return;
    const open = help(state);
    const fresh = HELP_TIERS.filter((tier) => open[tier.key] && !state.helpSeen.has(tier.key));
    if (!fresh.length) return;
    if (state.status === 'playing') announceRef.current(`New help: ${fresh[0].note}`);
    dispatch({ type: 'helpSeen', keys: fresh.map((tier) => tier.key) });
  }, [state]);

  /* A match's clock runs from the moment the second player arrives, not from
     the moment the grid was built: until then the board is hidden, and a
     timer that had been running while nobody could see the letters would be
     wrong for both of them (PLAY-20). The action is idempotent, so this says what
     it wants rather than tracking what it last said.

     A match's board then opens behind a countdown, and a solo one does not:
     there is nobody to be fair to, and a gate on every new grid would only be
     in the way (PLAY-22). The relay dates that count when it can, so a player
     who reloads or rejoins joins it where it has got to rather than starting
     a fresh one, and comes back to the match's clock rather than their own
     (PLAY-30). */
  const countIn = match.active ? match.countIn : null;
  useEffect(() => {
    if (!loaded) return;
    dispatch({
      type: 'clock',
      running: !match.waiting,
      countdown: match.active,
      now: Date.now(),
      dated: countIn,
    });
  }, [loaded, match.waiting, match.active, countIn]);

  /* Confirmed finds arrive here and nowhere else while a match is on. The
     cells are kept from the submission so this player's own word still
     flashes its path when the relay says it is theirs. */
  const traced = useRef(new Map<string, readonly Cell[]>());
  const applied = useRef(0);
  useEffect(() => {
    applied.current = 0;
    traced.current.clear();
  }, [loaded?.ref]);

  useEffect(() => {
    if (!loaded || !match.active) return;
    for (const event of match.events) {
      if (event.seq <= applied.current) continue;
      // A gap means something was missed; stop rather than apply out of order
      // and leave a hole in who owns what.
      if (event.seq !== applied.current + 1) break;
      applied.current = event.seq;

      const word = wordAt(loaded.history.present.puzzle, event.kind, event.index);
      if (!word) continue;
      dispatch({
        type: 'claimed',
        word,
        mine: event.player === match.me,
        aid: event.aid,
        cells: traced.current.get(word) ?? null,
        now: Date.now(),
      });
    }
  }, [loaded, match.active, match.events, match.me]);

  /* A pause is the relay's to call, and arrives here the way a confirmed find
     does: the game applies it, rather than the screen dressing itself up as
     paused while the clock runs on (PLAY-19). `match.pause.since` is when it began
     by this device's clock, counted back from how long the relay said it had
     run — so a player who rejoins mid-pause banks none of it either. */
  const paused = loaded?.history.present.pausedSince ?? null;
  const relayPause = match.active ? match.pause : null;
  useEffect(() => {
    if (!loaded) return;
    if (relayPause && paused === null) dispatch({ type: 'pause', now: relayPause.since });
    else if (!relayPause && paused !== null) dispatch({ type: 'resume', now: Date.now() });
  }, [loaded, relayPause, paused]);

  /* A concession ends both boards, and it arrives here the way a pause does:
     the relay says the match is over and the game applies it, rather than
     either screen deciding for itself (PLAY-26). `conceded.since` is when it was
     given up on by this device's clock, counted back from how long ago the
     relay said it was, so the clock stops where play stopped rather than where
     a rejoining player happened to hear about it. */
  const conceded = match.active ? match.conceded : null;
  useEffect(() => {
    if (!loaded || !conceded) return;
    dispatch({ type: 'conceded', mine: conceded.by === match.me, now: conceded.since });
  }, [loaded, conceded, match.me]);

  /** In a match nothing commits locally: it is sent, and the relay decides. */
  const submit = useCallback(
    (word: string, cells: readonly Cell[]) => {
      const current = loaded?.history.present;
      // Nothing is sent into a pause: the relay would refuse it anyway (PLAY-19).
      if (current && current.pausedSince !== null) return;
      const claim =
        current && match.active && current.status === 'playing' && counts(classify(current, word))
          ? claimFor(current.puzzle, word, aidNow(current, word))
          : null;
      if (claim) {
        traced.current.set(word, cells);
        match.claim(claim);
        return;
      }
      dispatch({ type: 'submit', word, cells, now: Date.now() });
    },
    [loaded, match],
  );

  const newGrid = useCallback(
    (difficultyId?: DifficultyId): string => {
      const next = { difficultyId: difficultyId ?? ref.difficultyId, seed: randomSeed() };
      changeGrid(next);
      return formatGridCode(next);
    },
    [changeGrid, ref.difficultyId],
  );

  /* The seed is dealt the way `newGrid` deals one, and the difficulty is the
     one being played: a rematch is this game again rather than another one. */
  const nextCode = useCallback(() => rematchCode(ref, randomSeed()), [ref]);

  const reveal = useCallback((): string | null => {
    if (!state) return null;
    // Nothing is revealed into a pause either (PLAY-19).
    if (state.pausedSince !== null) return null;
    // A grid gives one word away, and the button says so once it is gone
    // (PLAY-23).
    if (revealSpent(state)) {
      announceRef.current('You have had your one reveal on this grid');
      return null;
    }
    const pool = revealableWords(state);
    if (!pool.length) {
      announceRef.current('No short words left to reveal');
      return null;
    }
    const word = pool[Math.floor(Math.random() * pool.length)];
    // In a match even a given word goes through the relay, or the other
    // player would never see the slot close.
    if (match.active) {
      const claim = claimFor(state.puzzle, word, { asked: 'given', opened: help(state).opens });
      if (claim) {
        match.claim(claim);
        return word;
      }
    }
    dispatch({ type: 'reveal', word, now: Date.now() });
    return word;
  }, [state, match]);

  /* In a match the board is one board, turned for both players by whichever
     of them presses: the turn goes to the relay, and the board turns on both
     screens when it answers, the way a pause lands (PLAY-28). A relay that
     has never said which way up the board is does not share it, so the turn
     stays on this screen as it always did (ARCH-5). */
  const shared = match.active ? match.turns : null;
  const turn = useCallback(
    (direction: 1 | -1) => {
      if (shared !== null) {
        match.askToTurn(direction);
        return;
      }
      dispatch({ type: 'turn', direction });
    },
    [match, shared],
  );
  const giveUp = useCallback(() => {
    /* In a match, giving up concedes it: the relay is told, and that is what
       ends the other player's board and hands them the win (PLAY-26). This board
       ends here and now all the same, rather than waiting on an answer the way
       a claim and a pause do — a forfeit is the one thing the relay cannot
       refuse, and a build talking to a relay that has never heard of a
       concession must still be able to stop playing (ARCH-5). */
    if (match.active) match.concede();
    dispatch({ type: 'giveUp', now: Date.now() });
  }, [match]);
  const stepBack = useCallback(() => {
    dispatch({ type: 'undo' });
  }, []);

  return {
    state,
    building,
    difficulty: difficultyById(ref.difficultyId),
    code,
    newGrid,
    rematchCode: nextCode,
    playRef: changeGrid,
    submit,
    reveal,
    turns: shared ?? state?.turns ?? 0,
    turn,
    giveUp,
    /* Never in a match: see the field on GameController for why (ARCH-3). */
    canUndo: !match.active && loaded !== null && canUndo(loaded.history),
    undo: stepBack,
  };
}
