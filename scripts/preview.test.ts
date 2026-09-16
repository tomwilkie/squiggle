import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { previewAlias, workerName } from './previewAlias.mjs';
import { previewUrls } from './previewUrls.mjs';

const NAME: string = workerName();

describe('the Worker name', () => {
  it('is the one wrangler.jsonc gives', () => {
    expect(readFileSync('wrangler.jsonc', 'utf8')).toContain(`"name": "${NAME}"`);
  });

  it('refuses to guess when the config does not say plainly', () => {
    expect(() => workerName('{}')).toThrow(/found 0/);
    expect(() => workerName('"name": "a"\n"name": "b"')).toThrow(/found 2/);
  });
});

describe('a preview alias', () => {
  it('passes an ordinary branch name through', () => {
    expect(previewAlias('main')).toBe('main');
    expect(previewAlias('add-a-timer')).toBe('add-a-timer');
  });

  it('flattens everything an alias may not contain', () => {
    expect(previewAlias('claude/pages-to-workers-41kzzr')).toBe('claude-pages-to-workers-41kzzr');
    expect(previewAlias('Feature/Big_Fix #2')).toBe('feature-big-fix-2');
  });

  it('makes sure it begins with a letter', () => {
    expect(previewAlias('2026-redesign')).toBe('b-2026-redesign');
    expect(previewAlias('-leading')).toBe('leading');
  });

  it('keeps the whole hostname inside a DNS label', () => {
    const alias = previewAlias('x'.repeat(200));
    expect(`${alias}-${NAME}`.length).toBeLessThanOrEqual(63);
  });

  it('never ends on a dash, even after truncating', () => {
    const branch = `${'a'.repeat(63 - 1 - NAME.length - 1)}-tail`;
    const alias = previewAlias(branch);
    expect(alias.endsWith('-')).toBe(false);
    expect(alias).toMatch(/^[a-z][a-z0-9-]*$/);
  });

  it('says so rather than uploading under a nonsense name', () => {
    expect(() => previewAlias('///')).toThrow(/no usable alias/);
    expect(() => previewAlias('')).toThrow(/no usable alias/);
  });
});

describe('reading the URLs wrangler recorded', () => {
  const entry = (extra: Record<string, unknown>) =>
    JSON.stringify({ type: 'version-upload', version: 1, ...extra });

  it('takes the alias URL and the versioned one', () => {
    const ndjson = [
      entry({ preview_url: 'https://old-squiggle.example.workers.dev' }),
      entry({
        preview_url: 'https://abc1234-squiggle.example.workers.dev',
        preview_alias_url: 'https://my-branch-squiggle.example.workers.dev',
      }),
    ].join('\n');
    // The last upload wins: a re-run appends rather than replacing.
    expect(previewUrls(ndjson)).toEqual({
      alias: 'https://my-branch-squiggle.example.workers.dev',
      version: 'https://abc1234-squiggle.example.workers.dev',
    });
  });

  it('ignores the other things wrangler writes to the same file', () => {
    const ndjson = [
      JSON.stringify({ type: 'deploy', version: 1, targets: ['https://elsewhere'] }),
      entry({ preview_url: 'https://abc1234-squiggle.example.workers.dev' }),
      '',
    ].join('\n');
    expect(previewUrls(ndjson).version).toBe('https://abc1234-squiggle.example.workers.dev');
  });

  it('falls back to the versioned URL when no alias was recorded', () => {
    const ndjson = entry({ preview_url: 'https://abc1234-squiggle.example.workers.dev' });
    expect(previewUrls(ndjson).alias).toBe('https://abc1234-squiggle.example.workers.dev');
  });

  it('falls back to the alias when only that was recorded', () => {
    const ndjson = entry({ preview_alias_url: 'https://my-branch-squiggle.example.workers.dev' });
    expect(previewUrls(ndjson)).toEqual({
      alias: 'https://my-branch-squiggle.example.workers.dev',
      version: 'https://my-branch-squiggle.example.workers.dev',
    });
  });

  it('says so rather than posting an empty link', () => {
    expect(() => previewUrls('')).toThrow(/no version-upload/);
  });

  /* An upload that succeeds and records no URL at all means preview URLs are
     off for the Worker; the message has to point there rather than at this
     script, which is where the last one sent me. */
  it('names what wrangler did record when there is no URL in it', () => {
    const ndjson = entry({ worker_name: 'squiggle', version_id: 'abc' });
    expect(() => previewUrls(ndjson)).toThrow(/worker_name, version_id/);
    expect(() => previewUrls(ndjson)).toThrow(/preview_urls/);
  });
});
