import { expect, test } from '@playwright/test';
import { GamePage } from './gamePage';

test('two players race the same board', async ({ browser }) => {
  const puzzle = GamePage.puzzleFor('easy', 4242);
  const [a, b] = [await browser.newContext(), await browser.newContext()];
  const [tom, beth] = [await a.newPage(), await b.newPage()];

  // Started the way a player starts one, rather than by a hand-built URL.
  await tom.goto(`/#${GamePage.code('easy', 4242)}`);
  await new GamePage(tom).ready(GamePage.label('easy', 4242));
  await tom.click('#share-button');
  await tom.click('#start-match');
  await expect(tom).toHaveURL(/\/[a-z0-9]+$/);

  const url = new URL(tom.url()).hash;
  await beth.goto(`/${url}`);
  await expect(tom.locator('#scoreboard')).toBeVisible();
  await expect(beth.locator('#scoreboard')).toBeVisible();

  // Two players, both live.
  await expect(tom.locator('#scoreboard')).toHaveAttribute('data-status', 'live');
  await expect(tom.locator('[data-you="yes"]')).toBeVisible();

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

  // Two finds between them, so the board has moved for both.
  await expect(tom.locator('#stat-found')).toHaveText(`2/${String(puzzle.required.length)}`);
  await expect(beth.locator('#stat-found')).toHaveText(`2/${String(puzzle.required.length)}`);
});

test("the other player's word plays itself out on your board", async ({ browser }) => {
  const puzzle = GamePage.puzzleFor('easy', 90210);
  const [a, b] = [await browser.newContext(), await browser.newContext()];
  const [tom, beth] = [await a.newPage(), await b.newPage()];

  await tom.goto(`/#${GamePage.code('easy', 90210)}`);
  await new GamePage(tom).ready(GamePage.label('easy', 90210));
  await tom.click('#share-button');
  await tom.click('#start-match');

  await beth.goto(`/${new URL(tom.url()).hash}`);
  await expect(tom.locator('#scoreboard')).toHaveAttribute('data-status', 'live');
  await expect(beth.locator('#scoreboard')).toHaveAttribute('data-status', 'live');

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
  await new GamePage(tom).ready(GamePage.label('easy', 90210));
  await expect(tom.locator('#scoreboard')).toHaveAttribute('data-status', 'live');
  await expect(tom.locator('[data-slot="found"][data-owner="theirs"]')).toHaveText([word]);
  await tom.waitForTimeout(800);
  expect(await tom.locator('[data-rival="true"]').count()).toBe(0);
});
