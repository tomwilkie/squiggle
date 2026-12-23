import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyEvents,
  bonusOrder,
  claimFor,
  cleared,
  emptyMatch,
  matchOpen,
  offerOf,
  scoreboard,
  wordAt,
  type MatchEvent,
  type MatchState,
} from './match';
import { UNAIDED, type Aid } from './scoring';
import { buildPuzzle } from './testFixtures';

const puzzle = buildPuzzle('medium', 20260231);
const TOM = 'tom';
const BETH = 'beth';
const BOTH = [TOM, BETH];
/** A find stamped by a build that still had hints (PLAY-24), nothing else given away. */
const HINTED: Aid = { asked: 'hinted', opened: false };
/** A find made cold, but with the list already showing the openings (PLAY-21). */
const OPENED: Aid = { asked: 'none', opened: true };

/** Numbers the events as they are made, so a log reads 1, 2, 3 in every test. */
let seq = 0;
beforeEach(() => (seq = 0));

const event = (player: string, word: string, aid: Aid = UNAIDED): MatchEvent => {
  const claim = claimFor(puzzle, word, aid);
  if (!claim) throw new Error(`${word} is not on this grid`);
  return { ...claim, seq: ++seq, player, at: 1_700_000_000_000 + seq };
};

const log = (...events: MatchEvent[]): MatchState => applyEvents(emptyMatch, puzzle, events);

describe('what crosses the wire', () => {
  it('sends an index the other side can look back up', () => {
    const words = [...puzzle.required, ...puzzle.bonus];
    const readBack = words.map((word) => {
      const claim = claimFor(puzzle, word, UNAIDED);
      return claim && wordAt(puzzle, claim.kind, claim.index);
    });
    expect(readBack).toEqual(words);
  });

  it('puts the unordered bonus set into an order both sides can agree on', () => {
    expect(bonusOrder(puzzle)).toEqual([...puzzle.bonus].sort());
    // Same puzzle, same order, however often it is asked for.
    expect(bonusOrder(puzzle)).toBe(bonusOrder(puzzle));
  });

  it('has nothing to send for a word this grid does not hold', () => {
    expect(claimFor(puzzle, 'zzzz', UNAIDED)).toBeNull();
  });

  it('reads nothing back from an index off the end', () => {
    expect(wordAt(puzzle, 'listed', puzzle.required.length)).toBeNull();
    expect(wordAt(puzzle, 'listed', -1)).toBeNull();
  });
});

