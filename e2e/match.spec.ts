import { expect, test, type Page } from '@playwright/test';
import { GamePage } from './gamePage';

/** Starts a match the way a player does, and hands back the invite fragment. */
async function startMatch(page: Page): Promise<string> {
  await page.goto(`/#${GamePage.code('easy', 4242)}`);
  await new GamePage(page).ready(GamePage.label('easy', 4242));
  await page.click('#share-button');
  await page.click('#start-match');
  await expect(page).toHaveURL(/#[a-z]+-[a-z0-9]+\/[a-z0-9]+$/);
  return new URL(page.url()).hash;
}

test('two players race the same board', async ({ browser }) => {
  const [a, b] = [await browser.newContext(), await browser.newContext()];
  const [tom, beth] = [await a.newPage(), await b.newPage()];

  // Started the way a player starts one, rather than by a hand-built URL.
  const url = await startMatch(tom);
  // Which board it is was decided by the page, not by this spec (R36).
  const puzzle = GamePage.puzzleForHash(url);

  await beth.goto(`/${url}`);
  await expect(tom.locator('#tally-them')).toBeVisible();
  await expect(beth.locator('#tally-them')).toBeVisible();

  // Two players, both live.
  await expect(tom.locator('#status-panel')).toHaveAttribute('data-status', 'live');
  await expect(tom.locator('#tally-you')).toBeVisible();

  const first = puzzle.required[0];
  const second = puzzle.required[1];

  await new GamePage(tom).type(first);
  // It lands on both screens, marked as whose it is.
  await expect(tom.locator(`[data-slot="found"][data-owner="mine"]`)).toHaveText([first]);
  await expect(beth.locator(`[data-slot="found"][data-owner="theirs"]`)).toHaveText([first]);

  await new GamePage(beth).type(second);
  await expect(beth.locator('[data-owner="mine"]')).toHaveText([second]);

  /* Once a word is on your screen as theirs, typing it is an ordinary
     duplicate — "too slow" belongs to the moment you actually lost a race,
     which is the relay suite's to prove, not the browser's. */
  await new GamePage(beth).type(first);
  await expect(beth.locator('#readout-note')).toContainText('Already found');
  await expect(beth.locator('[data-owner="theirs"]')).toHaveText([first]);

  // Two finds between them, so the bar has moved for both.
  await new GamePage(tom).expectFound(2, puzzle.required.length);
  await new GamePage(beth).expectFound(2, puzzle.required.length);

  /* And it is cut in two: a word each, yours drawn first on whichever screen
     it is read, so the tile beside it and the segment agree (R48). */
  for (const page of [tom, beth]) {
    await expect(page.locator('#progress [data-segment="mine"]')).toHaveAttribute(
      'data-words',
      '1',
    );
    await expect(page.locator('#progress [data-segment="theirs"]')).toHaveAttribute(
      'data-words',
      '1',
    );
    await expect(page.locator('#tally-you')).toHaveAttribute('data-words', '1');
    await expect(page.locator('#tally-them')).toHaveAttribute('data-words', '1');
  }

  /* A reload is not a new player: the room keeps a seat for whoever has one,
     so coming back lands on the board rather than back on the wait (R36). */
  await tom.reload();
  await new GamePage(tom).ready();
  await expect(tom.locator('#match-waiting')).toHaveCount(0);
  await new GamePage(tom).expectFound(2, puzzle.required.length);
});

test('deals a new board and hides it until the other player joins', async ({ browser }) => {
  const [a, b] = [await browser.newContext(), await browser.newContext()];
  const [tom, beth] = [await a.newPage(), await b.newPage()];
  const board = new GamePage(tom);

  await tom.goto(`/#${GamePage.code('easy', 4242)}`);
  await board.ready(GamePage.label('easy', 4242));
  // Study the board a while, which is the head start this is here to stop.
  await expect.poll(() => board.clock(), { timeout: 8000 }).toBeGreaterThanOrEqual(2);

  await tom.click('#share-button');
  await tom.click('#start-match');

  // A match opens a grid neither of them has seen, not the one on screen.
  await expect(tom.locator('#stat-code')).not.toHaveText(GamePage.label('easy', 4242));
  const url = new URL(tom.url()).hash;
  const puzzle = GamePage.puzzleForHash(url);

  // Hidden, and hidden for real: no letters in the DOM to read out of it.
  await expect(tom.locator('#match-waiting')).toBeVisible();
  await expect(tom.locator('[data-cell]')).toHaveCount(0);
  await expect(tom.locator('#groups')).toHaveCount(0);
  const longest = [...puzzle.required].sort((x, y) => y.length - x.length)[0];
  expect((await tom.content()).toLowerCase()).not.toContain(longest);

  // The link to send is the thing on the screen.
  await expect(tom.locator('#invite-url')).toHaveValue(new RegExp(`${url.slice(1)}$`));

  // Nothing to play: typing a word on the board does not reach the game.
  await new GamePage(tom).type(puzzle.required[0]);
  await expect(tom.locator('#readout-word')).toHaveCount(0);

  // And the clock is not running while nobody can see the letters.
  await tom.waitForTimeout(2500);
  expect(await board.clock()).toBe(0);

  await beth.goto(`/${url}`);

  // Both see it now, and it is the same board.
  await expect(tom.locator('#match-waiting')).toHaveCount(0);
  await new GamePage(tom).ready();
  await new GamePage(beth).ready();
  expect(await new GamePage(tom).boardLetters()).toBe(await new GamePage(beth).boardLetters());

  // The clock starts when the match does, from zero.
  expect(await board.clock()).toBeLessThanOrEqual(1);
  await expect.poll(() => board.clock(), { timeout: 5000 }).toBeGreaterThanOrEqual(1);
});

test('lets a player who is stood up play the board on their own', async ({ browser }) => {
  const context = await browser.newContext();
  const tom = await context.newPage();

  const url = await startMatch(tom);
  await expect(tom.locator('#match-waiting')).toBeVisible();

  await tom.click('#waiting-leave');

  // The room is dropped, the board they were waiting on is theirs to play.
  await expect(tom).toHaveURL(new RegExp(`${url.split('/')[0].slice(1)}$`));
  await new GamePage(tom).ready();
  await expect(tom.locator('#match-waiting')).toHaveCount(0);
  // Nobody to play against, so the bar comes back to one segment and one tile.
  await expect(tom.locator('#tally-them')).toHaveCount(0);
  await expect(tom.locator('#status-panel')).toHaveAttribute('data-status', 'solo');

  const puzzle = GamePage.puzzleForHash(url);
  await new GamePage(tom).type(puzzle.required[0]);
  await new GamePage(tom).expectFound(1, puzzle.required.length);
});

test("the other player's word plays itself out on your board", async ({ browser }) => {
  const [a, b] = [await browser.newContext(), await browser.newContext()];
  const [tom, beth] = [await a.newPage(), await b.newPage()];

  // Starting a match deals a fresh grid (R41), so the board is read back from
  // the page rather than being the one this spec opened.
  const url = await startMatch(tom);
  const puzzle = GamePage.puzzleForHash(url);

  await beth.goto(`/${url}`);
  await expect(tom.locator('#status-panel')).toHaveAttribute('data-status', 'live');
  await expect(beth.locator('#status-panel')).toHaveAttribute('data-status', 'live');

  const word = puzzle.required[0];
  const route = puzzle.paths.get(word);
  if (!route) throw new Error(`no route for ${word}`);

  await new GamePage(beth).type(word);

  /* It walks across Tom's board the way a swipe does — in their grey rather
     than the amber of his own trace — and then the board takes it back. */
  await expect(tom.locator('[data-rival="true"]')).toHaveCount(route.length);
  await expect(tom.locator('[data-rival="true"]')).toHaveCount(0);
  await expect(tom.locator('[data-slot="found"][data-owner="theirs"]')).toHaveText([word]);

  // Beth swiped it herself, so it is never played back at her.
  expect(await beth.locator('[data-rival="true"]').count()).toBe(0);

  /* A reload is handed the whole round as history, and animates none of it: a
     phone coming back from being locked must not replay the match. */
  await tom.reload();
  await new GamePage(tom).ready();
  await expect(tom.locator('#status-panel')).toHaveAttribute('data-status', 'live');
  await expect(tom.locator('[data-slot="found"][data-owner="theirs"]')).toHaveText([word]);
  await tom.waitForTimeout(800);
  expect(await tom.locator('[data-rival="true"]').count()).toBe(0);
});

test('pausing hides the board for both, and only the pauser can lift it', async ({ browser }) => {
  const [a, b] = [await browser.newContext(), await browser.newContext()];
  const [tom, beth] = [await a.newPage(), await b.newPage()];

  // Starting a match deals a fresh grid (R41), so which board this is has to
  // come from the page afterwards rather than being picked by the spec.
  const url = await startMatch(tom);
  const puzzle = GamePage.puzzleForHash(url);

  await beth.goto(`/${url}`);
  await expect(beth.locator('#status-panel')).toHaveAttribute('data-status', 'live');
  await new GamePage(beth).ready();

  // Solo boards have no pause: there is nobody to hide it from.
  await expect(tom.locator('#pause-button')).toBeVisible();

  await tom.click('#pause-button');

  // Both boards are gone, and gone means gone: no letters left in either page
  // for whoever paused to read while the other is away from the screen.
  for (const page of [tom, beth]) {
    await expect(page.locator('#play-area')).toHaveAttribute('data-paused', 'yes');
    await expect(page.locator('#pause-panel')).toBeVisible();
    await expect(page.locator('[data-cell]')).toHaveCount(0);
    // The word list goes with it: its slots carry lengths and opening letters.
    await expect(page.locator('#groups')).toHaveCount(0);
  }
  await expect(tom.locator('#pause-panel')).toHaveAttribute('data-paused-by', 'you');
  await expect(beth.locator('#pause-panel')).toHaveAttribute('data-paused-by', 'them');

  // Only the pauser's button works — the other player's is there and dead.
  await expect(beth.locator('#resume-button')).toBeDisabled();
  await beth.keyboard.press(puzzle.required[0][0]);
  await expect(beth.locator('#pause-panel')).toBeVisible();

  await tom.click('#resume-button');
  for (const page of [tom, beth]) {
    await expect(page.locator('#play-area')).toHaveAttribute('data-paused', 'no');
    await expect(page.locator('#pause-panel')).toHaveCount(0);
    await expect(page.locator('[data-cell]').first()).toBeVisible();
  }

  // And the board still plays: the pause took nothing off it.
  await new GamePage(tom).type(puzzle.required[0]);
  await expect(beth.locator('[data-slot="found"][data-owner="theirs"]')).toHaveText([
    puzzle.required[0],
  ]);
});

test('a solo board has no pause button', async ({ page }) => {
  await new GamePage(page).open('easy', 4242);
  await expect(page.locator('#pause-button')).toHaveCount(0);
});
