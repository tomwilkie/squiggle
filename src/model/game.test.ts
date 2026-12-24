import { beforeEach, describe, expect, it } from 'vitest';
import {
  COUNTDOWN_MS,
  COUNTDOWN_SECONDS,
  HISTORY_LIMIT,
  bonusSlots,
  canReveal,
  canUndo,
  countdownLeft,
  createGame,
  createHistory,
  elapsedSeconds,
  foundCount,
  gameReducer,
  help,
  historyReducer,
  restoreGame,
  revealableWords,
  revealSpent,
  slotFor,
  slotGroups,
  tileInfo,
  toSnapshot,
  undo,
  type GameHistory,
  type GameState,
} from './game';
import { UNAIDED } from './scoring';
import { buildPuzzle } from './testFixtures';
import type { Puzzle } from './types';
import type { Aid } from './wire';

const puzzle = buildPuzzle('medium', 20260231);
const T0 = 1_700_000_000_000;

/** A word the other side's _Reveal a word_ handed over. */
const GIVEN: Aid = { asked: 'given', opened: false };

const play = (state: GameState, word: string, now = T0) =>
  gameReducer(state, { type: 'submit', word, cells: [...(puzzle.paths.get(word) ?? [])], now });

const playAll = (state: GameState, words: readonly string[]) =>
  words.reduce((current, word) => play(current, word), state);

const clock = (state: GameState, running: boolean, now: number, countdown = false) =>
  gameReducer(state, { type: 'clock', running, countdown, now });

const pause = (state: GameState, now: number) => gameReducer(state, { type: 'pause', now });
const resume = (state: GameState, now: number) => gameReducer(state, { type: 'resume', now });

describe('the fixture grid', () => {
  it('is the one the tests were written against', () => {
    expect(puzzle.anchor).toBe('exclusive');
    expect(puzzle.required.length).toBe(32);
    expect(puzzle.unlisted.size).toBeGreaterThan(0);
    expect(puzzle.bonus.size).toBeGreaterThan(0);
  });
});

