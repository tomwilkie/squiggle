import { isDifficultyId } from './difficulties';
import type { DifficultyId } from './types';

/** A grid code is difficulty and seed: `medium-c28w2`. */
export interface GridRef {
  readonly difficultyId: DifficultyId;
  readonly seed: number;
}

/**
 * Seeds from here up name full boards, and those below it the boards with
 * blanked-out squares that every code named before (PLAY-36). Those were dealt
 * from 32-bit seeds, so an old code still says which kind of board it is, and
 * a new one is the same shape: nothing that reads or carries a code can tell.
 */
export const FULL_BOARDS = 2 ** 32;

/** The seed a number stands for: which kind of board, and 32 bits. */
function wrapSeed(seed: number): number {
  return (seed >= FULL_BOARDS ? FULL_BOARDS : 0) + (seed >>> 0);
}

export function formatGridCode({ difficultyId, seed }: GridRef): string {
  return `${difficultyId}-${wrapSeed(seed).toString(36)}`;
}

/** Reads a code out of a bare code, a fragment, or a whole URL. */
export function parseGridCode(input: string): GridRef | null {
  const match = /([a-z]+)[-\s]*([0-9a-z]+)/i.exec(input.trim().toLowerCase());
  if (!match) return null;
  const [, id, seed] = match;
  // The seed matched `[0-9a-z]+`, so it always parses in base 36.
  return isDifficultyId(id)
    ? { difficultyId: id, seed: wrapSeed(Number.parseInt(seed, 36)) }
    : null;
}

/** A seed for a new board, which is always a full one. */
export function randomSeed(): number {
  return FULL_BOARDS + Math.floor(Math.random() * 0xffffffff);
}

/**
 * A match hangs a room on the end of the grid code — `medium-c28w2/7k3qz` —
 * so the link that shares a board is also the link that joins the game on it
 * (PLAY-16). The grid code is read by the same pattern either way, so a fragment
 * with a room in it still opens the right board on a client that ignores it.
 */
export function formatRoomCode(code: string, room: string): string {
  return `${code}/${room}`;
}

export function parseRoom(input: string): string | null {
  const match = /\/([a-z0-9]{4,12})\/?$/i.exec(input.trim());
  return match ? match[1].toLowerCase() : null;
}

export function randomRoom(): string {
  return Math.floor(Math.random() * 0x7fffffff)
    .toString(36)
    .padStart(6, '0')
    .slice(-6);
}

/** The fragment naming a board, with the room on the end where there is one. */
export function formatFragment(code: string, room: string | null): string {
  return room ? formatRoomCode(code, room) : code;
}

/**
 * The board a rematch deals: the same difficulty, a new seed (PLAY-27).
 *
 * The difficulty is kept because a rematch is the game just played again, and
 * the seed is fresh because the board just played is finished with. Nothing
 * else of the grid it came from travels: the room a match is in rides on the
 * fragment rather than on the code, and is added by `formatFragment`.
 */
export function rematchCode(ref: GridRef, seed: number): string {
  return formatGridCode({ difficultyId: ref.difficultyId, seed });
}

/**
 * Where a rematch the relay has settled on sends this screen, or null to leave
 * it where it is (PLAY-27).
 *
 * Both players are handed the one code the relay broadcast and each works the
 * fragment out from it, keeping the room they are already in — which is what
 * carries the other player to the new board without anybody sending a link.
 *
 * The code arrives over a socket, so it is read rather than believed: anything
 * that is not a grid code this build can build, and the board already on
 * screen, both leave the screen where it is.
 */
export function rematchTarget(
  agreed: string | null,
  code: string,
  room: string | null,
): string | null {
  if (!agreed) return null;
  const ref = parseGridCode(agreed);
  if (!ref) return null;
  const target = formatGridCode(ref);
  return target === code ? null : formatFragment(target, room);
}
