import { useEffect, useRef } from 'react';
import { lastMoment, matchNotice, type MatchMoment, type MatchNotice } from '../model/notice';
import { askForNotices, canAskForNotices, showNotice, type NoticeCopy } from './notices';
import type { MatchController } from './useMatch';

/**
 * Taps a player who is on another tab on the shoulder when the match starts
 * or a pause lifts (PLAY-29), or the other player offers a rematch (PLAY-33).
 *
 * Which moments count is `matchNotice`'s to say, in the model and under test.
 * This keeps the reading it last saw so it has something to compare against
 * — a side effect remembering what it has done, the way the claim effect in
 * `useGame` remembers the last event it applied, not state copied out of the
 * match — and reads the page's visibility at the moment the change arrives.
 *
 * It also asks for permission, once and inside a gesture: the first key or
 * tap on the page while a match is on. The player who starts a match is asked
 * sooner, from the **Start a match** press itself, because the wait that
 * follows is the likeliest time to wander off; this is how the player who
 * joins from a link gets asked at all, since arriving is not a gesture.
 */
export function useMatchNotices(
  match: MatchController,
  copy: Readonly<Record<MatchNotice, NoticeCopy>>,
): void {
  const heard = match.active && match.players.length > 0;
  const open = match.active && !match.waiting;
  const paused = match.active && match.pause !== null;
  const offered = match.offer === 'theirs';
  const agreed = match.active && match.rematch !== null;

  const last = useRef<MatchMoment | null>(null);
  useEffect(() => {
    if (!match.active) {
      last.current = null;
      return;
    }
    const now: MatchMoment = { heard, open, paused, offered, agreed };
    const notice = matchNotice(last.current, now, document.visibilityState === 'hidden');
    last.current = lastMoment(last.current, now);
    if (notice) showNotice(copy[notice]);
  }, [match.active, heard, open, paused, offered, agreed, copy]);

  useEffect(() => {
    if (!match.active || !canAskForNotices()) return;
    /* `pointerup` rather than `pointerdown`: a touch only counts as a gesture
       once the finger lifts. */
    const ask = (): void => {
      askForNotices();
      window.removeEventListener('pointerup', ask);
      window.removeEventListener('keydown', ask);
    };
    window.addEventListener('pointerup', ask);
    window.addEventListener('keydown', ask);
    return () => {
      window.removeEventListener('pointerup', ask);
      window.removeEventListener('keydown', ask);
    };
  }, [match.active]);
}
