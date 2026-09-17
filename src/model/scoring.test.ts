import { describe, expect, it } from 'vitest';
import { createGame, gameReducer, help, restoreGame, toSnapshot, type GameState } from './game';
import { aidNow, BONUS_WORD_SCORE, scoreGame, UNAIDED, wordScore, type Scorecard } from './scoring';
import { buildPuzzle } from './testFixtures';

const puzzle = buildPuzzle('medium', 20260231);
const T0 = 1_700_000_000_000;

const fresh = () => createGame(puzzle, T0);

const play = (state: GameState, word: string) =>
  gameReducer(state, { type: 'submit', word, cells: [...(puzzle.paths.get(word) ?? [])], now: T0 });

const playAll = (state: GameState, words: readonly string[]) =>
  words.reduce((current, word) => play(current, word), state);

/** Hinting a particular word, which the Hint button chooses for itself. */
const hint = (state: GameState, ...words: readonly string[]): GameState => ({
  ...state,
  hinted: new Map(words.map((word) => [word, 1])),
  hints: words.length,
});

/** Words found before the list starts showing how each remaining word opens. */
const OPENS_AT = Math.ceil(puzzle.required.length * (2 / 3));

/** What one word came out at, whatever else was on the card. */
const scored = (card: Scorecard, word: string) => card.words.find((one) => one.word === word);

/** `count` words off the list, keeping `keep` back to be found afterwards. */
const upTo = (count: number, keep: readonly string[]): readonly string[] =>
  puzzle.required.filter((word) => !keep.includes(word)).slice(0, count);

describe('the curve', () => {
  it('is the run the design records', () => {
    expect([4, 5, 6, 7, 8, 9, 10, 13].map(wordScore)).toEqual([1, 2, 4, 7, 11, 16, 22, 46]);
  });

  it('pays nothing for a word too short to submit', () => {
    expect(wordScore(3)).toBe(0);
    expect(wordScore(0)).toBe(0);
  });

  it('makes every extra letter worth more than the one before it', () => {
    for (let length = 6; length <= 16; length++) {
      const step = wordScore(length) - wordScore(length - 1);
      const previous = wordScore(length - 1) - wordScore(length - 2);
      expect(step).toBeGreaterThan(previous);
    }
  });
});

describe('what a find is worth', () => {
  it('pays a word found cold in full', () => {
    const card = scoreGame(play(fresh(), 'exclusive'));
    expect(card.words).toEqual([{ word: 'exclusive', kind: 'listed', aid: UNAIDED, points: 16 }]);
    expect(card.total).toBe(16);
  });

  it('halves a word a hint was spent on, rounding up', () => {
    const card = scoreGame(hint(play(fresh(), 'exclusive'), 'exclusive'));
    expect(card.words[0]).toMatchObject({ aid: { asked: 'hinted', opened: false }, points: 8 });
  });

  it('leaves a four-letter word too cheap to halve', () => {
    const card = scoreGame(hint(play(fresh(), 'aces'), 'aces'));
    expect(card.words[0]).toMatchObject({ aid: { asked: 'hinted', opened: false }, points: 1 });
  });

  it('pays nothing for a revealed word, which still clears its slot', () => {
    const state = gameReducer(fresh(), { type: 'reveal', word: 'aces', now: T0 });
    const card = scoreGame(state);
    expect(state.found.has('aces')).toBe(true);
    expect(card.words).toEqual([
      { word: 'aces', kind: 'listed', aid: { asked: 'given', opened: false }, points: 0 },
    ]);
    expect(card.total).toBe(0);
  });

  it('pays a bonus word a flat rate, whatever its length', () => {
    const card = scoreGame(playAll(fresh(), ['clive', 'lucile']));
    expect(card.words.map((scored) => scored.points)).toEqual([BONUS_WORD_SCORE, BONUS_WORD_SCORE]);
    expect(card.words.every((scored) => scored.kind === 'bonus')).toBe(true);
  });

  it('lists the best find first', () => {
    const card = scoreGame(playAll(fresh(), ['aces', 'exclusive', 'excel', 'clive']));
    expect(card.words.map((scored) => scored.word)).toEqual([
      'exclusive',
      'clive',
      'excel',
      'aces',
    ]);
  });
});

