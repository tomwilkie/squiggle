import { defineConfig, devices } from '@playwright/test';

const RELAY_PORT = 4174;
const RELAY = `http://127.0.0.1:${String(RELAY_PORT)}`;

/* The e2e suite runs against a production build, so what is tested is what
   ships. Chromium is preinstalled in this environment. */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'on-first-retry' },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: /match\.spec\.ts/,
    },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: /match\.spec\.ts/ },
    {
      /* A match needs the relay, and `vite preview` has none of it — it would
         serve 200 for the WebSocket path and the game would sit reconnecting
         for ever. So the two-player specs run against the real Worker. */
      name: 'match',
      testMatch: /match\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: RELAY },
    },
  ],
  webServer: [
    {
      /* --host 127.0.0.1 matters: without it Vite binds whatever `localhost`
         resolves to first, which on an IPv6-first CI image is `::1` alone, and
         nothing ever answers on the address below. */
      command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      // Otherwise a server that fails to start does so silently.
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      /* The same build, served by the Worker, so the relay is there to talk
         to. `--persist-to` keeps each run's Durable Object storage to itself:
         without it a room stays full and played from the run before. */
      command: `npm run build && npx wrangler dev --ip 127.0.0.1 --port ${String(RELAY_PORT)} --local --persist-to .wrangler/e2e-${String(Date.now())}`,
      url: RELAY,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
