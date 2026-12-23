import { expect, test, type Browser, type Page } from '@playwright/test';
import { GamePage } from './gamePage';

/** Two players, each in a browser context of their own, and their boards. */
async function twoPlayers(browser: Browser): Promise<[GamePage, GamePage]> {
  const [a, b] = [await browser.newContext(), await browser.newContext()];
  return [new GamePage(await a.newPage()), new GamePage(await b.newPage())];
}

/**
 * Checks that a word is nowhere in the board or the word list, whatever stands in their place.
 *
 * The search is the play area and the word panel beside it rather than the whole document: the
 * board a match deals is random (PLAY-20), and the page's own copy — the help dialog, the
 * definition dialog, the footer — holds enough words that one of them is sooner or later the
 * board's longest (#91).
 */
async function expectUnreadable(page: Page, word: string): Promise<void> {
  const game = page.locator('#play-area').locator('..');
  expect((await game.innerHTML()).toLowerCase()).not.toContain(word);
}

/** Starts a match the way a player does, and hands back the invite fragment. */
async function startMatch(board: GamePage): Promise<string> {
  const { page } = board;
  await page.goto(`/#${GamePage.code('easy', 4242)}`);
  await board.ready(GamePage.code('easy', 4242));
  await page.click('#share-button');
  await page.click('#start-match');
  await expect(page).toHaveURL(/#[a-z]+-[a-z0-9]+\/[a-z0-9]+$/);
  return new URL(page.url()).hash;
}

test('two players race the same board', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];

  // Started the way a player starts one, rather than by a hand-built URL.
  const url = await startMatch(tomBoard);
  // Which board it is was decided by the page, not by this spec (PLAY-20).
  const puzzle = GamePage.puzzleForHash(url);

  await beth.goto(`/${url}`);
  await expect(tom.locator('#tally-them')).toBeVisible();
  await expect(beth.locator('#tally-them')).toBeVisible();

  // Two players, both live.
  await expect(tom.locator('#status-panel')).toHaveAttribute('data-status', 'live');
  await expect(tom.locator('#tally-you')).toBeVisible();

  const first = puzzle.required[0];
  const second = puzzle.required[1];

  // Both boards open behind a countdown now (PLAY-22), so wait it out.
  await tomBoard.ready();
  await bethBoard.ready();

  await tomBoard.type(first);
  // It lands on both screens, marked as whose it is.
  await expect(tom.locator(`[data-slot="found"][data-owner="mine"]`)).toHaveText([first]);
  await expect(beth.locator(`[data-slot="found"][data-owner="theirs"]`)).toHaveText([first]);

  await bethBoard.type(second);
  await expect(beth.locator('[data-owner="mine"]')).toHaveText([second]);

  /* Once a word is on your screen as theirs, typing it is an ordinary
     duplicate — "too slow" belongs to the moment you actually lost a race,
     which is the relay suite's to prove, not the browser's. */
  await bethBoard.type(first);
  await expect(beth.locator('#readout-note')).toContainText('Already found');
  await expect(beth.locator('[data-owner="theirs"]')).toHaveText([first]);

  // Two finds between them, so the bar has moved for both.
  await tomBoard.expectFound(2, puzzle.required.length);
  await bethBoard.expectFound(2, puzzle.required.length);

  /* And it is cut in two: a word each, yours drawn first on whichever screen
     it is read, so the tile beside it and the segment agree (UX-19). */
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
     so coming back lands on the board rather than back on the wait (PLAY-20). */
  await tom.reload();
  await tomBoard.ready();
  await expect(tom.locator('#match-waiting')).toHaveCount(0);
  await tomBoard.expectFound(2, puzzle.required.length);
});

