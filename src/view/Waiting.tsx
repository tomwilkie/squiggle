import type { MatchStatus } from '../controller/matchSocket';
import styles from './Waiting.module.css';

interface Props {
  readonly status: MatchStatus;
  /** The invite link, which is the whole point of this screen. */
  readonly url: string;
  /** Whether this browser has a share sheet, so the button can say so (UX-17). */
  readonly sharing: boolean;
  readonly onSend: () => void;
  readonly onLeave: () => void;
}

/**
 * What the player who started a match sees until the other one arrives (PLAY-20).
 *
 * The board is not rendered behind this — there is nothing to cover, and
 * nothing to read out of the DOM. What there is instead is the link, because
 * waiting for somebody is exactly the moment you need to send it to them.
 */
const COPY: Record<MatchStatus, { readonly heading: string; readonly note: string }> = {
  joining: {
    heading: 'Connecting…',
    note: 'Reaching the relay. The board opens once the other player is here.',
  },
  live: {
    heading: 'Waiting for your opponent',
    note: 'Send them this link. The grid stays hidden — and the clock stopped — until they join, so neither of you gets a head start.',
  },
  full: {
    heading: 'That room already has two players',
    note: 'There is no seat free in this match. Play the board on your own instead.',
  },
  closed: {
    heading: 'Disconnected',
    note: 'The relay is not answering. Trying again — or play the board on your own.',
  },
};

export function Waiting({ status, url, sharing, onSend, onLeave }: Props) {
  const { heading, note } = COPY[status];

  return (
    <section className={styles.panel} id="match-waiting" data-status={status}>
      <h2 className={styles.heading}>
        <span className={styles.spinner} aria-hidden="true" />
        {heading}
      </h2>
      <p className={styles.note}>{note}</p>
      <div className={styles.row}>
        <input
          id="invite-url"
          className={styles.field}
          readOnly
          value={url}
          aria-label="Invite link"
          onFocus={(event) => {
            event.currentTarget.select();
          }}
        />
        <button type="button" className="btn" id="invite-copy" onClick={onSend}>
          {sharing ? 'Share' : 'Copy'}
        </button>
      </div>
      <button type="button" className={`btn ${styles.leave}`} id="waiting-leave" onClick={onLeave}>
        Play this board on your own
      </button>
    </section>
  );
}
