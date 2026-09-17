import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadGrid, saveGrid } from './storage';
import { formatGridCode, type GridRef } from '../model/code';
import type { GameSnapshot } from '../model/game';

const REF: GridRef = { difficultyId: 'medium', seed: 1234 };
const KEY = `squiggle-gb-grid-${formatGridCode(REF)}`;

const SNAPSHOT: GameSnapshot = {
  found: ['aces', 'excels'],
  bonusFound: ['clive'],
  given: ['aces'],
  opened: ['excels'],
  turns: 1,
  elapsed: 42,
  gaveUp: false,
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
   * Hints were taken out (PLAY-23), and a player mid-grid when that shipped has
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
