import { describe, expect, it } from 'vitest';
import { define, definedWordCount } from './definitions';
import { dictionary } from './dictionary';

describe('definitions', () => {
  it('defines the obscure words a list can make you hunt for', () => {
    expect(define('moke')?.text).toContain('donkey');
    expect(define('sots')?.text).toContain('drinker');
    expect(define('abaft')?.text).toContain('stern');
  });

  it('follows British spelling back to the entry', () => {
    expect(define('colour')?.text).toBeTruthy();
    expect(define('realised')?.text).toBeTruthy();
    expect(define('theatres')?.text).toBeTruthy();
  });

  it('follows inflections back to the entry', () => {
    expect(define('tomes')?.text).toBe(define('tome')?.text);
    expect(define('debugging')?.partOfSpeech).toBe('verb');
  });

  it('defines bonus words where it can, and admits when it cannot', () => {
    expect(define('color')?.text).toBeTruthy();
    expect(define('omsk')?.text).toContain('city'); // WordNet has the places
    expect(define('afaik')).toBeNull();
    expect(define('zzzz')).toBeNull();
  });

  it('does not take a contraction for a British spelling', () => {
    expect(define('lemme')).toBeNull(); // not a lem, the lunar module
    expect(define('kilogrammes')?.text).toBe(define('kilogram')?.text);
  });

  it('covers most of the dictionary', () => {
    const covered = definedWordCount();
    expect(covered).toBeGreaterThan(dictionary().words.length * 0.7);
  });
});
