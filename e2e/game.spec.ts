import { expect, test, type Page } from '@playwright/test';
import { GamePage } from './gamePage';
import { FINISHED_FOR_MS } from '../src/controller/storage';
import { DIFFICULTIES } from '../src/model/difficulties';
import { wordScore } from '../src/model/scoring';

/** A 4x4 grid with a nine-letter word, so every opening shape shows up. */
const SEED = 20260231;

/** Boards from older codes, like the ones here, have blanked-out squares, so the drag tests work out where to aim. */
function squareOfFour(puzzle: { size: number; grid: readonly (string | null)[] }): number[] {
  const { size, grid } = puzzle;
  for (let cell = 0; cell < size * size; cell++) {
    if (cell % size === size - 1 || Math.floor(cell / size) === size - 1) continue;
    const corners = [cell, cell + 1, cell + size, cell + size + 1];
    if (corners.every((corner) => grid[corner] !== null)) return corners;
  }
  throw new Error('no 2x2 block of letters on this grid');
}

function wholeRow(puzzle: { size: number; grid: readonly (string | null)[] }): number[] {
  const { size, grid } = puzzle;
  for (let row = 0; row < size; row++) {
    const cells = Array.from({ length: size }, (_, column) => row * size + column);
    if (cells.every((cell) => grid[cell] !== null)) return cells;
  }
  throw new Error('no unbroken row of letters on this grid');
}

test.describe('a grid', () => {
  test('deals the grid its code names, and starts empty', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);

    await expect(page.locator('[data-cell]')).toHaveCount(puzzle.grid.filter(Boolean).length);
    expect(await game.boardLetters()).toBe(puzzle.grid.join(''));
    await game.expectFound(0, puzzle.required.length);
    expect(await game.spent()).toBe(0);
    await expect(page.locator('#ladder')).toContainText('more and');
  });

  test('takes a typed word, once', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    const word = puzzle.required[0];

    await game.type(word);
    await game.expectFound(1, puzzle.required.length);
    await expect(page.locator(`[data-slot="found"]`)).toHaveCount(1);

    await game.type(word);
    await expect(game.note).toContainText('Already found');
    await game.expectFound(1, puzzle.required.length);
  });

  test('tells a non-word from a word that is not on the grid', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    await game.type('zzzz');
    await expect(game.note).toContainText('dictionary');
    await game.type('quiz');
    await expect(game.note).toContainText('not on this grid');
  });

  test('highlights the path as you type', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    const word = puzzle.required[puzzle.required.length - 1];

    for (const letter of word.slice(0, 3)) await page.keyboard.press(letter);
    expect(await game.lit()).toBe(3);
    await expect(game.word).toHaveText(word.slice(0, 3).toUpperCase());

    await page.keyboard.press('Escape');
    expect(await game.lit()).toBe(0);
  });

  test('counts a bonus word separately from the list', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    const bonus = [...puzzle.bonus][0];

    await game.type(bonus);
    // On your own tile as a quiet aside, and off the bar entirely (UX-19).
    await expect(game.tally).toHaveAttribute('data-bonus', '1');
    await expect(page.locator('#stat-bonus')).toHaveText('1 bonus');
    await game.expectFound(0, puzzle.required.length);
  });
});

test.describe('tracing', () => {
  test('takes a dragged word', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    await game.drag(puzzle.paths.get(puzzle.required[1]) ?? []);
    await game.expectFound(1, puzzle.required.length);
  });

  test('does not pick up the neighbours on a corner-to-corner drag', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    const [topLeft, , , bottomRight] = squareOfFour(puzzle);
    const start = await game.tile(topLeft).boundingBox();
    const end = await game.tile(bottomRight).boundingBox();
    if (!start || !end) throw new Error('no tiles');

    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.mouse.move(start.x + start.width + 3, start.y + start.height + 3);
    await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2);
    expect(await game.lit()).toBe(2);
    await page.mouse.up();
  });

  test('collects every tile on a fast drag across a row', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    const row = wholeRow(puzzle);
    const start = await game.centre(row[0]);
    const end = await game.centre(row[row.length - 1]);

    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y); // one event
    expect(await game.lit()).toBe(row.length);
    await page.mouse.up();
  });

  test('joins the letters with a line drawn off the size of the tiles', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('expert', SEED);
    const [topLeft, , , bottomRight] = squareOfFour(puzzle);
    const start = await game.centre(topLeft);
    const end = await game.centre(bottomRight);

    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y);
    const line = await page.evaluate(() => {
      const tile = document.querySelector<HTMLElement>('[data-cell]:not([data-lit])');
      // Two lines share the svg — yours and the other player's — so this asks
      // for yours by name rather than taking whichever is painted first.
      const polyline = document.querySelector('[data-trace] polyline[data-line="own"]');
      if (!tile || !polyline) return null;
      return {
        tile: tile.offsetWidth,
        stroke: Number.parseFloat(getComputedStyle(polyline).strokeWidth),
      };
    });
    await page.mouse.up();
    if (!line) throw new Error('no line');
    // Fat enough to read as a joined-up path: 0.3 of the tile it runs between,
    // never below the 11px it used to be at every size, and never above the
    // 20px where a diagonal starts eating the tiles it passes (UX-12), where
    // all three figures are worked out.
    expect(line.stroke).toBeCloseTo(Math.min(20, Math.max(11, line.tile * 0.3)), 1);
  });

  test('lights only the word just found', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    await game.type(puzzle.required[0]);
    await game.type(puzzle.required[1]);
    expect(await game.flashed()).toBeLessThanOrEqual(puzzle.required[1].length);
    await page.waitForTimeout(600);
    expect(await game.flashed()).toBe(0);
  });

  test('flashes a word already found amber, not red', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    const word = puzzle.required[0];

    await game.type(word);
    // Let the find's own flash go out, so what is on screen is the second try.
    await page.waitForTimeout(600);
    await game.type(word);

    await expect(game.note).toContainText('Already found');
    expect(await game.flashedAs('known')).toBe(word.length);
    expect(await game.flashedAs('miss')).toBe(0);
  });

  test('keeps red for a word the player got wrong', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    const tooShort = puzzle.required[0].slice(0, 3);

    await game.type(tooShort);

    await expect(game.note).toContainText('Too short');
    expect(await game.flashedAs('miss')).toBe(tooShort.length);
    expect(await game.flashedAs('known')).toBe(0);
  });
});

