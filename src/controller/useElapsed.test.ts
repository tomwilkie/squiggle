import { describe, expect, it } from 'vitest';
import { formatClock } from './useElapsed';

describe('the clock face', () => {
  it('pads seconds under ten', () => {
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(0)).toBe('0:00');
  });

  it('never prints a negative, whatever elapsedSeconds settles on', () => {
    expect(formatClock(-1)).toBe('0:00');
  });
});
