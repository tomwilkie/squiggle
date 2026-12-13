/**
 * Coverage of the relay, measured against the real Worker the relay suite drives (WF-5).
 *
 * V8's own coverage cannot be read out of workerd, which keeps the inspector's Profiler domain
 * for its CPU profiler, so `worker/index.ts` is instrumented with Istanbul's counters before
 * `wrangler dev` bundles it, and the counters are read back over the inspector when the suite
 * is done. They go to Vitest's Istanbul provider, which reports them and holds them to the
 * thresholds in `vitest.worker.config.ts`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { createInstrumenter } from '@vitest/istanbul-lib-instrument';
import { transformWithOxc } from 'vite';

/** Where the instrumented Worker keeps its counters. */
const COVERAGE_VARIABLE = '__SQUIGGLE_RELAY_COVERAGE__';
/** Where Vitest's Istanbul provider collects coverage from when a suite file finishes. */
const VITEST_VARIABLE = '__VITEST_COVERAGE__';

/** Istanbul's per-file record, as far as merging one needs. */
interface FileCoverage {
  s: Record<string, number>;
  f: Record<string, number>;
  b: Record<string, number[]>;
}

/** A port the operating system says is free, for the inspector to listen on. */
export function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => {
        if (address === null || typeof address === 'string') reject(new Error('no port'));
        else resolvePort(address.port);
      });
    });
  });
}

/**
 * Writes `worker/index.ts` with Istanbul's counters in it into `dir`, and returns its path.
 * The types come off first, with a source map, so the counts are reported against the
 * TypeScript line by line. Its imports are made absolute, because the copy does not sit where
 * the original does.
 */
export async function instrumentRelay(dir: string): Promise<string> {
  const source = resolve('worker/index.ts');
  const stripped = await transformWithOxc(readFileSync(source, 'utf8'), source, {
    sourcemap: true,
  });
  const instrumenter = createInstrumenter({
    esModules: true,
    coverageVariable: COVERAGE_VARIABLE,
    // workerd refuses `new Function`, which is how Istanbul finds the global otherwise.
    coverageGlobalScope: 'globalThis',
    coverageGlobalScopeFunc: false,
  });
  const counted = instrumenter
    // Vite types the map's version as any number; Istanbul wants the 3 it is.
    .instrumentSync(stripped.code, source, stripped.map as Parameters<Instrument>[2])
    .replace(
      /(from\s+['"])(\.\.?\/[^'"]+)(['"])/g,
      (_, before: string, path: string, after: string) =>
        [before, resolve(dirname(source), path), after].join(''),
    );
  const entry = join(dir, 'index.js');
  writeFileSync(entry, counted);
  return entry;
}

type Instrument = ReturnType<typeof createInstrumenter>['instrumentSync'];

/** Runs in the Worker: returns the counters as JSON. */
const TAKE = `JSON.stringify(globalThis.${COVERAGE_VARIABLE} ?? {})`;

/** One inspector message, a reply or an event. */
interface Message {
  id?: number;
  method?: string;
  params?: { context?: { id: number } };
  result?: { result?: { value?: string } };
}

async function takeFromWorker(port: number): Promise<Record<string, FileCoverage>> {
  const [target] = (await (await fetch(`http://127.0.0.1:${String(port)}/json`)).json()) as (
    { webSocketDebuggerUrl: string } | undefined
  )[];
  if (target === undefined) throw new Error('the inspector lists no Worker');
  // Miniflare's inspector proxy turns away a socket with no `Origin`. Node's WebSocket takes
  // headers as a second argument, which the DOM's type for it does not know about.
  const socket = new WebSocket(target.webSocketDebuggerUrl, {
    headers: { origin: 'http://127.0.0.1' },
  } as unknown as string[]);
  await new Promise<void>((ready, fail) => {
    socket.addEventListener('open', () => {
      ready();
    });
    socket.addEventListener('error', () => {
      fail(new Error('could not reach the inspector'));
    });
  });

  const seen: Message[] = [];
  socket.addEventListener('message', (raw) => {
    seen.push(JSON.parse(String(raw.data)) as Message);
  });
  const waitFor = async (take: (message: Message) => boolean): Promise<Message> => {
    const until = Date.now() + 10_000;
    for (;;) {
      const found = seen.find(take);
      if (found) return found;
      if (Date.now() > until) {
        throw new Error(`the inspector never answered; saw ${JSON.stringify(seen)}`);
      }
      await new Promise((wake) => setTimeout(wake, 25));
    }
  };

  // The Worker's context is announced once the Runtime domain is on, and the evaluation has
  // to name it: workerd has no default context to fall back on.
  socket.send(JSON.stringify({ id: 1, method: 'Runtime.enable' }));
  const created = await waitFor((message) => message.method === 'Runtime.executionContextCreated');
  socket.send(
    JSON.stringify({
      id: 2,
      method: 'Runtime.evaluate',
      params: { expression: TAKE, returnByValue: true, contextId: created.params?.context?.id },
    }),
  );
  const reply = await waitFor((message) => message.id === 2);
  socket.close();

  const taken = reply.result?.result?.value;
  if (taken === undefined) throw new Error(`no coverage from the Worker: ${JSON.stringify(reply)}`);
  return JSON.parse(taken) as Record<string, FileCoverage>;
}

/**
 * Reads the counters out of the Worker behind `inspectorPort` and hands them to Vitest. Call
 * it before the Worker stops: the counters go with it.
 */
export async function collectRelayCoverage(inspectorPort: number): Promise<void> {
  const store = globalThis as unknown as Record<string, Record<string, FileCoverage> | undefined>;
  const collected = (store[VITEST_VARIABLE] ??= {});
  Object.assign(collected, await takeFromWorker(inspectorPort));
}