test.describe('turning the board', () => {
  test('re-lays the tiles and keeps everything with them', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    const upright = await game.boardLetters();

    await game.turn('right');
    const turned = await game.boardLetters();
    expect(turned).not.toBe(upright);
    await expect(page.locator('[data-cell]')).toHaveCount(puzzle.grid.filter(Boolean).length);

    // The letters stay upright: the board is not left sitting under a rotation.
    const transform = await page.evaluate(() => {
      const stage = document.querySelector('[data-cell]')?.parentElement?.parentElement;
      return stage ? getComputedStyle(stage).transform : 'none';
    });
    expect(transform).toBe('none');

    await game.type(puzzle.required[0]);
    await game.expectFound(1, puzzle.required.length);

    // Shift-click is the only way back: there is one turn button, not a pair.
    await game.turn('left');
    expect(await game.boardLetters()).toBe(upright);
  });

  test('offers one button, with the way back on the label', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);
    const button = page.locator('#turn-button');
    await expect(button).toHaveCount(1);
    await expect(button).toHaveAttribute('aria-label', /shift-click/i);
    await expect(button).toHaveAttribute('title', /shift-click/i);
  });

  test('carries the letters round upright instead of flipping them at the end', async ({
    page,
  }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    /* The turn is started inside the page so sampling begins on the first
       frame of the animation rather than a round trip later. */
    const frames = await page.evaluate<{ stage: number; letter: number }[]>(async () => {
      const angleOf = (element: Element) =>
        (() => {
          const m = new DOMMatrixReadOnly(getComputedStyle(element).transform);
          return (Math.atan2(m.b, m.a) * 180) / Math.PI;
        })();
      const tile = document.querySelector('[data-cell]');
      if (!tile) throw new Error('no tiles');
      const stage = tile.parentElement?.parentElement;
      if (!stage) throw new Error('no stage');
      const out: { stage: number; letter: number }[] = [];
      const started = performance.now();
      document.querySelector<HTMLElement>('#turn-button')?.click();
      await new Promise<void>((done) => {
        const tick = () => {
          const spin = angleOf(stage);
          // What the eye sees of the glyph: the stage's turn plus the tile's own.
          out.push({ stage: spin, letter: spin + angleOf(tile) });
          if (performance.now() - started < 320) requestAnimationFrame(tick);
          else done();
        };
        requestAnimationFrame(tick);
      });
      return out;
    });

    // The board really does turn...
    expect(Math.max(...frames.map((f) => Math.abs(f.stage)))).toBeGreaterThan(45);
    // ...while every letter rides it out upright, so nothing snaps at the end.
    const worst = Math.max(...frames.map((f) => Math.abs(f.letter)));
    expect(worst).toBeLessThan(1);
  });
});

test.describe('help', () => {
  test('arrives in tiers, counts what is left, and fades spent letters', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    const words = puzzle.required;
    /* One word of each length class is kept out of play, so there is always
       something left to check the opening shapes against. */
    const held = [
      words.find((w) => w.length <= 5),
      words.find((w) => w.length >= 6 && w.length <= 8),
      words.find((w) => w.length >= 9),
    ].filter((word): word is string => word !== undefined);
    const gotten = new Set<string>();
    const owed = (attribute: 'starts' | 'uses') =>
      words.reduce(
        (total, word) =>
          total +
          (gotten.has(word)
            ? 0
            : attribute === 'starts'
              ? 1
              : (puzzle[attribute].get(word)?.length ?? 0)),
        0,
      );
    const usedUp = () =>
      puzzle.grid.filter(
        (letter, cell) =>
          letter !== null &&
          words.every((word) => gotten.has(word) || !puzzle.uses.get(word)?.includes(cell)),
      ).length;
    const playUpTo = async (target: number) => {
      for (const word of words) {
        if (gotten.size >= target) break;
        if (gotten.has(word) || held.includes(word)) continue;
        await game.type(word);
        gotten.add(word);
      }
    };

    expect(await game.sumOf('starts')).toBe(0);

    await playUpTo(Math.ceil(words.length / 3));
    expect(await game.sumOf('starts')).toBe(owed('starts'));
    expect(await game.sumOf('uses')).toBe(0);
    expect(await game.spent()).toBe(usedUp());

    await playUpTo(Math.ceil(words.length / 2));
    expect(await game.sumOf('uses')).toBe(owed('uses'));
    expect(await game.spent()).toBe(usedUp());
    await expect(page.locator('#progress-label')).not.toContainText('half points');

    await playUpTo(Math.ceil((words.length * 2) / 3));
    const slots = await page.locator('[data-slot], li').allTextContents();
    const shapes: [string, string | undefined, (word: string) => string][] = [
      ['short', held.find((w) => w.length <= 5), (w) => w[0] + '•'.repeat(w.length - 1)],
      [
        'longer',
        held.find((w) => w.length >= 6 && w.length <= 8),
        (w) => w.slice(0, 2) + '•'.repeat(w.length - 2),
      ],
      [
        'longest',
        held.find((w) => w.length >= 9),
        (w) => `${w.slice(0, 2)}${'•'.repeat(w.length - 4)}${w.slice(-2)}`,
      ],
    ];
    for (const [kind, word, shape] of shapes) {
      expect(word, `a ${kind} word to check`).toBeTruthy();
      if (word) expect(slots).toContain(shape(word));
    }
    // The openings are out, so what is left on the board is worth half (PLAY-21).
    await expect(page.locator('#progress-label')).toContainText('half points');
    await expect(page.locator('#ladder')).toHaveCount(0);
  });

  test('reveals a short word by tracing it out', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);

    await page.click('#reveal-button');
    await page.waitForTimeout(170);
    const lit = await game.lit();
    expect(lit).toBeGreaterThanOrEqual(1);
    expect(lit).toBeLessThanOrEqual(3);

    await expect(page.locator('[data-slot="given"]')).toHaveCount(1);
    const given = (await page.locator('[data-slot="given"]').textContent()) ?? '';
    expect(given.length).toBeLessThanOrEqual(6);
    expect(puzzle.required).toContain(given);
    await game.expectFound(1, puzzle.required.length);
    await expect(page.locator('#progress-label')).toContainText('1 revealed');

    // One word a grid: the button spends itself, and says why rather than
    // reading as broken (PLAY-23).
    const reveal = page.locator('#reveal-button');
    await expect(reveal).toBeDisabled();
    await expect(reveal).toHaveAttribute('title', 'You have had your one reveal on this grid');
    await reveal.click({ force: true });
    await page.waitForTimeout(170);
    await expect(page.locator('[data-slot="given"]')).toHaveCount(1);
    await game.expectFound(1, puzzle.required.length);
  });

  /* Hints were taken out (PLAY-24): the button is gone, not merely disabled. */
  test('offers no hint', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);
    await expect(page.locator('#hint-button')).toHaveCount(0);
    await expect(page.locator('#progress-label')).toHaveText(/^0 of \d+$/);
  });

  test('lists everything once you give up', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    await page.click('#giveup-button');
    await expect(page.locator('[data-slot="exposed"]')).toHaveCount(puzzle.required.length);
    await expect(page.locator('#status-panel')).toContainText('Grid revealed');
    await expect(page.locator('#finish')).toContainText('The rest are in the list');
    await expect(page.locator('#score')).toContainText('0 points');
  });
});

