import { BONUS_ONLY, WORDS_BY_TIER, WORD_TIERS } from '../data/words';

const A = 97;
/** Marks a word that is not in the British dictionary at all. */
export const BONUS_TIER = 99;
/**
 * The rarest SCOWL band a word can come from and still be asked for. Above it
 * the dictionary is into the archaic and the specialist — daws, knar, daks —
 * words a grid should accept but never require.
 */
export const LIST_CEILING = 50;
/** The most obscure word the generator will build a grid around. */
const ANCHOR_CEILING = 35;
/**
 * Contractions SCOWL files under ordinary English words, common enough to be
 * asked for. They are bonus words (PLAY-35), marked here rather than moved in
 * words.ts: an anchor is picked by its place in the pool, so taking a word out
 * of its band would deal a different grid for nearly every shared code.
 */
const CONTRACTIONS: ReadonlySet<string> = new Set([
  'betcha',
  'dunno',
  'gimme',
  'gonna',
  'gotta',
  'kinda',
  'lemme',
  'sorta',
  'wanna',
]);

export interface Dictionary {
  /** Every word the game knows, most common tier first. */
  readonly words: readonly string[];
  /** Commonness tier of each word, by the same index. */
  readonly tiers: Int32Array;
  /** Bitmask of the letters each word uses, by the same index. */
  readonly masks: Int32Array;
  /** Words common enough to lay a grid out around, up to a given level. */
  anchorsUpTo(tier: number): readonly string[];
  /** Cumulative letter frequencies of common words, for filling blank squares. */
  readonly letterFrequency: Float64Array;
  /** Known at all — British, or one of the bonus words outside that. */
  has(word: string): boolean;
  /** In the British dictionary, so it belongs on a word list. */
  isBritish(word: string): boolean;
}

export function createDictionary(
  byTier: Readonly<Record<number, string>> = WORDS_BY_TIER,
  bonusOnly: string = BONUS_ONLY,
): Dictionary {
  const words: string[] = [];
  const tiers: number[] = [];
  const add = (list: string, tier: number): void => {
    for (const word of list.split(' ')) {
      if (word) {
        words.push(word);
        tiers.push(tier);
      }
    }
  };

  for (const tier of WORD_TIERS) add(byTier[tier], tier);
  add(bonusOnly, BONUS_TIER);

  const masks = new Int32Array(words.length);
  const known = new Set(words);
  const british = new Set<string>();
  const anchors = new Map<number, string[]>();
  const counts = new Float64Array(26);

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const tier = tiers[i];
    const canAnchor = tier <= ANCHOR_CEILING;
    let mask = 0;
    for (let j = 0; j < word.length; j++) {
      const letter = word.charCodeAt(j) - A;
      mask |= 1 << letter;
      if (canAnchor) counts[letter]++;
    }
    masks[i] = mask;
    if (CONTRACTIONS.has(word)) tiers[i] = BONUS_TIER;
    if (tiers[i] !== BONUS_TIER) british.add(word);
    if (canAnchor) {
      const pool = anchors.get(tier) ?? [];
      pool.push(word);
      anchors.set(tier, pool);
    }
  }

  const anchorCache = new Map<number, readonly string[]>();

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
    letterFrequency,
    has: (word) => known.has(word),
    isBritish: (word) => british.has(word),
    anchorsUpTo(tier) {
      const cached = anchorCache.get(tier);
      if (cached) return cached;
      const pool = [...anchors.entries()]
        .filter(([level]) => level <= tier)
        .flatMap(([, pool]) => pool);
      anchorCache.set(tier, pool);
      return pool;
    },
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
