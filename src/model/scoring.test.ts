import { describe, expect, it } from 'vitest';
import { createGame, gameReducer, type GameState } from './game';
import { BONUS_WORD_SCORE, longestUnaided, scoreGame, wordScore } from './scoring';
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
    expect(card.words).toEqual([{ word: 'exclusive', kind: 'listed', aid: 'none', points: 16 }]);
    expect(card.base).toBe(16);
  });

  it('halves a word a hint was spent on, rounding up', () => {
    const card = scoreGame(hint(play(fresh(), 'exclusive'), 'exclusive'));
    expect(card.words[0]).toMatchObject({ aid: 'hinted', points: 8 });
  });

  it('leaves a four-letter word too cheap to halve', () => {
    const card = scoreGame(hint(play(fresh(), 'aces'), 'aces'));
    expect(card.words[0]).toMatchObject({ aid: 'hinted', points: 1 });
  });

  it('pays nothing for a revealed word, which still clears its slot', () => {
    const state = gameReducer(fresh(), { type: 'reveal', word: 'aces', now: T0 });
    const card = scoreGame(state);
    expect(state.found.has('aces')).toBe(true);
    expect(card.words).toEqual([{ word: 'aces', kind: 'listed', aid: 'given', points: 0 }]);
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

describe('the crown', () => {
  it('counts the longest unaided word twice', () => {
    const card = scoreGame(playAll(fresh(), ['aces', 'exclusive']));
    expect(card.longest).toBe('exclusive');
    expect(card.base).toBe(17);
    expect(card.crown).toBe(16);
    expect(card.total).toBe(33);
  });

  it('passes over a word a hint was spent on', () => {
    const state = hint(playAll(fresh(), ['excels', 'exclusive']), 'exclusive');
    expect(longestUnaided(state)).toBe('excels');
    expect(scoreGame(state).crown).toBe(wordScore(6));
  });

  it('passes over a revealed word', () => {
    const state = gameReducer(play(fresh(), 'excels'), {
      type: 'reveal',
      word: 'exclusive',
      now: T0,
    });
    expect(scoreGame(state).longest).toBe('excels');
  });

  it('never goes to a bonus word, which is off the list', () => {
    const card = scoreGame(playAll(fresh(), ['aces', 'lucile']));
    expect(card.longest).toBe('aces');
    expect(card.crown).toBe(wordScore(4));
  });

  it('is not awarded when nothing was found without help', () => {
    const state = gameReducer(fresh(), { type: 'reveal', word: 'aces', now: T0 });
    expect(scoreGame(state).longest).toBeNull();
    expect(scoreGame(state).crown).toBe(0);
  });

  it('breaks a tie on the puzzle’s own word order, so it is stable', () => {
    const state = playAll(fresh(), ['seclusive', 'exclusive']);
    expect(scoreGame(state).longest).toBe('exclusive');
    expect(scoreGame(playAll(fresh(), ['exclusive', 'seclusive'])).longest).toBe('exclusive');
  });

  it('can be withheld, which is how a match hands it to one player (R30)', () => {
    const state = playAll(fresh(), ['aces', 'exclusive']);
    const withheld = scoreGame(state, { crown: false });
    expect(withheld.longest).toBe('exclusive');
    expect(withheld.crown).toBe(0);
    expect(withheld.total).toBe(withheld.base);
  });
});

describe('through the reducer', () => {
  /* The tests above set `hinted` directly, for precision about which word was
     helped. This one goes through the Hint button, so the wiring is checked
     too: with only the two nine-letter words left, Hint takes the first. */
  it('follows a hint the game chose for itself', () => {
    const rest = puzzle.required.filter((word) => word.length < 9);
    const hinted = gameReducer(playAll(fresh(), rest), { type: 'hint' });
    expect([...hinted.hinted.keys()]).toEqual(['exclusive']);

    const card = scoreGame(playAll(hinted, ['exclusive', 'seclusive']));
    expect(card.words.find((scored) => scored.word === 'exclusive')).toMatchObject({
      aid: 'hinted',
      points: 8,
    });
    // The crown moves to the nine nobody helped with.
    expect(card.longest).toBe('seclusive');
    expect(card.crown).toBe(16);
  });
});

describe('a whole scorecard', () => {
  it('always totals its parts', () => {
    const state = hint(playAll(fresh(), [...puzzle.required, 'clive']), 'excels');
    const card = scoreGame(state);
    expect(card.base).toBe(card.words.reduce((sum, scored) => sum + scored.points, 0));
    expect(card.total).toBe(card.base + card.crown);
  });

  it('scores an empty game at nothing', () => {
    const card = scoreGame(fresh());
    expect(card).toEqual({ words: [], base: 0, longest: null, crown: 0, total: 0 });
  });
});
