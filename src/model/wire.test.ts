import { describe, expect, it } from 'vitest';
import {
  MAX_CODE,
  MAX_INDEX,
  MAX_PLAYER_ID,
  isClaim,
  isClientMessage,
  isGridCode,
  isOrientation,
  isMatchClock,
  isPlayerId,
  roomPath,
  turnOrientation,
  UNAIDED,
  type Claim,
} from './wire';

/**
 * The relay believes a message only if these say so, and it is the only thing
 * standing between a hostile client and the event log (PLAY-16). They are pure, so
 * they are checked here rather than only through a live Worker.
 */

const claim: Claim = { kind: 'listed', index: 3, aid: UNAIDED };

describe('a player id', () => {
  it('takes the letters, digits and dashes an id is made of', () => {
    expect(isPlayerId('p1')).toBe(true);
    expect(isPlayerId('7k3qz-4f2a')).toBe(true);
    expect(isPlayerId('A'.repeat(MAX_PLAYER_ID))).toBe(true);
  });

  it('refuses anything that would not be safe to carry as a tag', () => {
    expect(isPlayerId('')).toBe(false);
    expect(isPlayerId('a'.repeat(MAX_PLAYER_ID + 1))).toBe(false);
    expect(isPlayerId('two words')).toBe(false);
    expect(isPlayerId('drop/table')).toBe(false);
    expect(isPlayerId('<script>')).toBe(false);
    expect(isPlayerId(7)).toBe(false);
    expect(isPlayerId(null)).toBe(false);
    expect(isPlayerId(undefined)).toBe(false);
  });
});

describe('a claim', () => {
  it('is an index and the help it was found with, never a word', () => {
    expect(isClaim(claim)).toBe(true);
    expect(isClaim({ ...claim, kind: 'bonus' })).toBe(true);
  });

  it.each([
    ['none', false],
    ['none', true],
    ['hinted', false],
    ['hinted', true],
    ['given', false],
    ['given', true],
  ])('takes an aid asked %s, opened %s', (asked, opened) => {
    expect(isClaim({ ...claim, aid: { asked, opened } })).toBe(true);
  });

  it('takes an index anywhere inside the bound, and nothing outside it', () => {
    expect(isClaim({ ...claim, index: 0 })).toBe(true);
    expect(isClaim({ ...claim, index: MAX_INDEX })).toBe(true);
    expect(isClaim({ ...claim, index: MAX_INDEX + 1 })).toBe(false);
    expect(isClaim({ ...claim, index: -1 })).toBe(false);
    expect(isClaim({ ...claim, index: 1.5 })).toBe(false);
    expect(isClaim({ ...claim, index: Number.NaN })).toBe(false);
    expect(isClaim({ ...claim, index: '3' })).toBe(false);
  });

  it('refuses a kind or an aid the game does not have', () => {
    expect(isClaim({ ...claim, kind: 'unlisted' })).toBe(false);
    expect(isClaim({ ...claim, kind: 4 })).toBe(false);
    expect(isClaim({ ...claim, aid: { asked: 'revealed', opened: false } })).toBe(false);
    expect(isClaim({ ...claim, aid: null })).toBe(false);
    // The openings are half the aid, and a claim without them is not one.
    expect(isClaim({ ...claim, aid: 'none' })).toBe(false);
    expect(isClaim({ ...claim, aid: { asked: 'none' } })).toBe(false);
    expect(isClaim({ ...claim, aid: { asked: 'none', opened: 'yes' } })).toBe(false);
  });

  it('refuses anything that is not a claim-shaped object', () => {
    expect(isClaim(null)).toBe(false);
    expect(isClaim(undefined)).toBe(false);
    expect(isClaim('listed')).toBe(false);
    expect(isClaim({})).toBe(false);
  });
});

describe('a message from a client', () => {
  it('is a claim, a pause, a resume or a concession, and nothing else', () => {
    expect(isClientMessage({ type: 'claim', claim })).toBe(true);
    expect(isClientMessage({ type: 'pause' })).toBe(true);
    expect(isClientMessage({ type: 'resume' })).toBe(true);
    // Giving up in a match concedes it, so it has to travel (PLAY-26).
    expect(isClientMessage({ type: 'concede' })).toBe(true);
    expect(isClientMessage({ type: 'events', claim })).toBe(false);
    expect(isClientMessage({ type: 'claim' })).toBe(false);
    expect(isClientMessage({ type: 'claim', claim: { ...claim, index: -1 } })).toBe(false);
    expect(isClientMessage({ type: 'resign' })).toBe(false);
    // A quarter turn either way, which the relay turns both boards by (PLAY-28).
    expect(isClientMessage({ type: 'turn', direction: 1 })).toBe(true);
    expect(isClientMessage({ type: 'turn', direction: -1 })).toBe(true);
    expect(isClientMessage(null)).toBe(false);
    expect(isClientMessage('claim')).toBe(false);
  });
});

