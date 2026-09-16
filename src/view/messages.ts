import type { SubmitOutcome } from '../model/game';

export interface Message {
  readonly note: string;
  readonly tone: 'good' | 'bonus' | 'bad' | 'dupe';
}

/** What the readout says about a submitted word. */
export const OUTCOME_MESSAGES: Record<SubmitOutcome, Message> = {
  found: { note: 'Found it!', tone: 'good' },
  bonus: { note: 'Bonus word!', tone: 'bonus' },
  notListed: { note: 'A word — but too rare for this list.', tone: 'dupe' },
  taken: { note: 'Too slow — they got there first.', tone: 'dupe' },
  duplicate: { note: 'Already found.', tone: 'dupe' },
  tooShort: { note: 'Too short — four letters or more.', tone: 'bad' },
  notOnGrid: { note: 'A word, but not on this grid.', tone: 'bad' },
  notAWord: { note: 'Not in the British English dictionary.', tone: 'bad' },
};

export const IDLE_NOTE = 'Trace or type a word of four letters or more.';