test('deals a new board and hides it until the other player joins', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];

  await tom.goto(`/#${GamePage.code('easy', 4242)}`);
  await tomBoard.ready(GamePage.code('easy', 4242));
  // Study the board a while, which is the head start this is here to stop.
  await expect.poll(() => tomBoard.clock(), { timeout: 8000 }).toBeGreaterThanOrEqual(2);

  await tom.click('#share-button');
  await tom.click('#start-match');

  // A match opens a grid neither of them has seen, not the one on screen.
  await expect(tom.locator('#share-url')).not.toHaveValue(
    GamePage.fragment(GamePage.code('easy', 4242)),
  );
  const url = new URL(tom.url()).hash;
  const puzzle = GamePage.puzzleForHash(url);

  // Hidden, and hidden for real: no letters in the DOM to read out of it.
  await expect(tom.locator('#match-waiting')).toBeVisible();
  await expect(tom.locator('[data-cell]')).toHaveCount(0);
  await expect(tom.locator('#groups')).toHaveCount(0);
  const longest = [...puzzle.required].sort((x, y) => y.length - x.length)[0];
  await expectUnreadable(tom, longest);

  // The link to send is the thing on the screen.
  await expect(tom.locator('#invite-url')).toHaveValue(new RegExp(`${url.slice(1)}$`));

  // Nothing to play: typing a word on the board does not reach the game.
  await tomBoard.type(puzzle.required[0]);
  await expect(tom.locator('#readout-word')).toHaveCount(0);

  // And the clock is not running while nobody can see the letters.
  await tom.waitForTimeout(2500);
  expect(await tomBoard.clock()).toBe(0);

  await beth.goto(`/${url}`);

  // Both see it now, and it is the same board.
  await expect(tom.locator('#match-waiting')).toHaveCount(0);
  await tomBoard.ready();
  await bethBoard.ready();
  expect(await tomBoard.boardLetters()).toBe(await bethBoard.boardLetters());

  // The clock starts when the match does, from zero.
  expect(await tomBoard.clock()).toBeLessThanOrEqual(1);
  await expect.poll(() => tomBoard.clock(), { timeout: 5000 }).toBeGreaterThanOrEqual(1);
});

test('lets a player who is stood up play the board on their own', async ({ browser }) => {
  const context = await browser.newContext();
  const tomBoard = new GamePage(await context.newPage());
  const tom = tomBoard.page;

  const url = await startMatch(tomBoard);
  await expect(tom.locator('#match-waiting')).toBeVisible();

  await tom.click('#waiting-leave');

  // The room is dropped, the board they were waiting on is theirs to play.
  await expect(tom).toHaveURL(new RegExp(`${url.split('/')[0].slice(1)}$`));
  await tomBoard.ready();
  await expect(tom.locator('#match-waiting')).toHaveCount(0);
  // Nobody to play against, so the bar comes back to one segment and one tile.
  await expect(tom.locator('#tally-them')).toHaveCount(0);
  await expect(tom.locator('#status-panel')).toHaveAttribute('data-status', 'solo');

  const puzzle = GamePage.puzzleForHash(url);
  await tomBoard.type(puzzle.required[0]);
  await tomBoard.expectFound(1, puzzle.required.length);
});

test("the other player's word plays itself out on your board", async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];

  // Starting a match deals a fresh grid (PLAY-20), so the board is read back from
  // the page rather than being the one this spec opened.
  const url = await startMatch(tomBoard);
  const puzzle = GamePage.puzzleForHash(url);

  await beth.goto(`/${url}`);
  await expect(tom.locator('#status-panel')).toHaveAttribute('data-status', 'live');
  await expect(beth.locator('#status-panel')).toHaveAttribute('data-status', 'live');

  const word = puzzle.required[0];
  const route = puzzle.paths.get(word);
  if (!route) throw new Error(`no route for ${word}`);

  // The boards arrive behind the countdown a match opens with (PLAY-22).
  await tomBoard.ready();
  await bethBoard.ready();

  await bethBoard.type(word);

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
  await tomBoard.ready();
  await expect(tom.locator('#status-panel')).toHaveAttribute('data-status', 'live');
  await expect(tom.locator('[data-slot="found"][data-owner="theirs"]')).toHaveText([word]);
  await tom.waitForTimeout(800);
  expect(await tom.locator('[data-rival="true"]').count()).toBe(0);
});

test('pausing hides the board for both, and only the pauser can lift it', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];

  // Starting a match deals a fresh grid (PLAY-20), so which board this is has to
  // come from the page afterwards rather than being picked by the spec.
  const url = await startMatch(tomBoard);
  const puzzle = GamePage.puzzleForHash(url);

  await beth.goto(`/${url}`);
  await expect(beth.locator('#status-panel')).toHaveAttribute('data-status', 'live');
  await bethBoard.ready();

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
  for (const board of [tomBoard, bethBoard]) {
    await expect(board.page.locator('#play-area')).toHaveAttribute('data-paused', 'no');
    await expect(board.page.locator('#pause-panel')).toHaveCount(0);
    // The board counts itself back in before it comes back (PLAY-22).
    await board.ready();
    await expect(board.page.locator('[data-cell]').first()).toBeVisible();
  }

  // And the board still plays: the pause took nothing off it.
  await tomBoard.type(puzzle.required[0]);
  await expect(beth.locator('[data-slot="found"][data-owner="theirs"]')).toHaveText([
    puzzle.required[0],
  ]);
});

test('a solo board has no pause button', async ({ page }) => {
  await new GamePage(page).open('easy', 4242);
  await expect(page.locator('#pause-button')).toHaveCount(0);
});

/* A match counts itself in — when it starts and when a pause lifts — so
   neither player is handed a board they were not looking at (PLAY-22). The clock
   is driven rather than waited out: five real seconds in every spec is five
   seconds nobody gets back. */
