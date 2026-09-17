import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

/**
 * The chord that opens the developer menu (ARCH-3).
 *
 * `useEntry` drops every keystroke carrying Ctrl, Alt or Meta before it looks
 * at anything else, so this cannot collide with tracing a word, typing one or
 * turning the board. It reads `code` rather than `key` because holding Alt
 * rewrites `key` on several keyboard layouts, and a chord that works on one
 * layout and not another is worse than no chord at all.
 */
const CHORD = 'KeyD';

/**
 * The other way in, for a device with no keyboard to press the chord on: taps
 * on the wordmark, and the window they all have to land in (ARCH-3).
 *
 * Five is well past the two or three a title gets prodded by somebody reading
 * it, and the window runs from the first tap of the five rather than between
 * one tap and the next, so a slow drumming never adds up to the gesture.
 */
const TAPS = 5;
const TAP_WINDOW_MS = 2000;

export interface DevMenu {
  readonly open: boolean;
  close: () => void;
  /**
   * Goes on the wordmark. It never calls `preventDefault`, so the title can
   * still be selected, read out and scrolled from.
   */
  tap: (event: PointerEvent) => void;
}

/**
 * Listens for the chord, counts taps on the wordmark, and says whether the
 * menu is showing. Pass `enabled` false while a dialog is open, so neither way
 * in does anything behind one.
 */
export function useDevMenu(enabled: boolean): DevMenu {
  const [open, setOpen] = useState(false);
  /* The taps of the run so far, and nothing the screen depends on: a count in
     state would rerender the page four times on the way to opening the menu. */
  const taps = useRef<number[]>([]);

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.code !== CHORD || !event.ctrlKey || !event.altKey || event.metaKey) return;
      event.preventDefault();
      setOpen((showing) => !showing);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [enabled]);

  const tap = useCallback(
    (event: PointerEvent): void => {
      /* One finger, and the left button: a pinch on the header and a
         right-click on the title are not four fifths of the way in. */
      if (!enabled || !event.isPrimary || event.button !== 0) return;
      const now = performance.now();
      const run = taps.current.filter((at) => now - at < TAP_WINDOW_MS);
      run.push(now);
      if (run.length < TAPS) {
        taps.current = run;
        return;
      }
      taps.current = [];
      setOpen(true);
    },
    [enabled],
  );

  return {
    open,
    tap,
    close: useCallback(() => {
      setOpen(false);
    }, []),
  };
}
