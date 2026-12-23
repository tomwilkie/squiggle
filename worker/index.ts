/**
 * The relay behind a live two-player match (PLAY-16).
 *
 * One Durable Object per room. It exists for one property: a Durable Object
 * is single-threaded, so it is the one place that can decide which of two
 * players submitted a word first when both did inside a round trip. That
 * decision is the whole of first-finder scoring, and nothing else in the
 * system can make it.
 *
 * It knows no words. What arrives is an index into a puzzle both players
 * rebuilt from the grid code, so the relay never needs the dictionary, never
 * learns what anyone found, and stays a few kilobytes next to a megabyte of
 * word list it does not have to carry.
 */
import {
  COUNTDOWN_MS,
  MAX_EVENTS,
  MAX_MESSAGE_BYTES,
  MAX_PLAYERS,
  PAUSE_GRACE_MS,
  ROOM_FULL,
  isClientMessage,
  isPlayerId,
  turnOrientation,
  type Concession,
  type MatchClock,
  type MatchEvent,
  type Orientation,
  type Pause,
  type PlayerId,
  type ServerMessage,
  type TurnDirection,
} from '../src/model/wire';

export interface Env {
  readonly ROOMS: DurableObjectNamespace;
  /** Only the tests set this: two minutes is too long to wait for (PLAY-19). */
  readonly PAUSE_GRACE_MS?: string;
}

/** Events are stored one key each, so the log has no size ceiling to watch. */
const EVENT_PREFIX = 'e:';
const PLAYERS_KEY = 'players';
const PAUSE_KEY = 'pause';
const CONCEDED_KEY = 'conceded';
const REMATCH_KEY = 'rematch';
const OFFER_KEY = 'offer';
const TURNS_KEY = 'turns';
const CLOCK_KEY = 'clock';

/**
 * A pause as the room holds it: who, and when it started by the relay's own
 * clock. It is *not* in the event log (PLAY-19). The log is an append-only record
 * of who found what, replayed to work out the score; a pause is current state
 * that comes and goes, and putting it in the log would mean a rejoining
 * player replayed every pause of the match to find out whether one is on.
 */
interface Paused {
  readonly by: PlayerId;
  readonly at: number;
}

/**
 * A concession as the room holds it: who gave up, and when by the relay's own
 * clock (PLAY-26). Room state like a pause rather than an event, and for the same
 * reason — the log is the record of who found what, replayed to work out the
 * score, and a concession is one fact about the match that comes once and
 * stays. It ends the match for both players, so nothing the room is told after
 * it changes anything.
 */
interface Conceded {
  readonly by: PlayerId;
  readonly at: number;
}

/**
 * How far the match has got, as the room holds it: when it started and when
 * the latest pause lifted, by the relay's own clock, and the play banked
 * before that (PLAY-30). Room state like a pause, for the same reason: it is
 * what a player joining mid-match needs to know now, not a record of anything.
 *
 * The relay knows the count a match opens behind is five seconds (PLAY-22) and
 * nothing else about it. Each screen still runs its own; this is only what
 * lets a screen that was not there join one where it has got to.
 */
interface Started {
  readonly at: number;
  readonly resumedAt: number | null;
  /** Play banked before `resumedAt`: each count's end to the pause after it. */
  readonly played: number;
}

/**
 * A rematch one player has asked for and the other has not agreed to yet
 * (PLAY-32): who asked, and the board they will both get if it is accepted.
 */
interface Offered {
  readonly by: PlayerId;
  readonly code: string;
}

const eventKey = (seq: number) => `${EVENT_PREFIX}${String(seq).padStart(8, '0')}`;

export class Room implements DurableObject {
  private log: MatchEvent[] = [];
  private players: PlayerId[] = [];
  private paused: Paused | null = null;
  private conceded: Conceded | null = null;
  /** The board this room has agreed to move to, if it has (PLAY-27). */
  private rematch: string | null = null;
  /** The rematch waiting on the other player's answer, if one is (PLAY-32). */
  private offer: Offered | null = null;
  /** Which way up the board is, for both players (PLAY-28). */
  private turns: Orientation = 0;
  /** Null until the room fills, which is when the match starts (PLAY-30). */
  private started: Started | null = null;
  private seq = 0;

