import type { PlayerId } from '../model/wire';
import type { PlayerScore } from '../model/match';
import type { MatchStatus } from '../controller/matchSocket';
import styles from './Scoreboard.module.css';

interface Props {
  readonly scores: readonly PlayerScore[];
  readonly me: PlayerId;
  readonly players: readonly PlayerId[];
  readonly status: MatchStatus;
}

const WAITING: Partial<Record<MatchStatus, string>> = {
  joining: 'Connecting…',
  full: 'That room already has two players.',
  closed: 'Disconnected.',
};

export function Scoreboard({ scores, me, players, status }: Props) {
  const note = WAITING[status];
  const alone = status === 'live' && players.length < 2;

  return (
    <div className={styles.board} id="scoreboard" data-status={status}>
      <div className={styles.head}>
        <b>Match</b>
        {note && <span id="match-note">{note}</span>}
        {alone && <span id="match-note">Waiting for the other player…</span>}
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
              {score.crown > 0 && ` · ${score.longest ?? ''} counts twice`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
