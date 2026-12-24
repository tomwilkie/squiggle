import { BONUS_TIER, LIST_CEILING, type Dictionary } from './dictionary';
import type { Cell } from './types';

/**
 * Every British word as one trie, packed into flat arrays. A node's children
 * sit side by side in letter order, so a child is found by counting the lower
 * bits of the node's mask rather than by keeping 26 slots a node, which would
 * be about 28 MB of mostly nothing.
 */
interface PackedTrie {
  /** Which letters carry on from each node, as bits. */
  readonly masks: Int32Array;
  /** Where each node's children start. */
  readonly children: Int32Array;
  /** The word each node ends, by its index in the dictionary, or -1. */
  readonly words: Int32Array;
}

export interface Tally {
  /** Words that would go on the list. */
  readonly listed: number;
  /** British words on the board that are too rare to list. */
  readonly rare: number;
  /** Squares no listed word runs through. */
  readonly stranded: number;
}

/** Counts what a board spells. Letters are 0 to 25, one for every square. */
export type Counter = (letters: Uint8Array) => Tally;

function bitCount(bits: number): number {
  let n = bits - ((bits >>> 1) & 0x55555555);
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function packTrie(dict: Dictionary): PackedTrie {
  /* Grown first as linked lists, because the packed order is only known once
     every word is in. */
  let room = 1;
  for (const word of dict.words) room += word.length;
  const first = new Int32Array(room);
  const sibling = new Int32Array(room);
  const letters = new Uint8Array(room);
  const ends = new Int32Array(room).fill(-1);
  let nodes = 1;

  for (let i = 0; i < dict.words.length; i++) {
    if (dict.tiers[i] === BONUS_TIER) continue;
    let node = 0;
    for (let j = 0; j < dict.words[i].length; j++) {
      const letter = dict.words[i].charCodeAt(j) - 97;
      let child = first[node];
      while (child && letters[child] !== letter) child = sibling[child];
      if (!child) {
        child = nodes++;
        letters[child] = letter;
        sibling[child] = first[node];
        first[node] = child;
      }
      node = child;
    }
    ends[node] = i;
  }

  const masks = new Int32Array(nodes);
  const children = new Int32Array(nodes);
  const words = new Int32Array(nodes);
  const order = new Int32Array(nodes);
  const byLetter = new Int32Array(26);
  let placed = 1;
  for (let at = 0; at < nodes; at++) {
    const node = order[at];
    words[at] = ends[node];
    children[at] = placed;
    let mask = 0;
    for (let child = first[node]; child; child = sibling[child]) {
      mask |= 1 << letters[child];
      byLetter[letters[child]] = child;
    }
    masks[at] = mask;
    for (let letter = 0; letter < 26; letter++) {
      if (mask & (1 << letter)) order[placed++] = byLetter[letter];
    }
  }
  return { masks, children, words };
}

/** Built once a dictionary, since every board is counted against the same words. */
const packed = new WeakMap<Dictionary, PackedTrie>();

/**
 * Something that counts the words on a full board, over and over, as fast as
 * possible: `solveGrid` without the words or their routes. It walks the squares
 * in the same order, so the route it covers squares with is the one `solveGrid`
 * keeps, and a board it calls covered is covered on the finished puzzle too.
 */
export function createCounter(dict: Dictionary, around: readonly (readonly Cell[])[]): Counter {
  let trie = packed.get(dict);
  if (!trie) {
    trie = packTrie(dict);
    packed.set(dict, trie);
  }
  const { masks, children, words } = trie;
  const { tiers } = dict;
  const cells = around.length;
  const seen = new Int32Array(dict.words.length);
  const used = new Uint8Array(cells);
  const covered = new Uint8Array(cells);
  const path = new Uint8Array(cells);
  let round = 0;
  let listed = 0;
  let rare = 0;

  /** Step onto a square whose letter is known to carry on from `node`. */
  const walk = (letters: Uint8Array, cell: Cell, node: number, depth: number): void => {
    const next = children[node] + bitCount(masks[node] & ((1 << letters[cell]) - 1));
    used[cell] = 1;
    path[depth] = cell;

    const word = words[next];
    if (word >= 0 && seen[word] !== round) {
      seen[word] = round;
      if (tiers[word] > LIST_CEILING) rare++;
      else {
        listed++;
        for (let i = 0; i <= depth; i++) covered[path[i]] = 1;
      }
    }
    /* Most neighbours lead nowhere, so they are ruled out here rather than in
       a call of their own: this loop is where generation spends its time. */
    const onward = masks[next];
    if (onward) {
      for (const neighbour of around[cell]) {
        if (!used[neighbour] && onward & (1 << letters[neighbour])) {
          walk(letters, neighbour, next, depth + 1);
        }
      }
    }
    used[cell] = 0;
  };

  return (letters) => {
    round++;
    listed = 0;
    rare = 0;
    covered.fill(0);
    for (let cell = 0; cell < cells; cell++) {
      if (masks[0] & (1 << letters[cell])) walk(letters, cell, 0, 0);
    }
    let stranded = 0;
    for (let cell = 0; cell < cells; cell++) if (!covered[cell]) stranded++;
    return { listed, rare, stranded };
  };
}
