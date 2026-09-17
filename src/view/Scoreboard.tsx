import type { PlayerId } from '../model/wire';
import type { PlayerScore } from '../model/match';
import type { MatchStatus } from '../controller/matchSocket';
import styles from './Scoreboard.module.css';

interface Props {
  readonly scores: readonly PlayerScore[];
  readonly me: PlayerId;
  readonly status: MatchStatus;
}

/** What the head says when the socket is anything other than live. */
const STATUS_NOTES: Partial<Record<MatchStatus, string>> = {
  joining: 'Connecting…',
  full: 'That room already has two players.',
  closed: 'Disconnected.',
};

/**
 * The scoreboard only appears once both players are in the room — before
 * that the waiting screen has the board, and says so (R36). What is left for
 * it to report is a socket that has since dropped.
 */
export function Scoreboard({ scores, me, status }: Props) {
  const note = STATUS_NOTES[status];

  return (
    <div className={styles.board} id="scoreboard" data-status={status}>
      <div className={styles.head}>
        <b>Match</b>
        {note && <span id="match-note">{note}</span>}
      </div>
      <ul className={styles.rows}>
        {scores.map((score) => (
          <li
            key={score.player}
            className={styles.row}
            data-you={score.player === me ? 'yes' : 'no'}
            data-player={score.player}
          >
            <span className={styles.who}>{score.player === me ? 'You' : 'Them'}</span>
            <span className={styles.total} data-total={score.total}>
              {score.total}
            </span>
            <span className={styles.detail}>
              {score.words} word{score.words === 1 ? '' : 's'}
              {score.bonus > 0 && ` · ${String(score.bonus)} bonus`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