test('counts a match in, with no board to read while it runs', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];
  for (const page of [tom, beth]) {
    await page.clock.install();
    await page.clock.resume();
  }

  const url = await startMatch(tomBoard);
  const puzzle = GamePage.puzzleForHash(url);
  await beth.goto(`/${url}`);

  // Both are counting, and counting down: five is where it starts.
  for (const page of [tom, beth]) {
    await expect(page.locator('#countdown')).toBeVisible();
    await expect(page.locator('#countdown')).toHaveAttribute('data-count', /^[1-5]$/);
    /* Hidden the way the wait and the pause are hidden: no letters in the page
       to read out of devtools, and no slots to plan the round from. */
    await expect(page.locator('[data-cell]')).toHaveCount(0);
    await expect(page.locator('#groups')).toHaveCount(0);
  }
  const longest = [...puzzle.required].sort((x, y) => y.length - x.length)[0];
  await expectUnreadable(tom, longest);

  // Nothing to play with either: typing a word reaches no game.
  await tomBoard.type(puzzle.required[0]);
  await expect(tom.locator('#readout-word')).toHaveCount(0);

  // It counts down rather than sitting on one number.
  await tom.clock.fastForward(2000);
  await expect(tom.locator('#countdown')).toHaveAttribute('data-count', /^[1-3]$/);

  // The last beat is one second, and says so in the singular.
  await tom.clock.fastForward(2000);
  await expect(tom.locator('#countdown')).toHaveAttribute('data-count', '1');
  await expect(tom.locator('#countdown')).toHaveAttribute(
    'aria-label',
    'The board opens in 1 second',
  );

  for (const page of [tom, beth]) await page.clock.fastForward(5000);

  /* Beth's clock was jumped the length of the countdown and no further, and
     the countdown took all of it: none of those seconds are hers. */
  expect(await bethBoard.clock()).toBeLessThanOrEqual(1);

  // Zero is the board, and the word the countdown swallowed was never played.
  for (const board of [tomBoard, bethBoard]) {
    await board.ready();
    await expect(board.page.locator('#countdown')).toHaveCount(0);
    /* The found tile this read went with is gone (UX-19); the bar above the
       grid carries the same two figures. */
    await board.expectFound(0, puzzle.required.length);
  }
});

test('counts the board back in when a pause is lifted', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];
  for (const page of [tom, beth]) {
    await page.clock.install();
    await page.clock.resume();
  }

  const url = await startMatch(tomBoard);
  const puzzle = GamePage.puzzleForHash(url);
  await beth.goto(`/${url}`);
  for (const board of [tomBoard, bethBoard]) {
    await board.page.clock.fastForward(5000);
    await board.ready();
  }

  // Two minutes of play, so the clock has something to hold on to.
  await tomBoard.type(puzzle.required[0]);
  for (const page of [tom, beth]) await page.clock.fastForward(120_000);
  const before = await tomBoard.clock();
  // Whole seconds, and the two minutes started a fraction of one in.
  expect(before).toBeGreaterThanOrEqual(119);

  await tom.click('#pause-button');
  await expect(tom.locator('#pause-panel')).toBeVisible();
  await expect(beth.locator('#pause-panel')).toBeVisible();

  await tom.click('#resume-button');

  /* The board does not simply reappear: it counts back in, on both screens,
     with nothing to read while it does. */
  for (const page of [tom, beth]) {
    await expect(page.locator('#pause-panel')).toHaveCount(0);
    await expect(page.locator('#countdown')).toBeVisible();
    await expect(page.locator('[data-cell]')).toHaveCount(0);
    await expect(page.locator('#groups')).toHaveCount(0);
  }

  for (const page of [tom, beth]) await page.clock.fastForward(5000);
  for (const board of [tomBoard, bethBoard]) {
    await board.ready();
    await expect(board.page.locator('#countdown')).toHaveCount(0);
  }

  // The pause and the count cost the clock nothing, and it runs on afterwards.
  const after = await tomBoard.clock();
  expect(after).toBeGreaterThanOrEqual(before);
  expect(after).toBeLessThanOrEqual(before + 2);

  // The board still plays: neither took anything off it.
  await tomBoard.type(puzzle.required[1]);
  await expect(beth.locator('[data-slot="found"][data-owner="theirs"]')).toHaveText([
    puzzle.required[0],
    puzzle.required[1],
  ]);
});

/* A cleared match says who won where the figures already are, in type nobody
   can miss and in words rather than colour alone (UX-22). The last word lands
   through the relay, so both boards finish on the same claim and each reads its
   own side of the one result. */
