import { useEffect, useState } from 'react';
import type { Feedback } from '../model/game';
import type { Cell } from '../model/types';

const LINGER = 480;

export type FlashKind = 'hit' | 'miss';

export interface Flash {
  readonly cells: readonly Cell[];
  readonly kind: FlashKind;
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
  return {
    cells: feedback.cells,
    kind: feedback.outcome === 'found' || feedback.outcome === 'bonus' ? 'hit' : 'miss',
  };
}
