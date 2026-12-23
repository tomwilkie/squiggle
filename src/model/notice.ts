/**
 * When a match taps a player on the shoulder (PLAY-29).
 *
 * A player who started a match and went to another tab while the invite was
 * in the post, or who was paused on and went to read something, has no way to
 * see that the board is coming back: it counts itself in (PLAY-22) on a screen
 * they are not looking at. A system notification is what reaches them there.
 *
 * Which moments earn one is a rule of the match, so it lives here and is
 * decided from two readings of the match rather than from anything the
 * browser says. Whether the browser can show one, and has been allowed to, is
 * the controller's business.
 */

/** What the match looked like at one moment, as far as a notice cares. */
export interface MatchMoment {
  /**
   * The relay has told this screen who is in the room. Until it has, the
   * match is not waiting on anybody — it is only connecting — so a room that
   * turns out to be full already is a reload, not an arrival.
   */
  readonly heard: boolean;
  /** Both players are in, so the board is theirs (PLAY-20). */
  readonly open: boolean;
  /** A pause is on (PLAY-19). */
  readonly paused: boolean;
  /** The other player has asked for a rematch and is waiting on an answer (PLAY-32). */
  readonly offered: boolean;
  /** Both have agreed to a rematch, so this board is about to be left (PLAY-27). */
  readonly agreed: boolean;
}

/**
 * The two moments a match counts itself in on (PLAY-22), and the one where the
 * other player is waiting on this one (PLAY-33).
 */
export type MatchNotice = 'start' | 'resume' | 'rematch';

/**
 * Whether going from `before` to `after` is worth a notification, and which.
 *
 * Two are the moments a countdown starts, because the countdown is five
 * seconds of warning that is no use to somebody on another tab. The third is a
 * rematch offer, which goes nowhere until it is answered. A screen being
 * looked at is told already, by the page itself, so a visible page is
 * never notified. `before` is null for the first reading of a match, which has
 * nothing to compare with and so nothing to announce.
 */
export function matchNotice(
  before: MatchMoment | null,
  after: MatchMoment,
  hidden: boolean,
): MatchNotice | null {
  if (!hidden || before === null) return null;
  // An offer already standing when the page loads is on the page, not news.
  if (before.heard && !before.offered && after.offered) return 'rematch';
  // Nothing counts in while a pause is on, so there is nothing to come back to.
  if (!after.open || after.paused) return null;
  if (before.heard && !before.open) return 'start';
  // The other player may be first onto a rematch's board, and it is starting
  // all the same (PLAY-34).
  if (before.agreed && !after.agreed) return 'start';
  if (before.open && before.paused) return 'resume';
  return null;
}

/**
 * The reading to compare the next one with.
 *
 * A rematch is a new room, and the screen hears nothing from it at first. That
 * silence says nothing about the match, so the reading that agreed the rematch
 * is kept through it, and the new board is known for the one that was agreed
 * whichever player reaches it first (PLAY-34).
 */
export function lastMoment(before: MatchMoment | null, now: MatchMoment): MatchMoment {
  return before?.agreed && !now.heard ? before : now;
}
