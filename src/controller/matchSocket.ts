/**
 * The connection to a match relay (PLAY-16).
 *
 * A plain class rather than a hook, so the awkward parts — reconnecting,
 * asking only for what was missed, never losing an event — are testable
 * without a browser. `useMatch` subscribes to it through
 * `useSyncExternalStore`, like every other external source here.
 *
 * It collects events and nothing else. What they *mean* needs the puzzle, and
 * that fold lives in the model.
 */
import type { CountIn } from '../model/game';
import {
  MAX_PLAYER_ID,
  isGridCode,
  isOrientation,
  isPlayerId,
  isMatchClock,
  type Claim,
  type Concession,
  type MatchEvent,
  type Orientation,
  type Pause,
  type PlayerId,
  type TurnDirection,
} from '../model/wire';

export type MatchStatus =
  /** Trying, or trying again. */
  | 'joining'
  | 'live'
  /** Two players are already in there. */
  | 'full'
  | 'closed';

/**
 * A pause, in this device's terms (PLAY-19).
 *
 * The relay talks in durations because the three clocks involved do not
 * agree; the moment one of them arrives it is turned into a local timestamp,
 * and everything downstream — the game clock, when the pause lapses — is
 * ordinary local arithmetic from there.
 */
export interface PauseSnapshot {
  readonly by: PlayerId;
  /** When the pause began, by this device's clock. */
  readonly since: number;
  /** How long it has to run before the other player may lift it too. */
  readonly graceMs: number;
}

/**
 * A concession, in this device's terms (PLAY-26).
 *
 * The same translation a pause gets, and for the same reason: the relay says
 * how long ago the match was given up on, and this side turns that into a
 * local moment so the game clock stops where play actually stopped.
 */
export interface ConcessionSnapshot {
  readonly by: PlayerId;
  /** When the match was conceded, by this device's clock. */
  readonly since: number;
}

export interface MatchSnapshot {
  readonly status: MatchStatus;
  readonly players: readonly PlayerId[];
  /** Every event seen, in order. Folding it is the model's business. */
  readonly events: readonly MatchEvent[];
  /**
   * The highest sequence that arrived as *history* rather than as live play:
   * the catch-up backlog a `welcome` carries. The rules do not care — a find
   * is a find whenever it is heard — but the screen does, because replaying
   * a round's worth of the other player's words as animations is a storm
   * (UX-15). Nothing else can tell the two apart from the log alone.
   */
  readonly history: number;

  /** Null when play is running, which is the ordinary case. */
  readonly pause: PauseSnapshot | null;

  /** Null until somebody gives up, which ends the match (PLAY-26). */
  readonly conceded: ConcessionSnapshot | null;

  /**
   * The board the room has agreed to play next, or null while it is playing
   * this one (PLAY-27). Both players are told the same code by the relay, and
   * each moves itself onto it.
   */
  readonly rematch: string | null;

  /**
   * Who has asked for a rematch the other player has yet to accept, or null
   * (PLAY-32). A relay built before offers never says, and moves both players
   * on the first press instead (ARCH-5).
   */
  readonly offered: PlayerId | null;

  /**
   * Which way up the relay says the board is, for both players (PLAY-28). Null
   * until a `welcome` says so, and for good from a relay built before the
   * board was shared, which is how the screen knows to turn on its own
   * (ARCH-5).
   */
  readonly turns: Orientation | null;

  /**
   * The count this match's clock starts behind, in local terms, as the latest
   * welcome dated it (PLAY-30): so a player who reloads or rejoins joins it
   * where it has got to. Null before the room fills, and from a relay too old
   * to say, when the count begins as the news is heard.
   */
  readonly countIn: CountIn | null;
}

const EMPTY: MatchSnapshot = {
  status: 'joining',
  players: [],
  events: [],
  history: 0,
  pause: null,
  conceded: null,
  rematch: null,
  offered: null,
  turns: null,
  countIn: null,
};

/** Backing off rather than hammering a relay that is down. */
const RETRY_MS = [500, 1000, 2000, 5000, 10_000] as const;

export interface SocketOptions {
  readonly url: string;
  readonly player: PlayerId;
  /** Swappable so the tests do not need a browser. */
  readonly open?: (url: string) => WebSocket;
}

export class MatchSocket {
  private snapshot: MatchSnapshot = EMPTY;
  private listeners = new Set<() => void>();
  private socket: WebSocket | null = null;
  private retries = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private readonly open: (url: string) => WebSocket;

  constructor(private readonly options: SocketOptions) {
    this.open = options.open ?? ((url) => new WebSocket(url));
    this.connect();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): MatchSnapshot => this.snapshot;

  /** Sent and not applied: nothing commits until the relay says whose it is. */
  claim(claim: Claim): void {
    this.socket?.send(JSON.stringify({ type: 'claim', claim }));
  }

  /**
   * Asked for, never assumed (PLAY-19). A pause hides the board for both players,
   * so it starts when the relay says it has started and not a moment before —
   * the same rule as a claim, for the same reason.
   */
  pause(): void {
    this.socket?.send(JSON.stringify({ type: 'pause' }));
  }

