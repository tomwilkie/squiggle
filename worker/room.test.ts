import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unstable_dev, type Unstable_DevWorker } from 'wrangler';
import { COUNTDOWN_MS, UNAIDED } from '../src/model/wire';
import type { Concession, MatchClock, MatchEvent, Pause, ServerMessage } from '../src/model/wire';
import { collectRelayCoverage, freePort, instrumentRelay } from './relayCoverage';

/* Two minutes is the grace a pause really gets before either player may lift
   it (PLAY-19); a suite cannot wait that out, so the relay takes it from the
   environment and this is the only place that sets it. */
const GRACE_MS = 1500;

/** A beat, waited out: the relay answers on its own schedule, not on ours. */
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let worker: Unstable_DevWorker;
let state: string;
let inspectorPort: number;

beforeAll(async () => {
  /* A Durable Object keeps its storage on disk between runs, so without a
     state directory of its own the second run of this suite would find the
     first run's rooms already full and already played. Found the hard way:
     the suite passed once and then failed identically for ever. */
  state = await mkdtemp(joinPath(tmpdir(), 'squiggle-relay-'));
  // The Worker is instrumented, so the suite measures the relay's coverage (WF-5).
  inspectorPort = await freePort();
  worker = await unstable_dev(await instrumentRelay(state), {
    config: 'worker/wrangler.jsonc',
    local: true,
    inspectorPort,
    persistTo: state,
    vars: { PAUSE_GRACE_MS: String(GRACE_MS) },
    experimental: { disableExperimentalWarning: true },
  });
}, 120_000);

