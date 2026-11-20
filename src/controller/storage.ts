import { formatGridCode, parseGridCode, type GridRef } from '../model/code';
import type { ThemePreference } from './useTheme';
import type { GameSnapshot } from '../model/game';
import type { Turns } from '../model/types';

/** Progress is kept per grid, so opening someone else's grid does not throw
    your own away. The oldest are dropped once there are too many. */
const PREFIX = 'squiggle-gb-grid-';
const RECENT = 'squiggle-gb-recent';
const LAST = 'squiggle-gb-last';
const DIFFICULTY = 'squiggle-gb-difficulty';
const THEME = 'squiggle-gb-theme';
const PLAYER = 'squiggle-gb-player';
const LIMIT = 12;

/**
 * How long a finished board stays the one a bare visit comes back to (PLAY-31).
 * Inside it a player is still looking at the board they cleared — reading the
 * list, sharing the score; past it they have come back for another game, and
 * a board they finished yesterday is not what they came for.
 */
export const FINISHED_FOR_MS = 60 * 60 * 1000;

/** Storage can be missing or blocked; the game just will not resume. */
function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* nothing to do */
  }
}

function remove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* nothing to do */
  }
}

function readJson<T>(key: string, guard: (value: unknown) => value is T): T | null {
  const raw = read(key);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return guard(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** What is actually on disk may have been written by an older version, so
    every field beyond the one the guard checks is treated as optional, and
    fields no version writes any more are read straight past. */
type StoredSnapshot = Partial<GameSnapshot> & {
  readonly found: string[];
  readonly code?: string;
};

function isSnapshot(value: unknown): value is StoredSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as { found?: unknown };
  return Array.isArray(candidate.found);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function recentCodes(): string[] {
  return readJson(RECENT, isStringArray) ?? [];
}

export function saveGrid(ref: GridRef, snapshot: GameSnapshot): void {
  const code = formatGridCode(ref);
  write(PREFIX + code, JSON.stringify({ ...snapshot, code }));
  write(LAST, code);
  write(DIFFICULTY, ref.difficultyId);

  const codes = [code, ...recentCodes().filter((item) => item !== code)];
  /* Past the limit the oldest codes fall off, and their saved grids with them. */
  for (const stale of codes.slice(LIMIT)) remove(PREFIX + stale);
  write(RECENT, JSON.stringify(codes.slice(0, LIMIT)));
}

export function loadGrid(ref: GridRef): GameSnapshot | null {
  const stored = readJson(PREFIX + formatGridCode(ref), isSnapshot);
  if (!stored) return null;
  return {
    found: stored.found,
    bonusFound: stored.bonusFound ?? [],
    given: stored.given ?? [],
    // A snapshot written before finds were stamped has none, so a resumed
    // grid scores its old finds at full value rather than docking them (PLAY-21).
    opened: stored.opened ?? [],
    turns: ((stored.turns ?? 0) % 4) as Turns,
    elapsed: stored.elapsed ?? 0,
    gaveUp: stored.gaveUp ?? false,
    // A snapshot from before boards were stamped reads as unfinished here, and
    // as finished the moment it is next restored (see `restoreGame`).
    finishedAt: typeof stored.finishedAt === 'number' ? stored.finishedAt : null,
  };
}

/**
 * The grid to open on a bare visit: whatever was last played, unless it was
 * finished more than `FINISHED_FOR_MS` ago, in which case nothing — and the
 * caller deals a fresh grid at the last difficulty instead (PLAY-31). A board
 * still being played comes back however long it has sat there.
 */
export function lastGrid(now: number): GridRef | null {
  const code = read(LAST);
  const ref = code ? parseGridCode(code) : null;
  if (!ref) return null;
  const finishedAt = loadGrid(ref)?.finishedAt ?? null;
  return finishedAt !== null && now - finishedAt > FINISHED_FOR_MS ? null : ref;
}

export function lastDifficulty(): string | null {
  return read(DIFFICULTY);
}

/**
 * Who this browser is in a match, kept so a reload or a locked phone comes
 * back as the same player and takes its own seat rather than a third one
 * (PLAY-16). It is a name for a socket, not an account: nothing is shared with
 * it, and anyone reading it learns nothing.
 */
export function playerId(): string {
  const stored = read(PLAYER);
  if (stored && /^[a-z0-9]{6,32}$/.test(stored)) return stored;
  const minted = Array.from({ length: 4 }, () =>
    Math.floor(Math.random() * 0x7fffffff).toString(36),
  )
    .join('')
    .slice(0, 16);
  write(PLAYER, minted);
  return minted;
}

export function readTheme(): ThemePreference {
  const stored = read(THEME);
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

export function writeTheme(preference: ThemePreference): void {
  if (preference === 'system') remove(THEME);
  else write(THEME, preference);
}
