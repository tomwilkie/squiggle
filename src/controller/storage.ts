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
    every field beyond the two the guard checks is treated as optional. */
type StoredSnapshot = Partial<GameSnapshot> & {
  readonly found: string[];
  readonly hints: number;
  readonly code?: string;
};

function isSnapshot(value: unknown): value is StoredSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as { found?: unknown; hints?: unknown };
  return Array.isArray(candidate.found) && typeof candidate.hints === 'number';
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
  while (codes.length > LIMIT) {
    const stale = codes.pop();
    if (stale) remove(PREFIX + stale);
  }
  write(RECENT, JSON.stringify(codes));
}

export function loadGrid(ref: GridRef): GameSnapshot | null {
  const stored = readJson(PREFIX + formatGridCode(ref), isSnapshot);
  if (!stored) return null;
  return {
    found: stored.found,
    bonusFound: stored.bonusFound ?? [],
    given: stored.given ?? [],
    // A snapshot written before finds were stamped has none, so a resumed
    // grid scores its old finds at full value rather than docking them (R44).
    opened: stored.opened ?? [],
    hinted: stored.hinted ?? {},
    hints: stored.hints,
    turns: ((stored.turns ?? 0) % 4) as Turns,
    elapsed: stored.elapsed ?? 0,
    gaveUp: stored.gaveUp ?? false,
  };
}

/** The grid to open on a bare visit: whatever was last played. */
export function lastGrid(): GridRef | null {
  const code = read(LAST);
  return code ? parseGridCode(code) : null;
}

/** The most recent grid of a difficulty that is still worth going back to. */
export function unfinishedGrid(difficultyId: string): GridRef | null {
  for (const code of recentCodes()) {
    const ref = parseGridCode(code);
    if (ref?.difficultyId !== difficultyId) continue;
    const snapshot = loadGrid(ref);
    if (snapshot?.found.length && !snapshot.gaveUp) return ref;
  }
  return null;
}

export function lastDifficulty(): string | null {
  return read(DIFFICULTY);
}

/**
 * Who this browser is in a match, kept so a reload or a locked phone comes
 * back as the same player and takes its own seat rather than a third one
 * (R30). It is a name for a socket, not an account: nothing is shared with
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