  constructor(
    private readonly ctx: DurableObjectState,
    private readonly env: Env,
  ) {
    // Sockets hibernate, so in-memory state is gone by the next message and
    // has to be rebuilt from storage on every wake, not just on first use.
    // The pause is in there with the rest of it, or a room that dozed off
    // while paused would wake up playing (PLAY-19).
    void ctx.blockConcurrencyWhile(async () => {
      const stored = await ctx.storage.list<MatchEvent>({ prefix: EVENT_PREFIX });
      this.log = [...stored.values()].sort((a, b) => a.seq - b.seq);
      this.players = (await ctx.storage.get<PlayerId[]>(PLAYERS_KEY)) ?? [];
      this.paused = (await ctx.storage.get<Paused>(PAUSE_KEY)) ?? null;
      // A match conceded before the room dozed off is still conceded (PLAY-26).
      this.conceded = (await ctx.storage.get<Conceded>(CONCEDED_KEY)) ?? null;
      this.rematch = (await ctx.storage.get<string>(REMATCH_KEY)) ?? null;
      // An offer nobody has answered is still an offer (PLAY-32).
      this.offer = (await ctx.storage.get<Offered>(OFFER_KEY)) ?? null;
      // A room that dozed off turned wakes up turned (PLAY-28).
      this.turns = (await ctx.storage.get<Orientation>(TURNS_KEY)) ?? 0;
      this.started = (await ctx.storage.get<Started>(CLOCK_KEY)) ?? null;
      this.seq = this.log.at(-1)?.seq ?? 0;
    });
  }

  /** How long a pause is its pauser's alone (PLAY-19). The tests shorten it. */
  private get graceMs(): number {
    const configured = Number(this.env.PAUSE_GRACE_MS);
    return Number.isFinite(configured) && configured >= 0 ? configured : PAUSE_GRACE_MS;
  }

  /**
   * The pause as it goes on the wire: a duration, never a timestamp. `now` is
   * passed only where it has to be the same instant as the rest of the answer.
   */
  private pauseState(now = Date.now()): Pause | null {
    if (!this.paused) return null;
    return { by: this.paused.by, forMs: Math.max(0, now - this.paused.at), graceMs: this.graceMs };
  }

  /** The concession as it goes on the wire: how long ago, never when (PLAY-26). */
  private concession(now = Date.now()): Concession | null {
    if (!this.conceded) return null;
    return { by: this.conceded.by, forMs: Math.max(0, now - this.conceded.at) };
  }

  /** The match clock as it goes on the wire: how long ago, never when (PLAY-30). */
  private clock(now = Date.now()): MatchClock | null {
    if (!this.started) return null;
    const { at, resumedAt, played } = this.started;
    return {
      startedAgoMs: Math.max(0, now - at),
      resumedAgoMs: resumedAt === null ? null : Math.max(0, now - resumedAt),
      playedMs: played,
    };
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('this endpoint speaks WebSocket', { status: 426 });
    }

    const url = new URL(request.url);
    const player = url.searchParams.get('player');
    if (!isPlayerId(player)) return new Response('bad player id', { status: 400 });

    // Rejoining is not joining: a phone that locked mid-round comes back as
    // the same player and takes its old seat rather than filling the room.
    if (!this.players.includes(player)) {
      if (this.players.length >= MAX_PLAYERS) {
        return new Response('this room already has two players', { status: 409 });
      }
      this.players = [...this.players, player];
      await this.ctx.storage.put(PLAYERS_KEY, this.players);
      // The room filling is the match starting, and both screens count in
      // from here: the one arriving, and the one told it has (PLAY-30).
      if (this.players.length === MAX_PLAYERS && !this.started) {
        this.started = { at: Date.now(), resumedAt: null, played: 0 };
        await this.ctx.storage.put(CLOCK_KEY, this.started);
      }
    }

