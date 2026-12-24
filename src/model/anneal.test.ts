import { describe, expect, it } from 'vitest';
import { accepts } from './anneal';

describe('taking a worse board', () => {
  it.each([
    ['no worse', 0, 0.3, 0.999, true],
    ['better', -2, 0.02, 0.999, true],
    ['a little worse', 0.1, 0.3, 0.5, true],
    ['much worse', 1, 0.3, 0.5, false],
    ['a little worse, once it is cold', 0.1, 0.02, 0.5, false],
  ])('decides on one that is %s', (_, rise, heat, roll, taken) => {
    expect(accepts(rise, heat, roll)).toBe(taken);
  });

  // e^-0.5 is 0.607, e^-1 is 0.368 and e^-2 is 0.135.
  it.each([
    [0.5, 0.6, 0.62],
    [1, 0.36, 0.38],
    [2, 0.13, 0.15],
  ])('keeps close to the usual odds of e^-%d', (rise, under, over) => {
    expect(accepts(rise, 1, under)).toBe(true);
    expect(accepts(rise, 1, over)).toBe(false);
  });
});
