import { useCallback, useSyncExternalStore } from 'react';
import { elapsedSeconds, type GameState } from '../model/game';

/**
 * Seconds on the clock. The wall clock is an external source, so it is read
 * through useSyncExternalStore rather than by calling Date.now() while
 * rendering: the component stays pure and the ticking stops with the game.
 */
export function useElapsed(state: GameState | null): number {
  const running = state !== null && state.runningSince !== null;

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

  /* Whole seconds, so the snapshot is stable between ticks. */
  const now = useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 1000),
    () => 0,
  );

  return state ? elapsedSeconds(state, now * 1000) : 0;
}

export function formatClock(seconds: number): string {
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}