/** A word on this grid that WordNet has a gloss for: not every word has one. */
async function definedWord(puzzle: { required: readonly string[] }): Promise<string> {
  const { define } = await import('../src/model/definitions');
  const word = puzzle.required.find((candidate) => define(candidate) !== null);
  expect(word, 'a defined word on this grid').toBeTruthy();
  return word ?? '';
}

/** Does the dialog sit over any square of the grid it has just traced on? */
function coversTheBoard(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const dialog = document.querySelector('#definition');
    if (!dialog) return false;
    const over = dialog.getBoundingClientRect();
    return [...document.querySelectorAll('[data-cell]')].some((tile) => {
      const square = tile.getBoundingClientRect();
      return (
        square.left < over.right &&
        square.right > over.left &&
        square.top < over.bottom &&
        square.bottom > over.top
      );
    });
  });
}

test.describe('definitions', () => {
  test('a word you have found says what it means, in a dialog clear of the board', async ({
    page,
  }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('easy', 7);
    const word = await definedWord(puzzle);
    if (!word) return;
    const { define } = await import('../src/model/definitions');
    const meaning = define(word);

    await game.type(word);
    await page.locator('[data-slot="found"]').first().click();

    const dialog = page.getByRole('dialog', { name: `What ${word} means` });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(word);
    await expect(dialog).toContainText(meaning?.text.replace(/…$/, '') ?? '');
    await expect(dialog).toContainText(meaning?.partOfSpeech ?? '');
    expect(await game.lit()).toBeGreaterThan(0); // traced on the board as well

    /* The click that opens it draws the word across the grid, so the dialog
       must leave the grid alone (UX-23). */
    await page.locator('[data-cell]').first().scrollIntoViewIfNeeded();
    expect(await coversTheBoard(page)).toBe(false);

    await page.click('#definition button');
    await expect(dialog).toHaveCount(0);
  });

  test('the dismiss, Escape and a click elsewhere all put it away', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('easy', 7);
    const word = await definedWord(puzzle);
    if (!word) return;

    await game.type(word);
    const slot = page.locator('[data-slot="found"]').first();
    const dialog = page.getByRole('dialog', { name: `What ${word} means` });

    await slot.click();
    await expect(dialog).toBeVisible();
    /* The tagline, because nothing is listening on it: the wordmark beside it
       counts taps towards the developer menu (ARCH-4), so clicking there is a
       gesture rather than a click elsewhere. */
    await page.locator('header p').click();
    await expect(dialog).toHaveCount(0);

    await slot.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('typing stays live, and Escape does one thing at a time', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('easy', 7);
    const word = await definedWord(puzzle);
    if (!word) return;

    await game.type(word);
    await page.locator('[data-slot="found"]').first().click();
    const dialog = page.getByRole('dialog', { name: `What ${word} means` });
    await expect(dialog).toBeVisible();

    // Wait out the trace the click drew, so the readout is the typing's own.
    await expect.poll(() => game.lit(), { timeout: 5000 }).toBe(0);
    await page.keyboard.press('q');
    await expect(game.word).toHaveText('Q');
    await expect(dialog).toBeVisible();

    // The first Escape is the dialog's; the word being typed survives it.
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(game.word).toHaveText('Q');

    /* With the dialog gone, Escape is the board's again. The readout falls
       back to the last verdict rather than going blank, so what says the
       typing was cleared is that the Q has gone. */
    await page.keyboard.press('Escape');
    await expect(game.word).not.toHaveText('Q');
  });
});

test.describe('the theme', () => {
  test('follows the device until told otherwise, then sticks', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('easy', 7);
    const stamped = () => page.evaluate(() => document.documentElement.dataset.theme ?? 'system');
    const ground = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    expect(await stamped()).toBe('system');
    const systemGround = await ground();

    await page.click('#theme-toggle');
    expect(await stamped()).toBe('light');

    await page.click('#theme-toggle');
    expect(await stamped()).toBe('dark');
    const darkGround = await ground();
    expect(darkGround).not.toBe(systemGround); // the tokens really swapped

    await page.reload();
    await game.ready();
    expect(await stamped()).toBe('dark');
    expect(await ground()).toBe(darkGround);

    await page.click('#theme-toggle');
    expect(await stamped()).toBe('system');
    expect(await ground()).toBe(systemGround);
  });
});

/** What a stubbed share sheet was handed. */
interface SharedPayload {
  readonly title: string;
  readonly text: string;
  readonly url: string;
}

/**
 * A browser with a share sheet (UX-17). Playwright's Chromium has no
 * `navigator.share`, which is what makes the clipboard fallback the default
 * here, so the sheet is stubbed — and whatever went into it is left on the
 * window to read back.
 */
