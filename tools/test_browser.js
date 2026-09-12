#!/usr/bin/env node
/* End-to-end smoke test: loads index.html in Chromium, plays a grid by typing
   and by dragging, and checks what the page reports.

   Needs Playwright:  NODE_PATH=$(npm root -g) node tools/test_browser.js
   Optional flag: --screenshots DIR */

const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const INDEX = path.join(ROOT, 'index.html');
const shotArg = process.argv.indexOf('--screenshots');
const SHOTS = shotArg > -1 ? process.argv[shotArg + 1] : null;

const html = fs.readFileSync(INDEX, 'utf8');
const RAW = JSON.parse(
  html.match(/<script type="application\/json" id="word-data">([\s\S]*?)<\/script>/)[1]);
const src = html.slice(html.indexOf('var DIFFICULTIES'), html.indexOf('/* ---8<--- END ENGINE --- */'));
const E = new Function('RAW', src + '\nreturn {DIFFICULTIES, generate, initData, logicalCell};')(RAW);

let failures = 0;
function check(cond, msg) {
  console.log((cond ? '  ok   ' : '  FAIL ') + msg);
  if (!cond) failures++;
}
const shot = (page, name) =>
  SHOTS ? page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }) : Promise.resolve();

async function typeWord(page, word) {
  for (const ch of word) await page.keyboard.press(ch);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(60);
}

async function dragWord(page, cells) {
  const boxes = [];
  for (const i of cells) {
    boxes.push(await page.locator(`.tile[data-i="${i}"]`).boundingBox());
  }
  await page.mouse.move(boxes[0].x + boxes[0].width / 2, boxes[0].y + boxes[0].height / 2);
  await page.mouse.down();
  for (const b of boxes.slice(1)) {
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  }
  await page.mouse.up();
  await page.waitForTimeout(60);
}

const found = page => page.locator('#stat-found').textContent();

async function turn(page, which) {
  await page.click(which);
  // Wait for the turn animation to hand over to the re-laid board.
  await page.waitForFunction(() => {
    const c = document.getElementById('stage').classList;
    return !c.contains('turn-cw') && !c.contains('turn-acw');
  }, null, { timeout: 5000 });
  await page.waitForTimeout(30);
}

