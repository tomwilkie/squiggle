import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { claimFor, type MatchEvent } from '../model/match';
import { UNAIDED } from '../model/scoring';
import { buildPuzzle } from '../model/testFixtures';
import { OpponentTraces } from './opponentTraces';

const puzzle = buildPuzzle('medium', 20260231);
const ME = 'tom';
const THEM = 'beth';
const words = puzzle.required;

let seq = 0;
const event = (player: string, word: string): MatchEvent => {
  const claim = claimFor(puzzle, word, UNAIDED);
  if (!claim) throw new Error(`${word} is not on this grid`);
  return { ...claim, seq: ++seq, player, at: 1_700_000_000_000 + seq };
};

const pathOf = (word: string): readonly number[] => {
  const path = puzzle.paths.get(word);
  if (!path) throw new Error(`no route for ${word}`);
  return path;
};

function traces(reduced = false): OpponentTraces {
  return new OpponentTraces({ me: ME, reduced: () => reduced });
}

beforeEach(() => {
  seq = 0;
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('playing their word out', () => {
  it('walks the route a tile at a time, then clears', () => {
    const store = traces();
    const changes: (string | null)[] = [];
    store.subscribe(() => {
      const frame = store.getSnapshot();
      changes.push(frame ? `${frame.word}:${String(frame.cells.length)}` : null);
    });

    store.offer(puzzle, [event(THEM, words[0])], 0);
    // Queued, but nothing on the board until the first beat.
    expect(store.getSnapshot()).toBeNull();

    const path = pathOf(words[0]);
    vi.advanceTimersByTime(120);
    expect(store.getSnapshot()?.cells).toEqual(path.slice(0, 1));

    vi.advanceTimersByTime(130 * (path.length - 1));
    expect(store.getSnapshot()?.cells).toEqual(path);
    expect(store.getSnapshot()?.complete).toBe(true);

    vi.advanceTimersByTime(700);
    expect(store.getSnapshot()).toBeNull();
    expect(changes.at(-1)).toBeNull();
    expect(changes).toHaveLength(path.length + 1);
  });

  it('queues a second word behind the first rather than over it', () => {
    const store = traces();
    store.offer(puzzle, [event(THEM, words[0]), event(THEM, words[1])], 0);

    vi.advanceTimersByTime(120);
    expect(store.getSnapshot()?.word).toBe(words[0]);
    vi.advanceTimersByTime(130 * (pathOf(words[0]).length - 1) + 700);
    // The first is done and the second has not started: never both at once.
    expect(store.getSnapshot()).toBeNull();
    vi.advanceTimersByTime(120);
    expect(store.getSnapshot()?.word).toBe(words[1]);
  });

  it('lights the whole word at once when less motion is asked for', () => {
    const store = traces(true);
    store.offer(puzzle, [event(THEM, words[0])], 0);
    vi.advanceTimersByTime(120);
    expect(store.getSnapshot()?.cells).toEqual(pathOf(words[0]));
    vi.advanceTimersByTime(700);
    expect(store.getSnapshot()).toBeNull();
  });
});

describe('what is never played', () => {
  it('starts no clock at all for a backlog replayed on reconnect', () => {
    const store = traces();
    const backlog = words.slice(0, 4).map((word) => event(THEM, word));
    store.offer(puzzle, backlog, backlog[backlog.length - 1].seq);

    expect(store.getSnapshot()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(10_000);
    expect(store.getSnapshot()).toBeNull();
  });

  it('plays the next live find after that backlog, and only that', () => {
    const store = traces();
    const backlog = words.slice(0, 4).map((word) => event(THEM, word));
    store.offer(puzzle, backlog, backlog[backlog.length - 1].seq);

    const live = event(THEM, words[4]);
    store.offer(puzzle, [...backlog, live], backlog[backlog.length - 1].seq);
    vi.advanceTimersByTime(120);
    expect(store.getSnapshot()?.word).toBe(words[4]);
  });

  it('never plays my own word back at me', () => {
    const store = traces();
    store.offer(puzzle, [event(ME, words[0])], 0);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(10_000);
    expect(store.getSnapshot()).toBeNull();
  });

  it('offers the same log twice without playing anything twice', () => {
    const store = traces();
    const events = [event(THEM, words[0])];
    store.offer(puzzle, events, 0);
    store.offer(puzzle, events, 0);
    vi.advanceTimersByTime(120 + 130 * (pathOf(words[0]).length - 1) + 700);
    expect(store.getSnapshot()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('leaving', () => {
  it('drops what is playing when the board changes underneath it', () => {
    const store = traces();
    store.offer(puzzle, [event(THEM, words[0])], 0);
    vi.advanceTimersByTime(120 + 130);

    const other = buildPuzzle('medium', 20260232);
    store.offer(other, [], 0);
    expect(store.getSnapshot()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stops its clock when the match is left', () => {
    const store = traces();
    store.offer(puzzle, [event(THEM, words[0])], 0);
    store.close();
    expect(vi.getTimerCount()).toBe(0);
    expect(store.getSnapshot()).toBeNull();
  });
});

describe('who is listening', () => {
  it('stops telling a listener that has unsubscribed', () => {
    const store = traces();
    let told = 0;
    const stop = store.subscribe(() => {
      told += 1;
    });

    store.offer(puzzle, [event(THEM, words[0])], 0);
    vi.advanceTimersByTime(120 + 130);
    expect(told).toBeGreaterThan(0);

    const afterStopping = told;
    stop();
    vi.advanceTimersByTime(130 * 4);
    expect(told).toBe(afterStopping);
  });

  it('asks the device about reduced motion when nothing is injected', () => {
    // The default probe is the only part that needs a browser, so it is the
    // one thing the injected `reduced` hides. Stub the media query it reads.
    const matches = vi.fn(() => ({ matches: true }));
    const previous = globalThis.window;
    globalThis.window = { matchMedia: matches } as unknown as Window & typeof globalThis;
    try {
      const store = new OpponentTraces({ me: ME });
      store.offer(puzzle, [event(THEM, words[0])], 0);
      // The probe is read on the tick, not when the word is offered.
      vi.advanceTimersByTime(120 + 130);
      expect(matches).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    } finally {
      globalThis.window = previous;
    }
  });
});
