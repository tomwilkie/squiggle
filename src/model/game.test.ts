import { beforeEach, describe, expect, it } from 'vitest';
import {
  bonusSlots,
  canHint,
  createGame,
  elapsedSeconds,
  foundCount,
  gameReducer,
  help,
  restoreGame,
  revealableWords,
  slotFor,
  slotGroups,
  tileInfo,
  toSnapshot,
  type GameState,
} from './game';
import { buildPuzzle } from './testFixtures';
import type { Puzzle } from './types';

const puzzle = buildPuzzle('medium', 20260231);
const T0 = 1_700_000_000_000;

const play = (state: GameState, word: string, now = T0) =>
  gameReducer(state, { type: 'submit', word, cells: [...(puzzle.paths.get(word) ?? [])], now });

const playAll = (state: GameState, words: readonly string[]) =>
  words.reduce((current, word) => play(current, word), state);

describe('the fixture grid', () => {
  it('is the one the tests were written against', () => {
    expect(puzzle.anchor).toBe('exclusive');
    expect(puzzle.required.length).toBe(32);
    expect(puzzle.unlisted.size).toBeGreaterThan(0);
    expect(puzzle.bonus.size).toBeGreaterThan(0);
  });
});

describe('a find the relay confirmed (R30)', () => {
  let state: GameState;
  beforeEach(() => (state = createGame(puzzle, T0)));

  const claimed = (word: string, mine: boolean, aid: 'none' | 'given' = 'none') =>
    gameReducer(state, { type: 'claimed', word, mine, aid, cells: null, now: T0 });

  it('counts the other player\u2019s word towards the board, not towards you', () => {
    const next = claimed(puzzle.required[0], false);
    expect(next.found.has(puzzle.required[0])).toBe(true);
    expect(next.feedback?.outcome).toBe('taken');
  });

  it('reads as an ordinary find when it is yours', () => {
    expect(claimed(puzzle.required[0], true).feedback?.outcome).toBe('found');
  });

  it('keeps a word you revealed marked as revealed', () => {
    const next = claimed(puzzle.required[0], true, 'given');
    expect(next.given.has(puzzle.required[0])).toBe(true);
  });

  it('does not mark their reveal as yours', () => {
    expect(claimed(puzzle.required[0], false, 'given').given.size).toBe(0);
  });

  it('lands a bonus word as a bonus, whoever claimed it', () => {
    const bonus = [...puzzle.bonus][0];
    expect(claimed(bonus, true).bonusFound.has(bonus)).toBe(true);
    expect(claimed(bonus, true).feedback?.outcome).toBe('bonus');
    const theirs = claimed(bonus, false);
    expect(theirs.bonusFound.has(bonus)).toBe(true);
    expect(theirs.feedback?.outcome).toBe('taken');
    expect(theirs.found.size).toBe(0);
  });

  it('ignores an index this grid does not have', () => {
    expect(claimed('notaword', true)).toBe(state);
  });

  it('changes nothing for a word already in', () => {
    const once = claimed(puzzle.required[0], true);
    const twice = gameReducer(once, {
      type: 'claimed',
      word: puzzle.required[0],
      mine: false,
      aid: 'none',
      cells: null,
      now: T0,
    });
    expect(twice).toBe(once);
  });

  it('clears the grid when the last word goes in, whoever got it', () => {
    const all = puzzle.required.reduce(
      (current, word, index) =>
        gameReducer(current, {
          type: 'claimed',
          word,
          mine: index % 2 === 0,
          aid: 'none',
          cells: null,
          now: T0,
        }),
      state,
    );
    expect(all.status).toBe('cleared');
  });
});

describe('submitting a word', () => {
  let state: GameState;
  beforeEach(() => (state = createGame(puzzle, T0)));

  it('counts a listed word once', () => {
    const first = play(state, puzzle.required[0]);
    expect(first.feedback?.outcome).toBe('found');
    expect(foundCount(first)).toBe(1);

    const again = play(first, puzzle.required[0]);
    expect(again.feedback?.outcome).toBe('duplicate');
    expect(foundCount(again)).toBe(1);
  });

  it('keeps bonus words off the list', () => {
    const bonus = [...puzzle.bonus][0];
    const next = play(state, bonus);
    expect(next.feedback?.outcome).toBe('bonus');
    expect(foundCount(next)).toBe(0);
    expect(bonusSlots(next)).toContain(bonus);
  });

  it('tells a non-word apart from a word that is not on the grid', () => {
    expect(play(state, 'zzzz').feedback?.outcome).toBe('notAWord');
    expect(play(state, 'quiz').feedback?.outcome).toBe('notOnGrid');
  });

  it('accepts a word too rare for the list without scoring it', () => {
    const rare = [...puzzle.unlisted][0];
    const next = play(state, rare);
    expect(next.feedback?.outcome).toBe('notListed');
    expect(foundCount(next)).toBe(0);
    expect(next.bonusFound.size).toBe(0);
  });

  it('refuses anything under four letters', () => {
    expect(play(state, 'ion').feedback?.outcome).toBe('tooShort');
  });

  it('registers repeats, so the view can react to each one', () => {
    const once = play(state, 'zzzz');
    const twice = play(once, 'zzzz');
    expect(twice.feedback?.id).toBe((once.feedback?.id ?? 0) + 1);
  });

  it('clears the grid and stops the clock once every word is in', () => {
    const done = playAll(state, puzzle.required);
    expect(done.status).toBe('cleared');
    expect(done.runningSince).toBeNull();
    expect(elapsedSeconds(done, T0 + 60_000)).toBe(elapsedSeconds(done, T0));
  });

  it('is ignored once the grid is over', () => {
    const over = gameReducer(state, { type: 'giveUp', now: T0 });
    expect(play(over, puzzle.required[0])).toBe(over);
  });
});

