#!/usr/bin/env node
/* End-to-end smoke test: loads index.html in Chromium, plays a whole puzzle
   with the keyboard, and checks the page reports a win.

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
const data = JSON.parse(
  html.match(/<script type="application\/json" id="word-data">([\s\S]*?)<\/script>/)[1]);
const src = html.slice(html.indexOf('var DIFFICULTIES'),
  html.indexOf('/* ---8<--- END GENERATOR --- */'));
const G = new Function('DATA', src + '\nreturn {DIFFICULTIES, makePuzzle};')(data);

let failures = 0;
function check(cond, msg) {
  console.log((cond ? '  ok   ' : '  FAIL ') + msg);
  if (!cond) failures++;
}

async function shot(page, name) {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true });
}

async function selectLine(page, line) {
  // Click a cell that belongs to this line only, so the direction is unambiguous.
  const [r, c] = line.dir === 'across'
    ? [line.cells[0][0], 1]
    : [1, line.cells[0][1]];
  await page.click(`.cell[data-r="${r}"][data-c="${c}"]`);
  for (let i = 0; i < line.answer.length; i++) await page.keyboard.press('ArrowLeft');
}

async function playLine(page, word, line) {
  await selectLine(page, line);
  for (const ch of word) await page.keyboard.press(ch);
  await page.keyboard.press('Enter');
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 1100 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  // The web font is a progressive enhancement; this box has no network.
  const ignorable = t => /fonts\.(googleapis|gstatic)\.com|ERR_CONNECTION|ERR_NAME_NOT_RESOLVED/.test(t);
  page.on('console', m => { if (m.type() === 'error' && !ignorable(m.text())) errors.push(m.text()); });
  page.on('requestfailed', r => {
    if (!/fonts\.(googleapis|gstatic)\.com/.test(r.url())) errors.push('request failed: ' + r.url());
  });

  const seed = 20240925;
  const diff = G.DIFFICULTIES.find(d => d.id === 'medium');
  const puzzle = G.makePuzzle(diff, seed);
  console.log('medium puzzle: ' + puzzle.words.join(' '));

  await page.goto('file://' + INDEX + '#medium-' + seed.toString(36));
  await page.waitForSelector('.cell');

  check(await page.locator('.cell').count() === 25, '5×5 board has 25 cells');
  check(await page.locator('.cell.gap').count() === 4, 'board has 4 blocked cells');
  check((await page.locator('#stat-guesses').textContent()) === String(diff.guesses),
    'starts with ' + diff.guesses + ' guesses');
  await shot(page, '1-start');

  // A word that is not in the dictionary must be rejected.
  await selectLine(page, puzzle.lines[0]);
  for (const ch of 'zzzzz') await page.keyboard.press(ch);
  await page.keyboard.press('Enter');
  check(await page.locator('#toast').isVisible(), 'nonsense word is rejected');
  check((await page.locator('#stat-guesses').textContent()) === String(diff.guesses),
    'rejected word costs no guess');
  for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace');

  // An American spelling must be rejected where the British one is accepted.
  check(!(await page.evaluate(() => !!JSON.parse(
    document.getElementById('word-data').textContent).answers['5']['20'].match(/\bcolor\b/))),
    'US "color" is not in the answer pool');

  // Play the real words.
  await playLine(page, puzzle.lines[0].answer, puzzle.lines[0]);

  // A reload must bring the game back exactly as it was.
  await page.reload();
  await page.waitForSelector('.cell');
  check((await page.locator('#log .log-row').count()) === 1, 'guess survives a reload');
  check((await page.locator('.cell.mark-green').count()) === 5, 'greens survive a reload');
  check((await page.locator('#stat-words').textContent()).startsWith('1/'),
    'solved-word count survives a reload');
  check((await page.locator('#stat-words').textContent()).startsWith('1/'),
    'first word is marked solved');
  const greens = await page.locator('.cell.mark-green').count();
  check(greens === 5, 'solved word leaves 5 green cells (got ' + greens + ')');
  await shot(page, '2-first-word');

  for (let i = 1; i < puzzle.lines.length; i++) {
    await playLine(page, puzzle.lines[i].answer, puzzle.lines[i]);
  }

  check(await page.locator('#endcard').isVisible(), 'end card is shown');
  const endText = await page.locator('#endcard').textContent();
  check(/Solved!/.test(endText), 'reports a win: ' + JSON.stringify(endText.slice(0, 60)));
  check((await page.locator('#stat-words').textContent()) === '6/6', 'all six words found');
  check(await page.locator('.cell.mark-green').count() === 21, 'all 21 letters are green');
  await shot(page, '3-solved');

  // Other difficulties must build and render.
  for (const id of ['easy', 'hard', 'fiendish']) {
    await page.click(`#difficulty button[data-diff="${id}"]`);
    await page.waitForTimeout(150);
    const n = G.DIFFICULTIES.find(d => d.id === id).size;
    check(await page.locator('.cell').count() === n * n, id + ' renders a ' + n + '×' + n + ' board');
    await shot(page, '4-' + id);
  }

  // Mobile width.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#difficulty button[data-diff="medium"]');
  await page.waitForTimeout(150);
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 0, 'no horizontal overflow at 390px (got ' + overflow + ')');
  await shot(page, '5-mobile');

  check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors[0] : ''));

  await browser.close();
  console.log(failures === 0 ? '\nAll browser checks passed.' : '\n' + failures + ' checks FAILED.');
  process.exit(failures === 0 ? 0 : 1);
})();