describe('a grid code on the wire (PLAY-27)', () => {
  it('takes a code of the shape a rematch deals', () => {
    expect(isGridCode('easy-1')).toBe(true);
    expect(isGridCode('medium-c28w2')).toBe(true);
    expect(isGridCode('expert-1z141z3')).toBe(true);
    // The last of the full boards, whose codes hold the biggest numbers (PLAY-36).
    expect(isGridCode('expert-3y283y7')).toBe(true);
  });

  /* A rematch is the one thing the relay hands on verbatim, and it ends up in
     the other player's address bar, so nothing but a code gets that far. */
  it('refuses anything that is not one', () => {
    expect(isGridCode('')).toBe(false);
    expect(isGridCode('medium-c28w2/7k3qz')).toBe(false);
    expect(isGridCode('medium c28w2')).toBe(false);
    expect(isGridCode('../../elsewhere')).toBe(false);
    expect(isGridCode('javascript:alert(1)')).toBe(false);
    expect(isGridCode(`easy-${'1'.repeat(MAX_CODE)}`)).toBe(false);
    expect(isGridCode(7)).toBe(false);
    expect(isGridCode(null)).toBe(false);
  });

  it('is what a rematch message is believed on', () => {
    expect(isClientMessage({ type: 'rematch', code: 'medium-c28w2' })).toBe(true);
    expect(isClientMessage({ type: 'rematch', code: 'medium-c28w2/7k3qz' })).toBe(false);
    expect(isClientMessage({ type: 'rematch' })).toBe(false);
  });
});

describe('the path a room answers on', () => {
  it('is the grid code and the room code', () => {
    expect(roomPath('medium-c28w7', '7k3qz')).toBe('/room/medium-c28w7/7k3qz');
  });

  it('escapes both, so neither can reach past its own segment', () => {
    expect(roomPath('medium-c28w7/..', 'a b')).toBe('/room/medium-c28w7%2F../a%20b');
  });
});

/**
 * In a match one press turns the board on both screens (PLAY-28), so which way
 * up it is travels, and the relay turns it by the same rule the game does.
 */
describe('turning the shared board (PLAY-28)', () => {
  it('asks for one quarter turn, one way or the other, and nothing else', () => {
    expect(isClientMessage({ type: 'turn', direction: 2 })).toBe(false);
    expect(isClientMessage({ type: 'turn', direction: 0 })).toBe(false);
    expect(isClientMessage({ type: 'turn', direction: '1' })).toBe(false);
    expect(isClientMessage({ type: 'turn', turns: 1 })).toBe(false);
    expect(isClientMessage({ type: 'turn' })).toBe(false);
  });

  it.each([0, 1, 2, 3])('believes orientation %s', (turns) => {
    expect(isOrientation(turns)).toBe(true);
  });

  it.each([4, -1, 1.5, '1', null, undefined, NaN])('refuses orientation %s', (value) => {
    expect(isOrientation(value)).toBe(false);
  });

  it('comes all the way round in four turns either way, and back in one', () => {
    expect(turnOrientation(0, 1)).toBe(1);
    expect(turnOrientation(3, 1)).toBe(0);
    expect(turnOrientation(0, -1)).toBe(3);
    expect(turnOrientation(turnOrientation(2, 1), -1)).toBe(2);
  });
});

/* The one message a client believes the relay's timing from: a count dated
   from nonsense would put nonsense on the screen, so it is checked the way a
   claim is on its way into the relay (PLAY-30). */
describe('a match clock on the wire (PLAY-30)', () => {
  it('takes one the relay would send', () => {
    expect(isMatchClock({ startedAgoMs: 0, resumedAgoMs: null, playedMs: 0 })).toBe(true);
    expect(isMatchClock({ startedAgoMs: 90_000, resumedAgoMs: 4_000, playedMs: 60_000 })).toBe(
      true,
    );
  });

  it('refuses a duration that is not one', () => {
    expect(isMatchClock({ startedAgoMs: -1, resumedAgoMs: null, playedMs: 0 })).toBe(false);
    expect(isMatchClock({ startedAgoMs: Infinity, resumedAgoMs: null, playedMs: 0 })).toBe(false);
    expect(isMatchClock({ startedAgoMs: '5', resumedAgoMs: null, playedMs: 0 })).toBe(false);
    expect(isMatchClock({ startedAgoMs: 5, playedMs: 0 })).toBe(false);
    expect(isMatchClock(null)).toBe(false);
  });

  it('refuses anything older than the match it is about', () => {
    expect(isMatchClock({ startedAgoMs: 10, resumedAgoMs: 20, playedMs: 0 })).toBe(false);
    expect(isMatchClock({ startedAgoMs: 10, resumedAgoMs: null, playedMs: 20 })).toBe(false);
  });
});