describe('help you ask for', () => {
  const state = createGame(puzzle, T0);

  it('reveals a letter beyond whatever the list already shows', () => {
    const hinted = gameReducer(state, { type: 'hint' });
    const word = [...hinted.hinted.keys()][0];
    expect(hinted.hints).toBe(1);
    expect(slotFor(hinted, word).text[0]).toBe(word[0]);
    expect(slotFor(hinted, word).hinted).toBe(true);
  });

  it('only offers short words to reveal', () => {
    expect(revealableWords(state).every((word) => word.length <= 6)).toBe(true);
    expect(revealableWords(state).length).toBeGreaterThan(0);
  });

  it('counts a revealed word as found, but marks it as given', () => {
    const word = revealableWords(state)[0];
    const next = gameReducer(state, { type: 'reveal', word, now: T0 });
    expect(foundCount(next)).toBe(1);
    expect(slotFor(next, word).kind).toBe('given');
  });

  it('offers a hint while there is a word left, and not once the grid is over', () => {
    expect(canHint(state)).toBe(true);
    expect(canHint(gameReducer(state, { type: 'giveUp', now: T0 }))).toBe(false);
    expect(canHint(playAll(state, puzzle.required))).toBe(false);
  });

  it('shows every word once you give up', () => {
    const over = gameReducer(state, { type: 'giveUp', now: T0 });
    expect(slotFor(over, puzzle.required[0]).kind).toBe('exposed');
    expect(slotFor(over, puzzle.required[0]).text).toBe(puzzle.required[0]);
  });
});

describe('help that arrives on its own', () => {
  const state = createGame(puzzle, T0);

  it('is closed at the start', () => {
    expect(help(state).starts).toBe(false);
    expect(slotFor(state, puzzle.required[0]).text).toMatch(/^•+$/);
  });

  it('opens the word list two thirds of the way in', () => {
    const far = playAll(
      state,
      puzzle.required.slice(0, Math.ceil((puzzle.required.length * 2) / 3)),
    );
    const word = puzzle.required.find((w) => !far.found.has(w) && w.length >= 9);
    expect(help(far).opens).toBe(true);
    if (word)
      expect(slotFor(far, word).text).toBe(
        `${word.slice(0, 2)}${'•'.repeat(word.length - 4)}${word.slice(-2)}`,
      );
  });

  it('counts only the words still to find, and fades letters when done with them', () => {
    const before = tileInfo(state);
    expect(before.spent.some(Boolean)).toBe(false);
    expect(before.starts.reduce((a, b) => a + b, 0)).toBe(puzzle.required.length);

    const after = tileInfo(playAll(state, [puzzle.required[0]]));
    expect(after.starts.reduce((a, b) => a + b, 0)).toBe(
      before.starts.reduce((a, b) => a + b, 0) - 1,
    );
  });

  it('counts a word with more than one route once, at its canonical start', () => {
    // A tiny fake grid where "word" is traceable from both opposite corners.
    const fakePuzzle: Puzzle = {
      ...puzzle,
      size: 2,
      live: [true, true, true, true],
      required: ['word'],
      listed: new Set(['word']),
      paths: new Map([['word', [0, 1, 2, 3]]]),
      starts: new Map([['word', [0, 3]]]),
      uses: new Map([['word', [0, 1, 2, 3]]]),
    };
    const info = tileInfo(createGame(fakePuzzle, T0));
    expect(info.starts.reduce((a, b) => a + b, 0)).toBe(1);
    expect(info.starts[0]).toBe(1);
    expect(info.starts[3]).toBe(0);
  });

  it('fades the whole board once the list is done', () => {
    const done = playAll(state, puzzle.required);
    const info = tileInfo(done);
    expect(info.spent.filter(Boolean).length).toBe(puzzle.live.filter(Boolean).length);
  });
});

