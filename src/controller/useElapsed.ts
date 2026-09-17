import { useCallback, useSyncExternalStore } from 'react';
import { elapsedSeconds, type GameState } from '../model/game';

/**
 * The wall clock in whole seconds, ticking only while `running`.
 *
 * It is an external source, so it is read through useSyncExternalStore rather
 * than by calling Date.now() while rendering: the component stays pure and
 * the ticking stops with whatever is being timed. Whole seconds keep the
 * snapshot stable between ticks.
 */
export function useWallSeconds(running: boolean): number {
  const subscribe = useCallback(
    (changed: () => void) => {
      if (!running) return () => undefined;
      const timer = window.setInterval(changed, 1000);
      return () => {
        window.clearInterval(timer);
      };
    },
    [running],
  );

  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 1000),
    () => 0,
  );
}

/**
 * Seconds on the clock. A paused match stops it dead (PLAY-19): there is nothing
 * to tick for, and `elapsedSeconds` reads to the moment the pause began.
 */
export function useElapsed(state: GameState | null): number {
  const running = state !== null && state.runningSince !== null && state.pausedSince === null;
  const now = useWallSeconds(running);

  return state ? elapsedSeconds(state, now * 1000) : 0;
}

export function formatClock(seconds: number): string {
  // Belt-and-braces: elapsedSeconds should never hand back a negative for a
  // running game, but a negative here would print as "-1:-1" rather than a
  // sane time (Math.floor and % both keep the sign of a negative dividend).
  const clamped = Math.max(0, seconds);
  return `${String(Math.floor(clamped / 60))}:${String(clamped % 60).padStart(2, '0')}`;
}