async function stubShareSheet(page: Page, answer: 'accepts' | 'dismisses'): Promise<void> {
  await page.addInitScript((how: string) => {
    const log: SharedPayload[] = [];
    Object.assign(window, { sharedPayloads: log });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: (data: SharedPayload) => {
        log.push(data);
        if (how === 'accepts') return Promise.resolve();
        const dismissed = new Error('Share canceled');
        dismissed.name = 'AbortError';
        return Promise.reject(dismissed);
      },
    });
  }, answer);
}

function sharedPayloads(page: Page): Promise<SharedPayload[]> {
  return page.evaluate(
    () => (window as unknown as { sharedPayloads: SharedPayload[] }).sharedPayloads,
  );
}

test.describe('the chrome across the top', () => {
  test('carries the four controls with the wordmark', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    // New game, share, how to play and the theme, in that order, in the header
    // rather than scattered over two rows and the board (UX-21).
    const ids = await page.evaluate(() =>
      [...document.querySelectorAll('header button[id]')].map((button) => button.id),
    );
    expect(ids).toEqual(['new-grid', 'share-button', 'help-button', 'theme-toggle']);
    await expect(page.locator('#squiggle')).toHaveText('SquiggleGB');
    await expect(page.locator('header p')).toContainText('British spelling');
  });

  test('flies the Union Flag behind the GB badge', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    const badge = page.locator('#gb-badge');
    const flag = page.locator('#gb-badge svg');
    await expect(badge).toHaveText('GB');
    // The flag is what the badge is drawn on, not something it says (UX-25).
    await expect(flag).toHaveAttribute('aria-hidden', 'true');

    const pill = await badge.boundingBox();
    const field = await flag.boundingBox();
    if (!pill || !field) throw new Error('the badge is not on screen');
    // It fills the pill corner to corner rather than sitting inside it.
    for (const side of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(field[side] - pill[side]), side).toBeLessThan(0.5);
    }
    /* And the pill is twice as wide as it is tall, which is the flag's own
       ratio, so what fills it is not stretched to get there. */
    expect(pill.width / pill.height).toBeGreaterThan(1.9);
    expect(pill.width / pill.height).toBeLessThan(2.1);
  });

  test('keeps the flag the same three colours in either theme', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    /* Every other colour on the screen comes from a token and swaps with the
       theme. The flag's three do not, muted or otherwise: the badge is one
       thing in both themes (UX-26). Read resolved, so wiring one to a token or
       to `currentColor` fails here rather than passing on the source reading
       right. */
    const painted = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('#gb-badge svg > path')].map((path) => {
          const style = getComputedStyle(path);
          return `${style.fill} ${style.stroke}`;
        }),
      );

    const light = await painted();
    expect(light.length).toBeGreaterThan(0);
    await page.click('#theme-toggle'); // system to light
    await page.click('#theme-toggle'); // light to dark
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
    expect(await painted()).toEqual(light);
  });

  test('draws the badge and the flag from the same pastel field', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    /* The field is written twice — `--flag-navy` in the stylesheet, for the
       letters and the fallback under the drawing, and a literal on the path in
       `UnionFlag`, because an SVG presentation attribute takes no `var()`. This
       is what stops the two drifting apart when the badge is next re-tuned. */
    const [named, painted] = await page.evaluate(() => {
      const badge = document.querySelector('#gb-badge');
      if (!badge) return ['', ''];
      const field = badge.querySelector('svg > path');
      const swatch = document.createElement('span');
      swatch.style.color = getComputedStyle(badge).getPropertyValue('--flag-navy').trim();
      badge.append(swatch);
      const named = getComputedStyle(swatch).color;
      swatch.remove();
      return [named, field ? getComputedStyle(field).fill : ''];
    });

    expect(named).toMatch(/^rgb/);
    expect(painted).toBe(named);
  });

  test('says only Share on the share control, and names no grid code', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    /* The code names the board completely, which is what makes it a share
       link; it is no use as a label, so the button says what pressing it
       does and the code stays in the URL and the help dialog (UX-21). */
    await expect(page.locator('#share-button')).toContainText('Share');
    expect(await page.locator('#share-button').textContent()).not.toContain(SEED.toString(36));
    await expect(page.locator('#stat-code')).toHaveCount(0);

    // The menu behind it is untouched.
    await page.click('#share-button');
    await expect(page.locator('#share-link')).toBeVisible();
    await expect(page.locator('#start-match')).toBeVisible();
  });

  test('leaves the level to the tick in the New game menu', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    const medium = DIFFICULTIES.find((option) => option.id === 'medium');
    if (!medium) throw new Error('no medium level');
    await expect(page.locator('#difficulty-label')).toHaveCount(0);
    await expect(page.getByText(medium.blurb)).toBeHidden();
    expect(await game.level()).toBe('Medium');
  });

  test('keeps clear of the corner ribbon', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    const ribbon = await page.locator('#github-corner').boundingBox();
    if (!ribbon) throw new Error('no corner ribbon');
    /* The wordmark is measured by its letters rather than its box: below the
       breakpoint it is a line of its own, the full width of the header, with
       the letters centred well clear of the ribbon. */
    const mark = await page.evaluate(() => {
      const heading = document.querySelector('h1');
      if (!heading) return null;
      const range = document.createRange();
      range.selectNodeContents(heading);
      const { x, y, width, height } = range.getBoundingClientRect();
      return { x, y, width, height };
    });
    const boxes: Record<string, { x: number; y: number; width: number; height: number } | null> = {
      wordmark: mark,
    };
    for (const id of ['new-grid', 'share-button', 'help-button', 'theme-toggle']) {
      boxes[id] = await page.locator(`#${id}`).boundingBox();
    }
    for (const [name, box] of Object.entries(boxes)) {
      if (!box) throw new Error(`${name} is not on screen`);
      const apart =
        box.x >= ribbon.x + ribbon.width ||
        box.x + box.width <= ribbon.x ||
        box.y >= ribbon.y + ribbon.height ||
        box.y + box.height <= ribbon.y;
      expect(apart, `${name} overlaps the ribbon`).toBe(true);
    }
  });

  test('fits the header on the screen at phone width', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);
    const width = await page.evaluate(() => window.innerWidth);

    for (const id of ['new-grid', 'share-button', 'help-button', 'theme-toggle']) {
      const box = await page.locator(`#${id}`).boundingBox();
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);

    // Wide enough for the row, the controls sit on the wordmark's own line.
    test.skip(width < 700, 'the row stacks below the breakpoint');
    const mark = await page.locator('#squiggle').boundingBox();
    const menu = await page.locator('#new-grid').boundingBox();
    expect(mark?.y ?? 0).toBeLessThan((menu?.y ?? 0) + (menu?.height ?? 0));
    expect(menu?.y ?? 0).toBeLessThan((mark?.y ?? 0) + (mark?.height ?? 0));
  });

  test('opens both menus inside the screen', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);
    const width = await page.evaluate(() => window.innerWidth);

    for (const [trigger, menu] of [
      ['#new-grid', '#new-game-menu'],
      ['#share-button', '#share-menu'],
    ]) {
      await page.click(trigger);
      const box = await page.locator(menu).boundingBox();
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
      await page.keyboard.press('Escape');
    }
  });
});

