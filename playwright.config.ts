import { defineConfig, devices } from '@playwright/test';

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
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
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
});