  resume(): void {
    this.socket?.send(JSON.stringify({ type: 'resume' }));
  }

  /**
   * Giving up, which in a match concedes it to the other player (PLAY-26).
   *
   * Unlike a claim and a pause this is not waited on: the player's own board
   * ends as it always has, and this is what carries the news to the other
   * screen. A forfeit is the one thing the relay cannot refuse, and a build
   * talking to a relay that has never heard of a concession — every preview of
   * this site talks to the deployed one — must still be able to stop playing
   * (ARCH-5).
   */
  concede(): void {
    this.socket?.send(JSON.stringify({ type: 'concede' }));
  }

  /**
   * Offers a rematch, or accepts the other player's (PLAY-32).
   *
   * Asked for, never assumed, for the reason a pause is not (PLAY-27). A
   * rematch takes both players off the board they are on, so the relay is
   * what settles which board they land on: this screen moves when the answer
   * comes back, the same as the other one.
   */
  rematch(code: string): void {
    this.socket?.send(JSON.stringify({ type: 'rematch', code }));
  }

  /**
   * A quarter turn, asked for and not assumed (PLAY-28): the board turns on
   * both screens when the relay says which way up it now is, this one
   * included, so the two of them never disagree about it.
   */
  turn(direction: TurnDirection): void {
    this.socket?.send(JSON.stringify({ type: 'turn', direction }));
  }

  close(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.socket?.close(1000, 'left the match');
    this.socket = null;
  }

  private seq(): number {
    return this.snapshot.events.at(-1)?.seq ?? 0;
  }

  private connect(): void {
    if (this.stopped) return;
    const { url, player } = this.options;
    // Asking from the last sequence seen is what makes a locked phone cost
    // nothing: it comes back and is handed only what it missed.
    const query = `player=${encodeURIComponent(player.slice(0, MAX_PLAYER_ID))}&since=${String(this.seq())}`;
    const socket = this.open(`${url}?${query}`);
    this.socket = socket;

    socket.addEventListener('message', (message: MessageEvent) => {
      this.receive(String(message.data));
    });
    socket.addEventListener('close', (event: CloseEvent) => {
      if (socket !== this.socket) return;
      // A relay that turned us away will turn us away again.
      if (event.code === 1008 || this.snapshot.status === 'full') {
        this.update({ status: 'full' });
        return;
      }
      this.update({ status: this.stopped ? 'closed' : 'joining' });
      this.retry();
    });
    socket.addEventListener('error', () => {
      if (socket === this.socket) socket.close();
    });
  }

  private retry(): void {
    if (this.stopped || this.timer) return;
    const wait = RETRY_MS[Math.min(this.retries, RETRY_MS.length - 1)];
    this.retries += 1;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.connect();
    }, wait);
  }

  private receive(raw: string): void {
    let message: unknown;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (typeof message !== 'object' || message === null) return;
    const body = message as Record<string, unknown>;

    if (body.type === 'welcome' || body.type === 'events') {
      // Which of the two it is decides how the arriving events are read, and
      // nothing else: an event is an event whenever it is heard.
      const welcome = body.type === 'welcome';
      const arriving = Array.isArray(body.events) ? (body.events as MatchEvent[]) : [];
      const players = Array.isArray(body.players)
        ? (body.players as PlayerId[])
        : this.snapshot.players;

      this.retries = 0;
      // A welcome is catch-up, however late it arrives: everything in it was
      // played while this screen was not watching.
      const history = welcome
        ? Math.max(this.snapshot.history, ...arriving.map((event) => event.seq))
        : this.snapshot.history;
      // A welcome carries the pause, so a player who dropped mid-pause comes
      // back paused — and one who dropped and missed the resume comes back
      // playing (PLAY-19).
      const pause = welcome ? local(body.pause) : this.snapshot.pause;
      // A welcome carries the concession too, so a player who dropped before
      // one comes back to a match that is over (PLAY-26).
      const conceded = welcome ? given(body.conceded) : this.snapshot.conceded;
      // A welcome carries the rematch too, so a player who dropped over one
      // is sent after the other player rather than left on a board nobody
      // else is on (PLAY-27).
      const rematch = welcome ? code(body.rematch) : this.snapshot.rematch;
      // And an offer made while they were away, so they are still asked (PLAY-32).
      const offered = welcome ? playerIn(body.offered) : this.snapshot.offered;
      // And the way up the board is, so a player who dropped comes back
      // looking at it the way the other one is (PLAY-28). A welcome without
      // one is from a relay that does not share it.
      const turns = welcome ? orientation(body.turns) : this.snapshot.turns;
      // And how far the match has got, so a player who dropped joins the
      // count where it has got to rather than starting one (PLAY-30).
      const countIn = welcome ? dated(body.clock) : this.snapshot.countIn;
      this.update({
        status: 'live',
        players,
        events: merge(this.snapshot.events, arriving),
        history,
        pause,
        conceded,
        rematch,
        offered,
        turns,
        countIn,
      });
      return;
    }
    if (body.type === 'players' && Array.isArray(body.players)) {
      this.update({ players: body.players as PlayerId[] });
      return;
    }
    if (body.type === 'pause') {
      this.update({ pause: local(body.pause) });
      return;
    }
    if (body.type === 'conceded') {
      this.update({ conceded: given(body.conceded) });
      return;
    }
    if (body.type === 'offered') {
      this.update({ offered: playerIn(body.by) });
      return;
    }
    if (body.type === 'rematch') {
      this.update({ rematch: code(body.code) });
      return;
    }
    if (body.type === 'turn' && isOrientation(body.turns)) {
      this.update({ turns: body.turns });
    }
  }

  private update(change: Partial<MatchSnapshot>): void {
    const next = { ...this.snapshot, ...change };
    if (
      next.status === this.snapshot.status &&
      next.players === this.snapshot.players &&
      next.events === this.snapshot.events &&
      next.history === this.snapshot.history &&
      next.rematch === this.snapshot.rematch &&
      next.offered === this.snapshot.offered &&
      next.turns === this.snapshot.turns &&
      samePause(next.pause, this.snapshot.pause) &&
      sameCountIn(next.countIn, this.snapshot.countIn) &&
      sameConcession(next.conceded, this.snapshot.conceded)
    ) {
      return;
    }
    this.snapshot = next;
    for (const listener of this.listeners) listener();
  }
}

