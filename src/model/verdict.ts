import type { SubmitOutcome } from './game';

/**
 * What a submitted word turned out to be, which is what its colour means
 * (UX-16). The middle one is the point of the split: a word that is real but
 * scores nothing is not a mistake, so it must not look like one.
 */
export type Verdict =
  /** On the list, and yours. */
  | 'found'
  /** A word the list never asked for, counted separately. */
  | 'bonus'
  /** A real word that scores nothing: already found, taken, or too rare. */
  | 'known'
  /** Not a word you could have played here. */
  | 'wrong';

const VERDICTS: Record<SubmitOutcome, Verdict> = {
  found: 'found',
  bonus: 'bonus',
  notListed: 'known',
  taken: 'known',
  duplicate: 'known',
  tooShort: 'wrong',
  notOnGrid: 'wrong',
  notAWord: 'wrong',
};

/** One classification, read by both the readout and the tiles. */
export function verdictOf(outcome: SubmitOutcome): Verdict {
  return VERDICTS[outcome];
}
