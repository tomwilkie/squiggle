import type { SubmitOutcome } from '../model/game';

/**
 * What the readout says about a submitted word. The colour it says it in comes
 * from the outcome's verdict (UX-16), so the readout and the tiles cannot drift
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

/**
 * What a shared link says about itself beside the URL (UX-17). A bare link in a
 * message says nothing about where it goes, and an invite to a match and a
 * board to play on your own are different invitations.
 */
export const SHARE_MESSAGES = {
  board: {
    title: 'Squiggle GB',
    text: 'A Squiggle GB grid — see how many words you can find in it.',
  },
  invite: {
    title: 'A game of Squiggle GB',
    text: 'Come and play me at Squiggle GB: one grid, both of us, and whoever finds a word first keeps it.',
  },
} as const;
