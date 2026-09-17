import { describe, expect, it } from 'vitest';
import { createGame, gameReducer, type GameState } from './game';
import { applyEvents, claimFor, emptyMatch, type MatchEvent, type MatchState } from './match';
import { progress, standing } from './progress';
import { findValue, scoreGame } from './scoring';
import { UNAIDED } from './wire';
import { buildPuzzle } from './testFixtures';

const puzzle = buildPuzzle('medium', 20260231);
const T0 = 1_700_000_000_000;
const TOM = 'tom';
const BETH = 'beth';

const fresh = () => createGame(puzzle, T0);

const play = (state: GameState, word: string): GameState =>
  gameReducer(state, { type: 'submit', word, cells: [...(puzzle.paths.get(word) ?? [])], now: T0 });

const playAll = (state: GameState, words: readonly string[]): GameState =>
  words.reduce((current, word) => play(current, word), state);

const event = (player: string, word: string): MatchEvent => {
  const claim = claimFor(puzzle, word, UNAIDED);
  if (!claim) throw new Error(`${word} is not on this grid`);
  return { ...claim, seq: 0, player, at: T0 };
};

/** Numbers the log as it folds it, so every case starts from an empty match. */
const log = (...events: MatchEvent[]): MatchState =>
  applyEvents(
    emptyMatch,
    puzzle,
    events.map((one, index) => ({ ...one, seq: index + 1, at: T0 + index })),
  );

const inMatch = (state: MatchState, me: string = TOM) => ({ state, players: [TOM, BETH], me });

describe('progress on your own', () => {
  it('is one segment, and starts empty', () => {
    const reading = progress(fresh(), null);
    expect(reading).toMatchObject({ found: 0, total: puzzle.required.length });
    expect(reading.shares).toHaveLength(1);
    expect(reading.shares[0]).toMatchObject({ player: null, mine: true, words: 0, percent: 0 });
  });

  it('fills as the list goes, and carries your score with it', () => {
    const words = puzzle.required.slice(0, 3);
    const state = playAll(fresh(), words);
    const [share] = progress(state, null).shares;

    expect(share.words).toBe(3);
    expect(share.score).toBe(scoreGame(state).total);
    expect(share.percent).toBeCloseTo((100 * 3) / puzzle.required.length, 3);
  });

  it('reads full when the list is finished, and no fuller', () => {
    const state = playAll(fresh(), puzzle.required);
    const reading = progress(state, null);

    expect(reading.found).toBe(reading.total);
    expect(reading.shares[0].percent).toBe(100);
  });

  it('counts a bonus word without moving the bar', () => {
    const bonus = [...puzzle.bonus][0];
    const state = play(fresh(), bonus);
    const reading = progress(state, null);

    expect(reading.found).toBe(0);
    expect(reading.shares[0]).toMatchObject({ bonus: 1, words: 0, percent: 0 });
  });

  it('has no standing to give: there is nobody to beat', () => {
    expect(standing(progress(fresh(), null), 'cleared')).toBeNull();
    // Not even when the board was given up on, which is a solo grid revealed.
    expect(standing(progress(fresh(), null), 'gaveUp')).toBeNull();
  });
});

