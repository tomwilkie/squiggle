import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { formatGridCode, parseGridCode, randomSeed, type GridRef } from '../model/code';
import { DEFAULT_DIFFICULTY, difficultyById, isDifficultyId } from '../model/difficulties';
import {
  createGame,
  gameReducer,
  help,
  restoreGame,
  revealableWords,
  toSnapshot,
  type GameAction,
  type GameState,
} from '../model/game';
import { HELP_TIERS } from '../model/help';
import { generate } from '../model/generator';
import type { Cell, Difficulty, DifficultyId } from '../model/types';
import { lastDifficulty, lastGrid, loadGrid, saveGrid, unfinishedGrid } from './storage';

/**
 * The state and the grid it belongs to, held together. Keeping them apart is
 * how a new grid used to inherit the last one's clock: `ref` changed a render
 * before the state built from it arrived, and the save below wrote the
 * outgoing game under the incoming grid's code, for the load to read straight
 * back in.
 */
interface Loaded {
  readonly ref: GridRef;
  readonly state: GameState;
}

type RootAction =
  GameAction | { readonly type: 'load'; readonly ref: GridRef; readonly state: GameState };

function rootReducer(loaded: Loaded | null, action: RootAction): Loaded | null {
  if (action.type === 'load') return { ref: action.ref, state: action.state };
  if (!loaded) return loaded;
  const state = gameReducer(loaded.state, action);
  return state === loaded.state ? loaded : { ...loaded, state };
}

export interface GameController {
  readonly state: GameState | null;
  readonly building: boolean;
  readonly difficulty: Difficulty;
  readonly code: string;
  newGrid: (difficultyId?: DifficultyId) => void;
  chooseDifficulty: (difficultyId: DifficultyId) => void;
  playRef: (ref: GridRef) => void;
  submit: (word: string, cells: readonly Cell[]) => void;
  hint: () => void;
  /** Picks a word to give away and returns it, so the view can trace it out. */
  reveal: () => string | null;
  turn: (direction: 1 | -1) => void;
  giveUp: () => void;
}

/** The grid to open on first load: the URL wins, then whatever was last played. */
function openingRef(): GridRef {
  const fromUrl = parseGridCode(window.location.hash.replace(/^#/, ''));
  if (fromUrl) return fromUrl;
  const previous = lastGrid();
  if (previous) return previous;
  const previousDifficulty = lastDifficulty();
  return {
    difficultyId: isDifficultyId(previousDifficulty ?? '')
      ? (previousDifficulty as DifficultyId)
      : DEFAULT_DIFFICULTY,
    seed: randomSeed(),
  };
}

export function useGame(announce: (message: string) => void): GameController {
  const [loaded, dispatch] = useReducer(rootReducer, null);
  const state = loaded?.state ?? null;
  const [ref, setRef] = useState<GridRef>(openingRef);
  const [building, setBuilding] = useState(true);
  const announceRef = useRef(announce);
  useEffect(() => {
    announceRef.current = announce;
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
      dispatch({
        type: 'load',
        ref,
        state: snapshot ? restoreGame(puzzle, snapshot, now) : createGame(puzzle, now),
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
    if (window.location.hash.replace(/^#/, '') !== code) window.location.hash = code;
  }, [code]);

  useEffect(() => {
    const onHashChange = (): void => {
      const target = parseGridCode(window.location.hash.replace(/^#/, ''));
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
    if (loaded) saveGrid(loaded.ref, toSnapshot(loaded.state, Date.now()));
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

  const newGrid = useCallback(
    (difficultyId?: DifficultyId) => {
      changeGrid({ difficultyId: difficultyId ?? ref.difficultyId, seed: randomSeed() });
    },
    [changeGrid, ref.difficultyId],
  );

  /** Picking a difficulty picks up the last unfinished grid you had there. */
  const chooseDifficulty = useCallback(
    (difficultyId: DifficultyId) => {
      changeGrid(unfinishedGrid(difficultyId) ?? { difficultyId, seed: randomSeed() });
    },
    [changeGrid],
  );

  const reveal = useCallback((): string | null => {
    if (!state) return null;
    const pool = revealableWords(state);
    if (!pool.length) {
      announceRef.current('No short words left to reveal');
      return null;
    }
    const word = pool[Math.floor(Math.random() * pool.length)];
    dispatch({ type: 'reveal', word, now: Date.now() });
    return word;
  }, [state]);

  return {
    state,
    building,
    difficulty: difficultyById(ref.difficultyId),
    code,
    newGrid,
    chooseDifficulty,
    playRef: changeGrid,
    submit: useCallback((word, cells) => {
      dispatch({ type: 'submit', word, cells, now: Date.now() });
    }, []),
    hint: useCallback(() => {
      dispatch({ type: 'hint' });
    }, []),
    reveal,
    turn: useCallback((direction) => {
      dispatch({ type: 'turn', direction });
    }, []),
    giveUp: useCallback(() => {
      dispatch({ type: 'giveUp', now: Date.now() });
    }, []),
  };
}
