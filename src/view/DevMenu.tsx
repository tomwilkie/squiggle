import styles from './DevMenu.module.css';

interface Props {
  /** False when there is nothing behind the board, or a match is on (ARCH-3). */
  readonly canUndo: boolean;
  readonly inMatch: boolean;
  readonly onUndo: () => void;
  readonly onClose: () => void;
}

/**
 * The developer menu: one step back through the game, for catching a bug on
 * the way past (ARCH-3). It is rendered only while it is open, so a page with
 * the menu shut has nothing of it in it at all.
 */
export function DevMenu({ canUndo, inMatch, onUndo, onClose }: Props) {
  return (
    <div className={styles.panel} id="dev-menu" role="group" aria-label="Developer">
      <div className={styles.head}>
        <b>Developer</b>
        <button type="button" className={styles.close} id="dev-close" onClick={onClose}>
          Close
        </button>
      </div>

      <button
        type="button"
        className="btn"
        id="dev-undo"
        disabled={!canUndo}
        onClick={onUndo}
        title="Put the board back the way it was before the last word, hint, reveal or turn"
      >
        Step back
      </button>

      <p className={styles.note} id="dev-note">
        {inMatch
          ? 'Off in a match: the other player has already been told.'
          : canUndo
            ? 'Undoes the last word, hint, reveal, turn or give-up.'
            : 'Nothing to step back to yet.'}
      </p>
      <p className={styles.note}>Ctrl+Alt+D closes this.</p>
    </div>
  );
}
