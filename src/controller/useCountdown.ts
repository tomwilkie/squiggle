import { useCallback, useSyncExternalStore } from 'react';
import { countdownLeft, type GameState } from '../model/game';

/**
 * How often the countdown looks at the clock.
 *
 * A second's interval would land the number up to a second late, because it
 * starts whenever the render did rather than on the beat. A fifth of a second
 * is close enough not to be seen and costs 25 reads over a countdown, and the
 * snapshot is whole seconds, so React still sees five changes and not 25.
 */
const COUNTDOWN_TICK_MS = 200;

/**
 * Seconds left of the countdown a match opens behind, or 0 when there is none
 * (PLAY-22).
 *
 * The countdown is the model's — `countdownUntil` is a moment in the game
 * state, so a reload or a pause lands wherever that says. This is only the
 * wall clock that reads it, subscribed to the way every other external source
 * is rather than sampled while rendering.
 */
export function useCountdown(state: GameState | null): number {
  const until = state?.countdownUntil ?? null;
  const subscribe = useCallback(
    (changed: () => void) => {
      if (until === null) return () => undefined;
      const timer = window.setInterval(() => {
        /* It stops itself on the last beat: nothing else moves `until`, so a
           timer left running here would tick for the rest of the match. */
        if (Date.now() >= until) window.clearInterval(timer);
        changed();
      }, COUNTDOWN_TICK_MS);
      return () => {
        window.clearInterval(timer);
      };
    },
    [until],
  );

  return useSyncExternalStore(
    subscribe,
    () => (state ? countdownLeft(state, Date.now()) : 0),
    () => 0,
  );
}
