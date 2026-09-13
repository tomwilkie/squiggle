import type { Dictionary } from './dictionary';
import type { Cell } from './types';

const WORD = Symbol('word');

export interface TrieNode {
  [letter: string]: TrieNode | undefined;
  [WORD]?: number;
}

export interface SolvedWord {
  /** One route that spells the word. */
  readonly path: readonly Cell[];
  readonly tier: number;
  /** Every square the word can start on. Only collected in detail mode. */
  readonly starts?: Set<Cell>;
  /** Every square any route of the word runs through. Detail mode only. */
  readonly uses?: Set<Cell>;
}

/**
 * A trie of just the words whose letters this grid could possibly supply.
 * Building it dominates generation, and repairing a square usually leaves the
 * set of letters alone, so the last few are kept.
 */
const cache = new Map<string, TrieNode>();
const CACHE_LIMIT = 24;

export function buildTrie(dict: Dictionary, gridMask: number, maxLength: number): TrieNode {
  const key = `${String(gridMask)}:${String(maxLength)}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const root: TrieNode = Object.create(null) as TrieNode;
  for (let i = 0; i < dict.words.length; i++) {
    if ((dict.masks[i] & ~gridMask) !== 0) continue;
    const word = dict.words[i];
    if (word.length > maxLength) continue;
    let node = root;
    for (const letter of word) {
      node = node[letter] ??= Object.create(null) as TrieNode;
    }
    node[WORD] = i;
  }

  cache.set(key, root);
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return root;
}

/**
 * Every word that can be traced on the grid, with a route that spells it.
 *
 * In detail mode it also collects every square a word can start on and every
 * square any of its routes runs through — the counts shown on the board have
 * to allow for a word having more than one route. The walk visits every route
 * anyway, so this costs only the bookkeeping.
 */
export function solveGrid(
  dict: Dictionary,
  grid: readonly (string | null)[],
  size: number,
  around: readonly (readonly Cell[])[],
  root: TrieNode,
  detail = false,
): Map<string, SolvedWord> {
  const found = new Map<string, SolvedWord>();
  const used = new Uint8Array(size * size);
  const path: Cell[] = [];

  const walk = (cell: Cell, node: TrieNode): void => {
    const letter = grid[cell];
    if (letter === null) return;
    const next = node[letter];
    if (!next) return;

    used[cell] = 1;
    path.push(cell);

    const index = next[WORD];
    if (index !== undefined) {
      const word = dict.words[index];
      let record = found.get(word);
      if (!record) {
        record = detail
          ? { path: [...path], tier: dict.tiers[index], starts: new Set(), uses: new Set() }
          : { path: [...path], tier: dict.tiers[index] };
        found.set(word, record);
      }
      if (detail) {
        record.starts?.add(path[0]);
        for (const step of path) record.uses?.add(step);
      }
    }

    for (const neighbour of around[cell]) {
      if (!used[neighbour]) walk(neighbour, next);
    }

    used[cell] = 0;
    path.pop();
  };

  for (let cell = 0; cell < size * size; cell++) {
    if (grid[cell] !== null) walk(cell, root);
  }
  return found;
}

/** A route spelling exactly this text, or null. Used to light up typing. */
export function findPath(
  grid: readonly (string | null)[],
  size: number,
  around: readonly (readonly Cell[])[],
  text: string,
): Cell[] | null {
  if (!text) return null;
  const used = new Uint8Array(size * size);
  const path: Cell[] = [];

  const walk = (cell: Cell, depth: number): boolean => {
    if (grid[cell] !== text[depth]) return false;
    used[cell] = 1;
    path.push(cell);
    if (depth === text.length - 1) return true;
    for (const neighbour of around[cell]) {
      if (!used[neighbour] && walk(neighbour, depth + 1)) return true;
    }
    used[cell] = 0;
    path.pop();
    return false;
  };

  for (let cell = 0; cell < size * size; cell++) {
    if (grid[cell] !== null && walk(cell, 0)) return path;
  }
  return null;
}
