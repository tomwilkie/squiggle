/**
 * What travels between the two players and the relay (R30).
 *
 * This module imports nothing, on purpose. The relay is a Durable Object that
 * sequences claims and knows no words: pulling in the dictionary or the
 * solver to talk to it would put a megabyte of word list in the Worker
 * bundle to no purpose. Everything here is a plain type or a guard over one.
 */

export type PlayerId = string;
export type WordKind = 'listed' | 'bonus';

/** What help a word was found with. Carried so each side can score the other. */
export type Aid = 'none' | 'hinted' | 'given';

/** A find, as it travels: an index into the puzzle, never a word. */
export interface Claim {
  readonly kind: WordKind;
  readonly index: number;
  readonly aid: Aid;
}

/** A claim the relay accepted, stamped with its place in the one order. */
export interface MatchEvent extends Claim {
  /** 1-based and gapless. The relay is the only thing that assigns it. */
  readonly seq: number;
  readonly player: PlayerId;
  readonly at: number;
}

export interface ClientMessage {
  readonly type: 'claim';
  readonly claim: Claim;
}

export type ServerMessage =
  | {
      readonly type: 'welcome';
      readonly you: PlayerId;
      readonly players: readonly PlayerId[];
      readonly events: readonly MatchEvent[];
    }
  | { readonly type: 'events'; readonly events: readonly MatchEvent[] }
  | { readonly type: 'players'; readonly players: readonly PlayerId[] };

/** Two players, which is the game this was built for. */
export const MAX_PLAYERS = 2;

/** Bounds, so a malformed or hostile client cannot grow the room without end. */
export const MAX_INDEX = 4095;
export const MAX_MESSAGE_BYTES = 1024;
export const MAX_EVENTS = 512;
export const MAX_PLAYER_ID = 64;

/** Closed with this when a third player knocks. */
export const ROOM_FULL = 4001;

const KINDS: readonly string[] = ['listed', 'bonus'];
const AIDS: readonly string[] = ['none', 'hinted', 'given'];

/** Ids come from the client, so they are checked before they become a tag. */
export function isPlayerId(value: unknown): value is PlayerId {
  return typeof value === 'string' && /^[a-z0-9-]{1,64}$/i.test(value);
}

export function isClaim(value: unknown): value is Claim {
  if (typeof value !== 'object' || value === null) return false;
  const claim = value as Record<string, unknown>;
  return (
    typeof claim.kind === 'string' &&
    KINDS.includes(claim.kind) &&
    typeof claim.aid === 'string' &&
    AIDS.includes(claim.aid) &&
    typeof claim.index === 'number' &&
    Number.isInteger(claim.index) &&
    claim.index >= 0 &&
    claim.index <= MAX_INDEX
  );
}

export function isClientMessage(value: unknown): value is ClientMessage {
  if (typeof value !== 'object' || value === null) return false;
  const message = value as Record<string, unknown>;
  return message.type === 'claim' && isClaim(message.claim);
}

/** The room a grid code and a room code name. */
export function roomPath(code: string, room: string): string {
  return `/room/${encodeURIComponent(code)}/${encodeURIComponent(room)}`;
}