test('names the winner on both screens when the grid is cleared', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];

  const url = await startMatch(tomBoard);
  const puzzle = GamePage.puzzleForHash(url);
  await beth.goto(`/${url}`);
  await tomBoard.ready();
  await bethBoard.ready();

  // Tom takes all but the last word, so the scores cannot come out level.
  const words = puzzle.required;
  for (const word of words.slice(0, -1)) await tomBoard.type(word);
  await bethBoard.type(words[words.length - 1]);

  for (const page of [tom, beth]) {
    await expect(page.locator('#status-panel')).toHaveAttribute('data-outcome', 'cleared');
    await expect(page.locator('#finish')).toBeVisible();
  }

  const [mine, theirs] = [tom.locator('#finish'), beth.locator('#finish')];
  await expect(mine).toHaveAttribute('data-result', 'won');
  await expect(theirs).toHaveAttribute('data-result', 'lost');

  // The words carry it, so the colour is only reinforcement.
  await expect(mine).toContainText('You win');
  await expect(theirs).toContainText('They win');

  // Both screens name the same winner and print the same two scores.
  const won = Number(await tom.locator('#tally-you').getAttribute('data-score'));
  const lost = Number(await tom.locator('#tally-them').getAttribute('data-score'));
  expect(won).toBeGreaterThan(lost);
  for (const banner of [mine, theirs]) {
    await expect(banner).toContainText(`${String(won)} points to ${String(lost)}`);
  }

  // Unmissable is the point of it: the verdict is set well clear of the note it
  // replaced, which was the 13px of the socket line above it.
  const size = await mine
    .locator('b')
    .evaluate((node) => Number.parseFloat(getComputedStyle(node).fontSize));
  expect(size).toBeGreaterThanOrEqual(24);
});

/**
 * Whose tile is whose, in colour as well as in words (UX-19).
 *
 * The rule that picks the tile out named the element the label used to be, a
 * `<small>` the fold into one bar had already replaced, so both labels sat in
 * the muted grey and `data-you` styled nothing at all (#74). It is read as a
 * computed colour against a probe of each token, because the class names are
 * hashed and the tokens swap under the two themes.
 */
test('marks your own tally tile out in the accent, in both themes', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];

  const url = await startMatch(tomBoard);
  await beth.goto(`/${url}`);
  await expect(tom.locator('#tally-them')).toBeVisible();
  await expect(beth.locator('#tally-them')).toBeVisible();

  /** The label's colour on each tile, beside what the two tokens resolve to. */
  const labels = (board: GamePage) =>
    board.page.evaluate(() => {
      const label = (tile: string) => {
        const span = [...document.querySelectorAll(`#${tile} b span`)].find((candidate) =>
          ['You', 'Them'].includes(candidate.textContent),
        );
        if (!span) throw new Error(`no label on #${tile}`);
        return getComputedStyle(span).color;
      };
      const probe = (token: string) => {
        const span = document.createElement('span');
        span.style.color = `var(${token})`;
        document.body.append(span);
        const colour = getComputedStyle(span).color;
        span.remove();
        return colour;
      };
      return {
        you: label('tally-you'),
        them: label('tally-them'),
        accent: probe('--accent'),
        muted: probe('--muted'),
      };
    });

  for (const board of [tomBoard, bethBoard]) {
    /* The toggle runs system, then light, then dark, so the first click lands
       on light and the second on dark — the themes this is here to check. */
    for (const theme of ['light', 'dark']) {
      await board.page.click('#theme-toggle');
      await expect
        .poll(() => board.page.evaluate(() => document.documentElement.dataset.theme))
        .toBe(theme);

      const { you, them, accent, muted } = await labels(board);
      // A theme whose tokens had collapsed would pass by saying nothing.
      expect(accent).not.toBe(muted);
      expect(you).toBe(accent);
      expect(them).toBe(muted);
    }
  }
});

/* Giving up in a match concedes it: play ends on both boards and the match goes
   to the player who did not press it, whatever the scores stood at (PLAY-26).
   Both screens are driven here because the whole point of the change is that
   the other player is told. */
