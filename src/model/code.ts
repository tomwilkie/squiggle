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
