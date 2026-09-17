/**
 * The other player's words, playing themselves out on your board (UX-15).
 *
 * The queue and its clock are `OpponentTraces`, a plain class, and arrive here
 * through `useSyncExternalStore` like every other external source in this
 * project. All this hook does is keep one of them per match and hand it the
 * log whenever it grows.
 */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { OpponentTraces } from './opponentTraces';
import type { TraceFrame } from '../model/opponentTrace';
import type { Puzzle } from '../model/types';
import type { MatchEvent, PlayerId } from '../model/wire';

interface Options {
  readonly puzzle: Puzzle | null;
  readonly events: readonly MatchEvent[];
  readonly me: PlayerId;
  /** The sequence up to which `events` is catch-up, and so is never played. */
  readonly history: number;
}

export function useOpponentTrace({ puzzle, events, me, history }: Options): TraceFrame | null {
  const traces = useMemo(() => new OpponentTraces({ me }), [me]);
  useEffect(
    () => () => {
      traces.close();
    },
    [traces],
  );

  useEffect(() => {
    if (puzzle) traces.offer(puzzle, events, history);
  }, [traces, puzzle, events, history]);

  return useSyncExternalStore(traces.subscribe, traces.getSnapshot, nothing);
}

const nothing = (): TraceFrame | null => null;