describe('progress in a match', () => {
  it('splits the bar between the two of them', () => {
    const state = log(event(TOM, puzzle.required[0]), event(BETH, puzzle.required[1]));
    const reading = progress(fresh(), inMatch(state));

    expect(reading.found).toBe(2);
    expect(reading.shares.map((share) => share.words)).toEqual([1, 1]);
    // The segments are the found part of the bar and nothing besides.
    const filled = reading.shares.reduce((sum, share) => sum + share.percent, 0);
    expect(filled).toBeCloseTo((100 * 2) / puzzle.required.length, 3);
  });

  it('puts your own share first, on whichever screen it is read', () => {
    const state = log(event(BETH, puzzle.required[0]));

    for (const me of [TOM, BETH]) {
      const reading = progress(fresh(), inMatch(state, me));
      expect(reading.shares[0].mine).toBe(true);
      expect(reading.shares[0].player).toBe(me);
      expect(reading.shares[1].mine).toBe(false);
    }
  });

  it('gives a player who has found nothing a segment of no width', () => {
    const state = log(event(TOM, puzzle.required[0]));
    const [mine, theirs] = progress(fresh(), inMatch(state)).shares;

    expect(mine.words).toBe(1);
    expect(theirs).toMatchObject({ words: 0, score: 0, percent: 0 });
  });

  it('fills the bar when the two of them have cleared the list between them', () => {
    const state = log(...puzzle.required.map((word, index) => event(index % 2 ? BETH : TOM, word)));
    const reading = progress(fresh(), inMatch(state));

    expect(reading.found).toBe(reading.total);
    expect(reading.shares.reduce((sum, share) => sum + share.percent, 0)).toBeCloseTo(100, 3);
  });

  it('keeps a bonus word off both segments, and on its finder', () => {
    const bonus = [...puzzle.bonus].sort()[0];
    const state = log(event(BETH, bonus));
    const reading = progress(fresh(), inMatch(state));
    const [mine, theirs] = reading.shares;

    expect(reading.found).toBe(0);
    expect(mine).toMatchObject({ bonus: 0, percent: 0 });
    expect(theirs).toMatchObject({
      bonus: 1,
      words: 0,
      percent: 0,
      score: findValue('bonus', bonus, UNAIDED),
    });
  });

  it('shows your own tile before the relay has said who is in the room', () => {
    const reading = progress(fresh(), { state: emptyMatch, players: [], me: TOM });

    expect(reading.shares).toHaveLength(1);
    expect(reading.shares[0]).toMatchObject({ player: TOM, mine: true, words: 0 });
    expect(standing(reading, 'cleared')).toBeNull();
  });

  it('says who is ahead on the scores rather than on the word counts', () => {
    const byLength = [...puzzle.required].sort((a, b) => a.length - b.length);
    const short = byLength[0];
    const long = byLength[byLength.length - 1];
    expect(long.length).toBeGreaterThan(short.length);

    // One word each, so only the curve can separate them.
    const state = log(event(TOM, short), event(BETH, long));
    expect(standing(progress(fresh(), inMatch(state, TOM)), 'cleared')).toEqual({
      how: 'cleared',
      result: 'lost',
    });
    expect(standing(progress(fresh(), inMatch(state, BETH)), 'cleared')).toEqual({
      how: 'cleared',
      result: 'won',
    });
  });

  it('names nobody while the board is still being played', () => {
    const state = log(event(TOM, puzzle.required[0]));
    expect(standing(progress(fresh(), inMatch(state, BETH)), 'playing')).toBeNull();
  });

  it('gives a conceded match to the other player, whatever the scores say (PLAY-26)', () => {
    const byLength = [...puzzle.required].sort((a, b) => a.length - b.length);
    const long = byLength[byLength.length - 1];
    // Tom is the only one who has found anything, and Tom is the one giving up.
    const state = log(event(TOM, long));

    expect(standing(progress(fresh(), inMatch(state, TOM)), 'gaveUp')).toEqual({
      how: 'conceded',
      result: 'lost',
    });
    expect(standing(progress(fresh(), inMatch(state, BETH)), 'conceded')).toEqual({
      how: 'conceded',
      result: 'won',
    });
    // The scores are still printed, and still say who was ahead of whom.
    const [mine] = progress(fresh(), inMatch(state, TOM)).shares;
    expect(mine.score).toBeGreaterThan(0);
  });

  it('calls it a draw when the two scores meet, an empty board included', () => {
    expect(standing(progress(fresh(), inMatch(emptyMatch)), 'cleared')).toEqual({
      how: 'cleared',
      result: 'drawn',
    });

    const first = puzzle.required[0];
    const twin = puzzle.required.find((word) => word !== first && word.length === first.length);
    if (!twin) throw new Error('this grid has no second word of that length');

    const state = log(event(TOM, first), event(BETH, twin));
    expect(standing(progress(fresh(), inMatch(state)), 'cleared')).toEqual({
      how: 'cleared',
      result: 'drawn',
    });
  });
});
