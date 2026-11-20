import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FINISHED_FOR_MS, lastGrid, loadGrid, saveGrid } from './storage';
import { formatGridCode, type GridRef } from '../model/code';
import type { GameSnapshot } from '../model/game';

const REF: GridRef = { difficultyId: 'medium', seed: 1234 };
const KEY = `squiggle-gb-grid-${formatGridCode(REF)}`;
const T0 = 1_700_000_000_000;

const SNAPSHOT: GameSnapshot = {
  found: ['aces', 'excels'],
  bonusFound: ['clive'],
  given: ['aces'],
  opened: ['excels'],
  turns: 1,
  elapsed: 42,
  gaveUp: false,
  finishedAt: null,
};

/** A localStorage that is a Map, so a test can plant what an older build wrote. */
function fakeStorage(): Map<string, string> {
  const store = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    },
  });
  return store;
}

let store: Map<string, string>;

beforeEach(() => {
  store = fakeStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('saved progress', () => {
  it('reads back a grid it saved', () => {
    saveGrid(REF, SNAPSHOT);
    expect(loadGrid(REF)).toEqual(SNAPSHOT);
  });

  /**
   * Hints were taken out (PLAY-24), and a player mid-grid when that shipped has
   * a snapshot on disk carrying `hints` and `hinted`. The fields are ignored
   * rather than rejected: the board comes back with the words that were found
   * on it, which is what the player left.
   */
  it('restores a grid saved by a build that still had hints', () => {
    store.set(
      KEY,
      JSON.stringify({
        found: ['aces', 'excels'],
        bonusFound: ['clive'],
        given: ['aces'],
        opened: ['excels'],
        hinted: { seclusive: 2 },
        hints: 3,
        turns: 1,
        elapsed: 42,
        gaveUp: false,
        code: formatGridCode(REF),
      }),
    );
    expect(loadGrid(REF)).toEqual(SNAPSHOT);
  });

  it('keeps nothing from a grid that was never saved, or that is not a snapshot', () => {
    expect(loadGrid(REF)).toBeNull();
    store.set(KEY, '{"found":"not an array"}');
    expect(loadGrid(REF)).toBeNull();
  });
});

/**
 * A bare visit comes back to the last board, unless that board was finished a
 * while ago (PLAY-31): a board cleared yesterday is not what a player opening
 * the game today has come for.
 */
describe('the grid a bare visit opens', () => {
  it('is the last one played, however long an unfinished board has sat', () => {
    saveGrid(REF, SNAPSHOT);
    expect(lastGrid(T0 + 30 * FINISHED_FOR_MS)).toEqual(REF);
  });

  it('is the last one while a finished board is still fresh', () => {
    saveGrid(REF, { ...SNAPSHOT, gaveUp: true, finishedAt: T0 });
    expect(lastGrid(T0 + FINISHED_FOR_MS)).toEqual(REF);
  });

  it('is none once the last board was finished long enough ago', () => {
    saveGrid(REF, { ...SNAPSHOT, finishedAt: T0 });
    expect(lastGrid(T0 + FINISHED_FOR_MS + 1)).toBeNull();
  });

  it('is the last one when it was saved before boards were stamped', () => {
    saveGrid(REF, { ...SNAPSHOT, gaveUp: true, finishedAt: T0 });
    const stored = JSON.parse(store.get(KEY) ?? '{}') as Record<string, unknown>;
    delete stored.finishedAt;
    store.set(KEY, JSON.stringify(stored));
    expect(loadGrid(REF)?.finishedAt).toBeNull();
    expect(lastGrid(T0 + 30 * FINISHED_FOR_MS)).toEqual(REF);
  });

  it('is none when nothing has been played', () => {
    expect(lastGrid(T0)).toBeNull();
  });
});
