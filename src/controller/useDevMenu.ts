import { useCallback, useEffect, useState } from 'react';

/**
 * The chord that opens the developer menu, and the only way in (ARCH-3).
 *
 * `useEntry` drops every keystroke carrying Ctrl, Alt or Meta before it looks
 * at anything else, so this cannot collide with tracing a word, typing one or
 * turning the board. It reads `code` rather than `key` because holding Alt
 * rewrites `key` on several keyboard layouts, and a chord that works on one
 * layout and not another is worse than no chord at all.
 */
const CHORD = 'KeyD';

export interface DevMenu {
  readonly open: boolean;
  close: () => void;
}

/**
 * Listens for the chord and says whether the menu is showing. Pass `enabled`
 * false while a dialog is open, so the chord does nothing behind one.
 */
export function useDevMenu(enabled: boolean): DevMenu {
  const [open, setOpen] = useState(false);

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

  return {
    open,
    close: useCallback(() => {
      setOpen(false);
    }, []),
  };
}
