import { createHash } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

/**
 * A pair of ports of this checkout's own, derived from where it sits on disk.
 *
 * Work split across several agents gives each one a worktree of this
 * repository, and a fixed pair of ports meant two runs met on them. Deriving
 * the pair from the path keeps each checkout out of the others' way, and keeps
 * the same checkout on the same ports from one run to the next. Set
 * `SQUIGGLE_E2E_PORT` to pin it.
 */
const derived =
  4200 + (createHash('sha256').update(process.cwd()).digest().readUInt16BE(0) % 300) * 2;
const SITE_PORT = Number(process.env.SQUIGGLE_E2E_PORT ?? derived);
const RELAY_PORT = SITE_PORT + 1;
const SITE = `http://127.0.0.1:${String(SITE_PORT)}`;
/* The relay is its own Worker now, so the built site has to be told where it
   is. One build serves every project; the others simply never open a socket. */
const RELAY = `ws://127.0.0.1:${String(RELAY_PORT)}`;

/* The e2e suite runs against a production build, so what is tested is what
   ships. Chromium is preinstalled in this environment. */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: SITE, trace: 'on-first-retry' },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: /match\.spec\.ts/,
    },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: /match\.spec\.ts/ },
    {
      /* Same site as every other project — only the relay beside it differs,
         and the build points at it. */
      name: 'match',
      testMatch: /match\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      /* --host 127.0.0.1 matters: without it Vite binds whatever `localhost`
         resolves to first, which on an IPv6-first CI image is `::1` alone, and
         nothing ever answers on the address below. */
      command: `VITE_RELAY_URL=${RELAY} npm run build && npm run preview -- --host 127.0.0.1 --port ${String(SITE_PORT)} --strictPort`,
      url: SITE,
      /* Never reuse. Reuse does not merely share a server: it skips the
         command, and the command is the build — so an already-running preview
         means the suite is run against whatever was built last time, which
         may be another branch entirely. With `--strictPort` a port that is
         somehow still taken now fails the run instead of quietly answering
         for it. */
      reuseExistingServer: false,
      timeout: 180_000,
      // Otherwise a server that fails to start does so silently.
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      /* The relay Worker, beside the site rather than serving it.
         `--persist-to` keeps each run's Durable Object storage to itself:
         without it a room stays full and played from the run before. */
      command: `npx wrangler dev -c worker/wrangler.jsonc --ip 127.0.0.1 --port ${String(RELAY_PORT)} --local --persist-to .wrangler/e2e-${String(Date.now())}`,
      url: `http://127.0.0.1:${String(RELAY_PORT)}/`,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
