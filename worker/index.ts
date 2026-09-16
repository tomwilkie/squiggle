/**
 * The relay behind a live two-player match (R30).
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
  MAX_EVENTS,
  MAX_MESSAGE_BYTES,
  MAX_PLAYERS,
  ROOM_FULL,
  isClientMessage,
  isPlayerId,
  type MatchEvent,
  type PlayerId,
  type ServerMessage,
} from '../src/model/wire';

export interface Env {
  readonly ROOMS: DurableObjectNamespace;
}

/** Events are stored one key each, so the log has no size ceiling to watch. */
const EVENT_PREFIX = 'e:';
const PLAYERS_KEY = 'players';

const eventKey = (seq: number) => `${EVENT_PREFIX}${String(seq).padStart(8, '0')}`;

export class Room implements DurableObject {
  private log: MatchEvent[] = [];
  private players: PlayerId[] = [];
  private seq = 0;

  constructor(private readonly ctx: DurableObjectState) {
    // Sockets hibernate, so in-memory state is gone by the next message and
    // has to be rebuilt from storage on every wake, not just on first use.
    void ctx.blockConcurrencyWhile(async () => {
      const stored = await ctx.storage.list<MatchEvent>({ prefix: EVENT_PREFIX });
      this.log = [...stored.values()].sort((a, b) => a.seq - b.seq);
      this.players = (await ctx.storage.get<PlayerId[]>(PLAYERS_KEY)) ?? [];
      this.seq = this.log.at(-1)?.seq ?? 0;
    });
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
    }

    const since = Number(url.searchParams.get('since') ?? '0');
    const from = Number.isFinite(since) && since > 0 ? since : 0;

    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [player]);

    // One player, one socket: a reconnect replaces the old one rather than
    // leaving it to be written to for ever.
    for (const old of this.ctx.getWebSockets(player)) {
      if (old !== pair[1]) old.close(1000, 'replaced by a newer connection');
    }

    send(pair[1], {
      type: 'welcome',
      you: player,
      players: this.players,
      events: this.log.filter((event) => event.seq > from),
    });
    this.broadcast({ type: 'players', players: this.players }, pair[1]);

    return new Response(null, { status: 101, webSocket: pair[0] });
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
