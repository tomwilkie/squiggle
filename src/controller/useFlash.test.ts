import { describe, expect, it } from 'vitest';
import type { SubmitOutcome } from '../model/game';
import { flashKindFor, type FlashKind } from './useFlash';

describe('flashKindFor', () => {
  const cases: [SubmitOutcome, FlashKind][] = [
    ['found', 'hit'],
    ['bonus', 'hit'],
    ['notListed', 'known'],
    ['taken', 'known'],
    ['duplicate', 'known'],
    ['tooShort', 'miss'],
    ['notOnGrid', 'miss'],
    ['notAWord', 'miss'],
  ];

  it.each(cases)('flashes %s as a %s', (outcome, kind) => {
    expect(flashKindFor(outcome)).toBe(kind);
  });
});
