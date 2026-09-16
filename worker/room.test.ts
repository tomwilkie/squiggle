import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unstable_dev, type Unstable_DevWorker } from 'wrangler';
import type { MatchEvent, ServerMessage } from '../src/model/wire';

let worker: Unstable_DevWorker;
let state: string;

beforeAll(async () => {
  /* A Durable Object keeps its storage on disk between runs, so without a
     state directory of its own the second run of this suite would find the
     first run's rooms already full and already played. Found the hard way:
     the suite passed once and then failed identically for ever. */
  state = await mkdtemp(joinPath(tmpdir(), 'squiggle-relay-'));
  worker = await unstable_dev('worker/index.ts', {
    config: 'worker/wrangler.jsonc',
    local: true,
    persistTo: state,
    experimental: { disableExperimentalWarning: true },
  });
}, 120_000);

afterAll(async () => {
  await worker.stop();
  await rm(state, { recursive: true, force: true });
});

const CODE = 'medium-c28w2';

/** A fresh room per test, so no two of them share a Durable Object. */
let rooms = 0;
const nextRoom = () => `rm${String(++rooms)}`;

interface Client {
  readonly socket: WebSocket;
  readonly inbox: ServerMessage[];
  /** Resolves once at least `count` messages have arrived. */
  settle(count: number): Promise<ServerMessage[]>;
  claim(index: number, kind?: 'listed' | 'bonus'): void;
}

