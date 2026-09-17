import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unstable_dev, type Unstable_DevWorker } from 'wrangler';
import { UNAIDED } from '../src/model/wire';
import type { Concession, MatchEvent, Pause, ServerMessage } from '../src/model/wire';

/* Two minutes is the grace a pause really gets before either player may lift
   it (PLAY-19); a suite cannot wait that out, so the relay takes it from the
   environment and this is the only place that sets it. */
const GRACE_MS = 1500;

/** A beat, waited out: the relay answers on its own schedule, not on ours. */
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
    vars: { PAUSE_GRACE_MS: String(GRACE_MS) },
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
  /** Resolves once one more message has arrived than it holds now. */
  oneMore(): Promise<ServerMessage[]>;
  claim(index: number, kind?: 'listed' | 'bonus'): void;
  say(type: 'pause' | 'resume' | 'concede'): void;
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

  async function settle(count: number): Promise<ServerMessage[]> {
    const deadline = Date.now() + 5000;
    while (inbox.length < count && Date.now() < deadline) {
      await wait(10);
    }
    // A beat more, so an unexpected extra message is caught rather than raced past.
    await wait(60);
    return inbox;
  }

  return {
    socket,
    inbox,
    settle,
    oneMore: () => settle(inbox.length + 1),
    claim(index, kind = 'listed') {
      socket.send(JSON.stringify({ type: 'claim', claim: { kind, index, aid: UNAIDED } }));
    },
    say(type) {
      socket.send(JSON.stringify({ type }));
    },
  };
}

/** A fresh room with one player in it, nothing waited on yet. */
async function joinOne(): Promise<{ room: string; tom: Client }> {
  const room = nextRoom();
  return { room, tom: await join(room, 'tom') };
}

/** A fresh room with both players in it, the second one already welcomed. */
async function joinBoth(): Promise<{ room: string; tom: Client; beth: Client }> {
  const { room, tom } = await joinOne();
  const beth = await join(room, 'beth');
  await beth.settle(1);
  return { room, tom, beth };
}

/** The last thing the relay said about the pause, whatever else it has said. */
const pauseIn = (inbox: readonly ServerMessage[]): Pause | null | undefined => {
  let last: Pause | null | undefined;
  for (const message of inbox) {
    if (message.type === 'pause' || message.type === 'welcome') last = message.pause;
  }
  return last;
};

/** The last thing the relay said about a concession, whatever else it said. */
const concessionIn = (inbox: readonly ServerMessage[]): Concession | null | undefined => {
  let last: Concession | null | undefined;
  for (const message of inbox) {
    if (message.type === 'conceded') last = message.conceded;
    if (message.type === 'welcome') last = message.conceded;
  }
  return last;
};

const eventsIn = (inbox: readonly ServerMessage[]): MatchEvent[] =>
  inbox.flatMap((message) =>
    message.type === 'events' || message.type === 'welcome' ? [...message.events] : [],
  );

describe('joining a room', () => {
  it('welcomes a player and tells the other one who arrived', async () => {
    const { room, tom } = await joinOne();
    await tom.settle(1);
    expect(tom.inbox[0]).toEqual({
      type: 'welcome',
      you: 'tom',
      players: ['tom'],
      events: [],
      pause: null,
      conceded: null,
    });

    const beth = await join(room, 'beth');
    await beth.settle(1);
    expect(beth.inbox[0]).toMatchObject({ type: 'welcome', you: 'beth', players: ['tom', 'beth'] });

    await tom.settle(2);
    expect(tom.inbox[1]).toEqual({ type: 'players', players: ['tom', 'beth'] });
  });

  it('turns a third player away rather than letting them in', async () => {
    const { room } = await joinOne();
    await join(room, 'beth');
    await expect(join(room, 'sam')).rejects.toThrow(/could not join/);
  });

  it('lets a player who dropped take their own seat back', async () => {
    const { room, tom } = await joinOne();
    await join(room, 'beth');
    tom.socket.close();
    await wait(50);

    // Still two players, so this is a rejoin and not a third knock.
    const again = await join(room, 'tom');
    await again.settle(1);
    expect(again.inbox[0]).toMatchObject({ type: 'welcome', you: 'tom', players: ['tom', 'beth'] });
  });
});

