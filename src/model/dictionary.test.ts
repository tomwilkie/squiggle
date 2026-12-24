import { describe, expect, it } from 'vitest';
import { WORDS_BY_TIER } from '../data/words';
import { dictionary } from './dictionary';

const CONTRACTIONS = [
  'betcha',
  'dunno',
  'gimme',
  'gonna',
  'gotta',
  'kinda',
  'lemme',
  'sorta',
  'wanna',
];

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

  it.each(['kerb', 'pavement', 'aluminium', 'sulphur'])('lists %s, a British spelling', (word) => {
    expect(dictionary().isBritish(word)).toBe(true);
  });

  it.each(CONTRACTIONS)('knows the contraction %s as a bonus word only', (word) => {
    expect(dictionary().has(word)).toBe(true);
    expect(dictionary().isBritish(word)).toBe(false);
  });

  it.each(['photo', 'phone', 'info', 'exam', 'memo', 'fridge'])(
    'lists %s, a shortened word',
    (word) => {
      expect(dictionary().isBritish(word)).toBe(true);
    },
  );

  // The generator picks an anchor by its place in this pool, so a word leaving
  // it would deal a different grid for nearly every code already shared.
  it('keeps the contractions in the pool anchors are picked from', () => {
    const pool = [20, 35].flatMap((tier) => WORDS_BY_TIER[tier].split(' '));
    expect(dictionary().anchorsUpTo(35)).toEqual(pool);
  });

  it('holds the whole shipped list', () => {
    expect(dictionary().words.length).toBeGreaterThan(100_000);
    expect(dictionary().anchorsUpTo(35).length).toBeGreaterThan(30_000);
    expect(dictionary().anchorsUpTo(20).length).toBeLessThan(dictionary().anchorsUpTo(35).length);
  });

  it('masks the letters of each word', () => {
    const dict = dictionary();
    // a, c, e and s are bits 0, 2, 4 and 18.
    expect(dict.masks[dict.words.indexOf('aces')]).toBe(0b100_0000_0000_0001_0101);
  });
});
