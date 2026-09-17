import { useEffect, useMemo } from 'react';
import { formatRoomCode, parseRoom, randomRoom, rematchTarget } from '../model/code';
import { useHash } from './useHash';

/**
 * The room on the end of the fragment, and the two things you do to it (PLAY-16).
 *
 * It lives here rather than in the view because the URL is this layer's
 * business — the same reason the clipboard and storage are. The view asks for
 * a match; where that ends up written is not its concern.
 */
export interface RoomController {
  /** Null when this is an ordinary solo game. */
  readonly room: string | null;
  /** Opens a room on this board and returns the fragment naming it. */
  start: (code: string) => string;
  /** Drops the room, leaving the board. */
  leave: (code: string) => void;
}

export function useRoom(): RoomController {
  const room = parseRoom(useHash());

  return useMemo(
    () => ({
      room,
      start: (code: string) => {
        const fragment = formatRoomCode(code, randomRoom());
        window.location.assign(`#${fragment}`);
        return fragment;
      },
      leave: (code: string) => {
        window.location.assign(`#${code}`);
      },
    }),
    [room],
  );
}

/**
 * Follows the rematch the relay has settled on (PLAY-27).
 *
 * The room is keyed by the grid code as well as the room code, so a new board
 * is a different room on the relay and neither client can move the other by
 * writing its own URL. What both of them do instead is hear one code from the
 * relay and work the same fragment out from it — the new board, the room they
 * are already in — which is how the other player is carried along without a
 * link being sent.
 *
 * `rematchTarget` is where the deciding is done, in the model and under test:
 * this is the assignment, and the effect is the assignment alone.
 */
export function useRematch(code: string, room: string | null, agreed: string | null): void {
  const target = rematchTarget(agreed, code, room);
  useEffect(() => {
    if (target) window.location.assign(`#${target}`);
  }, [target]);
}