async function centre(page, i) {
  const b = await page.locator(`.tile[data-i="${i}"]`).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height, box: b };
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 1000 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  // The web font is a progressive enhancement; this box has no network.
  const ignorable = t => /fonts\.(googleapis|gstatic)\.com|ERR_CONNECTION|ERR_NAME_NOT_RESOLVED/.test(t);
  page.on('console', m => { if (m.type() === 'error' && !ignorable(m.text())) errors.push(m.text()); });
  page.on('requestfailed', r => {
    if (!/fonts\.(googleapis|gstatic)\.com/.test(r.url())) errors.push('request failed: ' + r.url());
  });

  const seed = 20260226;   // a grid with an eleven-letter word left late on
  const diff = E.DIFFICULTIES.find(d => d.id === 'medium');
  const puzzle = E.generate(diff, seed);
  const words = puzzle.required;
  const bonusWord = Object.keys(puzzle.bonus).sort((a, b) => b.length - a.length)[0];
  console.log(`medium grid: ${puzzle.grid.join('')} — ${words.length} words, anchor "${puzzle.anchor}"`);

  await page.goto('file://' + INDEX + '#medium-' + seed.toString(36));
  await page.waitForSelector('.tile[data-i]');

  check(await page.locator('.tile').count() === 16, '4×4 grid has 16 tiles');
  check((await found(page)) === '0/' + words.length, `starts at 0/${words.length}`);
  check((await page.locator('.tile.spent').count()) === 0, 'no letter starts out used up');
  check((await page.locator('#board').textContent()).toLowerCase() ===
    puzzle.grid.join(''), 'the rendered letters match the generated grid');
  await shot(page, '1-start');

  // Typing lights up the path as you go.
  const probe = words[words.length - 1];
  for (const ch of probe.slice(0, 3)) await page.keyboard.press(ch);
  check(await page.locator('.tile.on').count() === 3, 'typing highlights a path');
  check((await page.locator('#readout-word').textContent()).toLowerCase() === probe.slice(0, 3),
    'the readout shows what is typed');
  await page.keyboard.press('Escape');
  check(await page.locator('.tile.on').count() === 0, 'Escape clears the trace');

  // Typed words.
  await typeWord(page, words[0]);
  check((await found(page)) === '1/' + words.length, 'a typed word counts');
  check(await page.locator('.slot.found').count() === 1, 'the word fills its slot');
  await typeWord(page, words[0]);
  check((await page.locator('#readout-note').textContent()).includes('Already found'),
    'the same word twice is refused');
  check((await found(page)) === '1/' + words.length, 'and does not count twice');

  await typeWord(page, 'zzzz');
  check((await page.locator('#readout-note').textContent()).includes('dictionary'),
    'nonsense is refused as not a word');
  await typeWord(page, 'quiz');
  const note = await page.locator('#readout-note').textContent();
  check(/not on this grid|Already found|Found it/.test(note), 'a real word off the grid is named as such');

  // Dragged words.
  await dragWord(page, puzzle.paths[words[1]]);
  check((await found(page)) === '2/' + words.length, 'a dragged word counts');
  await shot(page, '2-playing');

  // Two words found in quick succession must not leave the first one lit.
  {
    await typeWord(page, words[2]);
    await typeWord(page, words[3]);
    await page.waitForTimeout(80);
    const lit = await page.locator('.tile.hit, .tile.miss, .tile.show').count();
    check(lit <= words[3].length,
      `only the latest word stays lit (${lit} tiles for a ${words[3].length}-letter word)`);
    await page.waitForTimeout(500);
    check((await page.locator('.tile.hit, .tile.miss, .tile.show').count()) === 0,
      'and the flash clears itself');
  }

  // Dragging a diagonal must not pick up the tiles either side of the corner.
  {
    const a = await centre(page, 0), d = await centre(page, 5);
    const corner = { x: a.box.x + a.box.width + 3, y: a.box.y + a.box.height + 3 };
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(corner.x, corner.y);
    await page.mouse.move(d.x, d.y);
    const on = await page.locator('.tile.on').count();
    check(on === 2, `a corner-to-corner drag selects 2 tiles, not 3 (got ${on})`);
    await page.mouse.up();
    await page.waitForTimeout(60);
  }

  // ...but going deliberately through a tile still picks it up.
  {
    const a = await centre(page, 0), b = await centre(page, 1), d = await centre(page, 5);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y);
    await page.mouse.move(d.x, d.y);
    const on = await page.locator('.tile.on').count();
    check(on === 3, `dragging through a tile's middle selects it (got ${on})`);
    await page.mouse.up();
    await page.waitForTimeout(60);
  }

  // A fast drag that jumps several tiles in one move still collects them all.
  {
    const a = await centre(page, 0), b = await centre(page, 3);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y);   // one event, three tiles away
    const on = await page.locator('.tile.on').count();
    check(on === 4, `a fast drag across a row collects every tile (got ${on})`);
    await page.mouse.up();
    await page.waitForTimeout(60);
  }

  // Turning the board re-lays the tiles without moving the puzzle.
  {
    const laidOut = turns => Array.from({ length: 16 },
      (_, d) => puzzle.grid[E.logicalCell(d, turns, 4)] || '').join('').toUpperCase();
    const upright = await page.locator('#board').textContent();
    check(upright === laidOut(0), 'the board starts the right way up');

    await turn(page, '#turn-right');
    check((await page.locator('#board').textContent()) === laidOut(1),
      'turning clockwise re-lays the tiles');
    check(await page.locator('.tile').count() === 16, 'and keeps every tile');

    // The letters must still be upright, not rotated with the board.
    check((await page.evaluate(() =>
      getComputedStyle(document.getElementById('stage')).transform)) === 'none',
      'the board is not left sitting under a rotation');

    // Hit-testing has to follow the tiles to their new places.
    await dragWord(page, puzzle.paths[words[0]]);
    check((await page.locator('#readout-word').textContent()).toLowerCase() === words[0],
      'a word still traces correctly after turning');
    check((await page.locator('#readout-note').textContent()).includes('Already found'),
      'and is recognised as the word it spells');

    await page.reload();
    await page.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 15000 });
    check((await page.locator('#board').textContent()) === laidOut(1),
      'the orientation survives a reload');

    await turn(page, '#turn-left');
    check((await page.locator('#board').textContent()) === upright, 'turning back restores it');
  }

  // Sharing: the code copies a link, and a pasted code loads that grid.
  {
    await page.click('#share-btn');
    await page.waitForTimeout(80);
    const toasted = await page.locator('#toast').isVisible();
    check(toasted, 'clicking the grid code reports a copy');
    check((await page.locator('#share-url').inputValue()).endsWith('#medium-' + seed.toString(36)),
      'the help dialog offers the same link to copy by hand');
    let clip = null;
    try { clip = await page.evaluate(() => navigator.clipboard.readText()); } catch (e) { /* blocked */ }
    if (clip !== null) {
      check(clip.endsWith('#medium-' + seed.toString(36)),
        `the copied link carries the grid code (${clip.slice(-24)})`);
    } else {
      console.log('  --   clipboard not readable in this sandbox; link content unchecked');
    }

    const other = E.DIFFICULTIES.find(d => d.id === 'easy');
    const otherSeed = 4242;
    await page.click('#help-btn');
    await page.fill('#code-input', other.id + '-' + otherSeed.toString(36));
    await page.click('#code-form button[type="submit"]');
    await page.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 15000 });
    check((await page.locator('#stat-code').textContent()) === 'E-' + otherSeed.toString(36),
      'a pasted grid code loads that grid');
    check(page.url().endsWith('#easy-' + otherSeed.toString(36)), 'and the URL follows it');
    check(await page.locator('#help').isHidden(), 'and the help dialog closes');

    // Only the fragment changes here, which is not a page load: the page has
    // to notice the new grid code by itself.
    await page.goto('file://' + INDEX + '#medium-' + seed.toString(36));
    await page.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 15000 });
    check((await page.locator('#stat-code').textContent()) === 'M-' + seed.toString(36),
      'a link opened in an already-open tab switches grid');
    check((await found(page)) === '4/' + words.length, 'and brings that grid\'s progress back');
  }

  // Bonus words are separate from the list.
  if (bonusWord) {
    await typeWord(page, bonusWord);
    const bnote = await page.locator('#readout-note').textContent();
    check((await page.locator('#stat-bonus').textContent()) === '1',
      `bonus word "${bonusWord}" counts as a bonus (page said: ${bnote})`);
    check((await found(page)) === '4/' + words.length, 'and not against the list');
  }

  // Hints reveal one letter at a time.
  await page.click('#hint-btn');
  check(await page.locator('.slot.hinted').count() === 1, 'a hint marks one slot');
  check(/1 hint/.test(await page.locator('#progress-label').textContent()), 'hints are counted');

  // State survives a reload.
  await page.reload();
  await page.waitForSelector('.tile[data-i]');
  check((await found(page)) === '4/' + words.length, 'progress survives a reload');
  check(await page.locator('.slot.hinted').count() === 1, 'the hint survives a reload');
  check((await page.locator('#stat-bonus').textContent()) === (bonusWord ? '1' : '0'),
    'bonus words survive a reload');

  // Revealing a word traces it out across the board.
  let revealedWord = null;
  {
    const before = parseInt((await found(page)).split('/')[0], 10);
    await page.click('#word-btn');
    await page.waitForTimeout(170);
    const lit = await page.locator('.tile.on').count();
    check(lit >= 1 && lit <= 3, `the reveal walks the path a letter at a time (lit ${lit})`);
    await page.waitForFunction(() => document.querySelectorAll('.tile.on').length === 0,
      null, { timeout: 6000 });

    const given = await page.locator('.slot.revealed').allTextContents();
    revealedWord = given[0];
    check(given.length === 1, 'the word is marked as given rather than found');
    check(given[0].length <= 6, `and is six letters or fewer ("${given[0]}")`);
    check(words.indexOf(given[0]) !== -1, 'and is a word from the list');
    check(parseInt((await found(page)).split('/')[0], 10) === before + 1,
      'it counts towards the total');
    check(/1 revealed/.test(await page.locator('#progress-label').textContent()),
      'reveals are counted separately from hints');

    await page.reload();
    await page.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 15000 });
    const stillGiven = await page.locator('.slot.revealed').allTextContents();
    check(stillGiven.length === 1 && stillGiven[0] === given[0],
      'a revealed word stays marked after a reload');
  }

  // Clicking a word in the list traces it out too, and input cuts it short.
  {
    await page.locator('.slot.found').first().click();
    await page.waitForTimeout(160);
    check((await page.locator('.tile.on').count()) >= 1, 'clicking a found word traces it out');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(40);
    check((await page.locator('.tile.on').count()) === 0, 'and any input stops the trace');
  }

  // Help arrives in tiers as the grid fills up.
  {
    const total = words.length;
    const mark = [Math.ceil(total / 3), Math.ceil(total / 2), Math.ceil(total * 2 / 3)];
    const gotten = new Set([words[0], words[1], words[2], words[3], revealedWord]);
    const queue = words.filter(w => !gotten.has(w));

    const sumOf = attr => page.evaluate(a => Array.from(document.querySelectorAll('.tile'))
      .reduce((n, t) => n + (t.dataset[a] ? +t.dataset[a] : 0), 0), attr);
    const owed = attr => words.reduce((n, w) => n + (gotten.has(w) ? 0 : puzzle[attr][w].length), 0);
    const playUpTo = async target => {
      while (gotten.size < target) {
        const w = queue.shift();
        await typeWord(page, w);
        gotten.add(w);
      }
    };

    check((await page.locator('.tile[data-starts]').count()) === 0,
      'no counts on the board before the first tier');
    const liveCells = puzzle.grid.filter(Boolean).length;
    const spentNow = async () => page.locator('.tile.spent').count();
    const usedUp = () => puzzle.grid.reduce((n, letter, cell) => n + (letter &&
      words.every(w => gotten.has(w) || puzzle.uses[w].indexOf(cell) === -1) ? 1 : 0), 0);
    check(/more and/.test(await page.locator('#ladder').textContent()),
      'the ladder says what is coming next');

    await playUpTo(mark[0]);
    check((await page.locator('.tile[data-starts]').count()) > 0,
      'start counts appear a third of the way in');
    check((await sumOf('starts')) === owed('starts'),
      'and they add up to the words still to find');
    check((await page.locator('.tile[data-uses]').count()) === 0,
      'the busier count is not out yet');

    check((await spentNow()) === usedUp(), 'letters fade exactly when the list is done with them');

    await playUpTo(mark[1]);
    check((await page.locator('.tile[data-uses]').count()) > 0, 'use counts appear at halfway');
    check((await sumOf('uses')) === owed('uses'), 'and they add up too');
    check((await spentNow()) === usedUp(), 'and more letters have faded by halfway');

    // Turning the board rebuilds the tiles: the marks have to come back.
    await turn(page, '#turn-right');
    check((await sumOf('starts')) === owed('starts'), 'the counts survive a turn');
    check((await spentNow()) === usedUp(), 'and so does the fading');
    await turn(page, '#turn-left');

    // Counts must be about what is left, so they fall as words are found.
    const beforeOne = await sumOf('starts');
    const next = queue.shift();
    await typeWord(page, next);
    gotten.add(next);
    check((await sumOf('starts')) === beforeOne - puzzle.starts[next].length,
      'finding a word takes it out of the counts');

    await playUpTo(mark[2]);
    const slots = await page.locator('.slot').allTextContents();
    const left = words.filter(w => !gotten.has(w));
    const cases = [
      ['short', left.find(w => w.length <= 5), w => w[0] + '•'.repeat(w.length - 1)],
      ['longer', left.find(w => w.length >= 6 && w.length <= 8), w => w.slice(0, 2) + '•'.repeat(w.length - 2)],
      ['longest', left.find(w => w.length >= 9),
        w => w.slice(0, 2) + '•'.repeat(w.length - 4) + w.slice(-2)]
    ];
    for (const [kind, word, shape] of cases) {
      if (!word) { console.log(`  --   no unfound ${kind} word on this grid to check`); continue; }
      check(slots.indexOf(shape(word)) !== -1,
        `a ${kind} word opens as "${shape(word)}" (for ${word})`);
    }
    check(await page.locator('#ladder').isHidden(), 'the ladder stops once all the help is out');

    // Finish the grid.
    for (const w of queue) await typeWord(page, w);
  }
  check((await found(page)) === words.length + '/' + words.length, 'every word can be found');
  check((await page.locator('.tile.spent').count()) === puzzle.grid.filter(Boolean).length,
    'a cleared grid has faded away entirely');
  check(await page.locator('#endcard').isVisible(), 'the end card appears');
  check(/cleared/i.test(await page.locator('#endcard').textContent()), 'it reports a cleared grid');
  await shot(page, '3-cleared');

  // Other difficulties build and render.
  for (const id of ['easy', 'hard', 'expert']) {
    await page.click(`#difficulty button[data-diff="${id}"]`);
    await page.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 15000 });
    const n = E.DIFFICULTIES.find(d => d.id === id).size;
    check(await page.locator('.tile').count() === n * n, `${id} renders a ${n}×${n} grid`);
    await shot(page, '4-' + id);
  }

  // Give up lists the lot.
  await page.click('#giveup-btn');
  const listed = await page.locator('.slot.given').count();
  check(listed > 0, `giving up lists the ${listed} unfound words`);

  // Phone width.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#difficulty button[data-diff="medium"]');
  await page.waitForFunction(() => document.getElementById('loading').hidden, null, { timeout: 15000 });
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 0, `no horizontal overflow at 390px (got ${overflow})`);

  // A turning square sweeps a wider box; it must still stay inside the page.
  await page.click('#turn-right');
  await page.waitForTimeout(150);
  const midTurn = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(midTurn <= 0, `no overflow halfway through a turn at 390px (got ${midTurn})`);
  await shot(page, '5-mobile');

  check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors[0] : ''));

  await browser.close();
  console.log(failures === 0 ? '\nAll browser checks passed.' : '\n' + failures + ' checks FAILED.');
  process.exit(failures === 0 ? 0 : 1);
})();
