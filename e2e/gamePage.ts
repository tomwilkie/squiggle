import { expect, type Locator, type Page } from '@playwright/test';
import { formatGridCode, parseGridCode } from '../src/model/code';
import { difficultyById } from '../src/model/difficulties';
import { generate } from '../src/model/generator';
import type { Cell, DifficultyId, Puzzle } from '../src/model/types';

/** Drives the page, so the specs read as play rather than as selectors. */
export class GamePage {
  /** The one progress bar, which carries the figures as attributes (UX-19). */
  readonly progress: Locator;
  /** Your own tile under the bar: words, score and any bonus words. */
  readonly tally: Locator;
  readonly note: Locator;
  readonly word: Locator;

  constructor(readonly page: Page) {
    this.progress = page.locator('#progress');
    this.tally = page.locator('#tally-you');
    this.note = page.locator('#readout-note');
    this.word = page.locator('#readout-word');
  }

  /**
   * The puzzle a fragment names. Starting a match deals a board the spec did
   * not choose (PLAY-20), so the only way to know what is on it is to read the
   * code back out of the URL and build it the way the page did.
   */
  static puzzleForHash(hash: string): Puzzle {
    const ref = parseGridCode(hash);
    if (!ref) throw new Error(`no grid code in ${hash}`);
    return GamePage.puzzleFor(ref.difficultyId, ref.seed);
  }

  static puzzleFor(difficultyId: DifficultyId, seed: number): Puzzle {
    const puzzle = generate(difficultyById(difficultyId), seed);
    if (!puzzle) throw new Error(`no grid for ${difficultyId}-${String(seed)}`);
    return puzzle;
  }

  /** The grid code as it goes in the fragment. */
  static code(difficultyId: DifficultyId, seed: number): string {
    return formatGridCode({ difficultyId, seed });
  }

  /**
   * The link the help dialog offers, which is where a spec reads the code of
   * the grid on screen (UX-21).
   *
   * The code came off the screen with the rest of the chrome, so nothing
   * prints it any more; the field is built from the game the page is
   * rendering rather than from the fragment, so it changes when the grid
   * does rather than when the URL does. It is in the page whether the dialog
   * is open or not, and neither `toHaveValue` nor `inputValue` asks for it
   * to be visible.
   */
  get shareUrl(): Locator {
    return this.page.locator('#share-url');
  }

  /** Matches a fragment naming this grid, with or without a room on the end. */
  static fragment(code: string): RegExp {
    return new RegExp(`#${code}(/|$)`);
  }

  async open(difficultyId: DifficultyId, seed: number): Promise<Puzzle> {
    await this.page.goto(`/#${formatGridCode({ difficultyId, seed })}`);
    await this.ready(GamePage.code(difficultyId, seed));
    return GamePage.puzzleFor(difficultyId, seed);
  }

  /**
   * Waits for a grid to be on screen. Pass the code when a particular one is
   * expected: changing only the fragment is not a page load, so the tiles of
   * the grid before it are still there to be found.
   */
  async ready(code?: string): Promise<void> {
    await this.page.locator('[data-cell]').first().waitFor();
    if (code) await expect(this.shareUrl).toHaveValue(GamePage.fragment(code));
  }

  /** The code of the grid the page is rendering, as `medium-c28w7`. */
  async dealtCode(): Promise<string> {
    const value = await this.shareUrl.inputValue();
    // The field holds the whole link, and `parseGridCode` reads the first
    // word-and-number it finds, which in a URL is the scheme and the host.
    const ref = parseGridCode(value.slice(value.indexOf('#') + 1));
    if (!ref) throw new Error(`no grid code in ${value}`);
    return formatGridCode(ref);
  }

  /**
   * The level the board on screen was dealt at, read off the tick in the New
   * game menu — the only place the page names it (UX-21).
   */
  async level(): Promise<string> {
    await this.page.click('#new-grid');
    const ticked = this.page.locator('[role="menuitemradio"][aria-checked="true"] b');
    const label = (await ticked.textContent()) ?? '';
    await this.page.keyboard.press('Escape');
    await expect(this.page.locator('#new-game-menu')).toHaveCount(0);
    return label;
  }

