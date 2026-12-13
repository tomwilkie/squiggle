import { describe, expect, it } from 'vitest';
import { claimFor, type MatchEvent } from './match';
import {
  MAX_HELD,
  advance,
  noTrace,
  playing,
  takeEvents,
  traceFrame,
  type TraceState,
} from './opponentTrace';
import { UNAIDED, type Aid } from './scoring';
import { buildPuzzle } from './testFixtures';

const puzzle = buildPuzzle('medium', 20260231);
const ME = 'tom';
const THEM = 'beth';

let seq = 0;
const event = (player: string, word: string, aid: Aid = UNAIDED): MatchEvent => {
  const claim = claimFor(puzzle, word, aid);
  if (!claim) throw new Error(`${word} is not on this grid`);
  return { ...claim, seq: ++seq, player, at: 1_700_000_000_000 + seq };
};
const reset = () => (seq = 0);

const take = (state: TraceState, events: readonly MatchEvent[], history = 0): TraceState =>
  takeEvents(state, puzzle, events, { me: ME, history });

/** Play the leading word right through, as the hook's timer does. */
function runOne(state: TraceState, whole = false): TraceState {
  let next = state;
  for (let guard = 0; guard < 64 && playing(next); guard++) {
    const before = next.held[0];
    next = advance(next, whole);
    if (next.held[0] !== before) return next;
  }
  return next;
}

const words = puzzle.required;

describe('picking what to play out', () => {
  it("queues the other player's finds", () => {
    reset();
    const state = take(noTrace, [event(THEM, words[0])]);
    expect(state.held.map((one) => one.word)).toEqual([words[0]]);
    expect(state.held[0].path).toEqual(puzzle.paths.get(words[0]));
  });

  it('never plays back my own word: I watched myself swipe it', () => {
    reset();
    const state = take(noTrace, [event(ME, words[0]), event(THEM, words[1])]);
    expect(state.held.map((one) => one.word)).toEqual([words[1]]);
  });

  it('plays nothing from the backlog a reconnect is handed', () => {
    reset();
    // What a phone that locked mid-round comes back to: a `welcome` carrying
    // everything it missed, all of it theirs.
    const backlog = words.slice(0, 5).map((word) => event(THEM, word));
    const last = backlog[backlog.length - 1].seq;
    const state = take(noTrace, backlog, last);
    expect(state.held).toEqual([]);
    expect(playing(state)).toBe(false);
    // And the sequence has moved past it, so it cannot arrive again later.
    expect(state.seen).toBe(last);
  });

  it('plays what arrives after the backlog, on the same pass', () => {
    reset();
    const backlog = [event(THEM, words[0]), event(THEM, words[1])];
    const live = event(THEM, words[2]);
    const state = take(noTrace, [...backlog, live], backlog[1].seq);
    expect(state.held.map((one) => one.word)).toEqual([words[2]]);
  });

  it('queues an event once, however often the log is offered again', () => {
    reset();
    const events = [event(THEM, words[0])];
    const once = take(noTrace, events);
    const twice = take(once, events);
    expect(twice).toBe(once);
    expect(twice.held).toHaveLength(1);
  });

  it('keeps going past a gap rather than stranding the queue behind it', () => {
    reset();
    const first = event(THEM, words[0]);
    seq += 3; // the events in the hole never arrived
    const later = event(THEM, words[1]);
    const state = take(noTrace, [first, later]);
    expect(state.held.map((one) => one.word)).toEqual([words[0], words[1]]);
  });

  it('ignores an index this grid does not have', () => {
    reset();
    const bogus: MatchEvent = {
      kind: 'listed',
      index: words.length + 10,
      aid: UNAIDED,
      seq: 1,
      player: THEM,
      at: 0,
    };
    const state = take(noTrace, [bogus]);
    expect(state.held).toEqual([]);
    expect(state.seen).toBe(1);
  });
});

describe('two words landing together', () => {
  it('plays them one after the other rather than over each other', () => {
    reset();
    let state = take(noTrace, [event(THEM, words[0]), event(THEM, words[1])]);
    state = advance(state);
    expect(traceFrame(state)?.word).toBe(words[0]);
    expect(traceFrame(state)?.cells).toHaveLength(1);

    state = runOne(state);
    expect(traceFrame(state)).toBeNull(); // nothing lit between the two
    state = advance(state);
    expect(traceFrame(state)?.word).toBe(words[1]);
  });

  it('drops the stalest waiting words rather than growing without end', () => {
    reset();
    let state = take(
      noTrace,
      words.slice(0, MAX_HELD + 3).map((word) => event(THEM, word)),
    );
    expect(state.held).toHaveLength(MAX_HELD);
    // The most recent are the ones kept.
    expect(state.held.map((one) => one.word)).toEqual(words.slice(3, MAX_HELD + 3));

    // Once one is on screen it stays, however many arrive behind it.
    state = advance(state);
    const showing = state.held[0];
    state = take(
      state,
      words.slice(MAX_HELD + 3, MAX_HELD + 8).map((word) => event(THEM, word)),
    );
    expect(state.held).toHaveLength(MAX_HELD);
    expect(state.held[0]).toBe(showing);
    expect(traceFrame(state)?.word).toBe(showing.word);
  });
});

describe('playing one out', () => {
  it('lights a tile at a time, then settles, then makes way', () => {
    reset();
    // aces, which the fixture grid traces through squares 0, 1, 5 and 4.
    const queued = take(noTrace, [event(THEM, 'aces')]);
    expect(traceFrame(queued)).toBeNull(); // queued, not yet started

    const one = advance(queued);
    expect(traceFrame(one)).toEqual({ word: 'aces', player: THEM, cells: [0], complete: false });
    const two = advance(one);
    expect(traceFrame(two)).toEqual({ word: 'aces', player: THEM, cells: [0, 1], complete: false });
    const three = advance(two);
    expect(traceFrame(three)).toEqual({
      word: 'aces',
      player: THEM,
      cells: [0, 1, 5],
      complete: false,
    });
    const four = advance(three);
    expect(traceFrame(four)).toEqual({
      word: 'aces',
      player: THEM,
      cells: [0, 1, 5, 4],
      complete: true,
    });

    const gone = advance(four);
    expect(traceFrame(gone)).toBeNull();
    expect(playing(gone)).toBe(false);
  });

  it('shows the whole word at once when motion is not wanted', () => {
    reset();
    const word = words[0];
    let state = take(noTrace, [event(THEM, word)]);
    state = advance(state, true);
    expect(traceFrame(state)?.cells).toEqual(puzzle.paths.get(word));
    expect(traceFrame(state)?.complete).toBe(true);
    state = advance(state, true);
    expect(playing(state)).toBe(false);
  });

  it('does nothing when there is nothing to play', () => {
    expect(advance(noTrace)).toBe(noTrace);
    expect(traceFrame(noTrace)).toBeNull();
  });
});
