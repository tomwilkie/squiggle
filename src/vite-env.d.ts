/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Where the match relay answers, e.g. `wss://squiggle-relay.example.workers.dev`
   * (R30). Unset falls back to the page's own origin. It exists because the
   * relay is a separate Worker: Cloudflare withholds preview URLs from any
   * Worker implementing a Durable Object, and the site wants its own (R24).
   */
  readonly VITE_RELAY_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