/** A grid code as the relay sent it, or null for anything that is not one. */
function code(value: unknown): string | null {
  return isGridCode(value) ? value : null;
}

/** A player id as the relay sent it, or null for anything that is not one. */
function playerIn(value: unknown): PlayerId | null {
  return isPlayerId(value) ? value : null;
}

/** An orientation as the relay sent it, or null where it sent none (PLAY-28). */
function orientation(value: unknown): Orientation | null {
  return isOrientation(value) ? value : null;
}

/** A relay pause in local terms, or null for one that is not on. */
function local(pause: unknown): PauseSnapshot | null {
  if (typeof pause !== 'object' || pause === null) return null;
  const { by, forMs, graceMs } = pause as Partial<Pause>;
  if (typeof by !== 'string' || typeof forMs !== 'number' || typeof graceMs !== 'number') {
    return null;
  }
  return { by, since: Date.now() - Math.max(0, forMs), graceMs };
}

/** A relay concession in local terms, or null for a match still being played. */
function given(conceded: unknown): ConcessionSnapshot | null {
  if (typeof conceded !== 'object' || conceded === null) return null;
  const { by, forMs } = conceded as Partial<Concession>;
  if (typeof by !== 'string' || typeof forMs !== 'number') return null;
  return { by, since: Date.now() - Math.max(0, forMs) };
}

/**
 * A relay match clock in local terms (PLAY-30): the count to join is the one
 * the latest resume began, or the match's own if nothing has been paused.
 */
function dated(clock: unknown): CountIn | null {
  if (!isMatchClock(clock)) return null;
  const ago = clock.resumedAgoMs ?? clock.startedAgoMs;
  return { since: Date.now() - ago, playedMs: clock.playedMs };
}

/**
 * The same count, told twice: every reconnect is welcomed with it, and a
 * round trip's difference in dating it is not a change worth a render.
 */
function sameCountIn(a: CountIn | null, b: CountIn | null): boolean {
  if (a === null || b === null) return a === b;
  return a.playedMs === b.playedMs && Math.abs(a.since - b.since) < 1000;
}

/**
 * The same concession, told twice. The relay repeats it on purpose — anything
 * sent into a match that is over comes back as the concession — and re-dating
 * it would move the moment the game clock stopped at.
 */
function sameConcession(a: ConcessionSnapshot | null, b: ConcessionSnapshot | null): boolean {
  if (a === null || b === null) return a === b;
  return a.by === b.by && Math.abs(a.since - b.since) < 1000;
}

/**
 * The same pause, told twice. The relay repeats itself on purpose — a refused
 * resume and a claim sent into a pause both come back as the pause itself —
 * and re-dating a pause that has not changed would restart the game clock's
 * idea of when it began.
 */
function samePause(a: PauseSnapshot | null, b: PauseSnapshot | null): boolean {
  if (a === null || b === null) return a === b;
  return a.by === b.by && a.graceMs === b.graceMs && Math.abs(a.since - b.since) < 1000;
}

/**
 * Events in, by sequence, without duplicates. The relay repeats itself on
 * purpose — a losing claimer is handed the event that beat them, which they
 * may already have — so taking the same event twice has to be free.
 */
export function merge(
  have: readonly MatchEvent[],
  arriving: readonly MatchEvent[],
): readonly MatchEvent[] {
  const known = new Set(have.map((event) => event.seq));
  const fresh = arriving.filter((event) => !known.has(event.seq));
  if (!fresh.length) return have;
  return [...have, ...fresh].sort((a, b) => a.seq - b.seq);
}
