import { BONUS_GLOSS_IDS, GLOSSES, GLOSS_IDS_BY_TIER } from '../data/definitions';
import { BONUS_ONLY, WORDS_BY_TIER, WORD_TIERS } from '../data/words';

/**
 * Definitions from WordNet, mapped onto the game's words at build time.
 *
 * This module is a few megabytes, so it is loaded only when a definition is
 * first asked for — see the controller's useDefinition.
 */

export type PartOfSpeech = 'noun' | 'verb' | 'adjective' | 'adverb';

export interface Definition {
  readonly word: string;
  readonly partOfSpeech: PartOfSpeech;
  readonly text: string;
}

const PARTS: Readonly<Record<string, PartOfSpeech>> = {
  n: 'noun',
  v: 'verb',
  a: 'adjective',
  r: 'adverb',
};

interface Lookup {
  readonly ids: Map<string, number>;
  readonly glosses: readonly string[];
}

let lookup: Lookup | undefined;

function build(): Lookup {
  const glosses = GLOSSES.split('\n');
  const ids = new Map<string, number>();
  const add = (words: string, list: string): void => {
    const wordList = words.split(' ');
    const idList = list.split(' ');
    if (wordList.length !== idList.length) {
      throw new Error('definitions are out of step with the word lists');
    }
    for (let i = 0; i < wordList.length; i++) {
      if (idList[i] !== '-') ids.set(wordList[i], Number.parseInt(idList[i], 16));
    }
  };
  for (const tier of WORD_TIERS) add(WORDS_BY_TIER[tier], GLOSS_IDS_BY_TIER[tier]);
  add(BONUS_ONLY, BONUS_GLOSS_IDS);
  return { ids, glosses };
}

/** The definition of a word, or null if WordNet had nothing for it. */
export function define(word: string): Definition | null {
  lookup ??= build();
  const id = lookup.ids.get(word);
  if (id === undefined) return null;
  const gloss = lookup.glosses[id];
  if (!gloss) return null;
  return { word, partOfSpeech: PARTS[gloss.slice(0, 1)] ?? 'noun', text: gloss.slice(2) };
}

/** How many of the game's words have a definition. Used by the tests. */
export function definedWordCount(): number {
  lookup ??= build();
  return lookup.ids.size;
}
