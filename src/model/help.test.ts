import { describe, expect, it } from 'vitest';
import { helpState, maskWord, opening } from './help';

describe('help tiers', () => {
  it('unlocks at a third, a half and two thirds', () => {
    const total = 30;
    expect(helpState(9, total, false).starts).toBe(false);
    expect(helpState(10, total, false).starts).toBe(true);
    expect(helpState(14, total, false).uses).toBe(false);
    expect(helpState(15, total, false).uses).toBe(true);
    expect(helpState(19, total, false).opens).toBe(false);
    expect(helpState(20, total, false).opens).toBe(true);
  });

  it('names the next tier and how far off it is', () => {
    expect(helpState(4, 30, false).next).toMatchObject({ more: 6 });
    expect(helpState(30, 30, false).next).toBeNull();
  });

  it('gives everything away once the grid is over', () => {
    const state = helpState(0, 30, true);
    expect([state.starts, state.uses, state.opens]).toEqual([true, true, true]);
  });
});

describe('openings', () => {
  it('gives nothing away before its tier', () => {
    expect(opening('cartoon', false)).toEqual({ lead: 0, tail: 0 });
  });

  it('gives one letter for short words, two from six, and an ending from nine', () => {
    expect(opening('dish', true)).toEqual({ lead: 1, tail: 0 });
    expect(opening('rises', true)).toEqual({ lead: 1, tail: 0 });
    expect(opening('racing', true)).toEqual({ lead: 2, tail: 0 });
    expect(opening('progression', true)).toEqual({ lead: 2, tail: 2 });
  });
});

describe('masking', () => {
  it('pads the hidden middle with dots', () => {
    expect(maskWord('press', 1, 0)).toBe('p••••');
    expect(maskWord('racing', 2, 0)).toBe('ra••••');
    expect(maskWord('progression', 2, 2)).toBe('pr•••••••on');
  });

  it('always leaves at least one letter hidden', () => {
    expect(maskWord('dish', 3, 2)).toBe('dis•');
  });
});
