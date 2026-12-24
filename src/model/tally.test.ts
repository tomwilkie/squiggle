import { describe, expect, it } from 'vitest';
import { BONUS_TIER, dictionary, LIST_CEILING, letterMask } from './dictionary';
import { neighbours } from './grid';
import { buildTrie, solveGrid } from './solver';
import { createCounter } from './tally';

/* Annealing accepts a board on the counter's word alone, so it has to agree
   with the solver that builds the puzzle, on good boards and bad ones. */
describe('counting a board', () => {
  it.each([
    ['a 3×3', 3, 'eenozsoda'],
    ['a 4×4', 4, 'niifuennccdshsid'],
    ['a 5×5', 5, 'adlluatlaiiihttygvtsedssa'],
    ['a 6×6', 6, 'cumizecrcsslilnrniylfnioyaseymtdaeow'],
    ['a 6×6 far too full of words', 6, 'aeinrstaeinrstaeinrstaeinrstaeinrsta'],
    ['a 5×5 that strands some letters', 5, 'qxzjqtonesvvwwkcatsqzzxxj'],
    ['a 4×4 that spells nothing', 4, 'zzzzzzzzzzzzzzzz'],
  ])('agrees with solving it, on %s', (_, size, board) => {
    const dict = dictionary();
    const grid = Array.from(board);
    const around = neighbours(size, Array<boolean>(grid.length).fill(true));
    const trie = buildTrie(dict, letterMask(grid), grid.length);
    const solved = [...solveGrid(dict, grid, size, around, trie).values()];
    const listed = solved.filter(({ tier }) => tier <= LIST_CEILING);

    const count = createCounter(dict, around);
    const tally = count(Uint8Array.from(grid, (letter) => letter.charCodeAt(0) - 97));

    expect(tally).toEqual({
      listed: listed.length,
      rare: solved.filter(({ tier }) => tier > LIST_CEILING && tier < BONUS_TIER).length,
      stranded: grid.length - new Set(listed.flatMap(({ path }) => path)).size,
    });
  });
});
