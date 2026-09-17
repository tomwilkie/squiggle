/** The help Squaredle hands you as you get on with it, and what it gives away. */

export type HelpTierKey = 'starts' | 'uses' | 'opens';

export interface HelpTier {
  readonly key: HelpTierKey;
  /** Share of the word list that has to be found first. */
  readonly at: number;
  readonly note: string;
}

export const HELP_TIERS: readonly HelpTier[] = [
  { key: 'starts', at: 1 / 3, note: 'the board shows how many words start on each letter' },
  { key: 'uses', at: 1 / 2, note: 'the board shows how many words run through each letter' },
  {
    key: 'opens',
    at: 2 / 3,
    // The halving comes with the tier, so the warning comes with the note it
    // is announced by and counted down to (PLAY-21).
    note: 'the list shows how each remaining word opens — and finds are worth half from then on',
  },
];

export interface HelpState extends Record<HelpTierKey, boolean> {
  /** The tier not yet reached, and how many words away it is. */
  readonly next: { readonly tier: HelpTier; readonly more: number } | null;
}

export function helpState(found: number, total: number, finished: boolean): HelpState {
  let next: HelpState['next'] = null;
  const unlocked = {} as Record<HelpTierKey, boolean>;
  for (const tier of HELP_TIERS) {
    const at = Math.ceil(total * tier.at);
    unlocked[tier.key] = finished || found >= at;
    if (!unlocked[tier.key] && !next) next = { tier, more: at - found };
  }
  return { ...unlocked, next };
}

export interface Opening {
  /** Letters shown from the front. */
  readonly lead: number;
  /** Letters shown from the end. */
  readonly tail: number;
}

/**
 * How much of a word the list gives away once that tier is reached: the opening
 * letter, two for longer words, and a glimpse of the ending for the longest.
 */
export function opening(word: string, opens: boolean): Opening {
  if (!opens) return { lead: 0, tail: 0 };
  if (word.length >= 9) return { lead: 2, tail: 2 };
  if (word.length >= 6) return { lead: 2, tail: 0 };
  return { lead: 1, tail: 0 };
}

export const DOT = '•';

/** The masked form of a word: revealed letters, with dots for the rest. */
export function maskWord(word: string, lead: number, tail: number): string {
  // At least one letter always stays hidden, however much has been given away.
  const capped = Math.min(tail, Math.max(0, word.length - 1 - lead));
  const hidden = Math.max(0, word.length - lead - capped);
  const ending = capped > 0 ? word.slice(word.length - capped) : '';
  return word.slice(0, lead) + DOT.repeat(hidden) + ending;
}