afterAll(async () => {
  await collectRelayCoverage(inspectorPort);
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
  /** Asks for a quarter turn of the board both players see (PLAY-28). */
  turn(direction: 1 | -1): void;
  /** Offers a rematch on this board, or accepts the one on offer (PLAY-32). */
  rematch(code: string): void;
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
    rematch(code) {
      socket.send(JSON.stringify({ type: 'rematch', code }));
    },
    turn(direction) {
      socket.send(JSON.stringify({ type: 'turn', direction }));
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

/** The board the relay has settled the room's rematch on, if it has (PLAY-27). */
const rematchIn = (inbox: readonly ServerMessage[]): string | null | undefined => {
  let last: string | null | undefined;
  for (const message of inbox) {
    if (message.type === 'rematch') last = message.code;
    if (message.type === 'welcome') last = message.rematch;
  }
  return last;
};

/** Whose rematch offer the relay last said was waiting, if anyone's (PLAY-32). */
const offerIn = (inbox: readonly ServerMessage[]): string | null | undefined => {
  let last: string | null | undefined;
  for (const message of inbox) {
    if (message.type === 'offered') last = message.by;
    if (message.type === 'welcome') last = message.offered;
  }
  return last;
};

/** Which way up the relay last said the board is (PLAY-28). */
const turnsIn = (inbox: readonly ServerMessage[]): number | undefined => {
  let last: number | undefined;
  for (const message of inbox) {
    if (message.type === 'turn') last = message.turns;
    if (message.type === 'welcome') last = message.turns;
  }
  return last;
};

/** Every board the relay has named, so a room that changed its mind shows up. */
const rematchesIn = (inbox: readonly ServerMessage[]): string[] =>
  inbox.flatMap((message) => (message.type === 'rematch' ? [message.code] : []));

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
      rematch: null,
      offered: null,
      turns: 0,
      clock: null,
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

/**
 * A rematch is a new board in the same room (PLAY-27), and a room is keyed by
 * the grid code as well as the room code — so the board both players move to
 * is the one thing the relay has to settle, and these are what say it does.
 */
describe('a rematch (PLAY-27)', () => {
  it('is an offer until the other player accepts it, and moves nobody (PLAY-32)', async () => {
    const { tom, beth } = await joinBoth();

    tom.rematch('easy-7');
    await tom.settle(3);
    await beth.settle(2);

    for (const { inbox } of [tom, beth]) {
      expect(offerIn(inbox)).toBe('tom');
      expect(rematchIn(inbox)).toBe(null);
    }
  });

  it('cannot be accepted by the player who offered it (PLAY-32)', async () => {
    const { tom, beth } = await joinBoth();

    tom.rematch('easy-7');
    tom.rematch('easy-8');
    await tom.settle(4);

    expect(offerIn(tom.inbox)).toBe('tom');
    expect(rematchIn(tom.inbox)).toBe(null);
    expect(rematchIn(beth.inbox)).toBe(null);
  });

  it('tells both players which board to move to once it is accepted', async () => {
    const { tom, beth } = await joinBoth();

    tom.rematch('easy-7');
    await beth.settle(2);
    beth.rematch('easy-8');
    await tom.settle(4);
    await beth.settle(3);

    // The board offered, not the one the acceptance came with, and the
    // presser is told as well as the other player: one answer, one board.
    expect(rematchIn(tom.inbox)).toBe('easy-7');
    expect(rematchIn(beth.inbox)).toBe('easy-7');
  });

  it('takes two offers inside a round trip as agreement on the first one in', async () => {
    const { tom, beth } = await joinBoth();

    tom.rematch('easy-7');
    beth.rematch('easy-8');
    await tom.settle(4);
    await beth.settle(3);

    const agreed = rematchIn(tom.inbox);
    expect(agreed).toMatch(/^easy-[78]$/);
    // Whichever won, it is the only board either of them is ever told about:
    // a room that agreed one and then another would send the two players to
    // different boards, since the first of them has already moved.
    const named = new Set([...rematchesIn(tom.inbox), ...rematchesIn(beth.inbox)]);
    expect([...named]).toEqual([agreed]);
  });

  it('names the same board to a press that lands after it was agreed', async () => {
    const { tom, beth } = await joinBoth();

    tom.rematch('easy-7');
    await beth.settle(2);
    beth.rematch('easy-8');
    beth.rematch('easy-9');
    await beth.settle(4);

    expect(rematchesIn(beth.inbox)).toEqual(['easy-7', 'easy-7']);
  });

  it('still asks a player who was away when it was offered (PLAY-32)', async () => {
    const { room, tom, beth } = await joinBoth();

    beth.socket.close();
    await wait(50);
    tom.rematch('easy-7');
    await tom.settle(3);

    const again = await join(room, 'beth');
    await again.settle(1);
    expect(again.inbox[0]).toMatchObject({ type: 'welcome', offered: 'tom', rematch: null });
  });

  it('sends a player who was away for the answer after the other one', async () => {
    const { room, tom, beth } = await joinBoth();

    beth.rematch('easy-7');
    await tom.settle(3);
    beth.socket.close();
    await wait(50);
    tom.rematch('easy-8');
    await tom.settle(4);

    const again = await join(room, 'beth');
    await again.settle(1);
    expect(again.inbox[0]).toMatchObject({ type: 'welcome', offered: null, rematch: 'easy-7' });
  });

  /* A conceded match is exactly the finished match a rematch is for, and a
     conceded room answers everything else with the concession — so this is
     the one message it still acts on (PLAY-26, PLAY-27). */
  it('still takes one after the match has been conceded', async () => {
    const { tom, beth } = await joinBoth();

    beth.say('concede');
    await tom.settle(3);
    tom.rematch('easy-7');
    await beth.settle(3);
    beth.rematch('easy-8');
    await tom.settle(5);
    await beth.settle(4);

    expect(rematchIn(tom.inbox)).toBe('easy-7');
    expect(rematchIn(beth.inbox)).toBe('easy-7');
  });

  it('refuses one while the board is hidden, and says why', async () => {
    const { tom, beth } = await joinBoth();

    beth.say('pause');
    await tom.settle(2);
    tom.rematch('easy-7');
    await tom.settle(3);

    // Told the pause rather than moved: a rematch would take the board out
    // from under the player who is away from their screen (PLAY-19).
    expect(rematchIn(tom.inbox)).toBe(null);
    expect(offerIn(tom.inbox)).toBe(null);
    expect(pauseIn(tom.inbox)).toMatchObject({ by: 'beth' });
  });

  it('drops one that is not a grid code', async () => {
    const { tom } = await joinBoth();
    await tom.settle(1);

    tom.rematch('../../elsewhere');
    await wait(150);
    expect(rematchIn(tom.inbox)).toBe(null);
    expect(offerIn(tom.inbox)).toBe(null);
  });
});

/**
 * In a match the board is one board, turned for both players by whichever of
 * them presses (PLAY-28). The relay holds which way up it is, so these are what
 * say the two screens can never disagree about it.
 */
describe('turning the board (PLAY-28)', () => {
  it('turns it for both players, the presser included', async () => {
    const { tom, beth } = await joinBoth();

    tom.turn(1);
    await tom.oneMore();
    await beth.oneMore();

    expect(turnsIn(tom.inbox)).toBe(1);
    expect(turnsIn(beth.inbox)).toBe(1);
  });

  it('counts every press inside a round trip, and says where each one left it', async () => {
    const { tom, beth } = await joinBoth();

    // Two presses of each player's at once: four quarter turns, whichever
    // order they land in, and both screens told the same place every time.
    tom.turn(1);
    beth.turn(1);
    tom.turn(1);
    beth.turn(-1);
    await tom.settle(tom.inbox.length + 4);
    await beth.settle(beth.inbox.length + 4);

    const said = (inbox: readonly ServerMessage[]) =>
      inbox.flatMap((message) => (message.type === 'turn' ? [message.turns] : []));
    expect(said(tom.inbox)).toHaveLength(4);
    expect(said(tom.inbox)).toEqual(said(beth.inbox));
    expect(turnsIn(tom.inbox)).toBe(2);
  });

  it('comes all the way round, and back the other way', async () => {
    const { tom } = await joinOne();
    await tom.settle(1);

    tom.turn(-1);
    await tom.oneMore();
    expect(turnsIn(tom.inbox)).toBe(3);
    for (let step = 0; step < 3; step++) {
      tom.turn(-1);
      await tom.oneMore();
    }
    expect(turnsIn(tom.inbox)).toBe(0);
  });

  it('brings a player who dropped back to the board the right way up', async () => {
    const { room, tom, beth } = await joinBoth();

    beth.socket.close();
    await wait(50);
    tom.turn(1);
    await tom.oneMore();
    tom.turn(1);
    await tom.oneMore();

    const again = await join(room, 'beth');
    await again.settle(1);
    expect(again.inbox[0]).toMatchObject({ type: 'welcome', turns: 2 });
  });

  it('refuses a turn while the board is hidden, and says why', async () => {
    const { tom, beth } = await joinBoth();

    beth.say('pause');
    await tom.settle(2);
    tom.turn(1);
    await tom.settle(3);

    // Told the pause rather than turned: whoever is away from their screen
    // would come back to it moved (PLAY-19).
    expect(turnsIn(tom.inbox)).toBe(0);
    expect(pauseIn(tom.inbox)).toMatchObject({ by: 'beth' });
  });

  it('still turns a board whose match has been conceded', async () => {
    const { tom, beth } = await joinBoth();

    beth.say('concede');
    await tom.settle(2);
    tom.turn(1);
    await tom.oneMore();
    await beth.oneMore();

    // The finished board is still on both screens, and still worth turning
    // while the two of them read the words off it.
    expect(turnsIn(tom.inbox)).toBe(1);
    expect(turnsIn(beth.inbox)).toBe(1);
  });
});

/** The clock a welcome carries, which is what a rejoining player counts from (PLAY-30). */
const clockIn = (inbox: readonly ServerMessage[]): MatchClock | null | undefined => {
  const welcome = inbox.find((message) => message.type === 'welcome');
  return welcome?.type === 'welcome' ? welcome.clock : undefined;
};

/* A player who reloads, or opens the link again, is told how long ago the
   match began and how long ago the latest pause lifted, so their screen joins
   the count where it has got to rather than starting a fresh one (PLAY-30).
   Durations, like a pause: the relay's clock is nobody else's. */
describe('the clock a rejoining player counts from (PLAY-30)', () => {
  it('has nothing to say until the room fills', async () => {
    const { tom } = await joinOne();
    await tom.settle(1);
    expect(clockIn(tom.inbox)).toBeNull();
  });

  it('dates the match from the moment the second player arrived', async () => {
    const { room, beth } = await joinBoth();
    expect(clockIn(beth.inbox)).toEqual({
      startedAgoMs: expect.any(Number) as number,
      resumedAgoMs: null,
      playedMs: 0,
    });
    expect(clockIn(beth.inbox)?.startedAgoMs).toBeLessThan(1000);

    await wait(300);
    const again = await join(room, 'tom');
    await again.settle(1);
    // How long ago, on the relay's own clock, and it has moved on.
    expect(clockIn(again.inbox)?.startedAgoMs).toBeGreaterThanOrEqual(300);
    expect(clockIn(again.inbox)?.resumedAgoMs).toBeNull();
  });

  it('dates the latest resume, and banks nothing a pause inside the count cut short', async () => {
    const { room, tom, beth } = await joinBoth();
    tom.say('pause');
    await beth.settle(2);

    // While the pause is on, the resume it will be counted from has not happened.
    const paused = await join(room, 'beth');
    await paused.settle(1);
    expect(clockIn(paused.inbox)).toMatchObject({ resumedAgoMs: null, playedMs: 0 });

    tom.say('resume');
    await paused.settle(2);
    await wait(200);
    const again = await join(room, 'beth');
    await again.settle(1);
    const clock = clockIn(again.inbox);
    expect(clock?.resumedAgoMs).toBeGreaterThanOrEqual(200);
    expect(clock?.resumedAgoMs).toBeLessThan(clock?.startedAgoMs ?? 0);
    // Paused before the count ran out: no play had been had to bank.
    expect(clock?.playedMs).toBe(0);
  });

  it('banks the play between a count running out and the next pause', async () => {
    const { room, tom, beth } = await joinBoth();
    await wait(COUNTDOWN_MS + 400);
    tom.say('pause');
    await beth.settle(2);
    tom.say('resume');
    await beth.settle(3);

    const again = await join(room, 'beth');
    await again.settle(1);
    const played = clockIn(again.inbox)?.playedMs ?? 0;
    expect(played).toBeGreaterThanOrEqual(400);
    expect(played).toBeLessThan(2000);
  }, 20_000);
});