    const since = Number(url.searchParams.get('since') ?? '0');
    const from = Number.isFinite(since) && since > 0 ? since : 0;

    // The client end goes back in the 101; the server end stays here.
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [player]);

    // One player, one socket: a reconnect replaces the old one rather than
    // leaving it to be written to for ever.
    for (const old of this.ctx.getWebSockets(player)) {
      if (old !== server) old.close(1000, 'replaced by a newer connection');
    }

    send(server, {
      type: 'welcome',
      you: player,
      players: this.players,
      events: this.log.filter((event) => event.seq > from),
      // A player who dropped mid-pause comes back to a paused board, and to
      // the same pause: whose it is, and how long it has run (PLAY-19).
      pause: this.pauseState(),
      // And one who dropped before a concession comes back to a match that is
      // over, rather than to a board nobody else is playing (PLAY-26).
      conceded: this.concession(),
      // A rematch is agreed once and the room keeps saying so, which is what
      // sends a player who was away for it after the others (PLAY-27).
      rematch: this.rematch,
      // And one who was away when it was offered still gets asked (PLAY-32).
      offered: this.offer?.by ?? null,
      // And whichever way up the board is, so a player who rejoins sees the
      // letters where the other player is looking at them (PLAY-28).
      turns: this.turns,
      // And one who drops mid-match joins the count where it has got to, or
      // goes straight to the board once it is over (PLAY-30).
      clock: this.clock(),
    });
    this.broadcast({ type: 'players', players: this.players }, server);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: ArrayBuffer | string): Promise<void> {
    if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_BYTES) return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (!isClientMessage(parsed)) return;

    const player = this.ctx.getTags(ws)[0];
    if (!player) return;

    /* A rematch leaves this board behind, so it is the one thing a conceded
       room still acts on: a conceded match is over, which is exactly the
       finished match a rematch is for, and refusing it here would leave both
       players stranded on the board they have finished with (PLAY-27). A pause
       stops it all the same, for the reason it stops a claim. */
    if (parsed.type === 'rematch') {
      if (this.paused) {
        send(ws, { type: 'pause', pause: this.pauseState() });
        return;
      }
      await this.setRematch(ws, player, parsed.code);
      return;
    }

    /* A turn is read before the concession for the reason a rematch is: a
       finished board is still on both screens, and still worth turning while
       the two of them read the words off it (PLAY-28). A pause stops it, for
       the reason it stops a claim — the board is hidden, and whoever is away
       from their screen would come back to it moved. */
    if (parsed.type === 'turn') {
      if (this.paused && !this.conceded) {
        send(ws, { type: 'pause', pause: this.pauseState() });
        return;
      }
      await this.turn(parsed.direction);
      return;
    }

    // A conceded match is over, and nothing changes it: whatever arrives, the
    // sender is told the concession rather than ignored (PLAY-26). This is ahead
    // of everything else so that a second concession is the no-op a second
    // pause is, and its sender learns whose the match was.
    const conceded = this.concession();
    if (conceded) {
      send(ws, { type: 'conceded', conceded });
      return;
    }

    if (parsed.type === 'concede') {
      await this.concede(player);
      return;
    }

    if (parsed.type === 'pause' || parsed.type === 'resume') {
      await this.setPause(ws, player, parsed.type === 'pause');
      return;
    }

    // Nothing is found while the board is hidden. The relay refuses the claim
    // rather than trusting either screen to have stopped taking input: a
    // client that kept sending would otherwise bank words behind a pause it
    // called itself (PLAY-19). The claimer is told the pause, not ignored.
    if (this.paused) {
      send(ws, { type: 'pause', pause: this.pauseState() });
      return;
    }

    const { claim } = parsed;

    // The decision this whole object exists to make. Nothing is appended for
    // a word already taken; the claimer is handed the event that beat them,
    // which is what tells their screen the word is gone and whose it is.
    const already = this.log.find(
      (event) => event.kind === claim.kind && event.index === claim.index,
    );
    if (already) {
      send(ws, { type: 'events', events: [already] });
      return;
    }
    if (this.log.length >= MAX_EVENTS) return;

    const event: MatchEvent = { ...claim, seq: this.seq + 1, player, at: Date.now() };
    this.seq = event.seq;
    this.log.push(event);
    await this.ctx.storage.put(eventKey(event.seq), event);

    this.broadcast({ type: 'events', events: [event] });
  }

  /**
   * Pause and resume, decided here and nowhere else (PLAY-19).
   *
   * Two players pressing pause inside a round trip is the same problem as two
   * claiming one word, and has the same answer: the object is single-threaded,
   * so the first message in wins and the second is a no-op on a room already
   * paused. Only the pauser may lift it, until it has run its grace — after
   * that either of them can, so a pauser who walks away cannot hold the match.
   */
  private async setPause(ws: WebSocket, player: PlayerId, wanted: boolean): Promise<void> {
    const now = Date.now();

    if (wanted) {
      // Already paused: the first press holds, whoever sent the second.
      if (this.paused) {
        send(ws, { type: 'pause', pause: this.pauseState(now) });
        return;
      }
      this.paused = { by: player, at: now };
      await this.ctx.storage.put(PAUSE_KEY, this.paused);
      this.broadcast({ type: 'pause', pause: this.pauseState(now) });
      return;
    }

    if (!this.paused) return;
    if (this.paused.by !== player && now - this.paused.at < this.graceMs) {
      // Not yours to lift yet. Saying so again keeps the asker's screen right
      // rather than leaving it to wonder whether the message arrived.
      send(ws, { type: 'pause', pause: this.pauseState(now) });
      return;
    }

    // The play between the last count running out and this pause is banked
    // now, as the next count begins, so a rejoining player's clock picks up
    // from where it stopped (PLAY-30).
    if (this.started) {
      const { at, resumedAt, played } = this.started;
      const ranOut = (resumedAt ?? at) + COUNTDOWN_MS;
      this.started = {
        at,
        resumedAt: now,
        played: played + Math.max(0, this.paused.at - ranOut),
      };
      await this.ctx.storage.put(CLOCK_KEY, this.started);
    }
    this.paused = null;
    await this.ctx.storage.delete(PAUSE_KEY);
    this.broadcast({ type: 'pause', pause: null });
  }

  /**
   * Giving up, which in a match concedes it (PLAY-26).
   *
   * The relay decides this the way it decides a pause: two players conceding
   * inside a round trip is the same problem as two claiming one word, and the
   * object being single-threaded is the answer to all three. The first message
   * in is the concession, and both screens are told the same one — the other
   * player has won, and the sender's own board has already ended.
   */
  private async concede(player: PlayerId): Promise<void> {
    this.conceded = { by: player, at: Date.now() };
    await this.ctx.storage.put(CONCEDED_KEY, this.conceded);
    const conceded = this.concession();
    if (conceded) this.broadcast({ type: 'conceded', conceded });
  }

  /**
   * The rematch, settled here for the reason a pause is (PLAY-27).
   *
   * A room is keyed by the grid code as well as the room code, so a new board
   * is a different Durable Object and the player who pressed nothing would
   * never hear of it. The room the two of them are already in is the one
   * thing both sockets are on, so the code goes through it, and both screens
   * move themselves when the broadcast lands.
   *
   * It takes both players (PLAY-32). The first to ask makes an offer, which
   * moves nobody; the other one asking is the acceptance, whether they pressed
   * it knowing of the offer or inside the same round trip. The board is the
   * one offered, so there is only ever one to name.
   *
   * It is room state rather than an event, the way a pause is: the log is an
   * append-only record of who found what on *this* board, and a board that is
   * finished with has no more to say about it.
   *
   * Whether the board was really finished is the screen's to judge (UX-24).
   * The relay knows no words, so it cannot tell a cleared grid from a fresh
   * one; what it can settle is which of two codes the room moves to, which is
   * the part neither client can.
   */
  private async setRematch(ws: WebSocket, player: PlayerId, code: string): Promise<void> {
    if (this.rematch) {
      send(ws, { type: 'rematch', code: this.rematch });
      return;
    }
    if (!this.offer) {
      this.offer = { by: player, code };
      await this.ctx.storage.put(OFFER_KEY, this.offer);
      this.broadcast({ type: 'offered', by: player });
      return;
    }
    if (this.offer.by === player) {
      // Nobody accepts their own offer, however often they press.
      send(ws, { type: 'offered', by: player });
      return;
    }
    const agreed = this.offer.code;
    this.rematch = agreed;
    this.offer = null;
    await this.ctx.storage.put(REMATCH_KEY, agreed);
    await this.ctx.storage.delete(OFFER_KEY);
    // Nobody is excepted: the accepter moves on the broadcast too, so one
    // answer puts both players on the board rather than two.
    this.broadcast({ type: 'rematch', code: agreed });
  }

  /**
   * A quarter turn of the board both players share, settled here (PLAY-28).
   *
   * The ask is relative and the answer absolute. Each press is one quarter
   * turn, applied in the order the presses arrive, so two presses inside a
   * round trip — one from each player, or two from one — both count, as they
   * would on one screen. What goes out is the whole orientation, and it
   * replaces rather than adds, so a screen that missed a message is put right
   * by the next one rather than staying a quarter turn out.
   *
   * It is room state rather than an event, like the pause: the log is the
   * record of who found what, and which way up the board is has no bearing on
   * the score.
   */
  private async turn(direction: TurnDirection): Promise<void> {
    this.turns = turnOrientation(this.turns, direction);
    await this.ctx.storage.put(TURNS_KEY, this.turns);
    // Nobody is excepted: the presser's board turns on the answer, the same
    // moment as the other one.
    this.broadcast({ type: 'turn', turns: this.turns });
  }

  webSocketClose(ws: WebSocket, code: number, reason: string): void {
    // The seat is kept: leaving is how a round survives a locked phone, so a
    // player who drops keeps their place and their words until the room goes.
    ws.close(code === ROOM_FULL ? code : 1000, reason);
  }

  webSocketError(ws: WebSocket): void {
    ws.close(1011, 'relay error');
  }

  private broadcast(message: ServerMessage, except?: WebSocket): void {
    for (const socket of this.ctx.getWebSockets()) {
      if (socket !== except) send(socket, message);
    }
  }
}

function send(socket: WebSocket, message: ServerMessage): void {
  try {
    socket.send(JSON.stringify(message));
  } catch {
    // A socket that has gone away is not this room's problem.
  }
}

/** `/room/<grid code>/<room code>` is the only thing the Worker itself serves. */
const ROOM = /^\/room\/([A-Za-z0-9_-]{1,32})\/([A-Za-z0-9_-]{1,32})\/?$/;

export default {
  fetch(request: Request, env: Env): Response | Promise<Response> {
    const { pathname } = new URL(request.url);

    // A plain word about what this is, at the root. It costs nothing, it is
    // what anyone who opens the hostname deserves rather than a 404, and it
    // gives anything waiting for the relay to come up something to wait for —
    // every other path here answers 404 or 426, and neither reads as ready.
    if (pathname === '/') {
      return new Response('squiggle match relay\n', {
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }

    // Beyond that it serves no files: a room is all it answers to.
    const match = ROOM.exec(pathname);
    if (!match) return new Response('not found', { status: 404 });

    const name = `${match[1]}/${match[2]}`;
    return env.ROOMS.get(env.ROOMS.idFromName(name)).fetch(request);
  },
} satisfies ExportedHandler<Env>;
