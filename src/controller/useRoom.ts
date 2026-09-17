import { useMemo } from 'react';
import { formatRoomCode, parseRoom, randomRoom } from '../model/code';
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
