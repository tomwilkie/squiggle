import { useEffect, useRef } from 'react';
import type { Definition } from '../model/definitions';
import type { DefinitionController } from '../controller/useDefinition';
import styles from './DefinitionDialog.module.css';

interface Props {
  readonly definition: DefinitionController;
}

/**
 * The gloss, or why there is not one: null is a word WordNet does not have,
 * undefined is the lazy import of the glosses still on its way.
 */
function glossOf(found: Definition | null | undefined): string {
  if (found) return found.text;
  if (found === null) return 'No definition to hand for that one.';
  return 'Looking it up…';
}

/**
 * What a word means, in a dialog that keeps off the board (UX-21). The click
 * that opens it also traces the word out across the grid, so there is no
 * backdrop and no focus trap: the definition sits beside the answer rather
 * than over it, and play carries on underneath.
 */
export function DefinitionDialog({ definition }: Props) {
  const entry = definition.entry;
  const dismiss = definition.dismiss;
  const open = entry !== null;
  const card = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    card.current?.focus();

    /* Escape belongs to the dialog while the dialog is open and to the board
       the rest of the time. It is taken in the capture phase and stopped
       there, so the document-level key handler in useEntry never sees it —
       one key, one job. Every other key goes through, which is what keeps
       typing live. */
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      dismiss();
    };
    /* Anywhere else puts it away, the board included: a trace that starts on
       the grid dismisses the dialog and still runs, so no gesture is lost. */
    const onPointerDown = (event: PointerEvent): void => {
      if (event.target instanceof Node && card.current?.contains(event.target)) return;
      dismiss();
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown);
      /* Focus falls to the body when whatever held it is removed, so that is
         what says the dialog still had it: hand it back to the word in the
         list, and leave it where it is if the player has moved it on. */
      if (document.activeElement === document.body) opener.current?.focus();
      opener.current = null;
    };
  }, [open, dismiss]);

  if (!entry) return null;
  const found = entry.definition;
  return (
    <div
      ref={card}
      id="definition"
      className={styles.dialog}
      role="dialog"
      aria-modal={false}
      aria-label={`What ${entry.word} means`}
      tabIndex={-1}
    >
      <div className={styles.body}>
        <h2 className={styles.head}>
          <span className={styles.word}>{entry.word}</span>
          {found && <span className={styles.partOfSpeech}>{found.partOfSpeech}</span>}
        </h2>
        <p className={`${styles.text} ${found ? '' : styles.missing}`}>{glossOf(found)}</p>
      </div>
      <button
        type="button"
        className={styles.dismiss}
        aria-label="Close the definition"
        onClick={dismiss}
      >
        ×
      </button>
    </div>
  );
}