describe('folding the log', () => {
  it('gives a word to whoever claimed it first', () => {
    const state = log(event(TOM, 'exclusive'), event(BETH, 'excels'));
    expect(state.owners.get('exclusive')).toBe(TOM);
    expect(state.owners.get('excels')).toBe(BETH);
    expect(state.seq).toBe(2);
  });

  it('keeps the first claim when the same word arrives twice', () => {
    const first = event(TOM, 'exclusive');
    const second = event(BETH, 'exclusive');
    expect(log(first, second).owners.get('exclusive')).toBe(TOM);
  });

  it('ignores events it has already applied, so a replayed tail is harmless', () => {
    const one = event(TOM, 'exclusive');
    const two = event(BETH, 'excels');
    const once = log(one, two);
    expect(applyEvents(once, puzzle, [one, two])).toEqual(once);
    expect(applyEvents(once, puzzle, [two]).seq).toBe(2);
  });

  it('sorts a batch that arrives out of order', () => {
    const one = event(TOM, 'exclusive');
    const two = event(BETH, 'excels');
    expect(log(two, one).owners.get('exclusive')).toBe(TOM);
  });

  /* A hole would silently lose whoever owned the words inside it, and the
     score and the emptied slots would both be quietly wrong. */
  it('stops at a gap rather than carrying a hole', () => {
    const one = event(TOM, 'exclusive');
    seq++; // the event that went missing
    const three = event(BETH, 'excels');

    const state = log(one, three);
    expect(state.seq).toBe(1);
    expect(state.owners.has('excels')).toBe(false);
  });

  it('resumes once the missing event turns up', () => {
    const one = event(TOM, 'exclusive');
    const two = event(TOM, 'slices');
    const three = event(BETH, 'excels');

    const stalled = log(one, three);
    const caught = applyEvents(stalled, puzzle, [two, three]);
    expect(caught.seq).toBe(3);
    expect(caught.owners.get('excels')).toBe(BETH);
  });

  it('steps over an index this grid does not have rather than wedging', () => {
    const bad: MatchEvent = {
      kind: 'listed',
      index: 9999,
      aid: UNAIDED,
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
    const state = log(event(TOM, 'exclusive'), event(BETH, 'excels'), event(BETH, 'aces'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);

    expect(tom.words).toBe(1);
    expect(tom.total).toBe(16);
    expect(beth.words).toBe(2);
    expect(beth.total).toBe(4 + 1);
  });

  it('agrees with a solo game on what a find is worth', () => {
    const state = log(event(TOM, 'excels'), event(TOM, 'clive'));
    const [tom] = scoreboard(puzzle, state, [TOM]);
    // What the solo scorecard pays: 4 for excels, and the flat 2 for a bonus word.
    expect(tom.total).toBe(4 + 2);
  });

  it('charges the player who took the help, not the other one', () => {
    const state = log(event(TOM, 'exclusive', HINTED), event(BETH, 'excels'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);

    expect(tom.total).toBe(8);
    expect(beth.total).toBe(4);
  });

  it('halves a find the openings had already helped, whoever made it (PLAY-21)', () => {
    const state = log(event(TOM, 'exclusive', OPENED), event(BETH, 'seclusive'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);

    expect(tom.total).toBe(8);
    expect(beth.total).toBe(16);
  });

  it('quarters a word hinted and taken after the openings showed (PLAY-21)', () => {
    const aid: Aid = { asked: 'hinted', opened: true };
    const [tom] = scoreboard(puzzle, log(event(TOM, 'exclusive', aid)), [TOM]);
    expect(tom.total).toBe(4);
  });

  /* Both boards have moved on by the time anybody looks at the score, so what
     the list was showing has to come off the log rather than off the board. */
  it('keeps the whole stamp on the log, for both sides to score from', () => {
    const state = log(event(TOM, 'exclusive', OPENED));
    expect(state.aids.get('exclusive')).toEqual(OPENED);
  });

  it('counts bonus words apart from the list', () => {
    const state = log(event(TOM, 'clive'), event(TOM, 'cecil'));
    const [tom] = scoreboard(puzzle, state, [TOM]);
    expect(tom.words).toBe(0);
    expect(tom.bonus).toBe(2);
  });

  it('gives a player with nothing a clean zero', () => {
    const [, beth] = scoreboard(puzzle, log(event(TOM, 'aces')), BOTH);
    expect(beth).toMatchObject({ words: 0, bonus: 0, total: 0 });
  });
});

describe('nothing counts twice (PLAY-17)', () => {
  it('leaves two players who tie on length level with each other', () => {
    const state = log(event(TOM, 'exclusive'), event(BETH, 'seclusive'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);
    expect(tom.total).toBe(beth.total);
  });
});

describe('the end of a round', () => {
  it('is when every listed word has been taken, by either of them', () => {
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
    expect(cleared(puzzle, log(event(TOM, 'clive')))).toBe(false);
  });
});

describe('opening the board (PLAY-20)', () => {
  it('keeps it shut while the room has only the player who started it', () => {
    expect(matchOpen([], [])).toBe(false);
    expect(matchOpen([TOM], [])).toBe(false);
  });

  it('opens it the moment the second player is in the room', () => {
    expect(matchOpen(BOTH, [])).toBe(true);
  });

  it('opens it for a log that has claims in it, whatever the roster says', () => {
    expect(matchOpen([TOM], [event(TOM, puzzle.required[0])])).toBe(true);
  });
});

describe('a rematch offer (PLAY-32)', () => {
  it('is the question for one player and the wait for the other', () => {
    expect(offerOf(null, TOM)).toBe('none');
    expect(offerOf(TOM, TOM)).toBe('mine');
    expect(offerOf(TOM, BETH)).toBe('theirs');
  });
});
