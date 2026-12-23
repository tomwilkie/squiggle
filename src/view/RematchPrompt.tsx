import type { Offer } from '../model/match';
import styles from './RematchPrompt.module.css';

interface Props {
  /** Whose offer is waiting on an answer, if anyone's (PLAY-32). */
  readonly offer: Offer;
  /** Whether the relay is there to be asked. */
  readonly live: boolean;
  readonly onRematch: () => void;
}

const NOTES: Record<Offer, string> = {
  none: 'Play again?',
  mine: 'Rematch offered. Waiting for them to accept…',
  theirs: 'They want a rematch!',
};

/**
 * Asks for a rematch, and asks for the answer to one (UX-27).
 *
 * It is on the page from the moment a match ends, so the live region is
 * already there when the other player's offer changes what it says.
 */
export function RematchPrompt({ offer, live, onRematch }: Props) {
  return (
    <section className={styles.prompt} id="rematch-prompt" data-offer={offer}>
      <p className={styles.note} role="status">
        {NOTES[offer]}
      </p>
      {offer === 'none' && (
        <button
          type="button"
          className="btn"
          id="rematch-offer"
          disabled={!live}
          onClick={onRematch}
        >
          Rematch
        </button>
      )}
      {offer === 'theirs' && (
        <button
          type="button"
          className={`btn ${styles.accept}`}
          id="rematch-accept"
          disabled={!live}
          onClick={onRematch}
        >
          Accept rematch
        </button>
      )}
    </section>
  );
}