test('concedes the match when one of the players gives up', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];

  const url = await startMatch(tomBoard);
  const puzzle = GamePage.puzzleForHash(url);
  await beth.goto(`/${url}`);
  await tomBoard.ready();
  await bethBoard.ready();

  // Tom takes a word, so the player about to give up is the one in the lead.
  const word = puzzle.required[0];
  await tomBoard.type(word);
  await expect(beth.locator('[data-slot="found"][data-owner="theirs"]')).toHaveText([word]);

  /* The button says what it costs and asks twice: the first press arms it and
     changes nothing on either board. */
  const giveUp = tom.locator('#giveup-button');
  await giveUp.click();
  await expect(giveUp).toHaveAttribute('data-arming', 'yes');
  await expect(giveUp).toHaveText('Concede the match?');
  await expect(tom.locator('#finish')).toHaveCount(0);
  await expect(beth.locator('#finish')).toHaveCount(0);

  await giveUp.click();

  // Both boards end, and both lists open: there is nothing left to hunt.
  for (const page of [tom, beth]) {
    await expect(page.locator('#status-panel')).toContainText('Grid revealed');
    await expect(page.locator('[data-slot="exposed"]')).toHaveCount(puzzle.required.length - 1);
  }

  // The win goes to whoever did not give up, though they were behind on points.
  const [his, hers] = [tom.locator('#finish'), beth.locator('#finish')];
  await expect(his).toHaveAttribute('data-result', 'lost');
  await expect(his).toHaveAttribute('data-how', 'conceded');
  await expect(hers).toHaveAttribute('data-result', 'won');
  await expect(hers).toHaveAttribute('data-how', 'conceded');
  await expect(his).toContainText('They win');
  await expect(his).toContainText('You gave up');
  await expect(hers).toContainText('You win');
  await expect(hers).toContainText('They gave up');
  const won = Number(await beth.locator('#tally-you').getAttribute('data-score'));
  const lost = Number(await beth.locator('#tally-them').getAttribute('data-score'));
  // Beth won it on the concession rather than on the points.
  expect(won).toBeLessThan(lost);

  // Neither board takes another word after it.
  await bethBoard.type(puzzle.required[1]);
  await expect(beth.locator('[data-slot="found"]')).toHaveCount(1);

  /* And a player who comes back comes back to a match that is over, the way
     they come back to a paused one: the relay holds the concession. */
  await beth.reload();
  await expect(beth.locator('#finish')).toHaveAttribute('data-result', 'won');
  await expect(beth.locator('#status-panel')).toContainText('Grid revealed');
  await expect(beth.locator('#countdown')).toHaveCount(0);
});

/* A rematch is a fresh board in the same room (PLAY-27), and the room is where
   the other player is: the relay room is keyed by the grid code as well as the
   room code, so both have to be told where the game went. It takes both of them
   (PLAY-32): one player offers and nothing moves, the other accepts and both
   land. */
