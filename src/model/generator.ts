import { anneal } from './anneal';
import { FULL_BOARDS } from './code';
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
import type { Difficulty } from './types';
import { buildTrie, solveGrid, type SolvedWord } from './solver';
import { createCounter } from './tally';
import type { Cell, Puzzle } from './types';

const ATTEMPTS = 60;
const REPAIRS = 25;
/** Anchors to try annealing a full board around. */
const RESTARTS = 20;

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
 * The anchor is the longest word on the board, so its length is the lever for
 * a bigger grid holding longer words rather than simply more of them. Draws
 * from the common words until one of the wanted length fits along a walk.
 */
function layAnchor(
  difficulty: Difficulty,
  dict: Dictionary,
  live: readonly boolean[],
  around: readonly (readonly Cell[])[],
  rng: Rng,
): { readonly word: string; readonly path: readonly Cell[] } | null {
  const liveCount = live.filter(Boolean).length;
  const longest = Math.min(difficulty.anchorMax, liveCount);
  const shortest = Math.min(difficulty.anchorMin, longest);
  const anchors = dict.anchorsUpTo(difficulty.anchorTier);
  for (let tries = 0; tries < 120; tries++) {
    const word = pick(anchors, rng);
    if (word.length < shortest || word.length > longest) continue;
    const path = placeWord(word, difficulty.size, live, around, rng);
    if (path) return { word, path };
  }
  return null;
}

/**
 * Sort what a grid spells into three kinds of word: the list is British and
 * common enough to ask for, the bonuses are outside the dictionary altogether,
 * and in between sit British words too rare to require of anyone.
 */
function sortWords(solved: ReadonlyMap<string, SolvedWord>) {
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
  required.sort(byLengthThenAlpha);
  return { required, bonus, unlisted, covered };
}

/**
 * What the board counts and shades: the squares of the one route the solve
 * kept, and the square that route begins on (PLAY-25). Both are views of
 * `paths`, so the counts, the fade and the trace-out animation all mean the
 * same way of making the word.
 */
function routeMaps(solved: ReadonlyMap<string, SolvedWord>) {
  const paths = new Map<string, readonly Cell[]>();
  const starts = new Map<string, readonly Cell[]>();
  const uses = new Map<string, readonly Cell[]>();
  for (const [word, record] of solved) {
    paths.set(word, record.path);
    starts.set(word, [record.path[0]]);
    uses.set(word, record.path);
  }
  return { paths, starts, uses };
}

/**
 * Build the grid a seed names, or null if nothing acceptable turned up. Which
 * way it is built depends on the seed, so that a code from before full boards
 * still deals the board it always did (PLAY-36).
 */
export function generate(
  difficulty: Difficulty,
  seed: number,
  dict: Dictionary = dictionary(),
): Puzzle | null {
  return difficulty.full && seed >= FULL_BOARDS
    ? dealFull(difficulty, difficulty.full, seed, dict)
    : dealWithHoles(difficulty, seed, dict);
}

/** Lay an anchor word along a self-avoiding walk, and anneal the rest. */
function dealFull(
  difficulty: Difficulty,
  limits: NonNullable<Difficulty['full']>,
  seed: number,
  dict: Dictionary,
): Puzzle | null {
  const rng = mulberry32(seed);
  const { size } = difficulty;
  const cells = size * size;
  const live = Array<boolean>(cells).fill(true);
  const around = neighbours(size, live);
  const count = createCounter(dict, around);

  for (let restart = 0; restart < RESTARTS; restart++) {
    const anchor = layAnchor(difficulty, dict, live, around, rng);
    if (!anchor) continue;
    const grid = anneal(difficulty, limits, anchor, count, dict, rng);
    if (!grid) continue;

    const solved = solveGrid(dict, grid, size, around, buildTrie(dict, letterMask(grid), cells));
    const { required, bonus, unlisted } = sortWords(solved);
    return {
      difficultyId: difficulty.id,
      seed,
      size,
      live,
      grid,
      neighbours: around,
      anchor: anchor.word,
      required,
      listed: new Set(required),
      unlisted,
      bonus,
      ...routeMaps(solved),
    };
  }
  return null;
}

/**
 * Blank squares out, lay an anchor word along a self-avoiding walk, fill the
 * rest from letter frequencies, then repair any square no listed word runs
 * through. Every Easy board is built this way, with no squares to blank, and so
 * is every other board whose code is older than PLAY-36. Changing it changes
 * the board behind codes that have already been shared.
 */
function dealWithHoles(difficulty: Difficulty, seed: number, dict: Dictionary): Puzzle | null {
  const rng = mulberry32(seed);
  const { size } = difficulty;
  const cells = size * size;

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const live = punchHoles(size, difficulty.holes, rng);
    const around = neighbours(size, live);
    const liveCount = cells - difficulty.holes;

    const anchor = layAnchor(difficulty, dict, live, around, rng);
    if (!anchor) continue;

    const grid: (string | null)[] = Array<string | null>(cells).fill(null);
    anchor.path.forEach((cell, i) => {
      grid[cell] = anchor.word[i];
    });
    const onAnchor = new Set(anchor.path);
    for (let cell = 0; cell < cells; cell++) {
      if (live[cell] && !grid[cell]) grid[cell] = randomLetter(dict.letterFrequency, rng());
    }

    for (let repair = 0; repair < REPAIRS; repair++) {
      const trie = buildTrie(dict, letterMask(grid), liveCount);
      const solved = solveGrid(dict, grid, size, around, trie);

      const { required, bonus, unlisted, covered } = sortWords(solved);

      const stranded: Cell[] = [];
      for (let cell = 0; cell < cells; cell++) {
        if (live[cell] && !covered.has(cell)) stranded.push(cell);
      }

      if (!stranded.length) {
        if (required.length < difficulty.minWords || required.length > difficulty.maxWords) {
          break; // right letters, wrong number of words: start over
        }
        if (required[required.length - 1].length < difficulty.anchorMin) {
          break; // the long word did not come through as a word to find
        }

        return {
          difficultyId: difficulty.id,
          seed,
          size,
          live,
          grid,
          neighbours: around,
          anchor: anchor.word,
          required,
          listed: new Set(required),
          unlisted,
          bonus,
          ...routeMaps(solved),
        };
      }

      const movable = stranded.filter((cell) => !onAnchor.has(cell));
      if (!movable.length) break;
      for (const cell of movable) grid[cell] = repairLetter(cell, grid, around, rng);
    }
  }
  return null;
}
