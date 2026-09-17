import type { GameStatus } from '../model/game';
import { standing, type Progress, type Share } from '../model/progress';
import type { MatchStatus } from '../controller/matchSocket';
import styles from './Status.module.css';

interface Props {
  readonly progress: Progress;
  /** The clock, already formatted; at the end it is the finishing time. */
  readonly clock: string;
  readonly outcome: GameStatus;
  readonly hints: number;
  /** Words handed over by Reveal a word. */
  readonly revealed: number;
  /** Whether the openings are out, which halves what a find is worth (PLAY-21). */
  readonly halfPoints: boolean;
  /** The socket's state in a match, or null when playing on your own. */
  readonly matchStatus: MatchStatus | null;
}

/**
 * How the board stands: one bar, and a tile for each player under it (UX-19).
 *
 * It replaces four separate readings — a found tile, a bonus tile, the
 * scoreboard panel and a second progress bar over the word list — that in a
 * match disagreed about what they were counting. The figures are the model's
 * (`model/progress.ts`); what is left here is which words go with them.
 */
export function Status({
  progress,
  clock,
  outcome,
  hints,
  revealed,
  halfPoints,
  matchStatus,
}: Props) {
  const { found, total, shares } = progress;
  const note = matchStatus ? SOCKET_NOTES[matchStatus] : undefined;

  return (
    <section
      className={styles.status}
      id="status-panel"
      data-status={matchStatus ?? 'solo'}
      data-players={shares.length}
      data-outcome={outcome}
    >
      <div className={styles.head}>
        <b id="progress-title">{TITLES[outcome]}</b>
        <span id="progress-label">
          {detail(found, total, hints, revealed, halfPoints && outcome === 'playing')}
        </span>
      </div>

      {/* One track, a segment per player. A player who has found nothing gets
          a segment of no width rather than a sliver that overstates them. */}
      <div
        className={styles.bar}
        id="progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={found}
        aria-label={`${String(found)} of ${String(total)} words found`}
        data-found={found}
        data-total={total}
      >
        {shares.map((share) => (
          <i
            key={share.player ?? 'solo'}
            className={share.mine ? styles.mine : styles.theirs}
            style={{ width: `${String(share.percent)}%` }}
            data-segment={share.mine ? 'mine' : 'theirs'}
            data-words={share.words}
          />
        ))}
      </div>

      <div className={styles.tiles}>
        {shares.map((share) => (
          <Tally
            key={share.player ?? 'solo'}
            share={share}
            total={total}
            solo={shares.length === 1}
          />
        ))}
        <div className={`${styles.tile} ${styles.clockTile}`}>
          <b id="stat-time">{clock}</b>
          <small>Time</small>
        </div>
      </div>

      {note && (
        <p className={styles.note} id="match-note">
          {note}
        </p>
      )}
      {outcome !== 'playing' && (
        <p className={styles.finish} id="finish">
          {finishNote(progress, outcome, clock, hints, revealed)}
        </p>
      )}
    </section>
  );
}

const TITLES: Record<GameStatus, string> = {
  playing: 'Words found',
  cleared: 'Grid cleared',
  gaveUp: 'Grid revealed',
};

/**
 * What the relay has to say for itself. The waiting screen carries all four
 * states in full while a match is short of a player (PLAY-20); by the time this
 * panel is the only thing left to say it, the match has started and the news
 * is that the socket has since dropped.
 */
const SOCKET_NOTES: Partial<Record<MatchStatus, string>> = {
  joining: 'Connecting…',
  full: 'That room already has two players.',
  closed: 'Disconnected.',
};

/**
 * A player's tally: what they have found over the list, and what it scored.
 *
 * Two lines rather than three. The count and the score are the tile, and on
 * your own the second word of the first line is all the label it needs; in a
 * match the tiles have to be told apart, so the swatch and _You_ or _Them_
 * take that place and the bar's own label says "found" for both of them.
 */
function Tally({
  share,
  total,
  solo,
}: {
  readonly share: Share;
  readonly total: number;
  readonly solo: boolean;
}) {
  return (
    <div
      className={styles.tile}
      id={share.mine ? 'tally-you' : 'tally-them'}
      data-you={share.mine ? 'yes' : 'no'}
      data-player={share.player ?? undefined}
      data-words={share.words}
      data-score={share.score}
      data-bonus={share.bonus}
    >
      <b>
        {/* The swatch ties a tile to its segment, and the word beside it says
            which is which, so neither leans on colour alone. */}
        {!solo && <i className={share.mine ? styles.mine : styles.theirs} aria-hidden="true" />}
        {!solo && <span className={styles.who}>{share.mine ? 'You' : 'Them'}</span>}
        <span className={styles.count}>
          {share.words}/{total}
        </span>
        {solo && <span className={styles.who}>found</span>}
      </b>
      <em>
        <span id={share.mine ? 'score' : undefined}>{counted(share.score, 'point')}</span>
        {share.bonus > 0 && (
          <>
            {' · '}
            <span id={share.mine ? 'stat-bonus' : undefined} className={styles.bonus}>
              {share.bonus} bonus
            </span>
          </>
        )}
      </em>
    </div>
  );
}

/** "1 hint", "2 hints" — the count and its noun, which this panel says a lot. */
function counted(howMany: number, noun: string): string {
  return `${String(howMany)} ${noun}${howMany === 1 ? '' : 's'}`;
}

function detail(
  found: number,
  total: number,
  hints: number,
  revealed: number,
  halfPoints: boolean,
): string {
  const parts = [`${String(found)} of ${String(total)}`];
  if (hints > 0) parts.push(counted(hints, 'hint'));
  if (revealed > 0) parts.push(`${String(revealed)} revealed`);
  // The openings are out, so what is left is worth half (PLAY-21).
  if (halfPoints) parts.push('half points');
  return parts.join(' · ');
}

/**
 * What a finished board says, now that the end-of-game card has gone with the
 * rest of the repetition. A match ends on the scores, so it is the standing
 * that is worth a sentence; on your own it is what the board cost you.
 */
function finishNote(
  reading: Progress,
  outcome: GameStatus,
  clock: string,
  hints: number,
  revealed: number,
): string {
  const [mine, theirs] = reading.shares;

  if (outcome === 'gaveUp') {
    return `You had ${String(mine.words)} of ${String(reading.total)} words. The rest are in the list — click any one to see where it hides.`;
  }

  const result = standing(reading);
  if (result) {
    const scores = `${String(Math.max(mine.score, theirs.score))} points to ${String(Math.min(mine.score, theirs.score))}`;
    if (result === 'won') return `You win, ${scores}, in ${clock}.`;
    if (result === 'lost') return `They win, ${scores}, in ${clock}.`;
    return `A draw at ${String(mine.score)} points each, in ${clock}.`;
  }

  const help: string[] = [];
  if (hints > 0) help.push(counted(hints, 'hint'));
  if (revealed > 0) help.push(`${counted(revealed, 'word')} revealed`);

  const helped = help.length > 0 ? `, with ${help.join(' and ')}` : '';
  const aside = mine.bonus > 0 ? `, plus ${counted(mine.bonus, 'bonus word')}` : '';
  return `All ${String(reading.total)} words in ${clock}${helped}${aside}.`;
}
