import { randomLetter, type Dictionary } from './dictionary';
import { pick, type Rng } from './rng';
import type { Counter } from './tally';
import type { Cell, Difficulty } from './types';

const STEPS = 800;
/** How readily a worse board is taken, at the first step and at the last. */
const HOT = 0.3;
const COLD = 0.02;
/** The share of moves that swap two letters rather than change one. */
const SWAPS = 0.3;
/** Each board aims for its own word count, and this share of the band either
    side of it, or they would all stop just inside the most the band allows. */
const AIM = 0.12;
/** The share of a board that may be vowels. */
const FEWEST_VOWELS = 0.28;
const MOST_VOWELS = 0.45;
/** What a whole band's worth of words too many costs, in stranded squares. */
const WORD_COST = 10;

const A = 97;
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u'].map((letter) => letter.charCodeAt(0) - A));

/**
 * Whether to take a board that is worse by `rise`: the usual e^-x odds, less
 * likely the worse it is and the colder it gets. It is written out as a
 * polynomial because browsers may round `Math.exp` differently, and one
 * different answer would give two players of the same code different boards.
 */
export function accepts(rise: number, heat: number, roll: number): boolean {
  if (rise <= 0) return true;
  const x = rise / heat;
  return roll * (1 + x * (1 + (x / 2) * (1 + (x / 3) * (1 + x / 4)))) < 1;
}

/** How far the letters are from a fair mix, before looking for any words. */
function imbalance(letters: Uint8Array, caps: Uint8Array): number {
  const counts = new Uint8Array(26);
  let vowels = 0;
  let over = 0;
  for (const letter of letters) {
    if (++counts[letter] > caps[letter]) over++;
    if (VOWELS.has(letter)) vowels++;
  }
  const cells = letters.length;
  return over + Math.max(0, FEWEST_VOWELS * cells - vowels, vowels - MOST_VOWELS * cells);
}

/**
 * Fill every square around an anchor word by simulated annealing: start from
 * random letters, then change or swap one at a time, keeping what brings the
 * board nearer to one worth playing and now and then something that does not,
 * so it is not stuck with the first letters it was dealt. Returns null if the
 * board never came right, and the caller starts again from another anchor.
 */
export function anneal(
  difficulty: Difficulty,
  limits: NonNullable<Difficulty['full']>,
  anchor: { readonly word: string; readonly path: readonly Cell[] },
  count: Counter,
  dict: Dictionary,
  rng: Rng,
): string[] | null {
  const { size, minWords, maxWords } = difficulty;
  const letters = new Uint8Array(size * size);
  const draw = (): number => randomLetter(dict.letterFrequency, rng()).charCodeAt(0) - A;

  /* The anchor is never touched, so a letter it repeats more than the limit
     allows is allowed that often. */
  const caps = new Uint8Array(26);
  anchor.path.forEach((cell, i) => {
    letters[cell] = anchor.word.charCodeAt(i) - A;
    caps[letters[cell]]++;
  });
  for (let i = 0; i < 26; i++) caps[i] = Math.max(caps[i], limits.maxRepeats);

  const onAnchor = new Set(anchor.path);
  const free = Array.from(letters.keys()).filter((cell) => !onAnchor.has(cell));
  for (const cell of free) letters[cell] = draw();

  const band = maxWords - minWords;
  const aim = minWords + rng() * band;
  const fewest = Math.max(minWords, aim - AIM * band);
  const most = Math.min(maxWords, aim + AIM * band);
  const wordCost = (): number => {
    const { listed, rare, stranded } = count(letters);
    const outside = Math.max(0, listed - most, fewest - listed);
    const tooRare = Math.max(0, rare - limits.maxRare);
    return stranded + ((outside + tooRare) * WORD_COST) / maxWords;
  };

  let cost = imbalance(letters, caps) + wordCost();
  for (let step = 0; step < STEPS && cost > 0; step++) {
    const heat = HOT + (COLD - HOT) * (step / STEPS);
    const cell = pick(free, rng);
    const other = rng() < SWAPS ? pick(free, rng) : cell;
    const before = letters[cell];
    const otherBefore = letters[other];
    letters[cell] = other === cell ? draw() : otherBefore;
    if (other !== cell) letters[other] = before;
    if (letters[cell] === before) continue;

    /* Counting words is nearly all of the work, and can only add to the cost,
       so a mix of letters already too poor to take is dropped before it. */
    const roll = rng();
    const mix = imbalance(letters, caps);
    if (accepts(mix - cost, heat, roll)) {
      const next = mix + wordCost();
      if (accepts(next - cost, heat, roll)) {
        cost = next;
        continue;
      }
    }
    letters[cell] = before;
    letters[other] = otherBefore;
  }
  return cost > 0 ? null : Array.from(letters, (letter) => String.fromCharCode(A + letter));
}