describe('the openings halve what comes after them (PLAY-21)', () => {
  /* Goal hanging is the thing this stops: waiting for the list to show what
     the long words begin with, and then taking them at full price. */
  it('pays a find made before the openings show in full', () => {
    const state = playAll(fresh(), upTo(OPENS_AT - 1, ['exclusive']));
    expect(help(state).opens).toBe(false);

    expect(scored(scoreGame(play(state, 'exclusive')), 'exclusive')).toMatchObject({
      aid: UNAIDED,
      points: wordScore(9),
    });
  });

  it('halves a find made after the openings show', () => {
    const state = playAll(fresh(), upTo(OPENS_AT, ['exclusive']));
    expect(help(state).opens).toBe(true);

    expect(scored(scoreGame(play(state, 'exclusive')), 'exclusive')).toMatchObject({
      aid: { asked: 'none', opened: true },
      points: Math.ceil(wordScore(9) / 2),
    });
  });

  it('quarters a word that was hinted and found after the openings show', () => {
    const open = playAll(fresh(), upTo(OPENS_AT, ['exclusive']));
    const card = scoreGame(play(hint(open, 'exclusive'), 'exclusive'));
    expect(scored(card, 'exclusive')).toMatchObject({
      aid: { asked: 'hinted', opened: true },
      points: Math.ceil(wordScore(9) / 4),
    });
  });

  it('leaves a four-letter word too cheap to halve, twice over', () => {
    const open = playAll(fresh(), upTo(OPENS_AT, ['aces']));
    expect(scored(scoreGame(play(open, 'aces')), 'aces')).toMatchObject({ points: 1 });
    expect(scored(scoreGame(play(hint(open, 'aces'), 'aces')), 'aces')).toMatchObject({
      aid: { asked: 'hinted', opened: true },
      points: 1,
    });
  });

  it('still pays nothing for a word revealed after the openings show', () => {
    const open = playAll(fresh(), upTo(OPENS_AT, ['aces']));
    const given = gameReducer(open, { type: 'reveal', word: 'aces', now: T0 });
    expect(scored(scoreGame(given), 'aces')).toMatchObject({ points: 0 });
  });

  it('leaves a bonus word at its flat rate either side of the tier', () => {
    const open = playAll(fresh(), upTo(OPENS_AT, []));
    expect(scored(scoreGame(play(fresh(), 'clive')), 'clive')).toMatchObject({
      points: BONUS_WORD_SCORE,
    });
    expect(scored(scoreGame(play(open, 'clive')), 'clive')).toMatchObject({
      points: BONUS_WORD_SCORE,
    });
  });

  /* A score that fell as the grid filled would punish a player for playing
     on, so what is banked is banked. */
  it('never takes back what a word was worth when it was found', () => {
    const early = play(fresh(), 'exclusive');
    const before = scoreGame(early);
    const later = playAll(early, upTo(OPENS_AT, ['exclusive']));

    expect(help(later).opens).toBe(true);
    expect(scored(scoreGame(later), 'exclusive')).toMatchObject({
      aid: UNAIDED,
      points: wordScore(9),
    });
    expect(scoreGame(later).total).toBeGreaterThanOrEqual(before.total);
  });

  it('remembers across a reload which finds the openings had helped', () => {
    const state = play(playAll(fresh(), upTo(OPENS_AT, ['exclusive'])), 'exclusive');
    const back = restoreGame(puzzle, toSnapshot(state, T0), T0);
    expect(scoreGame(back).total).toBe(scoreGame(state).total);
    expect(scored(scoreGame(back), 'exclusive')).toMatchObject({
      aid: { asked: 'none', opened: true },
      points: Math.ceil(wordScore(9) / 2),
    });
  });
});

