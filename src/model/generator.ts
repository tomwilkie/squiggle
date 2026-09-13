import {
  BONUS_TIER,
  LIST_CEILING,
  dictionary,
  letterMask,
  randomLetter,
  type Dictionary,
} from './dictionary';
import { neighbours, placeWord, punchHoles } from './grid';
import { mulberry32, pick, type Rng } from './rng';
import { buildTrie, solveGrid } from './solver';
import type { Cell, Difficulty, Puzzle } from './types';

const ATTEMPTS = 60;
const REPAIRS = 25;

/* A stranded square needs a letter its neighbours can work with, so lean vowel
   when it is surrounded by consonants and the other way round. */
const VOWELS = 'aaaeeeeiioou';
const CONSONANTS = 'rrssttllnndcmpghbfkvw';
const VOWEL_SHARE = 0.38;

function repairLetter(
  cell: Cell,
  grid: readonly (string | null)[],
  around: readonly (readonly Cell[])[],
  rng: Rng,
): string {
  let vowels = 0;
  let others = 0;
  for (const neighbour of around[cell]) {
    const letter = grid[neighbour];
    if (!letter) continue;
    if ('aeiou'.includes(letter)) vowels++;
    else others++;
  }
  const pool = vowels / Math.max(1, vowels + others) < VOWEL_SHARE ? VOWELS : CONSONANTS;
  return pool[Math.floor(rng() * pool.length)];
}

function byLengthThenAlpha(a: string, b: string): number {
  return a.length - b.length || a.localeCompare(b);
}

/**
 * Build a grid: blank squares out, lay an anchor word along a self-avoiding
 * walk, fill the rest from letter frequencies, then repair any square no listed
 * word runs through. Returns null if nothing acceptable turned up.
 */
export function generate(
  difficulty: Difficulty,
  seed: number,
  dict: Dictionary = dictionary(),
): Puzzle | null {
  const rng = mulberry32(seed);
  const { size } = difficulty;
  const cells = size * size;

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const live = punchHoles(size, difficulty.holes, rng);
    const around = neighbours(size, live);
    const liveCount = live.filter(Boolean).length;

    /* The anchor is the longest word on the board, so its length is the lever
       for a bigger grid holding longer words rather than simply more of them. */
    const longest = Math.min(difficulty.anchorMax, liveCount);
    const shortest = Math.min(difficulty.anchorMin, longest);
    const anchors = dict.anchorsUpTo(difficulty.anchorTier);
    let anchor: string | null = null;
    let anchorPath: Cell[] | null = null;
    for (let tries = 0; tries < 120 && !anchorPath; tries++) {
      const candidate = pick(anchors, rng);
      if (candidate.length < shortest || candidate.length > longest) continue;
      anchor = candidate;
      anchorPath = placeWord(candidate, size, live, around, rng);
    }
    if (!anchor || !anchorPath) continue;

    const grid: (string | null)[] = Array<string | null>(cells).fill(null);
    anchorPath.forEach((cell, i) => (grid[cell] = anchor[i]));
    const onAnchor = new Set(anchorPath);
    for (let cell = 0; cell < cells; cell++) {
      if (live[cell] && !grid[cell]) grid[cell] = randomLetter(dict.letterFrequency, rng());
    }

    for (let repair = 0; repair < REPAIRS; repair++) {
      const mask = letterMask(grid);
      const solved = solveGrid(dict, grid, size, around, buildTrie(dict, mask, liveCount));

      /* Three kinds of word: the list is British and common enough to ask for,
         the bonuses are outside the dictionary altogether, and in between sit
         British words too rare to require of anyone. */
      const required: string[] = [];
      const bonus = new Set<string>();
      const unlisted = new Set<string>();
      const covered = new Set<Cell>();
      for (const [word, record] of solved) {
        if (record.tier === BONUS_TIER) {
          bonus.add(word);
        } else if (record.tier > LIST_CEILING) {
          unlisted.add(word);
        } else {
          required.push(word);
          for (const cell of record.path) covered.add(cell);
        }
      }

      const stranded: Cell[] = [];
      for (let cell = 0; cell < cells; cell++) {
        if (live[cell] && !covered.has(cell)) stranded.push(cell);
      }

      if (!stranded.length) {
        if (required.length < difficulty.minWords || required.length > difficulty.maxWords) {
          break; // right letters, wrong number of words: start over
        }
        required.sort(byLengthThenAlpha);
        if (required[required.length - 1].length < difficulty.anchorMin) {
          break; // the long word did not come through as a word to find
        }

        // One more pass over the finished grid, this time collecting every
        // route each word has. Doing it here keeps it off the hot loop.
        const detailed = solveGrid(
          dict,
          grid,
          size,
          around,
          buildTrie(dict, mask, liveCount),
          true,
        );
        const paths = new Map<string, readonly Cell[]>();
        const starts = new Map<string, readonly Cell[]>();
        const uses = new Map<string, readonly Cell[]>();
        for (const [word, record] of detailed) {
          paths.set(word, record.path);
          starts.set(word, [...(record.starts ?? [])]);
          uses.set(word, [...(record.uses ?? [])]);
        }

        return {
          difficultyId: difficulty.id,
          seed: seed >>> 0,
          size,
          live,
          grid,
          neighbours: around,
          anchor,
          required,
          listed: new Set(required),
          unlisted,
          bonus,
          paths,
          starts,
          uses,
        };
      }

      const movable = stranded.filter((cell) => !onAnchor.has(cell));
      if (!movable.length) break;
      for (const cell of movable) grid[cell] = repairLetter(cell, grid, around, rng);
    }
  }
  return null;
}
