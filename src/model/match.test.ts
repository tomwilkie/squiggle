import { describe, expect, it } from 'vitest';
import {
  applyEvents,
  bonusOrder,
  claimFor,
  cleared,
  emptyMatch,
  scoreboard,
  wordAt,
  type MatchEvent,
  type MatchState,
} from './match';
import { findValue, wordScore, type Aid } from './scoring';
import { buildPuzzle } from './testFixtures';

const puzzle = buildPuzzle('medium', 20260231);
const TOM = 'tom';
const BETH = 'beth';
const BOTH = [TOM, BETH];

let seq = 0;
const event = (player: string, word: string, aid: Aid = 'none'): MatchEvent => {
  const claim = claimFor(puzzle, word, aid);
  if (!claim) throw new Error(`${word} is not on this grid`);
  return { ...claim, seq: ++seq, player, at: 1_700_000_000_000 + seq };
};

const log = (...events: MatchEvent[]): MatchState => applyEvents(emptyMatch, puzzle, events);

const reset = () => (seq = 0);

describe('what crosses the wire', () => {
  it('sends an index the other side can look back up', () => {
    reset();
    for (const word of [...puzzle.required, ...puzzle.bonus]) {
      const claim = claimFor(puzzle, word, 'none');
      if (!claim) throw new Error(`no claim for ${word}`);
      expect(wordAt(puzzle, claim.kind, claim.index)).toBe(word);
    }
  });

  it('puts the unordered bonus set into an order both sides can agree on', () => {
    expect(bonusOrder(puzzle)).toEqual([...puzzle.bonus].sort());
    // Same puzzle, same order, however often it is asked for.
    expect(bonusOrder(puzzle)).toBe(bonusOrder(puzzle));
  });

  it('has nothing to send for a word this grid does not hold', () => {
    expect(claimFor(puzzle, 'zzzz', 'none')).toBeNull();
  });

  it('reads nothing back from an index off the end', () => {
    expect(wordAt(puzzle, 'listed', puzzle.required.length)).toBeNull();
    expect(wordAt(puzzle, 'listed', -1)).toBeNull();
  });
});

describe('folding the log', () => {
  it('gives a word to whoever claimed it first', () => {
    reset();
    const state = log(event(TOM, 'exclusive'), event(BETH, 'excels'));
    expect(state.owners.get('exclusive')).toBe(TOM);
    expect(state.owners.get('excels')).toBe(BETH);
    expect(state.seq).toBe(2);
  });

  it('keeps the first claim when the same word arrives twice', () => {
    reset();
    const first = event(TOM, 'exclusive');
    const second = { ...event(BETH, 'exclusive') };
    expect(log(first, second).owners.get('exclusive')).toBe(TOM);
  });

  it('ignores events it has already applied, so a replayed tail is harmless', () => {
    reset();
    const one = event(TOM, 'exclusive');
    const two = event(BETH, 'excels');
    const once = log(one, two);
    expect(applyEvents(once, puzzle, [one, two])).toEqual(once);
    expect(applyEvents(once, puzzle, [two]).seq).toBe(2);
  });

  it('sorts a batch that arrives out of order', () => {
    reset();
    const one = event(TOM, 'exclusive');
    const two = event(BETH, 'excels');
    expect(log(two, one).owners.get('exclusive')).toBe(TOM);
  });

  /* A hole would silently lose whoever owned the words inside it, and the
     score, the crown and the emptied slots would all be quietly wrong. */
  it('stops at a gap rather than carrying a hole', () => {
    reset();
    const one = event(TOM, 'exclusive');
    seq++; // the event that went missing
    const three = event(BETH, 'excels');

    const state = log(one, three);
    expect(state.seq).toBe(1);
    expect(state.owners.has('excels')).toBe(false);
  });

  it('resumes once the missing event turns up', () => {
    reset();
    const one = event(TOM, 'exclusive');
    const two = event(TOM, 'slices');
    const three = event(BETH, 'excels');

    const stalled = log(one, three);
    const caught = applyEvents(stalled, puzzle, [two, three]);
    expect(caught.seq).toBe(3);
    expect(caught.owners.get('excels')).toBe(BETH);
  });

  it('steps over an index this grid does not have rather than wedging', () => {
    reset();
    const bad: MatchEvent = {
      kind: 'listed',
      index: 9999,
      aid: 'none',
      seq: 1,
      player: TOM,
      at: 0,
    };
    const good = { ...event(BETH, 'excels'), seq: 2 };
    const state = applyEvents(emptyMatch, puzzle, [bad, good]);
    expect(state.seq).toBe(2);
    expect(state.owners.get('excels')).toBe(BETH);
  });
});