async function join(room: string, player: string, since = 0): Promise<Client> {
  const url = `ws://127.0.0.1:${String(worker.port)}/room/${CODE}/${room}?player=${player}&since=${String(since)}`;
  const socket = new WebSocket(url);
  const inbox: ServerMessage[] = [];
  socket.addEventListener('message', (message) => {
    inbox.push(JSON.parse(String(message.data)) as ServerMessage);
  });

  await new Promise<void>((resolve, reject) => {
    socket.addEventListener('open', () => {
      resolve();
    });
    socket.addEventListener('error', () => {
      reject(new Error(`${player} could not join ${room}`));
    });
  });

  return {
    socket,
    inbox,
    async settle(count) {
      const deadline = Date.now() + 5000;
      while (inbox.length < count && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      // A beat more, so an unexpected extra message is caught rather than raced past.
      await new Promise((resolve) => setTimeout(resolve, 60));
      return inbox;
    },
    claim(index, kind = 'listed') {
      socket.send(JSON.stringify({ type: 'claim', claim: { kind, index, aid: 'none' } }));
    },
  };
}

const eventsIn = (inbox: readonly ServerMessage[]): MatchEvent[] =>
  inbox.flatMap((message) =>
    message.type === 'events' || message.type === 'welcome' ? [...message.events] : [],
  );

describe('joining a room', () => {
  it('welcomes a player and tells the other one who arrived', async () => {
    const room = nextRoom();
    const tom = await join(room, 'tom');
    await tom.settle(1);
    expect(tom.inbox[0]).toEqual({ type: 'welcome', you: 'tom', players: ['tom'], events: [] });

    const beth = await join(room, 'beth');
    await beth.settle(1);
    expect(beth.inbox[0]).toMatchObject({ type: 'welcome', you: 'beth', players: ['tom', 'beth'] });

    await tom.settle(2);
    expect(tom.inbox[1]).toEqual({ type: 'players', players: ['tom', 'beth'] });
  });

  it('turns a third player away rather than letting them in', async () => {
    const room = nextRoom();
    await join(room, 'tom');
    await join(room, 'beth');
    await expect(join(room, 'sam')).rejects.toThrow(/could not join/);
  });

  it('lets a player who dropped take their own seat back', async () => {
    const room = nextRoom();
    const tom = await join(room, 'tom');
    await join(room, 'beth');
    tom.socket.close();
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Still two players, so this is a rejoin and not a third knock.
    const again = await join(room, 'tom');
    await again.settle(1);
    expect(again.inbox[0]).toMatchObject({ type: 'welcome', you: 'tom', players: ['tom', 'beth'] });
  });
});

describe('claiming a word', () => {
  it('gives it to the first claimer and tells both of them', async () => {
    const room = nextRoom();
    const tom = await join(room, 'tom');
    const beth = await join(room, 'beth');
    await beth.settle(1);

    tom.claim(7);
    await tom.settle(2);
    await beth.settle(2);

    const event = eventsIn(tom.inbox).find((one) => one.index === 7);
    expect(event).toMatchObject({ seq: 1, player: 'tom', kind: 'listed', index: 7 });
    expect(eventsIn(beth.inbox)).toContainEqual(event);
  });

  /* The decision the whole Durable Object exists to make. */
  it('settles a word both players claim, and hands the loser the winner', async () => {
    const room = nextRoom();
    const tom = await join(room, 'tom');
    const beth = await join(room, 'beth');
    await beth.settle(1);

    tom.claim(3);
    beth.claim(3);
    await tom.settle(2);
    await beth.settle(3);

    const claims = eventsIn(tom.inbox).filter((one) => one.index === 3);
    // One event exists for the word, whoever sent first.
    expect(new Set(claims.map((one) => one.seq))).toEqual(new Set([1]));

    const winner = claims[0].player;
    // The loser was told, and told whose it is rather than only that it is gone.
    const toldTheLoser = eventsIn(beth.inbox).filter((one) => one.index === 3);
    expect(toldTheLoser.length).toBeGreaterThan(0);
    expect(toldTheLoser.every((one) => one.player === winner && one.seq === 1)).toBe(true);
  });

  it('numbers the log gaplessly, whoever is claiming', async () => {
    const room = nextRoom();
    const tom = await join(room, 'tom');
    const beth = await join(room, 'beth');
    await beth.settle(1);

    for (const index of [1, 2, 3]) tom.claim(index);
    for (const index of [4, 5]) beth.claim(index);
    await tom.settle(6);

    const seqs = eventsIn(tom.inbox)
      .map((one) => one.seq)
      .sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps listed and bonus words apart, so the indices do not collide', async () => {
    const room = nextRoom();
    const tom = await join(room, 'tom');
    tom.claim(2, 'listed');
    tom.claim(2, 'bonus');
    await tom.settle(3);

    const events = eventsIn(tom.inbox);
    expect(events.map((one) => one.kind).sort()).toEqual(['bonus', 'listed']);
  });
});

describe('a rejoin', () => {
  it('replays only what the player has not seen', async () => {
    const room = nextRoom();
    const tom = await join(room, 'tom');
    tom.claim(1);
    tom.claim(2);
    await tom.settle(3);

    const caughtUp = await join(room, 'tom', 1);
    await caughtUp.settle(1);
    const welcome = caughtUp.inbox[0];
    expect(welcome.type).toBe('welcome');
    expect(eventsIn([welcome]).map((one) => one.seq)).toEqual([2]);
  });

  it('replays the whole log to a player starting from nothing', async () => {
    const room = nextRoom();
    const tom = await join(room, 'tom');
    tom.claim(1);
    tom.claim(2);
    await tom.settle(3);

    const beth = await join(room, 'beth');
    await beth.settle(1);
    expect(eventsIn([beth.inbox[0]]).map((one) => one.seq)).toEqual([1, 2]);
  });
});

describe('rubbish from a client', () => {
  it('is dropped without appending anything', async () => {
    const room = nextRoom();
    const tom = await join(room, 'tom');
    await tom.settle(1);

    for (const junk of [
      'not json at all',
      JSON.stringify({ type: 'claim' }),
      JSON.stringify({ type: 'claim', claim: { kind: 'other', index: 1, aid: 'none' } }),
      JSON.stringify({ type: 'claim', claim: { kind: 'listed', index: -1, aid: 'none' } }),
      JSON.stringify({ type: 'claim', claim: { kind: 'listed', index: 1.5, aid: 'none' } }),
      JSON.stringify({ type: 'claim', claim: { kind: 'listed', index: 99999, aid: 'none' } }),
      JSON.stringify({ type: 'claim', claim: { kind: 'listed', index: 1, aid: 'magic' } }),
      JSON.stringify({ type: 'resign' }),
    ]) {
      tom.socket.send(junk);
    }

    // A good claim behind the rubbish still gets sequence 1, which is the
    // proof that none of it was appended.
    tom.claim(0);
    await tom.settle(2);
    expect(eventsIn(tom.inbox)).toEqual([
      expect.objectContaining({ seq: 1, index: 0, player: 'tom' }),
    ]);
  });
});

describe('the endpoint itself', () => {
  it('asks for a WebSocket rather than answering a plain request', async () => {
    const response = await worker.fetch(`http://example.com/room/${CODE}/${nextRoom()}`);
    expect(response.status).toBe(426);
  });

  it('has nothing at a path that is neither a room nor a file', async () => {
    const response = await worker.fetch('http://example.com/not-a-room');
    expect(response.status).toBe(404);
  });

  it('says what it is at its root', async () => {
    const response = await worker.fetch('http://example.com/');
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('relay');
  });

  it('serves no files \u2014 the site is a Worker of its own now', async () => {
    const response = await worker.fetch('http://example.com/index.html');
    expect(response.status).toBe(404);
  });
});
