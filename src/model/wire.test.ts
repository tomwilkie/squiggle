import { describe, expect, it } from 'vitest';
import {
  MAX_CODE,
  MAX_INDEX,
  MAX_PLAYER_ID,
  isClaim,
  isClientMessage,
  isGridCode,
  isPlayerId,
  roomPath,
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
    for (const asked of ['none', 'hinted', 'given']) {
      expect(isClaim({ ...claim, aid: { asked, opened: false } })).toBe(true);
      expect(isClaim({ ...claim, aid: { asked, opened: true } })).toBe(true);
    }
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
    expect(isClientMessage(null)).toBe(false);
    expect(isClientMessage('claim')).toBe(false);
  });
});

describe('a grid code on the wire (PLAY-27)', () => {
  it('takes a code of the shape a rematch deals', () => {
    expect(isGridCode('easy-1')).toBe(true);
    expect(isGridCode('medium-c28w2')).toBe(true);
    expect(isGridCode('expert-1z141z3')).toBe(true);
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