test.describe('sharing and saving', () => {
  test('copies a link to the grid, and plays a pasted code', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    await page.click('#share-button');
    await page.click('#share-link');
    await expect(page.locator('#share-url')).toHaveValue(
      new RegExp(`#medium-${SEED.toString(36)}$`),
    );

    await page.click('#help-button');
    await page.fill('#code-input', 'easy-1ii');
    await page.click('#code-form button[type="submit"]');
    await game.ready('easy-1ii');
    await expect(page).toHaveURL(/#easy-1ii$/);
  });

  test('hands the link to the platform share sheet where there is one', async ({ page }) => {
    await stubShareSheet(page, 'accepts');
    const game = new GamePage(page);
    await game.open('medium', SEED);

    // The label says what pressing it does (UX-17).
    await page.click('#share-button');
    await expect(page.locator('#share-link')).toContainText('Share this board');
    await page.click('#share-link');

    const [shared] = await sharedPayloads(page);
    expect(shared.url).toMatch(new RegExp(`#medium-${SEED.toString(36)}$`));
    // A bare link says nothing about where it goes, so the payload is named.
    expect(shared.title).toContain('Squiggle');
    expect(shared.text.length).toBeGreaterThan(0);

    // The sheet took it, so nothing was copied and no dialog was opened.
    await expect(page.locator('#share-url')).toBeHidden();
    expect(await page.locator('#toast').allTextContents()).not.toContain('Link copied');
  });

  test('says nothing at all when the share sheet is dismissed', async ({ page }) => {
    await stubShareSheet(page, 'dismisses');
    const game = new GamePage(page);
    await game.open('medium', SEED);

    await page.click('#share-button');
    await page.click('#share-link');
    expect(await sharedPayloads(page)).toHaveLength(1);

    /* Dismissing is an answer rather than a failure: it must not fall through
       to the clipboard, and it must say nothing (UX-17). */
    await expect(page.locator('#share-url')).toBeHidden();
    expect(await page.locator('#toast').allTextContents()).not.toContain('Link copied');
  });

  test('shares the invite as a match starts, and again from the wait', async ({ page }) => {
    await stubShareSheet(page, 'accepts');
    const game = new GamePage(page);
    await game.open('medium', SEED);

    await page.click('#share-button');
    await page.click('#share-link');
    await page.click('#share-button');
    await page.click('#start-match');
    await expect(page.locator('#match-waiting')).toBeVisible();

    const [board, invite] = await sharedPayloads(page);
    // Starting a match sends the invite in the same gesture.
    expect(invite.url).toMatch(/#medium-[a-z0-9]+\/[a-z0-9]+$/);
    // An invite to play somebody is not the same message as a board on its own.
    expect(invite.text).not.toBe(board.text);
    expect(invite.title).not.toBe(board.title);

    // The waiting screen offers the same sheet rather than a copy.
    await expect(page.locator('#invite-copy')).toHaveText('Share');
    await page.click('#invite-copy');
    await expect.poll(async () => (await sharedPayloads(page)).length).toBe(3);
  });

  test('offers the board and a match from the same place', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    // Nothing until it is asked for, and both ways in are here.
    await expect(page.locator('#share-menu')).toHaveCount(0);
    await page.click('#share-button');
    await expect(page.locator('#share-link')).toBeVisible();
    await expect(page.locator('#start-match')).toBeVisible();
    await expect(page.locator('#leave-match')).toHaveCount(0);

    // Escape closes it without disturbing the grid underneath.
    await page.keyboard.press('Escape');
    await expect(page.locator('#share-menu')).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`#medium-${SEED.toString(36)}$`));

    /* A match deals a board of its own rather than carrying on with the one
       being studied, and keeps it hidden until the other player arrives — so
       there is no grid on screen here, only the link to send (PLAY-20). This
       project has no relay beside it, so the wait is a permanent one. */
    await page.click('#share-button');
    await page.click('#start-match');
    await expect(page).toHaveURL(/#medium-[a-z0-9]+\/[a-z0-9]+$/);
    await expect(page).not.toHaveURL(new RegExp(`#medium-${SEED.toString(36)}/`));
    await expect(page.locator('#match-waiting')).toBeVisible();
    await expect(page.locator('[data-cell]')).toHaveCount(0);
    const dealt = await game.dealtCode();
    expect(dealt).not.toBe(GamePage.code('medium', SEED));

    // In a match the menu offers the way out instead of the way in.
    await page.click('#share-button');
    await expect(page.locator('#leave-match')).toBeVisible();
    await expect(page.locator('#start-match')).toHaveCount(0);
    await page.click('#leave-match');
    // The room goes; the board it dealt stays, to play on your own.
    await expect(page).toHaveURL(/#medium-[a-z0-9]+$/);
    await game.ready(dealt);
    await expect(page.locator('#match-waiting')).toHaveCount(0);
    // On your own the bar is one segment over one tile (UX-19).
    await expect(page.locator('#tally-them')).toHaveCount(0);
    await expect(page.locator('#progress [data-segment]')).toHaveCount(1);
  });

  test('follows a link opened in a tab that is already playing', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);
    await page.evaluate(() => (window.location.hash = '#easy-2zz'));
    await game.ready('easy-2zz');
  });

  test('keeps progress per grid', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    await game.type(puzzle.required[0]);

    await page.reload();
    await game.ready();
    await game.expectFound(1, puzzle.required.length);

    // Another grid must not disturb it.
    await page.goto('/#easy-3aa');
    await game.ready('easy-3aa');
    await page.goto(`/#medium-${SEED.toString(36)}`);
    await game.ready(GamePage.code('medium', SEED));
    await game.expectFound(1, puzzle.required.length);
  });

  /**
   * A bare visit comes back to the last board — unless that board was finished
   * over an hour ago, when it deals a fresh grid at the same level instead
   * (PLAY-31). The clock is faked so the hour can pass in a moment.
   */
  test('deals a fresh grid when the last one was finished a while ago', async ({ page }) => {
    await page.clock.install();
    await page.clock.resume();
    const game = new GamePage(page);
    await game.open('medium', SEED);
    const code = GamePage.code('medium', SEED);
    await page.click('#giveup-button');
    await expect(page.locator('#status-panel')).toContainText('Grid revealed');

    // Inside the hour a bare visit still comes back to the finished board.
    await page.goto('/');
    await game.ready(code);
    await expect(page.locator('#status-panel')).toContainText('Grid revealed');

    await page.clock.fastForward(FINISHED_FOR_MS + 1000);
    await page.goto('/');
    await game.ready();
    const dealt = await game.waitForNewCode(code);
    expect(dealt).toMatch(/^medium-/);
    await game.expectFound(0, GamePage.puzzleForHash(dealt).required.length);
    await expect(page.locator('#status-panel')).not.toContainText('Grid revealed');
  });
});