describe('turning the board', () => {
  it('cycles through four quarter turns', () => {
    let state = createGame(puzzle, T0);
    for (let i = 0; i < 4; i++) state = gameReducer(state, { type: 'turn', direction: 1 });
    expect(state.turns).toBe(0);
    expect(gameReducer(state, { type: 'turn', direction: -1 }).turns).toBe(3);
  });
});

describe('snapshots', () => {
  it('survive a round trip', () => {
    let state = playAll(createGame(puzzle, T0), puzzle.required.slice(0, 3));
    state = gameReducer(state, { type: 'hint' });
    state = gameReducer(state, { type: 'turn', direction: 1 });
    state = play(state, [...puzzle.bonus][0]);

    const restored = restoreGame(puzzle, toSnapshot(state, T0 + 5000), T0 + 5000);
    expect([...restored.found]).toEqual([...state.found]);
    expect([...restored.bonusFound]).toEqual([...state.bonusFound]);
    expect(restored.turns).toBe(state.turns);
    expect(restored.hints).toBe(state.hints);
    expect(restored.elapsed).toBe(5);
    expect(slotGroups(restored).map((g) => g.found)).toEqual(slotGroups(state).map((g) => g.found));
  });

  it('keep a revealed word marked as revealed, so it still reports separately', () => {
    const state = createGame(puzzle, T0);
    const word = revealableWords(state)[0];
    const revealed = gameReducer(state, { type: 'reveal', word, now: T0 });
    const restored = restoreGame(puzzle, toSnapshot(revealed, T0), T0);
    expect([...restored.given]).toEqual([word]);
    expect(slotFor(restored, word).kind).toBe('given');
  });

  it('remember that a grid was given up on', () => {
    const over = gameReducer(createGame(puzzle, T0), { type: 'giveUp', now: T0 });
    expect(restoreGame(puzzle, toSnapshot(over, T0), T0).status).toBe('gaveUp');
  });

  it('do not re-announce help that was already unlocked', () => {
    const restored = restoreGame(puzzle, toSnapshot(createGame(puzzle, T0), T0), T0);
    expect([...restored.helpSeen].sort()).toEqual(['opens', 'starts', 'uses']);
  });
});

describe('an announcement', () => {
  it('is marked seen once, and stays seen as the next tier arrives', () => {
    const state = createGame(puzzle, T0);
    const starts = gameReducer(state, { type: 'helpSeen', keys: ['starts'] });
    expect([...starts.helpSeen]).toEqual(['starts']);
    const both = gameReducer(starts, { type: 'helpSeen', keys: ['uses'] });
    expect([...both.helpSeen].sort()).toEqual(['starts', 'uses']);
  });
});

describe('the clock', () => {
  it('never goes negative when the floored wall clock lands a second behind runningSince', () => {
    // useElapsed floors Date.now() to whole seconds, but runningSince keeps
    // millisecond precision, so a grid started mid-second sees `now` less
    // than `runningSince` for up to a second after it starts.
    const state = createGame(puzzle, T0 + 750);
    expect(elapsedSeconds(state, T0)).toBe(0);
  });
});

/* A match deals a hidden board and holds its clock until the second player
   arrives, so the timer measures the race rather than the wait (R36). */
describe('holding the clock (R36)', () => {
  const clock = (state: GameState, running: boolean, now: number) =>
    gameReducer(state, { type: 'clock', running, now });

  it('stops it where it stands, and it stays stopped however long the wait', () => {
    const held = clock(createGame(puzzle, T0), false, T0);
    expect(held.runningSince).toBeNull();
    expect(elapsedSeconds(held, T0 + 600_000)).toBe(0);
  });

  it('starts it from zero when the second player arrives', () => {
    const held = clock(createGame(puzzle, T0), false, T0);
    const started = clock(held, true, T0 + 600_000);
    expect(elapsedSeconds(started, T0 + 600_000)).toBe(0);
    expect(elapsedSeconds(started, T0 + 600_000 + 90_000)).toBe(90);
  });

  it('is idempotent, so a caller can say what it wants every render', () => {
    const running = createGame(puzzle, T0);
    expect(clock(running, true, T0 + 5_000)).toBe(running);
    const held = clock(running, false, T0);
    expect(clock(held, false, T0 + 5_000)).toBe(held);
  });

  it('banks what has already run rather than losing it', () => {
    const held = clock(createGame(puzzle, T0), false, T0 + 30_000);
    expect(elapsedSeconds(held, T0 + 90_000)).toBe(30);
    const again = clock(held, true, T0 + 90_000);
    expect(elapsedSeconds(again, T0 + 100_000)).toBe(40);
  });

  it("leaves a finished grid's clock alone: it is the time it took", () => {
    const done = playAll(createGame(puzzle, T0), puzzle.required);
    expect(done.status).toBe('cleared');
    expect(clock(done, true, T0 + 60_000)).toBe(done);
  });
});
