import type { SubmitOutcome } from '../model/game';

/**
 * What the readout says about a submitted word. The colour it says it in comes
 * from the outcome's verdict (R44), so the readout and the tiles cannot drift
 * into two classifications of the same eight outcomes.
 */
export const OUTCOME_NOTES: Record<SubmitOutcome, string> = {
  found: 'Found it!',
  bonus: 'Bonus word!',
  notListed: 'A word — but too rare for this list.',
  taken: 'Too slow — they got there first.',
  duplicate: 'Already found.',
  tooShort: 'Too short — four letters or more.',
  notOnGrid: 'A word, but not on this grid.',
  notAWord: 'Not in the British English dictionary.',
};

export const IDLE_NOTE = 'Trace or type a word of four letters or more.';