describe('a find the relay confirmed (PLAY-16)', () => {
  let state: GameState;
  beforeEach(() => (state = createGame(puzzle, T0)));

  const claimed = (word: string, mine: boolean, aid: Aid = UNAIDED) =>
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
    const next = claimed(puzzle.required[0], true, GIVEN);
    expect(next.given.has(puzzle.required[0])).toBe(true);
  });

  it('does not mark their reveal as yours', () => {
    expect(claimed(puzzle.required[0], false, GIVEN).given.size).toBe(0);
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
      aid: UNAIDED,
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
          aid: UNAIDED,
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

  it('orders the bonus words shortest first, then alphabetically', () => {
    // Played longest-first, so a list that merely kept insertion order fails.
    const played = ['lucile', 'elvis', 'clive', 'cecil', 'luvs', 'luis', 'levi', 'lesa', 'excl'];
    expect(bonusSlots(playAll(state, played))).toEqual([
      'excl',
      'lesa',
      'levi',
      'luis',
      'luvs',
      'cecil',
      'clive',
      'elvis',
      'lucile',
    ]);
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
    expect([once.feedback?.id, twice.feedback?.id]).toEqual([1, 2]);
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

  it('only offers short words to reveal', () => {
    const offered = revealableWords(state);
    expect(puzzle.required.filter((word) => !offered.includes(word))).toEqual([
      'exclusive',
      'seclusive',
    ]);
  });

  it('counts a revealed word as found, but marks it as given', () => {
    const word = revealableWords(state)[0];
    const next = gameReducer(state, { type: 'reveal', word, now: T0 });
    expect(foundCount(next)).toBe(1);
    expect(slotFor(next, word).kind).toBe('given');
  });

  it('hands over one word a grid, and refuses a second (PLAY-23)', () => {
    const first = revealableWords(state)[0];
    const once = gameReducer(state, { type: 'reveal', word: first, now: T0 });
    expect(revealSpent(once)).toBe(true);
    const second = revealableWords(once)[0];
    expect(second).toBeTruthy();
    const twice = gameReducer(once, { type: 'reveal', word: second, now: T0 + 1000 });
    expect(twice).toBe(once);
    expect([...twice.given]).toEqual([first]);
    expect(foundCount(twice)).toBe(1);
  });

  it('offers a reveal until one is used, and not after (PLAY-23)', () => {
    expect(revealSpent(state)).toBe(false);
    expect(canReveal(state)).toBe(true);
    const word = revealableWords(state)[0];
    expect(canReveal(gameReducer(state, { type: 'reveal', word, now: T0 }))).toBe(false);
    expect(canReveal(gameReducer(state, { type: 'giveUp', now: T0 }))).toBe(false);
  });

  it('shows every word once you give up', () => {
    const over = gameReducer(state, { type: 'giveUp', now: T0 });
    expect(slotFor(over, puzzle.required[0]).kind).toBe('exposed');
    expect(slotFor(over, puzzle.required[0]).text).toBe(puzzle.required[0]);
  });
});

describe('what the openings were showing when a word went in (PLAY-21)', () => {
  const OPENS_AT = Math.ceil(puzzle.required.length * (2 / 3));
  const NINES = ['exclusive', 'seclusive'];
  /** `count` words off the list, keeping the two nine-letter ones back. */
  const upTo = (count: number) => puzzle.required.filter((w) => !NINES.includes(w)).slice(0, count);

  it('stamps the finds made after the openings show, and leaves the rest alone', () => {
    const early = play(createGame(puzzle, T0), 'exclusive');
    expect(early.opened.has('exclusive')).toBe(false);

    const open = playAll(early, upTo(OPENS_AT));
    expect(help(open).opens).toBe(true);
    // The stamp goes on as the find lands, so playing on never moves it.
    expect(open.opened.has('exclusive')).toBe(false);
    expect(play(open, 'seclusive').opened.has('seclusive')).toBe(true);
  });

  it('takes a match find from the relay stamp, not from its own board', () => {
    const cold = createGame(puzzle, T0);
    const claimed = (opened: boolean) =>
      gameReducer(cold, {
        type: 'claimed',
        word: 'exclusive',
        mine: true,
        aid: { asked: 'none', opened },
        cells: null,
        now: T0,
      });
    expect(claimed(true).opened.has('exclusive')).toBe(true);
    expect(claimed(false).opened.has('exclusive')).toBe(false);
  });

  it('carries the stamps through a save and a reload', () => {
    const late = play(playAll(createGame(puzzle, T0), upTo(OPENS_AT)), 'exclusive');
    const back = restoreGame(puzzle, toSnapshot(late, T0), T0);
    expect(back.opened).toEqual(late.opened);
  });
});

describe('help that arrives on its own', () => {
  const state = createGame(puzzle, T0);

  it('is closed at the start', () => {
    expect(help(state).starts).toBe(false);
    expect(slotFor(state, puzzle.required[0]).text).toMatch(/^•+$/);
  });

  it('opens the word list two thirds of the way in', () => {
    // 22 of the 32: two thirds, rounded up.
    const far = playAll(state, puzzle.required.slice(0, 22));
    expect(help(far).opens).toBe(true);
    expect(slotFor(far, 'seclusive').text).toBe('se•••••ve');
  });

  it('counts only the words still to find, and fades letters when done with them', () => {
    const before = tileInfo(state);
    const startsBefore = before.starts.reduce((a, b) => a + b, 0);
    expect(before.spent.some(Boolean)).toBe(false);
    expect(startsBefore).toBe(32);

    const after = tileInfo(playAll(state, [puzzle.required[0]]));
    expect(after.starts.reduce((a, b) => a + b, 0)).toBe(31);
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
      starts: new Map([['word', [0]]]),
      uses: new Map([['word', [0, 1, 2, 3]]]),
    };
    const info = tileInfo(createGame(fakePuzzle, T0));
    expect(info.starts.reduce((a, b) => a + b, 0)).toBe(1);
    expect(info.starts[0]).toBe(1);
    expect(info.starts[3]).toBe(0);
  });

  /* Words this grid can spell more than one way, with the squares only the
     other routes touch — the redundancy PLAY-25 is about. */
  it.each([
    ['clue', [15]],
    ['exec', [1]],
    ['ices', [9]],
    ['lice', [9, 12]],
    ['sics', [9]],
    ['vice', [9, 12]],
    ['execs', [1]],
    ['slice', [9, 12]],
    ['vices', [9]],
    ['slices', [9]],
    ['exclusive', [12]],
  ])(
    'fades a letter only another route of %s runs through, when it is the last word (PLAY-25)',
    (word, stray) => {
      const last = playAll(
        createGame(puzzle, T0),
        puzzle.required.filter((other) => other !== word),
      );
      const info = tileInfo(last);
      expect(stray.map((cell) => info.uses[cell])).toEqual(stray.map(() => 0));
      expect(stray.map((cell) => info.spent[cell])).toEqual(stray.map(() => true));
      expect((puzzle.paths.get(word) ?? []).filter((cell) => info.spent[cell])).toEqual([]);
    },
  );

  it('takes a word traced by a route the board does not count (PLAY-25)', () => {
    // The board counts clue as 9, 14, 10, 5; this is its other route.
    const other = [9, 14, 10, 15];
    const state = gameReducer(createGame(puzzle, T0), {
      type: 'submit',
      word: 'clue',
      cells: other,
      now: T0,
    });
    expect(state.feedback?.outcome).toBe('found');
    expect(state.found.has('clue')).toBe(true);
    // The flash follows the route the player drew, not the counted one.
    expect(state.feedback?.cells).toEqual(other);
  });

  it('fades the whole board once the list is done', () => {
    const done = playAll(state, puzzle.required);
    const info = tileInfo(done);
    expect(info.spent.filter(Boolean).length).toBe(puzzle.live.filter(Boolean).length);
  });
});

describe('turning the board', () => {
  it('cycles through four quarter turns', () => {
    const quarter = (state: GameState) => gameReducer(state, { type: 'turn', direction: 1 });
    const once = quarter(createGame(puzzle, T0));
    expect(once.turns).toBe(1);
    expect(quarter(quarter(quarter(once))).turns).toBe(0);
    expect(gameReducer(createGame(puzzle, T0), { type: 'turn', direction: -1 }).turns).toBe(3);
  });
});

describe('snapshots', () => {
  it('survive a round trip', () => {
    let state = playAll(createGame(puzzle, T0), puzzle.required.slice(0, 3));
    state = gameReducer(state, { type: 'turn', direction: 1 });
    state = play(state, [...puzzle.bonus][0]);

    const restored = restoreGame(puzzle, toSnapshot(state, T0 + 5000), T0 + 5000);
    expect([...restored.found]).toEqual([...state.found]);
    expect([...restored.bonusFound]).toEqual([...state.bonusFound]);
    expect(restored.turns).toBe(state.turns);
    expect(restored.elapsed).toBe(5);
    expect(slotGroups(restored).map((g) => g.found)).toEqual(slotGroups(state).map((g) => g.found));
  });

  /**
   * A snapshot written before hints were taken out (PLAY-24) carries `hints` and
   * `hinted`. Restoring reads the fields it knows and walks past the rest, so
   * a grid left mid-play comes back rather than being thrown away.
   */
  it('restore a snapshot written while the game still had hints', () => {
    const state = playAll(createGame(puzzle, T0), puzzle.required.slice(0, 2));
    const old = { ...toSnapshot(state, T0), hinted: { [puzzle.required[3]]: 2 }, hints: 4 };

    const restored = restoreGame(puzzle, old, T0);
    expect([...restored.found]).toEqual([...state.found]);
    expect(slotFor(restored, puzzle.required[3]).kind).toBe('pending');
  });

  /**
   * A word can stop being one to find between a save and a restore, as the
   * contractions did (PLAY-35). It moves to the bonuses: left among the finds it
   * would stand in for a listed word, and the board would end one word early.
   */
  it('move a found word that is only a bonus now, so it does not finish the list', () => {
    const contraction = [...puzzle.bonus][0];
    const state = playAll(createGame(puzzle, T0), puzzle.required.slice(1));
    const saved = toSnapshot(state, T0);
    const old = { ...saved, found: [...saved.found, contraction] };

    const restored = restoreGame(puzzle, old, T0);
    expect([...restored.found]).toEqual([...state.found]);
    expect([...restored.bonusFound]).toEqual([contraction]);
    expect(restored.status).toBe('playing');
  });

  it('keep a revealed word marked as revealed, so it still reports separately', () => {
    const state = createGame(puzzle, T0);
    const word = revealableWords(state)[0];
    const revealed = gameReducer(state, { type: 'reveal', word, now: T0 });
    const restored = restoreGame(puzzle, toSnapshot(revealed, T0), T0);
    expect([...restored.given]).toEqual([word]);
    expect(slotFor(restored, word).kind).toBe('given');
    // A reload does not hand back the one reveal a grid gets (PLAY-23).
    expect(canReveal(restored)).toBe(false);
  });

  it('remember that a grid was given up on', () => {
    const over = gameReducer(createGame(puzzle, T0), { type: 'giveUp', now: T0 });
    expect(restoreGame(puzzle, toSnapshot(over, T0), T0).status).toBe('gaveUp');
  });

  /**
   * When a board ended is what a bare visit reads to decide whether to come
   * back to it (PLAY-31), so it is stamped at the moment it ends, whichever way
   * it ends, and a restore keeps the stamp rather than moving it to now.
   */
  it('carry when the board ended, and keep it across a restore', () => {
    const playing = playAll(createGame(puzzle, T0), puzzle.required.slice(0, 3));
    expect(playing.finishedAt).toBeNull();
    expect(toSnapshot(playing, T0 + 5000).finishedAt).toBeNull();

    const cleared = playAll(playing, puzzle.required.slice(3));
    expect(cleared.status).toBe('cleared');
    expect(cleared.finishedAt).toBe(T0);
    expect(restoreGame(puzzle, toSnapshot(cleared, T0 + 5000), T0 + 5000).finishedAt).toBe(T0);

    const abandoned = gameReducer(playing, { type: 'giveUp', now: T0 + 1000 });
    expect(abandoned.finishedAt).toBe(T0 + 1000);
    expect(restoreGame(puzzle, toSnapshot(abandoned, T0 + 5000), T0 + 5000).finishedAt).toBe(
      T0 + 1000,
    );

    const conceded = gameReducer(playing, { type: 'conceded', mine: false, now: T0 + 2000 });
    expect(conceded.finishedAt).toBe(T0 + 2000);
  });

  /**
   * A snapshot from before boards were stamped carries no `finishedAt`, and the
   * question "how long ago did this end" has no honest answer for it. It is
   * read as ending the first time it is opened again, so the hour (PLAY-31) runs
   * from there rather than never running at all.
   */
  it('read a finished board with no stamp as finished when it is next opened', () => {
    const cleared = playAll(createGame(puzzle, T0), puzzle.required);
    const unstamped = { ...toSnapshot(cleared, T0), finishedAt: null };
    expect(restoreGame(puzzle, unstamped, T0 + 5000).finishedAt).toBe(T0 + 5000);

    const abandoned = gameReducer(createGame(puzzle, T0), { type: 'giveUp', now: T0 });
    const unstampedGiveUp = { ...toSnapshot(abandoned, T0), finishedAt: null };
    expect(restoreGame(puzzle, unstampedGiveUp, T0 + 5000).finishedAt).toBe(T0 + 5000);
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
   arrives, so the timer measures the race rather than the wait (PLAY-20). */
describe('holding the clock (PLAY-20)', () => {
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

describe('a pause and the held clock together (PLAY-19, PLAY-20)', () => {
  it('survives the clock request the board makes on every render', () => {
    // The waiting rule (PLAY-20) asks for `running: !waiting` every render, and a
    // live match is not waiting — so a paused board is asked to run. The pause
    // must outlast that, or a paused player's clock would restart underneath.
    const paused = pause(createGame(puzzle, T0), T0 + 10_000);
    const asked = clock(paused, true, T0 + 60_000);
    expect(asked).toBe(paused);
    expect(asked.pausedSince).toBe(T0 + 10_000);
    expect(elapsedSeconds(asked, T0 + 600_000)).toBe(10);
  });

  it('banks the frozen time, not the wall time, if the clock is held while paused', () => {
    const paused = pause(createGame(puzzle, T0), T0 + 10_000);
    const held = clock(paused, false, T0 + 600_000);
    expect(elapsedSeconds(held, T0 + 900_000)).toBe(10);
  });
});

describe('a paused match (PLAY-19)', () => {
  it('stops the clock where it stood, however long the pause runs', () => {
    const state = pause(createGame(puzzle, T0), T0 + 30_000);
    expect(elapsedSeconds(state, T0 + 30_000)).toBe(30);
    expect(elapsedSeconds(state, T0 + 600_000)).toBe(30);
  });

  it('gives the paused seconds back to neither player', () => {
    const paused = pause(createGame(puzzle, T0), T0 + 30_000);
    const playing = resume(paused, T0 + 90_000);
    /* A minute of pause, the countdown the board comes back behind (PLAY-22), and
       ten more seconds of play after that. */
    expect(elapsedSeconds(playing, T0 + 105_000)).toBe(40);
  });

  it('adds up over several pauses rather than only counting the last', () => {
    let state = createGame(puzzle, T0);
    state = resume(pause(state, T0 + 10_000), T0 + 70_000); // paused a minute
    state = resume(pause(state, T0 + 80_000), T0 + 110_000); // and half a minute
    /* Ten seconds before the first pause, five between the countdown ending at
       T0 + 75s and the second pause, and five more after the second countdown
       ends at T0 + 115s (PLAY-22). */
    expect(elapsedSeconds(state, T0 + 120_000)).toBe(20);
  });

  it('keeps the sub-second remainder, so pausing repeatedly shaves nothing', () => {
    /* Each pause costs 100ms of wall clock and the countdown that follows it,
       so these are six seconds apart: what is being counted is the 900ms of
       play between one countdown ending and the next pause. */
    const pausedAts = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => T0 + 900 + n * 6000);
    const state = pausedAts.reduce(
      (current, pausedAt) => resume(pause(current, pausedAt), pausedAt + 100),
      createGame(puzzle, T0),
    );
    // Ten spells of 900ms play: nine seconds on the clock, nothing shaved off.
    expect(elapsedSeconds(state, T0 + 60_000)).toBe(9);
  });

  it('stalls nobody when the pause began before this device joined it', () => {
    /* A player who rejoins mid-pause is told how long it has run and counts
       back from that, so the pause predates their own clock. Shifting the
       start by the whole pause would put it past the end of the countdown. */
    const state = pause(createGame(puzzle, T0), T0 - 60_000);
    const playing = resume(state, T0);
    expect(playing.runningSince).toBe(T0 + COUNTDOWN_MS);
    expect(elapsedSeconds(playing, T0 + COUNTDOWN_MS + 5_000)).toBe(5);
  });

  it('takes nothing while paused: no word, no reveal', () => {
    const word = puzzle.required[0];
    const state = pause(createGame(puzzle, T0), T0 + 1000);
    expect(play(state, word, T0 + 2000)).toBe(state);
    expect(gameReducer(state, { type: 'reveal', word, now: T0 + 2000 })).toBe(state);
  });

  it('is one pause at a time, and only lifts one that is on', () => {
    const paused = pause(createGame(puzzle, T0), T0 + 1000);
    expect(pause(paused, T0 + 2000)).toBe(paused);
    const playing = resume(paused, T0 + 3000);
    expect(resume(playing, T0 + 4000)).toBe(playing);
  });

  it('saves the frozen time, not the time the pause was saved at', () => {
    const paused = pause(createGame(puzzle, T0), T0 + 20_000);
    expect(toSnapshot(paused, T0 + 300_000).elapsed).toBe(20);
  });

  it('does not pause a game that is already over', () => {
    const over = gameReducer(createGame(puzzle, T0), { type: 'giveUp', now: T0 + 5000 });
    expect(pause(over, T0 + 6000)).toBe(over);
  });
});

describe('a conceded match (PLAY-26)', () => {
  const concede = (state: GameState, mine: boolean, now: number) =>
    gameReducer(state, { type: 'conceded', mine, now });

  it("ends the conceder's own board the way giving up on your own does", () => {
    const played = play(createGame(puzzle, T0), puzzle.required[0]);
    const over = concede(played, true, T0 + 5000);
    expect(over.status).toBe('gaveUp');
    expect(over.runningSince).toBeNull();
    expect(slotFor(over, puzzle.required[1]).kind).toBe('exposed');
  });

  it("ends the other player's board too, and marks it as theirs to win", () => {
    const over = concede(createGame(puzzle, T0), false, T0 + 5000);
    expect(over.status).toBe('conceded');
    expect(over.runningSince).toBeNull();
    // The list opens for the winner as well: the match is over for both.
    expect(slotFor(over, puzzle.required[0]).kind).toBe('exposed');
  });

  it('stops the clock where the concession landed, not where it was heard', () => {
    /* The relay says how long ago it was conceded rather than when, so a
       player who rejoins to a conceded match reads the time the match took. */
    const over = concede(createGame(puzzle, T0), false, T0 + 5000);
    expect(elapsedSeconds(over, T0 + 600_000)).toBe(5);
  });

  it.each([
    ['the conceder', true],
    ['the other player', false],
  ])('takes no word and no reveal afterwards from %s', (_, mine) => {
    const word = puzzle.required[0];
    const over = concede(createGame(puzzle, T0), mine, T0 + 1000);
    expect(play(over, word, T0 + 2000)).toBe(over);
    expect(gameReducer(over, { type: 'reveal', word, now: T0 + 2000 })).toBe(over);
    expect(canReveal(over)).toBe(false);
  });

  it('lifts a pause it arrives into, so neither board is left behind the panel', () => {
    const paused = pause(createGame(puzzle, T0), T0 + 1000);
    const over = concede(paused, false, T0 + 2000);
    expect(over.status).toBe('conceded');
    expect(over.pausedSince).toBeNull();
    // And the clock still reads to the pause, which is where play stopped.
    expect(elapsedSeconds(over, T0 + 600_000)).toBe(1);
  });

  it('cancels a countdown: there is nothing left to count in', () => {
    const counting = clock(
      gameReducer(createGame(puzzle, T0), {
        type: 'clock',
        running: false,
        countdown: false,
        now: T0,
      }),
      true,
      T0,
      true,
    );
    const over = concede(counting, false, T0 + 1000);
    expect(over.countdownUntil).toBeNull();
    expect(countdownLeft(over, T0 + 1000)).toBe(0);
  });

  it('changes nothing on a board that has already finished', () => {
    const cleared = playAll(createGame(puzzle, T0), puzzle.required);
    expect(concede(cleared, false, T0 + 1000)).toBe(cleared);
    const gone = gameReducer(createGame(puzzle, T0), { type: 'giveUp', now: T0 });
    expect(concede(gone, false, T0 + 1000)).toBe(gone);
  });

  it('is the relay talking, so the developer menu cannot step back over it (ARCH-3)', () => {
    const history = historyReducer(createHistory(createGame(puzzle, T0)), {
      type: 'conceded',
      mine: false,
      now: T0 + 1000,
    });
    expect(history.present.status).toBe('conceded');
    expect(history.past).toEqual([]);
    expect(canUndo(history)).toBe(false);
  });
});

/* A match counts itself in when it starts and when a pause lifts, so neither
   player is handed a board they were not looking at (PLAY-22). */
describe('the countdown a match opens behind (PLAY-22)', () => {
  const held = () => clock(createGame(puzzle, T0), false, T0);

  it('starts one when the second player arrives', () => {
    const started = clock(held(), true, T0 + 60_000, true);
    expect(started.countdownUntil).toBe(T0 + 60_000 + COUNTDOWN_MS);
    expect(countdownLeft(started, T0 + 60_000)).toBe(COUNTDOWN_SECONDS);
  });

  it('starts a solo grid straight away: there is nobody to be fair to', () => {
    const started = clock(held(), true, T0 + 60_000);
    expect(started.countdownUntil).toBeNull();
    expect(countdownLeft(started, T0 + 60_000)).toBe(0);
    expect(elapsedSeconds(started, T0 + 63_000)).toBe(3);
  });

  it('counts five down to one and is over on the beat', () => {
    const started = clock(held(), true, T0, true);
    const left = (at: number) => countdownLeft(started, T0 + at);
    expect(left(0)).toBe(5);
    expect(left(999)).toBe(5);
    expect(left(1000)).toBe(4);
    expect(left(4001)).toBe(1);
    expect(left(4999)).toBe(1);
    // The last beat: zero is the board, not a sixth number on the screen.
    expect(left(5000)).toBe(0);
    expect(left(60_000)).toBe(0);
  });

  it('costs the player nothing on the clock', () => {
    const started = clock(held(), true, T0, true);
    expect(elapsedSeconds(started, T0 + 2_000)).toBe(0);
    expect(elapsedSeconds(started, T0 + COUNTDOWN_MS)).toBe(0);
    expect(elapsedSeconds(started, T0 + COUNTDOWN_MS + 10_000)).toBe(10);
  });

  it('holds the clock where the pause left it rather than five seconds back', () => {
    const playing = resume(pause(createGame(puzzle, T0), T0 + 30_000), T0 + 40_000);
    // Thirty seconds played, and it reads thirty all the way through the count.
    expect(elapsedSeconds(playing, T0 + 40_000)).toBe(30);
    expect(elapsedSeconds(playing, T0 + 42_500)).toBe(30);
    expect(elapsedSeconds(playing, T0 + 45_000)).toBe(30);
    expect(elapsedSeconds(playing, T0 + 46_000)).toBe(31);
  });

  it('is cancelled by a pause, and the resume starts a fresh one', () => {
    const started = clock(held(), true, T0, true);
    const paused = pause(started, T0 + 2_000);
    expect(paused.countdownUntil).toBeNull();
    expect(countdownLeft(paused, T0 + 2_000)).toBe(0);
    const playing = resume(paused, T0 + 3_000);
    expect(countdownLeft(playing, T0 + 3_000)).toBe(COUNTDOWN_SECONDS);
  });

  it('has nothing left to count for a grid that ended mid-count', () => {
    // The other player clearing the board on the resume ends it for both.
    const started = clock(held(), true, T0, true);
    const done = playAll(started, puzzle.required);
    expect(done.status).toBe('cleared');
    expect(countdownLeft(done, T0 + 1_000)).toBe(0);
    const over = gameReducer(started, { type: 'giveUp', now: T0 + 1_000 });
    expect(countdownLeft(over, T0 + 1_000)).toBe(0);
  });

  it('goes with the board when the clock is held again', () => {
    // The room losing a player before the count runs out puts the wait back.
    const started = clock(held(), true, T0, true);
    const waiting = clock(started, false, T0 + 1_000);
    expect(waiting.countdownUntil).toBeNull();
    expect(countdownLeft(waiting, T0 + 1_000)).toBe(0);
  });

  it('arms nothing on a resume whose clock had not started', () => {
    /* A player who reloads mid-pause: the grid arrives with its clock stopped,
       so the resume has nothing to count in and the clock request that follows
       is what arms the countdown. */
    const playing = resume(pause(held(), T0 + 1_000), T0 + 2_000);
    expect(playing.runningSince).toBeNull();
    expect(playing.countdownUntil).toBeNull();
    const started = clock(playing, true, T0 + 2_000, true);
    expect(countdownLeft(started, T0 + 2_000)).toBe(COUNTDOWN_SECONDS);
  });

  it('never reads longer than it is, whatever the device clock does', () => {
    const started = clock(held(), true, T0, true);
    // A device whose clock jumps backwards mid-count: five is as high as it goes.
    expect(countdownLeft(started, T0 - 600_000)).toBe(COUNTDOWN_SECONDS);
  });
});

/* A player who reloads or revisits the link joins a count that is already
   running, or already over: the relay dates it, and the board comes up when it
   comes up for the other player rather than five seconds later (PLAY-30). */
describe('a count the relay dated (PLAY-30)', () => {
  const held = () => clock(createGame(puzzle, T0), false, T0);
  const dated = (state: GameState, now: number, since: number, playedMs = 0) =>
    gameReducer(state, {
      type: 'clock',
      running: true,
      countdown: true,
      now,
      dated: { since, playedMs },
    });

  it('shows only what is left of a count that began before the page did', () => {
    const started = dated(held(), T0 + 3_000, T0);
    expect(started.countdownUntil).toBe(T0 + COUNTDOWN_MS);
    expect(countdownLeft(started, T0 + 3_000)).toBe(2);
    expect(countdownLeft(started, T0 + COUNTDOWN_MS)).toBe(0);
    // The seconds before the page loaded were nobody's, the same as the rest.
    expect(elapsedSeconds(started, T0 + 3_000)).toBe(0);
    expect(elapsedSeconds(started, T0 + COUNTDOWN_MS + 10_000)).toBe(10);
  });

  it('goes straight to the board when the count ran out while the player was away', () => {
    const started = dated(held(), T0 + 65_000, T0);
    expect(started.countdownUntil).toBeNull();
    expect(countdownLeft(started, T0 + 65_000)).toBe(0);
    // The clock reads the whole match, not the time since the page loaded.
    expect(elapsedSeconds(started, T0 + 65_000)).toBe(60);
  });

  it('takes the play banked before the latest pause from the relay', () => {
    /* Ninety seconds banked before a pause, lifted at T0: the count ran out at
       T0 + 5s and the player came back ten seconds after that. */
    const started = dated(held(), T0 + 15_000, T0, 90_400);
    expect(countdownLeft(started, T0 + 15_000)).toBe(0);
    expect(elapsedSeconds(started, T0 + 15_000)).toBe(100);
  });

  it('believes the relay over what this device saved, so a reload cannot move the clock', () => {
    const saved = restoreGame(
      puzzle,
      { ...toSnapshot(createGame(puzzle, T0), T0), elapsed: 3 },
      T0,
    );
    const started = dated(clock(saved, false, T0 + 30_000), T0 + 30_000, T0);
    expect(elapsedSeconds(started, T0 + 30_000)).toBe(25);
  });

  it('comes back paused at the reading the pause froze', () => {
    // The pause began at T0 + 20s, fifteen seconds of play after the count.
    const started = dated(held(), T0 + 60_000, T0);
    const paused = pause(started, T0 + 20_000);
    expect(countdownLeft(paused, T0 + 60_000)).toBe(0);
    expect(elapsedSeconds(paused, T0 + 60_000)).toBe(15);
  });

  it('never counts from a moment this device has not reached', () => {
    // A relay date in the future is a clock gone wrong: it counts five, no more.
    const started = dated(held(), T0, T0 + 600_000);
    expect(countdownLeft(started, T0)).toBe(COUNTDOWN_SECONDS);
  });

  it('leaves a clock that is already running where it is', () => {
    // A socket that reconnects is welcomed again; the game it is playing is not restarted.
    const running = clock(held(), true, T0, true);
    expect(dated(running, T0 + 60_000, T0 + 50_000)).toBe(running);
  });
});

describe('stepping back a turn (ARCH-3)', () => {
  const [first, second, third] = puzzle.required;

  const start = (): GameHistory => createHistory(createGame(puzzle, T0));

  const submit = (history: GameHistory, word: string, now = T0): GameHistory =>
    historyReducer(history, {
      type: 'submit',
      word,
      cells: [...(puzzle.paths.get(word) ?? [])],
      now,
    });

  it('starts with nothing behind it', () => {
    const history = start();
    expect(history.past).toEqual([]);
    expect(canUndo(history)).toBe(false);
    expect(undo(history)).toBe(history);
  });

  it('takes a find back off the board', () => {
    const found = submit(start(), first);
    expect(found.present.found.has(first)).toBe(true);

    const back = undo(found);
    expect(back.present.found.has(first)).toBe(false);
    expect(foundCount(back.present)).toBe(0);
    expect(canUndo(back)).toBe(false);
  });

  it('goes back one dispatch at a time, in the order they landed', () => {
    const played = submit(submit(submit(start(), first), second), third);
    expect(foundCount(played.present)).toBe(3);

    const once = undo(played);
    expect([...once.present.found]).toEqual([first, second]);
    const twice = undo(once);
    expect([...twice.present.found]).toEqual([first]);
    expect(canUndo(twice)).toBe(true);
    expect(canUndo(undo(twice))).toBe(false);
  });

  it('puts back a reveal and a turn', () => {
    const opening = start();
    const word = revealableWords(opening.present)[0];
    const given = historyReducer(opening, { type: 'reveal', word, now: T0 });
    expect(given.present.given.has(word)).toBe(true);
    expect(undo(given).present.given.size).toBe(0);

    const turned = historyReducer(given, { type: 'turn', direction: 1 });
    expect(turned.present.turns).toBe(1);
    expect(undo(turned).present.turns).toBe(0);
  });

  it('puts the clock back where giving up stopped it', () => {
    const played = submit(start(), first);
    const over = historyReducer(played, { type: 'giveUp', now: T0 + 30_000 });
    expect(over.present.status).toBe('gaveUp');
    expect(over.present.runningSince).toBeNull();

    const back = undo(over);
    expect(back.present.status).toBe('playing');
    expect(back.present.runningSince).toBe(T0);
    expect(elapsedSeconds(back.present, T0 + 40_000)).toBe(40);
  });

  it('keeps the housekeeping out of the stack', () => {
    /* The clock, the pause and the help already announced are the game
       keeping itself straight, not a turn anybody took. */
    const running = historyReducer(start(), {
      type: 'clock',
      running: false,
      countdown: false,
      now: T0,
    });
    expect(running.past).toEqual([]);

    const seen = historyReducer(running, { type: 'helpSeen', keys: ['starts'] });
    expect(seen.past).toEqual([]);

    const claimed = historyReducer(seen, {
      type: 'claimed',
      word: first,
      mine: false,
      aid: UNAIDED,
      cells: null,
      now: T0,
    });
    expect(claimed.present.found.has(first)).toBe(true);
    expect(claimed.past).toEqual([]);
  });

  it('holds nothing for an action the reducer refused', () => {
    const over = historyReducer(start(), { type: 'giveUp', now: T0 });
    const again = historyReducer(over, { type: 'giveUp', now: T0 + 1_000 });
    expect(again).toBe(over);
    expect(again.past.length).toBe(1);
  });

  it('holds the last HISTORY_LIMIT steps and drops the rest', () => {
    const history = Array.from({ length: HISTORY_LIMIT + 5 }).reduce<GameHistory>(
      (current) => historyReducer(current, { type: 'turn', direction: 1 }),
      start(),
    );
    expect(history.past.length).toBe(HISTORY_LIMIT);
    // The oldest state held is the one HISTORY_LIMIT turns back, five quarter
    // turns in, not the first.
    expect(history.past[HISTORY_LIMIT - 1].turns).toBe(1);
  });

  it('refuses to step back into a pause', () => {
    const paused = historyReducer(submit(start(), first), { type: 'pause', now: T0 + 1_000 });
    expect(paused.present.pausedSince).toBe(T0 + 1_000);
    expect(canUndo(paused)).toBe(false);
    expect(undo(paused)).toBe(paused);

    const playing = historyReducer(paused, { type: 'resume', now: T0 + 2_000 });
    expect(canUndo(playing)).toBe(true);
    expect(undo(playing).present.found.size).toBe(0);
  });
});