describe('claiming a word', () => {
  it('gives it to the first claimer and tells both of them', async () => {
    const { tom, beth } = await joinBoth();

    tom.claim(7);
    await tom.settle(2);
    await beth.settle(2);

    const event = eventsIn(tom.inbox).find((one) => one.index === 7);
    expect(event).toMatchObject({ seq: 1, player: 'tom', kind: 'listed', index: 7 });
    expect(eventsIn(beth.inbox)).toContainEqual(event);
  });

  /* The decision the whole Durable Object exists to make. */
  it('settles a word both players claim, and hands the loser the winner', async () => {
    const { tom, beth } = await joinBoth();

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
    const { tom, beth } = await joinBoth();

    for (const index of [1, 2, 3]) tom.claim(index);
    for (const index of [4, 5]) beth.claim(index);
    await tom.settle(6);

    const seqs = eventsIn(tom.inbox)
      .map((one) => one.seq)
      .sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps listed and bonus words apart, so the indices do not collide', async () => {
    const { tom } = await joinOne();
    tom.claim(2, 'listed');
    tom.claim(2, 'bonus');
    await tom.settle(3);

    const events = eventsIn(tom.inbox);
    expect(events.map((one) => one.kind).sort()).toEqual(['bonus', 'listed']);
  });
});

