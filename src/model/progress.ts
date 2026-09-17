/**
 * One reading of how far the board has got (UX-19).
 *
 * The screen used to say it four times over — a found tile, a bonus tile, a
 * scoreboard and a bar under the word list — and in a match none of them was
 * counting quite the same thing. There is one bar now, cut into a segment per
 * player, so the figures it is drawn from have to be one calculation rather
 * than four. It lives here because a view that works out its own percentages
 * is a view with rules in it.
 *
 * Bonus words are counted and deliberately kept off the bar: the bar is the
 * race for the list, and a board with every listed word taken must read full.
 */
import { foundCount, type GameState } from './game';
import { scoreboard, type MatchState } from './match';
import { scoreGame } from './scoring';
import type { PlayerId } from './wire';

/** One player's part of the bar, and the tile that names it. */
export interface Share {
  /** Null in a solo game, where there is nobody to tell apart. */
  readonly player: PlayerId | null;
  readonly mine: boolean;
  /** Listed words, which is what the bar draws. */
  readonly words: number;
  /** Bonus words, which it does not. */
  readonly bonus: number;
  readonly score: number;
  /** The segment's width, as a percentage of the whole bar. */
  readonly percent: number;
}

export interface Progress {
  /** Listed words taken by anybody: the filled part of the bar. */
  readonly found: number;
  readonly total: number;
  /** Yours first, so the eye finds it in the same place on both screens. */
  readonly shares: readonly Share[];
}

/** The match a board is being played in, as this calculation needs it. */
export interface MatchProgress {
  readonly state: MatchState;
  readonly players: readonly PlayerId[];
  readonly me: PlayerId;
}

export function progress(state: GameState, match: MatchProgress | null): Progress {
  const total = state.puzzle.required.length;
  if (!match) {
    const words = foundCount(state);
    const share: Share = {
      player: null,
      mine: true,
      words,
      bonus: state.bonusFound.size,
      score: scoreGame(state).total,
      percent: percentOf(words, total),
    };
    return { found: words, total, shares: [share] };
  }

  /* The roster comes off the relay, and a socket that has not been welcomed
     yet has nobody on it. You are always on your own screen, so your tile is
     there to read from the first frame. */
  const roster = match.players.includes(match.me) ? match.players : [match.me, ...match.players];
  const shares = scoreboard(state.puzzle, match.state, roster)
    .map((score) => ({
      player: score.player,
      mine: score.player === match.me,
      words: score.words,
      bonus: score.bonus,
      score: score.total,
      percent: percentOf(score.words, total),
    }))
    .sort((a, b) => Number(b.mine) - Number(a.mine));

  return { found: shares.reduce((sum, share) => sum + share.words, 0), total, shares };
}

/** How a match stands at the moment it is asked, or null on your own. */
export function standing(reading: Progress): 'won' | 'lost' | 'drawn' | null {
  // One share is a solo board, or a match whose second player has not
  // arrived: either way there is nobody to be ahead of.
  if (reading.shares.length < 2) return null;
  const [mine, theirs] = reading.shares;
  if (mine.score === theirs.score) return 'drawn';
  return mine.score > theirs.score ? 'won' : 'lost';
}

/* Rounded to three places: a list of 37 words otherwise writes a recurring
   decimal into the style attribute, and no screen can show the difference. */
function percentOf(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((100000 * part) / whole) / 1000;
}