test.describe('starting a new grid', () => {
  test('lists every level, with the one being played ticked', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    // The tick is the only place the level is named, so the menu is where a
    // player — and this spec — goes to read it (UX-21).
    await expect(page.locator('#new-game-menu')).toHaveCount(0);

    await page.click('#new-grid');
    await expect(page.locator('#new-game-menu')).toBeVisible();
    for (const option of DIFFICULTIES) {
      const item = page.locator(`[data-diff="${option.id}"]`);
      await expect(item).toContainText(option.label);
      await expect(item).toContainText(option.blurb);
      await expect(item).toHaveAttribute('aria-checked', String(option.id === 'medium'));
    }

    // It hangs off a control in the middle of the page, and the blurbs are a
    // line of prose each: at phone width it must still be on the screen.
    const box = await page.locator('#new-game-menu').boundingBox();
    const width = await page.evaluate(() => window.innerWidth);
    expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
  });

  test('deals a grid at the level picked, and another at the level ticked', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    await game.newGame('hard');
    await game.waitForNewCode(GamePage.code('medium', SEED));
    await expect(page).toHaveURL(/#hard-[a-z0-9]+$/);
    await expect(page.locator('[data-cell]')).toHaveCount(25);
    expect(await game.level()).toBe('Hard');
    const dealt = await game.dealtCode();

    // The ticked level is how you ask for another grid at the same level.
    await game.newGame('hard');
    await game.waitForNewCode(dealt);
    await expect(page).toHaveURL(/#hard-[a-z0-9]+$/);
    expect(await game.level()).toBe('Hard');
  });

  test('closes on Escape, keeping a half-typed word', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    const word = puzzle.required[puzzle.required.length - 1];

    for (const letter of word.slice(0, 3)) await page.keyboard.press(letter);
    await page.click('#new-grid');
    await expect(page.locator('#new-game-menu')).toBeVisible();

    // The board takes Escape too, and clears what you have typed with it.
    await page.keyboard.press('Escape');
    await expect(page.locator('#new-game-menu')).toHaveCount(0);
    await expect(game.word).toHaveText(word.slice(0, 3).toUpperCase());
    expect(await game.lit()).toBe(3);
    await expect(page).toHaveURL(new RegExp(`#medium-${SEED.toString(36)}$`));
  });

  test('closes when you point somewhere else', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    await page.click('#new-grid');
    await expect(page.locator('#new-game-menu')).toBeVisible();
    await page.click('header h1');
    await expect(page.locator('#new-game-menu')).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`#medium-${SEED.toString(36)}$`));
  });

  test('puts the clock back to nothing', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('easy', 7);

    // Let the clock run on a little, so a carried-over one would show.
    await expect.poll(() => game.clock(), { timeout: 8000 }).toBeGreaterThanOrEqual(2);

    await game.newGame('easy');
    await game.waitForNewCode(GamePage.code('easy', 7));
    // The grid on screen is the old one for as long as the new one takes to
    // build, so give the clock that long to come back to zero.
    await expect.poll(() => game.clock(), { timeout: 3000 }).toBeLessThanOrEqual(1);
  });

  test("does not inherit the last grid's progress", async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('easy', 7);
    await game.type(puzzle.required[0]);
    await page.click('#giveup-button');
    await expect(page.locator('#finish')).toBeVisible();

    await game.newGame('easy');
    await game.waitForNewCode(GamePage.code('easy', 7));

    await expect(page.locator('#finish')).toHaveCount(0);
    await expect(page.locator('[data-slot="exposed"]')).toHaveCount(0);
    await expect(game.progress).toHaveAttribute('data-found', '0');
    await expect(page.locator('#progress-label')).toHaveText(/^0 of \d+$/);
  });
});

test.describe('finishing', () => {
  test('clears the grid and fades it away', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('easy', 4242);
    for (const word of puzzle.required) await game.type(word);

    await game.expectFound(puzzle.required.length, puzzle.required.length);
    await expect(page.locator('#status-panel')).toContainText('Grid cleared');
    // One segment, and it fills the bar.
    await expect(page.locator('#progress [data-segment="mine"]')).toHaveAttribute(
      'style',
      /width: 100%/,
    );
    expect(await game.spent()).toBe(puzzle.grid.filter(Boolean).length);

    /* Every word found cold, so the score is the curve over the whole list and
       nothing besides — no word counts twice (PLAY-17). The last third of the
       list goes in after the openings have come out, and those finds are worth
       half (PLAY-21). Worked out here rather than asked of the model. */
    const opensAt = Math.ceil(puzzle.required.length * (2 / 3));
    const expected = puzzle.required.reduce((sum, word, index) => {
      const full = wordScore(word.length);
      return sum + (index >= opensAt ? Math.ceil(full / 2) : full);
    }, 0);
    await expect(page.locator('#score')).toContainText(`${String(expected)} points`);
  });
});