describe('the scoreboard', () => {
  it('scores each player only for what they took', () => {
    reset();
    const state = log(event(TOM, 'exclusive'), event(BETH, 'excels'), event(BETH, 'aces'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);

    expect(tom.words).toBe(1);
    expect(tom.base).toBe(wordScore(9));
    expect(beth.words).toBe(2);
    expect(beth.base).toBe(wordScore(6) + wordScore(4));
  });

  it('agrees with a solo game on what a find is worth', () => {
    reset();
    const state = log(event(TOM, 'excels'), event(TOM, 'clive'));
    const [tom] = scoreboard(puzzle, state, [TOM]);
    expect(tom.base).toBe(
      findValue('listed', 'excels', 'none') + findValue('bonus', 'clive', 'none'),
    );
  });

  it('charges the player who took the help, not the other one', () => {
    reset();
    const aids = new Map<string, Aid>([['exclusive', 'hinted']]);
    const state = log(event(TOM, 'exclusive', 'hinted'), event(BETH, 'excels'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH, aids);

    expect(tom.base).toBe(Math.ceil(wordScore(9) / 2));
    expect(beth.base).toBe(wordScore(6));
  });

  it('counts bonus words apart from the list', () => {
    reset();
    const state = log(event(TOM, 'clive'), event(TOM, 'cecil'));
    const [tom] = scoreboard(puzzle, state, [TOM]);
    expect(tom.words).toBe(0);
    expect(tom.bonus).toBe(2);
  });

  it('gives a player with nothing a clean zero', () => {
    reset();
    const [, beth] = scoreboard(puzzle, log(event(TOM, 'aces')), BOTH);
    expect(beth).toMatchObject({ words: 0, base: 0, crown: 0, total: 0, longest: null });
  });
});

describe('the crown', () => {
  it('goes to whoever holds the longest word found cold', () => {
    reset();
    const state = log(event(TOM, 'exclusive'), event(BETH, 'excels'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);

    expect(tom.crown).toBe(wordScore(9));
    expect(tom.total).toBe(tom.base + wordScore(9));
    expect(beth.crown).toBe(0);
    expect(beth.total).toBe(beth.base);
  });

  /* "The longest word wins" — and a draw is not a win. */
  it('goes to nobody when the two longest are the same length', () => {
    reset();
    const state = log(event(TOM, 'exclusive'), event(BETH, 'seclusive'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);
    expect(tom.crown).toBe(0);
    expect(beth.crown).toBe(0);
  });

  it('stays with the one player who holds both of the longest', () => {
    reset();
    const state = log(event(TOM, 'exclusive'), event(TOM, 'seclusive'), event(BETH, 'aces'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);
    expect(tom.crown).toBe(wordScore(9));
    expect(beth.crown).toBe(0);
  });

  it('passes over a word that was helped, and moves down to a cold one', () => {
    reset();
    const aids = new Map<string, Aid>([['exclusive', 'hinted']]);
    const state = log(event(TOM, 'exclusive', 'hinted'), event(BETH, 'excels'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH, aids);

    expect(beth.crown).toBe(wordScore(6));
    expect(tom.crown).toBe(0);
    expect(tom.longest).toBeNull();
  });

  it('never lands on a bonus word', () => {
    reset();
    const state = log(event(TOM, 'lucile'), event(BETH, 'aces'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);
    expect(tom.crown).toBe(0);
    expect(beth.crown).toBe(wordScore(4));
  });

  it('is not awarded on an empty board', () => {
    const [tom, beth] = scoreboard(puzzle, emptyMatch, BOTH);
    expect(tom.crown + beth.crown).toBe(0);
  });

  it('reports each player their own longest, crown or no crown', () => {
    reset();
    const state = log(event(TOM, 'exclusive'), event(BETH, 'excels'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);
    expect(tom.longest).toBe('exclusive');
    expect(beth.longest).toBe('excels');
  });
});

describe('the end of a round', () => {
  it('is when every listed word has been taken, by either of them', () => {
    reset();
    const half = puzzle.required.filter((_, i) => i % 2 === 0);
    const rest = puzzle.required.filter((_, i) => i % 2 === 1);

    const partly = log(...half.map((word) => event(TOM, word)));
    expect(cleared(puzzle, partly)).toBe(false);

    const all = applyEvents(
      partly,
      puzzle,
      rest.map((word) => event(BETH, word)),
    );
    expect(cleared(puzzle, all)).toBe(true);
  });

  it('does not count bonus words towards it', () => {
    reset();
    expect(cleared(puzzle, log(event(TOM, 'clive')))).toBe(false);
  });
});
