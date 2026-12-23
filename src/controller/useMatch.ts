/**
 * The live match, if there is one (PLAY-16).
 *
 * The socket is an external source like the wall clock or the device theme,
 * so it arrives through `useSyncExternalStore` rather than being copied into
 * state and reconciled in an effect.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { CountIn } from '../model/game';
import { matchOpen, offerOf, type Offer } from '../model/match';
import {
  roomPath,
  type Claim,
  type MatchEvent,
  type Orientation,
  type PlayerId,
  type TurnDirection,
} from '../model/wire';
import {
  MatchSocket,
  type ConcessionSnapshot,
  type MatchSnapshot,
  type MatchStatus,
  type PauseSnapshot,
} from './matchSocket';
import { playerId } from './storage';

export interface MatchController {
  /** False when this is an ordinary solo game, which is most of the time. */
  readonly active: boolean;
  /**
   * In a match, and the room does not have both players yet: the board is
   * hidden and its clock is stopped until it does (PLAY-20).
   */
  readonly waiting: boolean;
  readonly status: MatchStatus;
  readonly me: PlayerId;
  readonly players: readonly PlayerId[];
  readonly events: readonly MatchEvent[];
  /** How far through `events` is catch-up rather than live play (UX-15). */
  readonly history: number;
  /** The pause the relay says is on, in local terms, or null (PLAY-19). */
  readonly pause: PauseSnapshot | null;
  /** Who gave up and when, once somebody has, in local terms (PLAY-26). */
  readonly conceded: ConcessionSnapshot | null;
  /** The board the relay says this room has agreed to play next (PLAY-27). */
  readonly rematch: string | null;
  /** Whose rematch offer is waiting on an answer, if anyone's (PLAY-32). */
  readonly offer: Offer;
  /**
   * Which way up the relay says the board is for both players, or null where
   * the board is this screen's own: no match, or a relay that does not share
   * it (PLAY-28, ARCH-5).
   */
  readonly turns: Orientation | null;
  /** The count the clock starts behind, as the relay dated it, or null (PLAY-30). */
  readonly countIn: CountIn | null;
  claim: (claim: Claim) => void;
  /**
   * Both go to the relay and wait: it decides, and the board hides or comes
   * back when it answers, on both screens at once (PLAY-19).
   */
  askToPause: () => void;
  askToResume: () => void;
  /** Tells the other player the match is theirs (PLAY-26). */
  concede: () => void;
  /**
   * Offers a board to play next, or accepts the other player's offer
   * (PLAY-32), and waits: the relay settles which board, so two players
   * pressing inside a round trip land on one rather than two (PLAY-27).
   */
  askForRematch: (code: string) => void;
  /** Asks the relay for a quarter turn of the board both players see (PLAY-28). */
  askToTurn: (direction: TurnDirection) => void;
}

const IDLE: MatchSnapshot = {
  status: 'closed',
  players: [],
  events: [],
  history: 0,
  pause: null,
  conceded: null,
  rematch: null,
  offered: null,
  turns: null,
  countIn: null,
};

/**
 * Where the relay lives.
 *
 * It is a Worker of its own now, on a hostname of its own, because Cloudflare
 * withholds preview URLs from any Worker implementing a Durable Object and the
 * site wants its previews back (WF-1). So the build has to be told, through
 * `VITE_RELAY_URL`.
 *
 * Unset falls back to the page's own origin, which is what a deployment
 * serving both from one place wants, and what `wrangler dev` gives you.
 */
function relayUrl(code: string, room: string): string {
  const configured = import.meta.env.VITE_RELAY_URL;
  const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const base = configured
    ? configured.replace(/^http/, 'ws').replace(/\/+$/, '')
    : `${scheme}//${window.location.host}`;
  return `${base}${roomPath(code, room)}`;
}

/**
 * `room` null is the ordinary case and opens no socket at all: the game is
 * the same offline game it has always been, and ARCH-1 still holds for it.
 */
export function useMatch(code: string, room: string | null): MatchController {
  const [me] = useState(playerId);

  /* One socket per room and board. Changing either is a different match, so
     the old one is closed rather than re-pointed. */
  const socket = useMemo(
    () => (room ? new MatchSocket({ url: relayUrl(code, room), player: me }) : null),
    [code, room, me],
  );

  useEffect(() => () => socket?.close(), [socket]);

  const snapshot = useSyncExternalStore(
    socket?.subscribe ?? noSubscribe,
    socket?.getSnapshot ?? idle,
    idle,
  );

  return useMemo(
    () => ({
      active: socket !== null,
      waiting: socket !== null && !matchOpen(snapshot.players, snapshot.events),
      status: snapshot.status,
      me,
      players: snapshot.players,
      events: snapshot.events,
      history: snapshot.history,
      pause: snapshot.pause,
      conceded: snapshot.conceded,
      rematch: snapshot.rematch,
      offer: offerOf(snapshot.offered, me),
      turns: snapshot.turns,
      countIn: snapshot.countIn,
      claim: (claim: Claim) => socket?.claim(claim),
      askToPause: () => socket?.pause(),
      askToResume: () => socket?.resume(),
      concede: () => socket?.concede(),
      askForRematch: (code: string) => socket?.rematch(code),
      askToTurn: (direction: TurnDirection) => socket?.turn(direction),
    }),
    [socket, snapshot, me],
  );
}

function noSubscribe(): () => void {
  return () => undefined;
}

function idle(): MatchSnapshot {
  return IDLE;
}