  tile(cell: Cell): Locator {
    return this.page.locator(`[data-cell="${String(cell)}"]`);
  }

  /** The middle of a tile, which is where a drag aims. */
  async centre(cell: Cell): Promise<{ x: number; y: number }> {
    const box = await this.tile(cell).boundingBox();
    if (!box) throw new Error(`tile ${String(cell)} is not on screen`);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  async type(word: string): Promise<void> {
    for (const letter of word) await this.page.keyboard.press(letter);
    await this.page.keyboard.press('Enter');
    await this.page.waitForTimeout(60);
  }

  async drag(cells: readonly Cell[]): Promise<void> {
    const middles: { x: number; y: number }[] = [];
    for (const cell of cells) middles.push(await this.centre(cell));
    const [first, ...rest] = middles;
    await this.page.mouse.move(first.x, first.y);
    await this.page.mouse.down();
    for (const point of rest) await this.page.mouse.move(point.x, point.y);
    await this.page.mouse.up();
    await this.page.waitForTimeout(60);
  }

  /** Lit tiles, whatever lit them: a trace in progress or a word just played. */
  async lit(): Promise<number> {
    return this.page.locator('[data-lit="true"], [data-flash]').count();
  }

  async flashed(): Promise<number> {
    return this.page.locator('[data-flash]').count();
  }

  /** Tiles flashing one particular verdict: a hit, a known word, or a miss. */
  async flashedAs(kind: 'hit' | 'known' | 'miss'): Promise<number> {
    return this.page.locator(`[data-flash="${kind}"]`).count();
  }

  async foundCount(): Promise<number> {
    return Number((await this.progress.getAttribute('data-found')) ?? '0');
  }

  /** The clock in whole seconds, from the "1:07" the status panel prints. */
  async clock(): Promise<number> {
    const text = (await this.page.locator('#stat-time').textContent()) ?? '0:00';
    const [minutes, seconds] = text.split(':');
    return Number(minutes) * 60 + Number(seconds);
  }

  /**
   * Deals a grid from the New game menu, at the level named — the ticked one
   * included, which is how you ask for another grid at the level you are on
   * (UX-18).
   */
  async newGame(difficultyId: DifficultyId): Promise<void> {
    await this.page.click('#new-grid');
    await this.page.click(`[data-diff="${difficultyId}"]`);
  }

  /** Waits for a different grid to take over from the one on screen. */
  async waitForNewCode(previous: string): Promise<string> {
    await expect(this.shareUrl).not.toHaveValue(GamePage.fragment(previous));
    return this.dealtCode();
  }

  /** One button turns clockwise; shift-click sends it the other way. */
  async turn(direction: 'left' | 'right'): Promise<void> {
    await this.page.click('#turn-button', direction === 'left' ? { modifiers: ['Shift'] } : {});
    await this.page.waitForTimeout(420);
  }

  async boardLetters(): Promise<string> {
    return (await this.page.locator('[data-cell]').allTextContents()).join('').toLowerCase();
  }

  async sumOf(attribute: 'starts' | 'uses'): Promise<number> {
    return this.page.evaluate(
      (name) =>
        [...document.querySelectorAll('[data-cell]')].reduce(
          (total, tile) => total + Number((tile as HTMLElement).dataset[name] ?? 0),
          0,
        ),
      attribute,
    );
  }

  async spent(): Promise<number> {
    return this.page.locator('[data-spent="true"]').count();
  }

  /** What the bar says has been found, by both players in a match. */
  async expectFound(count: number, total: number): Promise<void> {
    await expect(this.progress).toHaveAttribute('data-found', String(count));
    await expect(this.progress).toHaveAttribute('data-total', String(total));
  }
}
