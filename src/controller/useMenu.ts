import { useCallback, useEffect, useState, type RefObject } from 'react';

export interface MenuController {
  readonly open: boolean;
  readonly toggle: () => void;
  readonly close: () => void;
  /** Wraps what a menu item does, so choosing anything also closes the menu. */
  readonly choose: (action: () => void) => () => void;
}

/**
 * A dropdown that closes when you press Escape or point somewhere else.
 *
 * Both menus on the page behave this way, and the behaviour is fiddlier than
 * it looks — the Escape handler is capturing, and stops the event, or the
 * board underneath clears a half-typed word along with the menu — so it is
 * one hook rather than a copy each.
 *
 * The refs are the caller's rather than the hook's: `wrap` holds the trigger
 * and the menu together, which is what makes a pointerdown "outside", and
 * `trigger` is what focus goes back to when Escape shuts the menu.
 */
export function useMenu(
  wrap: RefObject<HTMLElement | null>,
  trigger: RefObject<HTMLElement | null>,
): MenuController {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const shut = (): void => {
      setOpen(false);
    };
    const onPointerDown = (event: PointerEvent): void => {
      if (!wrap.current?.contains(event.target as Node)) shut();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      // The board is listening too, and Escape there clears a half-typed
      // word. Closing the menu is the only thing that should happen.
      event.stopPropagation();
      shut();
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, wrap, trigger]);

  return {
    open,
    toggle: useCallback(() => {
      setOpen((was) => !was);
    }, []),
    close: useCallback(() => {
      setOpen(false);
    }, []),
    choose: useCallback(
      (action: () => void) => () => {
        setOpen(false);
        action();
      },
      [],
    ),
  };
}
