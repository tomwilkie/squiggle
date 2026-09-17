import { isDifficultyId } from './difficulties';
import type { DifficultyId } from './types';

/** A grid code is difficulty and seed: `medium-c28w2`. */
export interface GridRef {
  readonly difficultyId: DifficultyId;
  readonly seed: number;
}

export function formatGridCode({ difficultyId, seed }: GridRef): string {
  return `${difficultyId}-${(seed >>> 0).toString(36)}`;
}

/** Reads a code out of a bare code, a fragment, or a whole URL. */
export function parseGridCode(input: string): GridRef | null {
  const match = /([a-z]+)[-\s]*([0-9a-z]+)/i.exec(input.trim().toLowerCase());
  if (!match) return null;
  const [, id, seed] = match;
  if (!isDifficultyId(id)) return null;
  const parsed = Number.parseInt(seed, 36);
  return Number.isFinite(parsed) ? { difficultyId: id, seed: parsed >>> 0 } : null;
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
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
