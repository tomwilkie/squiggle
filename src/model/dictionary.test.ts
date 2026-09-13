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
  ])('lists %s but treats %s as a bonus word', (british, american) => {
    expect(dictionary().isBritish(british)).toBe(true);
    expect(dictionary().isBritish(american)).toBe(false);
    // Still known, so typing it is answered as a word rather than as nonsense.
    expect(dictionary().has(american)).toBe(true);
  });

  // sulfur is a variant spelling here: sulphur is the one on a word list.
  it.each(['omsk', 'bette', 'admin', 'afaik', 'abbr', 'sulfur'])(
    'knows %s as a bonus word only',
    (word) => {
      expect(dictionary().has(word)).toBe(true);
      expect(dictionary().isBritish(word)).toBe(false);
    },
  );

  it('keeps words that are spelt the same either side of the Atlantic', () => {
    for (const word of ['kerb', 'pavement', 'aluminium', 'sulphur']) {
      expect(dictionary().isBritish(word), word).toBe(true);
    }
  });

  it('holds the whole shipped list', () => {
    expect(dictionary().words.length).toBeGreaterThan(100_000);
    expect(dictionary().anchorsUpTo(35).length).toBeGreaterThan(30_000);
    expect(dictionary().anchorsUpTo(20).length).toBeLessThan(dictionary().anchorsUpTo(35).length);
  });

  it('masks the letters of each word', () => {
    const dict = dictionary();
    const index = dict.words.indexOf('cab');
    if (index >= 0) {
      expect(dict.masks[index]).toBe((1 << 2) | (1 << 0) | (1 << 1));
    }
  });
});