describe('a rejoin', () => {
  it('replays only what the player has not seen', async () => {
    const { room, tom } = await joinOne();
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
    const { room, tom } = await joinOne();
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
    const { tom } = await joinOne();
    await tom.settle(1);

    for (const junk of [
      'not json at all',
      JSON.stringify({ type: 'claim' }),
      JSON.stringify({ type: 'claim', claim: { kind: 'other', index: 1, aid: UNAIDED } }),
      JSON.stringify({ type: 'claim', claim: { kind: 'listed', index: -1, aid: UNAIDED } }),
      JSON.stringify({ type: 'claim', claim: { kind: 'listed', index: 1.5, aid: UNAIDED } }),
      JSON.stringify({ type: 'claim', claim: { kind: 'listed', index: 99999, aid: UNAIDED } }),
      JSON.stringify({ type: 'claim', claim: { kind: 'listed', index: 1, aid: 'magic' } }),
      JSON.stringify({
        type: 'claim',
        claim: { kind: 'listed', index: 1, aid: { asked: 'none' } },
      }),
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

describe('pausing (PLAY-19)', () => {
  it('hides the board for both of them, and says whose pause it is', async () => {
    const { tom, beth } = await joinBoth();

    tom.say('pause');
    await tom.settle(2);
    await beth.settle(2);

    expect(pauseIn(tom.inbox)).toMatchObject({ by: 'tom', graceMs: GRACE_MS });
    expect(pauseIn(beth.inbox)).toMatchObject({ by: 'tom', graceMs: GRACE_MS });
  });

  it('refuses a word claimed while the board is hidden', async () => {
    const { tom } = await joinOne();
    await tom.settle(1);

    tom.say('pause');
    await tom.settle(2);
    tom.claim(4);
    await tom.settle(3);
    expect(eventsIn(tom.inbox)).toEqual([]);

    // And takes it once play is running again, at sequence 1: nothing was
    // appended behind the pause.
    tom.say('resume');
    await tom.settle(4);
    tom.claim(4);
    await tom.settle(5);
    expect(eventsIn(tom.inbox)).toEqual([expect.objectContaining({ seq: 1, index: 4 })]);
  });

  it('lets only the player who paused lift it', async () => {
    const { tom, beth } = await joinBoth();

    tom.say('pause');
    await beth.settle(2);

    beth.say('resume');
    await beth.settle(3);
    // Still paused, and beth has been told so again rather than left guessing.
    expect(pauseIn(beth.inbox)).toMatchObject({ by: 'tom' });

    tom.say('resume');
    await tom.settle(4);
    await beth.settle(4);
    expect(pauseIn(tom.inbox)).toBe(null);
    expect(pauseIn(beth.inbox)).toBe(null);
  });

  it('settles two pauses inside a round trip on the first one in', async () => {
    const { tom, beth } = await joinBoth();

    tom.say('pause');
    beth.say('pause');
    await tom.settle(3);
    await beth.settle(2);

    const whose = pauseIn(tom.inbox)?.by;
    expect(whose).toBeDefined();
    // Both screens agree on whose it is, which is the point of the relay.
    expect(pauseIn(beth.inbox)?.by).toBe(whose);

    // And the other player still cannot lift it.
    const other = whose === 'tom' ? beth : tom;
    other.say('resume');
    await other.oneMore();
    expect(pauseIn(other.inbox)?.by).toBe(whose);
  });

  it('brings a player who dropped mid-pause back paused, and still not the pauser', async () => {
    const { room, tom, beth } = await joinBoth();

    tom.say('pause');
    await beth.settle(2);
    beth.socket.close();
    await wait(50);

    const again = await join(room, 'beth');
    await again.settle(1);
    const welcome = again.inbox[0];
    expect(welcome).toMatchObject({ type: 'welcome', pause: { by: 'tom' } });
    // The pause has been running, and the relay says how long rather than when.
    expect(pauseIn(again.inbox)?.forMs).toBeGreaterThan(0);

    again.say('resume');
    await again.oneMore();
    expect(pauseIn(again.inbox)).toMatchObject({ by: 'tom' });
  });

  /* The pause is stored beside the players, not held in memory, because
     sockets hibernate and the room is rebuilt from storage on every wake — a
     room that dozed off paused has to wake up paused. Nothing here can force
     an eviction, so what this asserts is the observable half: every socket
     gone and the room still paused when one comes back. */
  it('keeps the pause when every socket has gone', async () => {
    const { room, tom, beth } = await joinBoth();

    beth.say('pause');
    await beth.settle(2);
    tom.socket.close();
    beth.socket.close();
    await wait(100);

    const again = await join(room, 'tom');
    await again.settle(1);
    expect(again.inbox[0]).toMatchObject({ type: 'welcome', pause: { by: 'beth' } });
  });

  it('lets the other player lift a pause that has lapsed, so nobody is held', async () => {
    const { tom, beth } = await joinBoth();

    tom.say('pause');
    await beth.settle(2);
    tom.socket.close();

    await wait(GRACE_MS + 100);
    beth.say('resume');
    await beth.oneMore();
    expect(pauseIn(beth.inbox)).toBe(null);
  });
});

/* Giving up in a match concedes it, and the relay is what tells the other
   player (PLAY-26). It is room state like a pause rather than an event: the log
   is who found what, and a concession comes once and stays. */
describe('conceding a match (PLAY-26)', () => {
  it('tells both players who gave up', async () => {
    const { tom, beth } = await joinBoth();

    tom.say('concede');
    await tom.settle(2);
    await beth.settle(2);

    expect(concessionIn(tom.inbox)).toMatchObject({ by: 'tom' });
    expect(concessionIn(beth.inbox)).toMatchObject({ by: 'tom' });
  });

  it('refuses a word claimed after the match is over', async () => {
    const { tom } = await joinOne();
    await tom.settle(1);

    tom.say('concede');
    await tom.settle(2);
    tom.claim(4);
    await tom.settle(3);

    expect(eventsIn(tom.inbox)).toEqual([]);
    // And the claimer is told why rather than left waiting on an answer.
    expect(concessionIn(tom.inbox)).toMatchObject({ by: 'tom' });
  });

  it('settles two concessions inside a round trip on the first one in', async () => {
    const { tom, beth } = await joinBoth();

    tom.say('concede');
    beth.say('concede');
    await tom.settle(3);
    await beth.settle(2);

    const whose = concessionIn(tom.inbox)?.by;
    expect(whose).toBeDefined();
    // Both screens agree who conceded, which is the point of the relay.
    expect(concessionIn(beth.inbox)?.by).toBe(whose);
  });

  it('takes no pause once the match has been conceded', async () => {
    const { tom, beth } = await joinBoth();

    beth.say('concede');
    await tom.settle(2);

    tom.say('pause');
    await tom.oneMore();
    expect(pauseIn(tom.inbox)).toBe(null);
    expect(concessionIn(tom.inbox)).toMatchObject({ by: 'beth' });
  });

  it('brings a player who dropped back to a conceded match', async () => {
    const { room, tom, beth } = await joinBoth();

    tom.say('concede');
    await beth.settle(2);
    beth.socket.close();
    await wait(50);

    const again = await join(room, 'beth');
    await again.settle(1);
    expect(again.inbox[0]).toMatchObject({ type: 'welcome', conceded: { by: 'tom' } });
    // How long ago it was conceded, never when: the three clocks disagree.
    expect(concessionIn(again.inbox)?.forMs).toBeGreaterThan(0);
  });

  it('keeps the concession when every socket has gone', async () => {
    const { room, tom, beth } = await joinBoth();

    beth.say('concede');
    await beth.settle(2);
    tom.socket.close();
    beth.socket.close();
    await wait(100);

    const again = await join(room, 'tom');
    await again.settle(1);
    expect(again.inbox[0]).toMatchObject({ type: 'welcome', conceded: { by: 'beth' } });
  });
});
