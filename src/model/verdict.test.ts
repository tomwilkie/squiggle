import { describe, expect, it } from 'vitest';
import type { SubmitOutcome } from './game';
import { verdictOf, type Verdict } from './verdict';

describe('verdictOf', () => {
  const cases: [SubmitOutcome, Verdict][] = [
    ['found', 'found'],
    ['bonus', 'bonus'],
    ['notListed', 'known'],
    ['taken', 'known'],
    ['duplicate', 'known'],
    ['tooShort', 'wrong'],
    ['notOnGrid', 'wrong'],
    ['notAWord', 'wrong'],
  ];

  it.each(cases)('calls %s a %s', (outcome, verdict) => {
    expect(verdictOf(outcome)).toBe(verdict);
  });

  it('keeps every real word out of the wrong pile', () => {
    const real: SubmitOutcome[] = ['found', 'bonus', 'notListed', 'taken', 'duplicate'];
    expect(real.map(verdictOf)).not.toContain('wrong');
  });
});