test('offers a rematch, and takes both players to it once it is accepted', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];

  const url = await startMatch(tomBoard);
  const puzzle = GamePage.puzzleForHash(url);
  const [played, room] = url.slice(1).split('/');

  await beth.goto(`/${url}`);
  await tomBoard.ready();
  await bethBoard.ready();

  // Tom takes a word, so the player about to give up is the one in the lead.
  const word = puzzle.required[0];
  await tomBoard.type(word);
  await expect(beth.locator('[data-slot="found"][data-owner="theirs"]')).toHaveText([word]);

  /* The button says what it costs and asks twice: the first press arms it and
     changes nothing on either board. */
  const giveUp = tom.locator('#giveup-button');
  await giveUp.click();
  await expect(giveUp).toHaveAttribute('data-arming', 'yes');
  await expect(giveUp).toHaveText('Concede the match?');
  await expect(tom.locator('#finish')).toHaveCount(0);
  await expect(beth.locator('#finish')).toHaveCount(0);

  await giveUp.click();

  // Both boards end, and both lists open: there is nothing left to hunt.
  for (const page of [tom, beth]) {
    await expect(page.locator('#status-panel')).toContainText('Grid revealed');
    await expect(page.locator('[data-slot="exposed"]')).toHaveCount(puzzle.required.length - 1);
  }

  // The win goes to whoever did not give up, though they were behind on points.
  const [his, hers] = [tom.locator('#finish'), beth.locator('#finish')];
  await expect(his).toHaveAttribute('data-result', 'lost');
  await expect(his).toHaveAttribute('data-how', 'conceded');
  await expect(hers).toHaveAttribute('data-result', 'won');
  await expect(hers).toHaveAttribute('data-how', 'conceded');
  await expect(his).toContainText('They win');
  await expect(his).toContainText('You gave up');
  await expect(hers).toContainText('You win');
  await expect(hers).toContainText('They gave up');
  const won = Number(await beth.locator('#tally-you').getAttribute('data-score'));
  const lost = Number(await beth.locator('#tally-them').getAttribute('data-score'));
  // Beth won it on the concession rather than on the points.
  expect(won).toBeLessThan(lost);

  // Neither board takes another word after it.
  await bethBoard.type(puzzle.required[1]);
  await expect(beth.locator('[data-slot="found"]')).toHaveCount(1);

  /* And a player who comes back comes back to a match that is over, the way
     they come back to a paused one: the relay holds the concession. */
  await beth.reload();
  await expect(beth.locator('#finish')).toHaveAttribute('data-result', 'won');
  await expect(beth.locator('#status-panel')).toContainText('Grid revealed');
  await expect(beth.locator('#countdown')).toHaveCount(0);
  // Cleared between them, so there is a finished match to play again.
  const words = puzzle.required;
  for (const word of words.slice(0, -1)) await tomBoard.type(word);
  await bethBoard.type(words[words.length - 1]);
  for (const page of [tom, beth]) await expect(page.locator('#finish')).toBeVisible();

  // Either of them can ask, from the finished board itself (UX-27).
  for (const page of [tom, beth]) await expect(page.locator('#rematch-offer')).toBeEnabled();

  // Tom does, from the menu, which is the same offer.
  await tom.click('#share-button');
  await tom.click('#rematch');

  // He is told he is waiting, she is asked, and neither board has gone.
  await expect(tom.locator('#rematch-prompt')).toHaveAttribute('data-offer', 'mine');
  await expect(tom.locator('#rematch-prompt button')).toHaveCount(0);
  const accept = beth.locator('#rematch-accept');
  await expect(accept).toBeVisible();
  for (const page of [tom, beth]) {
    await expect(page.locator('#finish')).toBeVisible();
    expect(new URL(page.url()).hash).toBe(url);
  }

  // A reload does not lose the question, and nor does reading down the page.
  await beth.reload();
  await expect(accept).toBeVisible();
  await beth.setViewportSize({ width: 390, height: 600 });
  await beth.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });
  expect(await beth.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  await expect(accept).toBeInViewport({ ratio: 1 });
  await accept.click();

  /* Both screens leave the finished board because the relay told them where
     the game went. One board, not two: the same code on both. */
  const again = await tomBoard.waitForNewCode(played);
  expect(again).toMatch(/^easy-/);
  expect(await bethBoard.waitForNewCode(played)).toBe(again);

  // The room is kept, which is the whole of how they stay together.
  for (const page of [tom, beth]) {
    await expect(page).toHaveURL(new RegExp(`#${again}/${room}$`));
  }

  for (const board of [tomBoard, bethBoard]) await board.ready(again);
  expect(await tomBoard.boardLetters()).toBe(await bethBoard.boardLetters());

  // Both seated on it, with nothing of the board they finished carried over.
  const dealt = GamePage.puzzleFor('easy', Number.parseInt(again.split('-')[1], 36));
  for (const board of [tomBoard, bethBoard]) {
    await expect(board.page.locator('#status-panel')).toHaveAttribute('data-status', 'live');
    await expect(board.page.locator('#finish')).toHaveCount(0);
    await board.expectFound(0, dealt.required.length);
  }

  // And it plays: a word Tom takes lands on Beth's screen as his.
  await tomBoard.type(dealt.required[0]);
  await expect(beth.locator('[data-slot="found"][data-owner="theirs"]')).toHaveText([
    dealt.required[0],
  ]);
});

test('turns the board on both screens, whoever presses', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];

  const url = await startMatch(tomBoard);
  const puzzle = GamePage.puzzleForHash(url);
  await beth.goto(`/${url}`);
  await tomBoard.ready();
  await bethBoard.ready();

  const stage = (page: typeof tom) => page.locator('[data-turns]');
  const upright = await tomBoard.boardLetters();
  for (const page of [tom, beth]) await expect(stage(page)).toHaveAttribute('data-turns', '0');

  /* Tom turns it, and Beth's board turns too — and is seen to turn, rather
     than jumping to its new arrangement (PLAY-28). The spin is caught while it
     plays, which is why this polls rather than waiting the turn out. */
  await tom.click('#turn-button');
  await expect(stage(beth)).toHaveAttribute('data-spin', 'cw');
  for (const page of [tom, beth]) await expect(stage(page)).toHaveAttribute('data-turns', '1');
  await expect(stage(beth)).not.toHaveAttribute('data-spin', /./);
  expect(await bethBoard.boardLetters()).not.toBe(upright);
  expect(await bethBoard.boardLetters()).toBe(await tomBoard.boardLetters());

  // Beth turns it back, by shift-click, and Tom's board goes with it.
  await beth.click('#turn-button', { modifiers: ['Shift'] });
  await expect(stage(tom)).toHaveAttribute('data-spin', 'acw');
  for (const page of [tom, beth]) await expect(stage(page)).toHaveAttribute('data-turns', '0');

  // The keys are the same button: `]` twice from Beth is a half turn for both.
  await beth.keyboard.press(']');
  await expect(stage(tom)).toHaveAttribute('data-turns', '1');
  await beth.keyboard.press(']');
  for (const page of [tom, beth]) await expect(stage(page)).toHaveAttribute('data-turns', '2');
  expect(await tomBoard.boardLetters()).toBe(await bethBoard.boardLetters());

  // A turned board still plays: the words are where they always were.
  await tomBoard.type(puzzle.required[0]);
  await expect(beth.locator('[data-slot="found"][data-owner="theirs"]')).toHaveText([
    puzzle.required[0],
  ]);

  /* The relay holds which way up it is, so a player who reloads comes back
     to the board the way the other one is looking at it. */
  await tom.reload();
  await tomBoard.ready();
  await expect(stage(tom)).toHaveAttribute('data-turns', '2');
  expect(await tomBoard.boardLetters()).toBe(await bethBoard.boardLetters());
});

