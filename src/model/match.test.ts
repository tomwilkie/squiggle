import { describe, expect, it } from 'vitest';
import {
  applyEvents,
  bonusOrder,
  claimFor,
  cleared,
  emptyMatch,
  matchOpen,
  scoreboard,
  wordAt,
  type MatchEvent,
  type MatchState,
} from './match';
import { findValue, UNAIDED, wordScore, type Aid } from './scoring';
import { isClientMessage } from './wire';
import { buildPuzzle } from './testFixtures';

const puzzle = buildPuzzle('medium', 20260231);
const TOM = 'tom';
const BETH = 'beth';
const BOTH = [TOM, BETH];
/** A find stamped by a build that still had hints (PLAY-23), nothing else given away. */
const HINTED: Aid = { asked: 'hinted', opened: false };
/** A find made cold, but with the list already showing the openings (PLAY-21). */
const OPENED: Aid = { asked: 'none', opened: true };

let seq = 0;
const event = (player: string, word: string, aid: Aid = UNAIDED): MatchEvent => {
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
      const claim = claimFor(puzzle, word, UNAIDED);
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
    expect(claimFor(puzzle, 'zzzz', UNAIDED)).toBeNull();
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
     score and the emptied slots would both be quietly wrong. */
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
    reset();
    const state = log(event(TOM, 'exclusive'), event(BETH, 'excels'), event(BETH, 'aces'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);

    expect(tom.words).toBe(1);
    expect(tom.total).toBe(wordScore(9));
    expect(beth.words).toBe(2);
    expect(beth.total).toBe(wordScore(6) + wordScore(4));
  });

  it('agrees with a solo game on what a find is worth', () => {
    reset();
    const state = log(event(TOM, 'excels'), event(TOM, 'clive'));
    const [tom] = scoreboard(puzzle, state, [TOM]);
    expect(tom.total).toBe(
      findValue('listed', 'excels', UNAIDED) + findValue('bonus', 'clive', UNAIDED),
    );
  });

  it('charges the player who took the help, not the other one', () => {
    reset();
    const state = log(event(TOM, 'exclusive', HINTED), event(BETH, 'excels'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);

    expect(tom.total).toBe(Math.ceil(wordScore(9) / 2));
    expect(beth.total).toBe(wordScore(6));
  });

  it('halves a find the openings had already helped, whoever made it (PLAY-21)', () => {
    reset();
    const state = log(event(TOM, 'exclusive', OPENED), event(BETH, 'seclusive'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);

    expect(tom.total).toBe(Math.ceil(wordScore(9) / 2));
    expect(beth.total).toBe(wordScore(9));
  });

  it('quarters a word hinted and taken after the openings showed (PLAY-21)', () => {
    reset();
    const aid: Aid = { asked: 'hinted', opened: true };
    const [tom] = scoreboard(puzzle, log(event(TOM, 'exclusive', aid)), [TOM]);
    expect(tom.total).toBe(Math.ceil(wordScore(9) / 4));
  });

  /* Both boards have moved on by the time anybody looks at the score, so what
     the list was showing has to come off the log rather than off the board. */
  it('keeps the whole stamp on the log, for both sides to score from', () => {
    reset();
    const state = log(event(TOM, 'exclusive', OPENED));
    expect(state.aids.get('exclusive')).toEqual(OPENED);
    expect(scoreboard(puzzle, applyEvents(emptyMatch, puzzle, []), BOTH)[0].total).toBe(0);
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
    expect(beth).toMatchObject({ words: 0, bonus: 0, total: 0 });
  });
});

describe('nothing counts twice (F20)', () => {
  it('pays the longest word found cold once, and to nobody else', () => {
    reset();
    const state = log(event(TOM, 'exclusive'), event(BETH, 'excels'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);

    expect(tom.total).toBe(wordScore(9));
    expect(beth.total).toBe(wordScore(6));
  });

  it('scores a match exactly as the solo scorer scores the same finds', () => {
    reset();
    const state = log(
      event(TOM, 'exclusive'),
      event(TOM, 'aces'),
      event(TOM, 'clive'),
      event(BETH, 'excels', HINTED),
    );
    const [tom, beth] = scoreboard(puzzle, state, BOTH);

    expect(tom.total).toBe(
      findValue('listed', 'exclusive', UNAIDED) +
        findValue('listed', 'aces', UNAIDED) +
        findValue('bonus', 'clive', UNAIDED),
    );
    expect(beth.total).toBe(findValue('listed', 'excels', HINTED));
  });

  it('leaves two players who tie on length level with each other', () => {
    reset();
    const state = log(event(TOM, 'exclusive'), event(BETH, 'seclusive'));
    const [tom, beth] = scoreboard(puzzle, state, BOTH);
    expect(tom.total).toBe(beth.total);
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

describe('opening the board (PLAY-20)', () => {
  it('keeps it shut while the room has only the player who started it', () => {
    expect(matchOpen([], [])).toBe(false);
    expect(matchOpen([TOM], [])).toBe(false);
  });

  it('opens it the moment the second player is in the room', () => {
    expect(matchOpen(BOTH, [])).toBe(true);
  });

  it('stays open for a player who reconnects, because a seat is kept', () => {
    // The relay's roster only ever grows, so every later welcome still names
    // both players and a dropped phone comes back to the board, not the wait.
    expect(matchOpen(BOTH, [])).toBe(true);
    expect(matchOpen([BETH, TOM], [])).toBe(true);
  });

  it('opens it for a log that has claims in it, whatever the roster says', () => {
    reset();
    expect(matchOpen([TOM], [event(TOM, puzzle.required[0])])).toBe(true);
  });
});

describe('what a client may say (PLAY-19)', () => {
  it('takes a pause and a resume, which carry nothing of their own', () => {
    expect(isClientMessage({ type: 'pause' })).toBe(true);
    expect(isClientMessage({ type: 'resume' })).toBe(true);
  });

  it('still refuses anything else, pause-shaped or not', () => {
    expect(isClientMessage({ type: 'unpause' })).toBe(false);
    expect(isClientMessage({ type: 'claim' })).toBe(false);
    expect(isClientMessage('pause')).toBe(false);
    expect(isClientMessage(null)).toBe(false);
  });
});
