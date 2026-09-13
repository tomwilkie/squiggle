import { BONUS_ONLY, WORDS_BY_TIER, WORD_TIERS } from '../data/words';

const A = 97;
const BONUS_ONLY_TIER = 99;
/** Words at or below this level are common enough to build a grid around. */
const ANCHOR_TIER = 35;

export interface Dictionary {
  /** Every word the game knows, most common tier first. */
  readonly words: readonly string[];
  /** Commonness tier of each word, by the same index. */
  readonly tiers: Int32Array;
  /** Bitmask of the letters each word uses, by the same index. */
  readonly masks: Int32Array;
  /** Words long enough and common enough to lay a grid out around. */
  readonly anchors: readonly string[];
  /** Cumulative letter frequencies of common words, for filling blank squares. */
  readonly letterFrequency: Float64Array;
  has(word: string): boolean;
}

export function createDictionary(
  byTier: Readonly<Record<number, string>> = WORDS_BY_TIER,
  bonusOnly: string = BONUS_ONLY,
): Dictionary {
  const words: string[] = [];
  const tiers: number[] = [];

  for (const tier of WORD_TIERS) {
    for (const word of byTier[tier].split(' ')) {
      if (word) {
        words.push(word);
        tiers.push(tier);
      }
    }
  }
  for (const word of bonusOnly.split(' ')) {
    if (word) {
      words.push(word);
      tiers.push(BONUS_ONLY_TIER);
    }
  }

  const masks = new Int32Array(words.length);
  const known = new Set(words);
  const anchors: string[] = [];
  const counts = new Float64Array(26);

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    let mask = 0;
    for (let j = 0; j < word.length; j++) {
      const letter = word.charCodeAt(j) - A;
      mask |= 1 << letter;
      if (tiers[i] <= ANCHOR_TIER) counts[letter]++;
    }
    masks[i] = mask;
    if (tiers[i] <= ANCHOR_TIER) anchors.push(word);
  }

  const total = counts.reduce((sum, n) => sum + n, 0);
  const letterFrequency = new Float64Array(26);
  let running = 0;
  for (let i = 0; i < 26; i++) {
    running += counts[i] / total;
    letterFrequency[i] = running;
  }

  return {
    words,
    tiers: Int32Array.from(tiers),
    masks,
    anchors,
    letterFrequency,
    has: (word) => known.has(word),
  };
}

let cached: Dictionary | undefined;

/** The shipped dictionary, built once on first use. */
export function dictionary(): Dictionary {
  cached ??= createDictionary();
  return cached;
}

export function randomLetter(frequency: Float64Array, roll: number): string {
  for (let i = 0; i < 26; i++) {
    if (roll <= frequency[i]) return String.fromCharCode(A + i);
  }
  return 'e';
}

export function letterMask(letters: readonly (string | null)[]): number {
  let mask = 0;
  for (const letter of letters) {
    if (letter) mask |= 1 << (letter.charCodeAt(0) - A);
  }
  return mask;
}
