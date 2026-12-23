/**
 * What travels between the two players and the relay (PLAY-16).
 *
 * This module imports nothing, on purpose. The relay is a Durable Object that
 * sequences claims and knows no words: pulling in the dictionary or the
 * solver to talk to it would put a megabyte of word list in the Worker
 * bundle to no purpose. Everything here is a plain type or a guard over one.
 */

export type PlayerId = string;
export type WordKind = 'listed' | 'bonus';

/**
 * Help a player asked for: a reveal voids a word. `hinted`, which halved one,
 * outlives the mechanic it named (PLAY-24) — a claim sent by a build that still
 * had hints has to stay readable, or a match in flight across a deploy drops
 * the other player's finds on the floor.
 */
export type AskedHelp = 'none' | 'hinted' | 'given';

/**
 * What help a word was found with. Carried so each side can score the other,
 * rather than each of them guessing from its own view of the board.
 *
 * Two things help a find, and they stack: the help this player asked for, and
 * whether the list was already showing how each remaining word opens when the
 * find landed (PLAY-21).
 */
export interface Aid {
  readonly asked: AskedHelp;
  readonly opened: boolean;
}

/** A find made cold, with no help of either kind. */
export const UNAIDED: Aid = { asked: 'none', opened: false };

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

/**
 * A pause, as the relay tells it (PLAY-19).
 *
 * It carries *durations*, never timestamps: the two players' wall clocks are
 * their own and the relay's is a third, so "this pause has run 4200ms" is
 * something every side can turn into its own local time, while "this pause
 * began at 1.7e12" is only true on the machine that said it.
 */
export interface Pause {
  /** Who pressed it. Only they may lift it, until it lapses. */
  readonly by: PlayerId;
  /** How long it had already run when this message was sent. */
  readonly forMs: number;
  /** How long it has to run before the other player may lift it too. */
  readonly graceMs: number;
}

/**
 * A concession, as the relay tells it (PLAY-26).
 *
 * Giving up in a match ends it for both players and hands the win to the other
 * one, so it has to travel. Like a `Pause` it is the game's own state relayed
 * rather than an event in the log, and like a `Pause` it carries a *duration*:
 * "this was conceded 4200ms ago" is something every side can turn into its own
 * local time, and is what stops a player who rejoins to a finished match
 * banking the seconds they were away for.
 */
export interface Concession {
  /** Who gave up. The match goes to the other player. */
  readonly by: PlayerId;
  /** How long ago it was conceded when this message was sent. */
  readonly forMs: number;
}

/**
 * Which way up the board is, in quarter turns clockwise from how it was dealt
 * (PLAY-28). The same four values as the model's own `Turns`, spelt out here
 * because this module imports nothing.
 */
export type Orientation = 0 | 1 | 2 | 3;

/** A quarter turn, one way or the other: what one press of ↻ asks for (PLAY-28). */
export type TurnDirection = 1 | -1;

/**
 * How far a match has got, as the relay tells it to a player joining it (PLAY-30).
 *
 * A match counts itself in when the room fills and again whenever a pause
 * lifts (PLAY-22), and a player who reloads, or opens the link again, has to
 * join that count where it has got to rather than start one of their own. So
 * the welcome says when the latest count began, and like a `Pause` it says so
 * in *durations*: each side counts back from its own clock, and the two
 * players' clocks never have to agree.
 */
export interface MatchClock {
  /** How long ago the room filled, which is when the match's own count began. */
  readonly startedAgoMs: number;
  /** How long ago the latest pause lifted, or null if none has. */
  readonly resumedAgoMs: number | null;
  /**
   * How much play the match had banked when the latest count began: the time
   * between each count running out and the pause that followed it. Pauses and
   * counts are nobody's, so neither is in it.
   */
  readonly playedMs: number;
}

export type ClientMessage =
  | { readonly type: 'claim'; readonly claim: Claim }
  | { readonly type: 'pause' }
  | { readonly type: 'resume' }
  /** Giving up, which in a match concedes it (PLAY-26). */
  | { readonly type: 'concede' }
  /**
   * Offers a rematch on this board, or accepts the one the other player has
   * already offered: the relay knows which it is (PLAY-27, PLAY-32).
   */
  | { readonly type: 'rematch'; readonly code: string }
  /**
   * A quarter turn of the board both players are looking at (PLAY-28). Asked
   * for relative, answered absolute: see `turn` on `ServerMessage`.
   */
  | { readonly type: 'turn'; readonly direction: TurnDirection };

export type ServerMessage =
  | {
      readonly type: 'welcome';
      readonly you: PlayerId;
      readonly players: readonly PlayerId[];
      readonly events: readonly MatchEvent[];
      /** So a player who drops mid-pause comes back paused (PLAY-19). */
      readonly pause: Pause | null;
      /** And a player who drops comes back to a conceded match (PLAY-26). */
      readonly conceded: Concession | null;
      /** So a player who drops over a rematch is sent after it (PLAY-27). */
      readonly rematch: string | null;
      /**
       * Who has offered a rematch nobody has accepted yet, so a player who
       * drops comes back to the question (PLAY-32). A relay built before
       * offers leaves it out (ARCH-5).
       */
      readonly offered?: PlayerId | null;
      /**
       * So a player who drops comes back to the board the right way up
       * (PLAY-28). A relay built before this leaves it out, which is how a
       * client knows to turn its board on its own (ARCH-5).
       */
      readonly turns?: Orientation;
      /**
       * So a player who drops mid-match joins the count where it has got to,
       * or skips it once it is over (PLAY-30). Null until the room fills.
       */
      readonly clock: MatchClock | null;
    }
  | { readonly type: 'events'; readonly events: readonly MatchEvent[] }
  | { readonly type: 'players'; readonly players: readonly PlayerId[] }
  /** Null is play running again: pause state, not an event, so it replaces. */
  | { readonly type: 'pause'; readonly pause: Pause | null }
  /** The match is over and whose fault it is. A concession never lifts (PLAY-26). */
  | { readonly type: 'conceded'; readonly conceded: Concession }
  /** One player wants a rematch, and the other has yet to agree (PLAY-32). */
  | { readonly type: 'offered'; readonly by: PlayerId }
  /** The board both players move to, settled by the relay (PLAY-27). */
  | { readonly type: 'rematch'; readonly code: string }
  /**
   * Which way up the board now is, for both players (PLAY-28). The whole
   * orientation rather than the step that made it, so a screen that missed
   * one never ends up a quarter turn out from the other.
   */
  | { readonly type: 'turn'; readonly turns: Orientation };

