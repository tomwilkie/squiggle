import { describe, expect, it } from 'vitest';
import { dictionary } from './dictionary';

describe('the dictionary', () => {
  it.each([
    ['colour', 'color'],
    ['realise', 'realize'],
    ['centre', 'center'],
    ['defence', 'defense'],
    ['grey', 'gray'],
    ['mould', 'mold'],
    ['plough', 'plow'],
    ['pyjamas', 'pajamas'],
    ['jewellery', 'jewelry'],
  ])('has %s and not %s', (british, american) => {
    expect(dictionary().has(british)).toBe(true);
    expect(dictionary().has(american)).toBe(false);
  });

  it('keeps words that are spelt the same either side of the Atlantic', () => {
    for (const word of ['kerb', 'pavement', 'aluminium', 'sulfur']) {
      expect(dictionary().has(word), word).toBe(true);
    }
  });

  it('holds the whole shipped list', () => {
    expect(dictionary().words.length).toBeGreaterThan(100_000);
    expect(dictionary().anchors.length).toBeGreaterThan(30_000);
  });

  it('masks the letters of each word', () => {
    const dict = dictionary();
    const index = dict.words.indexOf('cab');
    if (index >= 0) {
      expect(dict.masks[index]).toBe((1 << 2) | (1 << 0) | (1 << 1));
    }
  });
});
