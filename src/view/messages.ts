import { COUNTDOWN_SECONDS, type SubmitOutcome } from '../model/game';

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
 * What the winner banner says under the verdict when a match ended because
 * somebody gave up rather than because the board was cleared (PLAY-26, UX-22).
 * The verdict itself says who won; this says how, since a conceded match can
 * be won by the player with fewer points and the tiles beside it show both
 * scores.
 */
export const CONCEDED_NOTES: Record<'won' | 'lost', string> = {
  won: 'They gave up — the match is yours',
  lost: 'You gave up — the match is theirs',
};

/**
 * What **Give up** offers. In a match it costs the match, so the button says
 * so and asks a second time before it takes it (PLAY-26).
 */
export const GIVE_UP_NOTES = {
  solo: 'End the grid and show every word',
  match: 'Concede the match: the other player wins it, and both boards end',
  confirm: 'Press again to concede the match',
} as const;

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

/**
 * What the system notification says when a match counts itself in on a page
 * nobody is looking at (PLAY-29). The count is all the warning they get, so
 * the body says how long it is rather than leaving them to guess.
 */
const OPENS_IN = `The board opens in ${String(COUNTDOWN_SECONDS)} seconds.`;

export const MATCH_NOTICES = {
  start: { title: 'Your match is starting', body: `They have joined. ${OPENS_IN}` },
  resume: { title: 'Your match is back on', body: `The pause is over. ${OPENS_IN}` },
  /* Nothing is counting down: the offer waits for them (PLAY-33). */
  rematch: { title: 'They want a rematch', body: 'Come back to the game to accept it.' },
} as const;
