import { useEffect, useState } from 'react';
import type { Feedback, SubmitOutcome } from '../model/game';
import type { Cell } from '../model/types';
import { verdictOf } from '../model/verdict';

const LINGER = 480;

export type FlashKind = 'hit' | 'known' | 'miss';

export interface Flash {
  readonly cells: readonly Cell[];
  readonly kind: FlashKind;
}

/**
 * How the squares of a submitted word light up. Three kinds rather than two,
 * so a real word that scores nothing does not flash the colour of a mistake
 * (UX-16). A bonus shares the hit with a find: the readout is what tells them
 * apart.
 */
export function flashKindFor(outcome: SubmitOutcome): FlashKind {
  const verdict = verdictOf(outcome);
  if (verdict === 'wrong') return 'miss';
  return verdict === 'known' ? 'known' : 'hit';
}

/**
 * Lights the squares of the word just submitted. Derived from the feedback
 * rather than copied into state, so two words found in quick succession cannot
 * leave the first one lit.
 */
export function useFlash(feedback: Feedback | null): Flash | null {
  const [spent, setSpent] = useState(0);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => {
      setSpent(feedback.id);
    }, LINGER);
    return () => {
      window.clearTimeout(timer);
    };
  }, [feedback]);

  if (!feedback?.cells.length || feedback.id === spent) return null;
  return { cells: feedback.cells, kind: flashKindFor(feedback.outcome) };
}
