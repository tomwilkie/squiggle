import type { GameStatus } from '../model/game';
import { standing, type Progress, type Share, type Standing } from '../model/progress';
import type { MatchStatus } from '../controller/matchSocket';
import { CONCEDED_NOTES } from './messages';
import styles from './Status.module.css';

interface Props {
  readonly progress: Progress;
  /** The clock, already formatted; at the end it is the finishing time. */
  readonly clock: string;
  readonly outcome: GameStatus;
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
export function Status({ progress, clock, outcome, revealed, halfPoints, matchStatus }: Props) {
  const { found, total, shares } = progress;
  const note = matchStatus ? SOCKET_NOTES[matchStatus] : undefined;
  /* A finished match ends on a verdict rather than a note (UX-22), whether the
     board was cleared or one of them gave up — giving up concedes the match,
     so there is a winner to declare either way (PLAY-26). The model decides
     which; a solo board has nobody to declare and gets the line instead. */
  const result = standing(progress, outcome);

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
          {detail(found, total, revealed, halfPoints && outcome === 'playing')}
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
      {outcome !== 'playing' &&
        (result ? (
          <Winner standing={result} reading={progress} clock={clock} />
        ) : (
          <p className={styles.finish} id="finish">
            {finishNote(progress, outcome, clock, revealed)}
          </p>
        ))}
    </section>
  );
}

const TITLES: Record<GameStatus, string> = {
  playing: 'Words found',
  cleared: 'Grid cleared',
  gaveUp: 'Grid revealed',
  /* The other player gave up, so this board is over and its list is open too
     (PLAY-26): the same heading, and the banner under it says who won. */
  conceded: 'Grid revealed',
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

/**
 * Who won a match, in the place the figures already are (UX-22).
 *
 * The line that said it was set in the same 13px as the socket note above it,
 * and two players who had just raced each other had to read it to find out how
 * it went. It is the one thing either of them wants at that moment, so it takes
 * the width of the panel and the largest type in it, and the winner is the
 * first thing in it. `data-result` is what the colour is drawn from, and what an e2e
 * test holds, since the class names are hashed.
 *
 * The words carry the result on their own: the colour agrees with them and
 * repeats them, which is the same rule the segments and the tiles follow
 * (UX-19).
 */
function Winner({
  standing: { how, result },
  reading,
  clock,
}: {
  readonly standing: Standing;
  readonly reading: Progress;
  readonly clock: string;
}) {
  const [mine, theirs] = reading.shares;
  const high = Math.max(mine.score, theirs.score);
  const low = Math.min(mine.score, theirs.score);

  return (
    <p className={styles.winner} id="finish" data-result={result} data-how={how}>
      <b>{HEADLINES[result]}</b>
      <small>
        {/* A conceded match says how it ended rather than by how much: the
            win does not turn on the scores, and the tiles carry both of them
            already (PLAY-26). */}
        {how === 'conceded'
          ? `${CONCEDED_NOTES[result]}, in ${clock}.`
          : result === 'drawn'
            ? `${String(mine.score)} points each, in ${clock}.`
            : `${String(high)} points to ${String(low)}, in ${clock}.`}
      </small>
    </p>
  );
}

/** The winner first, in the words the tiles use for the two players (UX-19). */
const HEADLINES: Record<'won' | 'lost' | 'drawn', string> = {
  won: 'You win',
  lost: 'They win',
  drawn: 'A draw',
};

/** "1 word", "2 words" — the count and its noun, which this panel says a lot. */
function counted(howMany: number, noun: string): string {
  return `${String(howMany)} ${noun}${howMany === 1 ? '' : 's'}`;
}

function detail(found: number, total: number, revealed: number, halfPoints: boolean): string {
  const parts = [`${String(found)} of ${String(total)}`];
  if (revealed > 0) parts.push(`${String(revealed)} revealed`);
  // The openings are out, so what is left is worth half (PLAY-21).
  if (halfPoints) parts.push('half points');
  return parts.join(' · ');
}

/**
 * What a finished board says, now that the end-of-game card has gone with the
 * rest of the repetition: what the board cost you. A cleared match answers a
 * different question — who won — and `Winner` takes that one (UX-22).
 */
function finishNote(
  reading: Progress,
  outcome: GameStatus,
  clock: string,
  revealed: number,
): string {
  const [mine] = reading.shares;

  if (outcome !== 'cleared') {
    return `You had ${String(mine.words)} of ${String(reading.total)} words. The rest are in the list — click any one to see where it hides.`;
  }

  const helped = revealed > 0 ? `, with ${counted(revealed, 'word')} revealed` : '';
  const aside = mine.bonus > 0 ? `, plus ${counted(mine.bonus, 'bonus word')}` : '';
  return `All ${String(reading.total)} words in ${clock}${helped}${aside}.`;
}