describe('the stamp a claim carries (PLAY-16, PLAY-21)', () => {
  /* In a match nothing is recorded until the relay says whose the word is, so
     the stamp is read off the board as the word is traced. */
  it('reads the openings off the board, not off a find that has not landed', () => {
    const before = playAll(fresh(), upTo(OPENS_AT - 1, ['exclusive']));
    expect(aidNow(before, 'exclusive')).toEqual(UNAIDED);

    const open = playAll(fresh(), upTo(OPENS_AT, ['exclusive']));
    expect(open.found.has('exclusive')).toBe(false);
    expect(aidNow(open, 'exclusive')).toEqual({ asked: 'none', opened: true });
    expect(aidNow(hint(open, 'exclusive'), 'exclusive')).toEqual({ asked: 'hinted', opened: true });
  });

  it('marks a word handed over as given, whatever the list is showing', () => {
    const given = gameReducer(fresh(), { type: 'reveal', word: 'aces', now: T0 });
    expect(aidNow(given, 'aces')).toMatchObject({ asked: 'given' });
  });
});

describe('nothing counts twice (F20)', () => {
  it('pays the longest word found cold once, like every other find', () => {
    const card = scoreGame(playAll(fresh(), ['aces', 'exclusive']));
    expect(card.words.map((scored) => scored.points)).toEqual([16, 1]);
    expect(card.total).toBe(17);
  });

  it('adds a longer word at the curve price, not twice it', () => {
    const before = scoreGame(playAll(fresh(), ['aces', 'excels']));
    const after = scoreGame(playAll(fresh(), ['aces', 'excels', 'exclusive']));
    expect(after.total - before.total).toBe(wordScore(9));
  });

  it('leaves the total flat when the longest find was helped', () => {
    const cold = scoreGame(playAll(fresh(), ['excels', 'exclusive']));
    const helped = scoreGame(hint(playAll(fresh(), ['excels', 'exclusive']), 'exclusive'));
    expect(cold.total).toBe(wordScore(6) + wordScore(9));
    expect(helped.total).toBe(wordScore(6) + Math.ceil(wordScore(9) / 2));
  });
});

describe('through the reducer', () => {
  /* The tests above set `hinted` directly, for precision about which word was
     helped. This one goes through the Hint button, so the wiring is checked
     too: with only the two nine-letter words left, Hint takes the first. With
     that much of the list gone the openings are showing as well, so it is
     both halvings through the reducer at once (PLAY-21). */
  it('follows a hint the game chose for itself', () => {
    const rest = puzzle.required.filter((word) => word.length < 9);
    const hinted = gameReducer(playAll(fresh(), rest), { type: 'hint' });
    expect([...hinted.hinted.keys()]).toEqual(['exclusive']);

    const card = scoreGame(playAll(hinted, ['exclusive', 'seclusive']));
    expect(scored(card, 'exclusive')).toMatchObject({
      aid: { asked: 'hinted', opened: true },
      points: Math.ceil(wordScore(9) / 4),
    });
    // The nine nobody spent a hint on is halved once, for the openings alone.
    expect(scored(card, 'seclusive')).toMatchObject({
      aid: { asked: 'none', opened: true },
      points: Math.ceil(wordScore(9) / 2),
    });
  });
});

describe('a whole scorecard', () => {
  it('always totals its parts', () => {
    const state = hint(playAll(fresh(), [...puzzle.required, 'clive']), 'excels');
    const card = scoreGame(state);
    expect(card.total).toBe(card.words.reduce((sum, scored) => sum + scored.points, 0));
  });

  it('scores an empty game at nothing', () => {
    const card = scoreGame(fresh());
    expect(card).toEqual({ words: [], total: 0 });
  });
});