/** Two players, which is the game this was built for. */
export const MAX_PLAYERS = 2;

/** Bounds, so a malformed or hostile client cannot grow the room without end. */
export const MAX_INDEX = 4095;
export const MAX_MESSAGE_BYTES = 1024;
export const MAX_EVENTS = 512;
export const MAX_PLAYER_ID = 64;
/** The longest grid code the room path can address (PLAY-27). */
export const MAX_CODE = 32;

/** Closed with this when a third player knocks. */
export const ROOM_FULL = 4001;

/**
 * How long a pause belongs to the player who pressed it (PLAY-19). After this it
 * lapses: either player may lift it, so an abandoned pause cannot hold a
 * match for ever. The relay decides, and says so in every `Pause` it sends,
 * so both screens light the button at the same moment.
 */
export const PAUSE_GRACE_MS = 120_000;

/**
 * How long a match holds its board back when it starts and when a pause lifts,
 * so both players are looking at the screen before either can play (PLAY-22).
 * It lives here because the relay needs it too: the play it banks for a
 * rejoining player starts where a count runs out (PLAY-30).
 */
export const COUNTDOWN_MS = 5000;

const KINDS: readonly string[] = ['listed', 'bonus'];
const ASKED: readonly string[] = ['none', 'hinted', 'given'];

/** An orientation as it arrives, checked before the board is laid out by it (PLAY-28). */
export function isOrientation(value: unknown): value is Orientation {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

/**
 * One quarter turn from where the board stands. It lives here rather than in
 * `grid.ts` because the relay turns the board too, and this is the only model
 * module it can import (PLAY-28); `turnBy` in the grid is this, so the two
 * cannot disagree about which way is clockwise.
 */
export function turnOrientation(turns: Orientation, direction: TurnDirection): Orientation {
  return ((turns + (direction > 0 ? 1 : 3)) % 4) as Orientation;
}

/** Ids come from the client, so they are checked before they become a tag. */
export function isPlayerId(value: unknown): value is PlayerId {
  return typeof value === 'string' && /^[a-z0-9-]{1,64}$/i.test(value);
}

export function isAid(value: unknown): value is Aid {
  if (typeof value !== 'object' || value === null) return false;
  const aid = value as Record<string, unknown>;
  return (
    typeof aid.asked === 'string' && ASKED.includes(aid.asked) && typeof aid.opened === 'boolean'
  );
}

export function isClaim(value: unknown): value is Claim {
  if (typeof value !== 'object' || value === null) return false;
  const claim = value as Record<string, unknown>;
  return (
    typeof claim.kind === 'string' &&
    KINDS.includes(claim.kind) &&
    isAid(claim.aid) &&
    typeof claim.index === 'number' &&
    Number.isInteger(claim.index) &&
    claim.index >= 0 &&
    claim.index <= MAX_INDEX
  );
}

/**
 * A grid code, checked by its shape alone (PLAY-27).
 *
 * A rematch is the one thing a client says that the relay hands on to the
 * other player verbatim, and it ends up in an address bar, so it is checked
 * on the way in as well as on the way out. What a difficulty is called lives
 * in the model, which this module cannot import; the client parses the code
 * properly before it goes anywhere near the URL.
 */
export function isGridCode(value: unknown): value is string {
  return (
    typeof value === 'string' && value.length <= MAX_CODE && /^[a-z]+-[0-9a-z]{1,8}$/i.test(value)
  );
}

export function isClientMessage(value: unknown): value is ClientMessage {
  if (typeof value !== 'object' || value === null) return false;
  const message = value as Record<string, unknown>;
  if (message.type === 'pause' || message.type === 'resume' || message.type === 'concede') {
    return true;
  }
  if (message.type === 'rematch') return isGridCode(message.code);
  if (message.type === 'turn') return message.direction === 1 || message.direction === -1;
  return message.type === 'claim' && isClaim(message.claim);
}

/** A duration off the relay's clock: never negative, never not a number. */
function isAge(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/**
 * A match clock as the relay sent it (PLAY-30). Nothing in it can be older than
 * the match itself: a resume or a bank of play from before the room filled is
 * a relay gone wrong, and a count dated from it would be too.
 */
export function isMatchClock(value: unknown): value is MatchClock {
  if (typeof value !== 'object' || value === null) return false;
  const clock = value as Record<string, unknown>;
  const { startedAgoMs, resumedAgoMs, playedMs } = clock;
  return (
    isAge(startedAgoMs) &&
    (resumedAgoMs === null || (isAge(resumedAgoMs) && resumedAgoMs <= startedAgoMs)) &&
    isAge(playedMs) &&
    playedMs <= startedAgoMs
  );
}

/** The room a grid code and a room code name. */
export function roomPath(code: string, room: string): string {
  return `/room/${encodeURIComponent(code)}/${encodeURIComponent(room)}`;
}