/* A finished board can be played again from the Share menu (UX-24), which on
   your own is a fresh grid at the same level and nothing else (PLAY-27). */
test.describe('a rematch', () => {
  test('is in the Share menu only after the board is finished', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('easy', 4242);

    // Nothing to play again while the board is still being played.
    await page.click('#share-button');
    await expect(page.locator('#share-link')).toBeVisible();
    await expect(page.locator('#rematch')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('#share-menu')).toHaveCount(0);

    await page.click('#giveup-button');
    await expect(page.locator('#finish')).toBeVisible();

    await page.click('#share-button');
    await expect(page.locator('#rematch')).toBeVisible();
    // First in the menu: after a finish it is what the menu is opened for.
    const items = await page
      .locator('#share-menu button[id]')
      .evaluateAll((nodes) => nodes.map((node) => node.id));
    expect(items[0]).toBe('rematch');
  });

  test('deals a fresh grid at the same level, with nothing carried over', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('easy', 4242);
    await game.type(puzzle.required[0]);
    // Let the clock run on, so a board that inherited one would show it.
    await expect.poll(() => game.clock(), { timeout: 8000 }).toBeGreaterThanOrEqual(2);
    await page.click('#giveup-button');
    await expect(page.locator('#finish')).toBeVisible();

    await page.click('#share-button');
    await page.click('#rematch');

    const again = await game.waitForNewCode(GamePage.code('easy', 4242));
    expect(again).toMatch(/^easy-/);
    await game.ready(again);
    // The same level, which is what makes it a rematch rather than a new game.
    expect(await game.level()).toBe('Easy');
    // And clean: no ending, no words, and the clock back to nothing (PLAY-15).
    await expect(page.locator('#finish')).toHaveCount(0);
    await expect(game.progress).toHaveAttribute('data-found', '0');
    await expect.poll(() => game.clock(), { timeout: 3000 }).toBeLessThanOrEqual(1);
  });
});

test.describe('links out', () => {
  test('the corner sits on the page corner and points at the source', async ({ page }) => {
    const game = new GamePage(page);
    await page.goto('/');
    await game.ready();

    const corner = page.locator('#github-corner');
    await expect(corner).toHaveAttribute('href', 'https://github.com/tomwilkie/squiggle');

    // Flush to the page's own top left, not the centred column's: the ribbon
    // is a diagonal, so anything else leaves it cut off mid-air. The left edge
    // of the page is the edge of the screen; the right edge is not, where a
    // browser keeps its controls in a strip down that side (UX-28).
    const box = await corner.boundingBox();
    expect(box?.x).toBe(0);
    expect(box?.y).toBe(0);
  });

  test('the footer credits Squaredle with a link to it', async ({ page }) => {
    const game = new GamePage(page);
    await page.goto('/');
    await game.ready();

    const link = page.locator('footer a', { hasText: 'Squaredle' });
    await expect(link).toHaveAttribute('href', 'https://squaredle.app');
    await expect(page.locator('footer')).toContainText('A Squaredle-style word hunt.');
  });
});

test.describe('every difficulty', () => {
  for (const [id, size] of [
    ['easy', 3],
    ['medium', 4],
    ['hard', 5],
    ['expert', 6],
  ] as const) {
    test(`${id} builds a ${String(size)}x${String(size)} grid`, async ({ page }) => {
      const game = new GamePage(page);
      await page.goto('/');
      await game.ready();
      await game.newGame(id);
      await game.ready();
      await expect(page.locator('[data-cell]')).toHaveCount(size * size);
    });
  }

  test('leaves room either side of the board to scroll from', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('hard', 99);
    const width = await page.evaluate(() => window.innerWidth);
    test.skip(width >= 900, 'the gutters are for the single-column layout');

    const board = await page.evaluate(() => {
      const tile = document.querySelector('[data-cell]');
      const box = tile?.parentElement?.getBoundingClientRect();
      if (!tile || !box) return null;
      return {
        left: box.left,
        right: window.innerWidth - box.right,
        tile: tile.getBoundingClientRect().width,
      };
    });
    // The board takes every gesture that starts on it, so there has to be page
    // either side of it to scroll from.
    expect(board?.left ?? 0).toBeGreaterThanOrEqual(36);
    expect(board?.right ?? 0).toBeGreaterThanOrEqual(36);
    // ...without shrinking the letters to nothing.
    expect(board?.tile ?? 0).toBeGreaterThanOrEqual(40);
  });

  test('does not scroll sideways, even mid-turn', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('hard', 99);
    const overflow = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.click('#turn-button');
    await page.waitForTimeout(150);
    expect(await overflow()).toBeLessThanOrEqual(0);
  });
});