/* ------------------------------------------------------------ notifications */

/** What the stand-in Notification below records in the page. */
interface NoticeLog {
  asked: number;
  shown: { title: string; body: string; tag: string }[];
  focused: number;
}

/**
 * A stand-in for the browser's Notification, and a page that can be told it
 * is hidden (PLAY-29). A real prompt is the browser's own chrome and a real
 * notification is the system's, and Playwright reaches neither — what it can
 * see is whether the game asked, and what it tried to raise.
 */
async function withNotices(board: GamePage, permission: NotificationPermission): Promise<void> {
  await board.page.addInitScript((initial: NotificationPermission) => {
    const log: NoticeLog = { asked: 0, shown: [], focused: 0 };
    const state = { permission: initial, hidden: false };
    class Stand {
      static get permission(): NotificationPermission {
        return state.permission;
      }
      static requestPermission(): Promise<NotificationPermission> {
        log.asked += 1;
        state.permission = 'granted';
        return Promise.resolve(state.permission);
      }
      onclick: (() => void) | null = null;
      constructor(title: string, options: NotificationOptions = {}) {
        log.shown.push({ title, body: options.body ?? '', tag: options.tag ?? '' });
        (window as unknown as { lastNotice: Stand }).lastNotice = this;
      }
      close(): void {
        /* Nothing on the screen to take away. */
      }
    }
    Object.assign(window, { Notification: Stand, noticeLog: log, noticeState: state });
    window.focus = () => {
      log.focused += 1;
    };
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (state.hidden ? 'hidden' : 'visible'),
    });
  }, permission);
}

function noticeLog(board: GamePage): Promise<NoticeLog> {
  return board.page.evaluate(() => (window as unknown as { noticeLog: NoticeLog }).noticeLog);
}

async function hide(board: GamePage, hidden: boolean): Promise<void> {
  await board.page.evaluate((value) => {
    (window as unknown as { noticeState: { hidden: boolean } }).noticeState.hidden = value;
  }, hidden);
}

test('tells a player on another tab that the match is starting', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  await withNotices(tomBoard, 'default');
  await withNotices(bethBoard, 'granted');

  // Nothing is asked on the way in: the page loads without a prompt.
  await tomBoard.page.goto(`/#${GamePage.code('easy', 4242)}`);
  await tomBoard.ready(GamePage.code('easy', 4242));
  expect((await noticeLog(tomBoard)).asked).toBe(0);

  // Starting a match is the gesture that asks.
  const url = await startMatch(tomBoard);
  expect((await noticeLog(tomBoard)).asked).toBe(1);

  // Tom goes off to another tab while the invite is in the post.
  await hide(tomBoard, true);
  await bethBoard.page.goto(`/${url}`);
  await expect(tomBoard.page.locator('#countdown')).toBeVisible();

  await expect
    .poll(async () => (await noticeLog(tomBoard)).shown)
    .toEqual([
      {
        title: 'Your match is starting',
        body: 'They have joined. The board opens in 5 seconds.',
        tag: 'squiggle-match',
      },
    ]);
  // Beth is looking at her screen, and the countdown is telling her already.
  expect((await noticeLog(bethBoard)).shown).toEqual([]);

  // Clicking it brings the game forward.
  await tomBoard.page.evaluate(() => {
    (window as unknown as { lastNotice: { onclick: () => void } }).lastNotice.onclick();
  });
  expect((await noticeLog(tomBoard)).focused).toBe(1);
});

test('tells a player on another tab that the pause is over', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];
  await withNotices(tomBoard, 'granted');
  await withNotices(bethBoard, 'default');

  const url = await startMatch(tomBoard);
  await beth.goto(`/${url}`);
  await bethBoard.ready();
  await tomBoard.ready();

  /* Beth joined from a link, and arriving is not a gesture: she is asked at
     the first key she presses in the match, and not before. */
  expect((await noticeLog(bethBoard)).asked).toBe(0);
  await beth.keyboard.press('Escape');
  await expect.poll(async () => (await noticeLog(bethBoard)).asked).toBe(1);

  await tom.click('#pause-button');
  await expect(beth.locator('#pause-panel')).toBeVisible();
  // Beth wanders off while Tom answers the door.
  await hide(bethBoard, true);

  await tom.click('#resume-button');
  await expect(beth.locator('#countdown')).toBeVisible();

  await expect
    .poll(async () => (await noticeLog(bethBoard)).shown)
    .toEqual([
      {
        title: 'Your match is back on',
        body: 'The pause is over. The board opens in 5 seconds.',
        tag: 'squiggle-match',
      },
    ]);
  // Tom lifted it himself, in front of his own screen.
  expect((await noticeLog(tomBoard)).shown).toEqual([]);
});

