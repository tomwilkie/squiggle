import styles from './Countdown.module.css';

interface Props {
  /** Seconds still to run, 5 down to 1. Zero means the board is back. */
  readonly seconds: number;
}

/**
 * What stands where the board goes while a match counts itself in (PLAY-22).
 *
 * Like the waiting screen and the pause panel, this is rendered *instead of*
 * the board rather than over it: there are no letters in the page to read out
 * of devtools, and no word list to plan from, for the five seconds it lasts.
 *
 * The numeral is keyed on the count, so each second is a new element and the
 * animation runs again from the top. It is legible without it: the animation
 * lands on the size and colour the numeral has at rest, which is what
 * `prefers-reduced-motion` leaves on the screen.
 */
export function Countdown({ seconds }: Props) {
  return (
    <section
      className={styles.panel}
      id="countdown"
      data-count={String(seconds)}
      aria-label={`The board opens in ${String(seconds)} second${seconds === 1 ? '' : 's'}`}
    >
      <b className={styles.heading}>Get ready</b>
      <strong key={seconds} className={styles.numeral}>
        {seconds}
      </strong>
      <p className={styles.note}>You are both counting down. The board opens at zero.</p>
    </section>
  );
}