test.describe('at the narrowest phone', () => {
  // 320px is the narrowest width worth supporting, and narrower than either
  // project's own viewport. The trace overlay once kept the SVG default 300px
  // box here and pushed the page 24px sideways on every grid (#92).
  test.use({ viewport: { width: 320, height: 640 } });

  for (const id of ['easy', 'medium', 'hard', 'expert'] as const) {
    test(`${id} does not scroll sideways`, async ({ page }) => {
      const game = new GamePage(page);
      await game.open(id, 99);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

/**
 * Taps on one element: by finger where the device has one and by mouse where it
 * has not, so the gesture is exercised the way each project would meet it.
 *
 * The wordmark is the one element in the page carrying a gesture: five taps on
 * it inside two seconds open the developer menu (ARCH-4). A spec that wants a
 * click somewhere harmless — dismissing a dialog by pointing elsewhere, say —
 * wants the tagline or the footer, not the title.
 */
async function tapOn(page: Page, selector: string, times: number, gapMs = 0): Promise<void> {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} is not on screen`);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const byFinger = await page.evaluate(() => navigator.maxTouchPoints > 0);
  for (let tap = 0; tap < times; tap++) {
    if (tap > 0 && gapMs > 0) await page.waitForTimeout(gapMs);
    if (byFinger) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  }
}

/** The wordmark, which is the one thing the gesture counts taps on. */
const tapWordmark = (page: Page, times: number, gapMs = 0): Promise<void> =>
  tapOn(page, 'header h1', times, gapMs);

test.describe('the developer menu (ARCH-3)', () => {
  /** One of the two ways in; five taps on the wordmark is the other. */
  const CHORD = 'Control+Alt+KeyD';

  test('stays out of the page until the chord opens it', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);
    await expect(page.locator('#dev-menu')).toHaveCount(0);

    await page.keyboard.press(CHORD);
    await expect(page.locator('#dev-menu')).toBeVisible();
    // The same chord shuts it, and shutting it takes it back out of the page.
    await page.keyboard.press(CHORD);
    await expect(page.locator('#dev-menu')).toHaveCount(0);

    // Nothing of it reaches the word being entered: Ctrl and Alt are the two
    // things every keystroke useEntry listens for has neither of.
    await expect(game.word).toHaveText('');
  });

  test('does nothing behind the help dialog', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    await page.click('#help-button');
    await expect(page.locator('dialog[open]')).toBeVisible();
    await page.keyboard.press(CHORD);
    await expect(page.locator('#dev-menu')).toHaveCount(0);
  });

  test('steps a find back off the board, and the save with it', async ({ page }) => {
    const game = new GamePage(page);
    const puzzle = await game.open('medium', SEED);
    const [first, second] = puzzle.required;

    await game.type(first);
    await game.type(second);
    await game.expectFound(2, puzzle.required.length);

    await page.keyboard.press(CHORD);
    await page.click('#dev-undo');
    await game.expectFound(1, puzzle.required.length);
    await expect(page.locator('[data-slot="found"]')).toHaveCount(1);

    /* The save follows the screen back rather than being left a find ahead of
       it — and the stack itself is not saved, so a reloaded grid has nothing
       behind it to step back to. */
    await page.reload();
    await game.ready(GamePage.code('medium', SEED));
    await game.expectFound(1, puzzle.required.length);
    await page.keyboard.press(CHORD);
    await expect(page.locator('#dev-undo')).toBeDisabled();
  });

  test('opens on five taps of the wordmark', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);
    await expect(page.locator('#dev-menu')).toHaveCount(0);

    await tapWordmark(page, 5);
    await expect(page.locator('#dev-menu')).toBeVisible();

    // And the way out is the button, which is the whole point of the gesture.
    await page.click('#dev-close');
    await expect(page.locator('#dev-menu')).toHaveCount(0);
  });

  test('does not open on taps too slow to be the gesture', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    await tapWordmark(page, 5, 700);
    await expect(page.locator('#dev-menu')).toHaveCount(0);
  });

  test('leaves no trace of itself behind a couple of taps', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);
    const wordmark = page.locator('header h1');

    await tapWordmark(page, 2);
    await expect(page.locator('#dev-menu')).toHaveCount(0);
    await expect(game.note).not.toContainText('Developer');

    /* Nothing in the markup says the wordmark does anything either: no role,
       no tab stop, no label, no data attribute to notice. */
    const hints = await wordmark.evaluate((node) =>
      node.getAttributeNames().filter((name) => name !== 'class' && name !== 'id'),
    );
    expect(hints).toEqual([]);
    // And the title is still a title: it can be selected and read.
    await expect(wordmark).not.toHaveCSS('user-select', 'none');
    await expect(wordmark).toContainText('Squiggle');
  });

  test('counts only the taps that land on the wordmark itself', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    /* The handler is on the heading, not on the row the chrome shares with it
       (UX-21), so a drumming anywhere else in the header adds up to nothing. */
    await tapOn(page, 'header p', 5);
    await expect(page.locator('#dev-menu')).toHaveCount(0);

    // And the controls beside the wordmark are untouched by any of it.
    await page.click('#help-button');
    await expect(page.locator('dialog[open]')).toBeVisible();
  });
});

test.describe('typography', () => {
  /**
   * The serif belongs to the wordmark and to nothing else (UX-20). This reads
   * the rules rather than the screen because a countdown, a waiting screen and
   * a paused board are never on a solo grid, and the rule is where the
   * decision lives in any case.
   */
  test('declares the serif for the wordmark alone', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    const serifRules = await page.evaluate(() => {
      const selectors: string[] = [];
      const walk = (rules: CSSRuleList): void => {
        for (const rule of Array.from(rules)) {
          if (rule instanceof CSSStyleRule) {
            if (rule.style.getPropertyValue('font-family').includes('--font-display'))
              selectors.push(rule.selectorText);
          } else if (rule instanceof CSSGroupingRule) walk(rule.cssRules);
        }
      };
      for (const sheet of Array.from(document.styleSheets)) {
        // The web fonts arrive as a Google sheet, which is not ours to read.
        try {
          walk(sheet.cssRules);
        } catch {
          continue;
        }
      }
      return selectors;
    });

    // A sweep that found nothing would pass by saying nothing.
    expect(serifRules.length).toBeGreaterThan(0);
    const strays = await page.evaluate(
      (selectors) =>
        selectors.filter((selector) => !document.querySelector('header h1')?.matches(selector)),
      serifRules,
    );
    expect(strays).toEqual([]);
  });

  /**
   * And what is on screen resolves that way too. The web fonts are attached
   * after first paint, so these assert the stack an element resolves to rather
   * than waiting for a face to arrive.
   */
  test('resolves every heading but the wordmark to the UI stack', async ({ page }) => {
    const game = new GamePage(page);
    await game.open('medium', SEED);

    await expect(page.locator('header h1')).toHaveCSS('font-family', /Newsreader/);
    // The dotted masks only line up in a fixed-width face, so the chips keep it.
    await expect(page.locator('[data-slot]').first()).toHaveCSS('font-family', /monospace/);

    await page.click('#help-button');
    const heading = page.locator('dialog h2');
    await expect(heading).toHaveCSS('font-family', /Archivo/);
    await expect(heading).not.toHaveCSS('font-family', /Newsreader/);
    await expect(page.locator('dialog code')).toHaveCSS('font-family', /monospace/);
    await page.click('#help-close');

    // A finished board announces itself in the status head (UX-19).
    await page.click('#giveup-button');
    const announcement = page.locator('#progress-title');
    await expect(announcement).toHaveCSS('font-family', /Archivo/);
    await expect(announcement).not.toHaveCSS('font-family', /Newsreader/);
  });
});