test('tells a player on another tab that they have been offered a rematch', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];
  await withNotices(tomBoard, 'granted');
  await withNotices(bethBoard, 'granted');

  const url = await startMatch(tomBoard);
  await beth.goto(`/${url}`);
  await bethBoard.ready();
  await tomBoard.ready();

  await tom.click('#giveup-button');
  await tom.click('#giveup-button');
  await expect(beth.locator('#rematch-offer')).toBeVisible();
  // The match is over, so Beth goes to look at something else.
  await hide(bethBoard, true);
  await tom.click('#rematch-offer');

  await expect
    .poll(async () => (await noticeLog(bethBoard)).shown)
    .toEqual([
      {
        title: 'They want a rematch',
        body: 'Come back to the game to accept it.',
        tag: 'squiggle-match',
      },
    ]);
  // It is Tom's own offer, so there is nothing to tell him.
  expect((await noticeLog(tomBoard)).shown).toEqual([]);
});

test('tells a player on another tab that their rematch is starting', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const [tom, beth] = [tomBoard.page, bethBoard.page];
  await withNotices(tomBoard, 'granted');

  const url = await startMatch(tomBoard);
  const [played] = url.slice(1).split('/');
  /* Beth is first onto the new board every time: hearing of a room that is
     already full is the case that used to say nothing (PLAY-34). */
  await tom.routeWebSocket(
    (socket) => socket.pathname.startsWith('/room/') && !socket.pathname.includes(played),
    async (socket) => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      socket.connectToServer();
    },
  );
  await beth.goto(`/${url}`);
  await bethBoard.ready();
  await tomBoard.ready();

  await tom.click('#giveup-button');
  await tom.click('#giveup-button');
  await tom.click('#rematch-offer');
  await hide(tomBoard, true);
  await beth.click('#rematch-accept');

  await expect(tom.locator('#countdown')).toBeVisible();
  await expect
    .poll(async () => (await noticeLog(tomBoard)).shown)
    .toEqual([
      {
        title: 'Your match is starting',
        body: 'They have joined. The board opens in 5 seconds.',
        tag: 'squiggle-match',
      },
    ]);
});

test('a solo board never asks to notify', async ({ page }) => {
  const board = new GamePage(page);
  await withNotices(board, 'default');
  const puzzle = await board.open('easy', 4242);

  await board.type(puzzle.required[0]);
  await page.locator('[data-cell]').first().click();
  await board.expectFound(1, puzzle.required.length);
  expect((await noticeLog(board)).asked).toBe(0);
});

/* A reload, or the link opened again, joins the count where the relay says it
   has got to rather than starting one of its own (PLAY-30). Real time rather
   than `page.clock`: the relay dates the count on its own clock, and a page
   whose clock had been jumped would be counting from a different match. */
test('joins a count where it has got to, and skips one that is over', async ({ browser }) => {
  const [tomBoard, bethBoard] = await twoPlayers(browser);
  const beth = bethBoard.page;

  const url = await startMatch(tomBoard);
  const puzzle = GamePage.puzzleForHash(url);
  await beth.goto(`/${url}`);
  await expect(beth.locator('#countdown')).toBeVisible();

  // Two seconds into the count, Beth reloads: she joins what is left of it.
  await beth.waitForTimeout(2000);
  const reloaded = Date.now();
  await beth.reload();
  await bethBoard.ready();
  expect(Date.now() - reloaded).toBeLessThan(4500);
  await tomBoard.ready();

  // A few seconds of play, and then she comes back to the board, not a count.
  await tomBoard.type(puzzle.required[0]);
  await expect(beth.locator('[data-slot="found"][data-owner="theirs"]')).toHaveText([
    puzzle.required[0],
  ]);
  await beth.waitForTimeout(4000);
  await beth.reload();
  await expect(beth.locator('[data-cell]').first()).toBeVisible({ timeout: 3000 });
  await expect(beth.locator('#countdown')).toHaveCount(0);

  // On the match's clock rather than her own: the seconds she was away count.
  const [hers, his] = [await bethBoard.clock(), await tomBoard.clock()];
  expect(hers).toBeGreaterThanOrEqual(3);
  expect(Math.abs(hers - his)).toBeLessThanOrEqual(1);
});
