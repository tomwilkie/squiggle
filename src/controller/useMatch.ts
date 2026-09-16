/**
 * The live match, if there is one (R30).
 *
 * The socket is an external source like the wall clock or the device theme,
 * so it arrives through `useSyncExternalStore` rather than being copied into
 * state and reconciled in an effect.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { roomPath, type Claim, type MatchEvent, type PlayerId } from '../model/wire';
import { MatchSocket, type MatchSnapshot, type MatchStatus } from './matchSocket';
import { playerId } from './storage';

export interface MatchController {
  /** False when this is an ordinary solo game, which is most of the time. */
  readonly active: boolean;
  readonly status: MatchStatus;
  readonly me: PlayerId;
  readonly players: readonly PlayerId[];
  readonly events: readonly MatchEvent[];
  claim: (claim: Claim) => void;
}

const IDLE: MatchSnapshot = { status: 'closed', players: [], events: [] };

function relayUrl(code: string, room: string): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${roomPath(code, room)}`;
}

/**
 * `room` null is the ordinary case and opens no socket at all: the game is
 * the same offline game it has always been, and R1 still holds for it.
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
      status: snapshot.status,
      me,
      players: snapshot.players,
      events: snapshot.events,
      claim: (claim: Claim) => socket?.claim(claim),
    }),
    [socket, snapshot, me],
  );
}

const noSubscribe = (): (() => void) => () => undefined;
const idle = (): MatchSnapshot => IDLE;
