#!/usr/bin/env node
/* Exercises the grid generator and the solver straight out of the built
   index.html, so the tests run against exactly what ships.

   Usage: node tools/test_engine.js [grids-per-difficulty] */

const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const dataMatch = html.match(/<script type="application\/json" id="word-data">([\s\S]*?)<\/script>/);
if (!dataMatch) throw new Error('word data not found in index.html');

const start = html.indexOf('var DIFFICULTIES');
const end = html.indexOf('/* ---8<--- END ENGINE --- */');
if (start < 0 || end < 0) throw new Error('engine block not found in index.html');

const factory = new Function('RAW', html.slice(start, end) +
  '\nreturn {DIFFICULTIES, generate, solveGrid, findPath, neighbours, initData,' +
  ' dict: function (w) { initData(); return !!DICT[w]; },' +
  ' words: function () { initData(); return WORDS; }};');
const E = factory(JSON.parse(dataMatch[1]));

const runs = parseInt(process.argv[2] || '15', 10);
let failures = 0;
function check(cond, msg) {
  if (!cond) { failures++; console.error('  FAIL: ' + msg); }
}

/* Independently work out every square a word can start on and every square any
   of its paths runs through, to check what the engine collected. */
function enumeratePaths(puzzle, word) {
  const starts = new Set(), uses = new Set(), used = new Set(), path = [];
  function walk(cell, depth) {
    if (puzzle.grid[cell] !== word[depth]) return;
    used.add(cell);
    path.push(cell);
    if (depth === word.length - 1) {
      starts.add(path[0]);
      path.forEach(c => uses.add(c));
    } else {
      for (const nb of puzzle.nb[cell]) if (!used.has(nb)) walk(nb, depth + 1);
    }
    used.delete(cell);
    path.pop();
  }
  for (let c = 0; c < puzzle.size * puzzle.size; c++) if (puzzle.grid[c]) walk(c, 0);
  return { starts, uses };
}

const sameSet = (a, b) => a.size === b.size && [...a].every(x => b.has(x));

function pathSpells(puzzle, word, p) {
  if (!p || p.length !== word.length) return false;
  const seen = new Set();
  for (let i = 0; i < p.length; i++) {
    if (seen.has(p[i])) return false;               // a square is used once
    seen.add(p[i]);
    if (puzzle.grid[p[i]] !== word[i]) return false;
    if (i && puzzle.nb[p[i - 1]].indexOf(p[i]) === -1) return false;   // must touch
  }
  return true;
}

for (const diff of E.DIFFICULTIES) {
  const t0 = Date.now();
  let misses = 0;
  const counts = [], bonuses = [], longest = [];

  for (let i = 0; i < runs; i++) {
    const seed = (i * 2654435761) >>> 0;
    const puzzle = E.generate(diff, seed);
    if (!puzzle) { misses++; continue; }

    counts.push(puzzle.required.length);
    bonuses.push(puzzle.bonusCount);
    longest.push(puzzle.required[puzzle.required.length - 1].length);

    check(puzzle.required.length >= diff.min && puzzle.required.length <= diff.max,
      `${diff.id}: ${puzzle.required.length} words is outside ${diff.min}-${diff.max}`);

    // Every listed word must really be traceable, and be four letters or more.
    const covered = new Set();
    for (const word of puzzle.required) {
      check(word.length >= 4, `${diff.id}: "${word}" is too short to be listed`);
      check(pathSpells(puzzle, word, puzzle.paths[word]),
        `${diff.id}: "${word}" has no valid path`);
      (puzzle.paths[word] || []).forEach(c => covered.add(c));
      check(E.dict(word), `${diff.id}: "${word}" is not in the dictionary`);
    }

    // Squaredle's promise: no letter on the board is dead weight.
    for (let c = 0; c < puzzle.size * puzzle.size; c++) {
      check(puzzle.live[c] === (puzzle.grid[c] !== null),
        `${diff.id}: cell ${c} disagrees about being blank`);
      if (puzzle.live[c]) {
        check(covered.has(c), `${diff.id}: cell ${c} (${puzzle.grid[c]}) is in no listed word`);
      }
    }

    // The counts shown on the board come from these two sets, so they have to
    // allow for every route a word has, not just the one the solver kept.
    for (const word of puzzle.required) {
      const starts = new Set(puzzle.starts[word] || []);
      const uses = new Set(puzzle.uses[word] || []);
      check(starts.has(puzzle.paths[word][0]), `${diff.id}: "${word}" start is not listed`);
      check(puzzle.paths[word].every(c => uses.has(c)), `${diff.id}: "${word}" path is not in its squares`);
      check([...starts].every(c => puzzle.grid[c] === word[0]),
        `${diff.id}: "${word}" claims a start on the wrong letter`);
      check([...starts].every(c => uses.has(c)), `${diff.id}: "${word}" starts outside its own squares`);
      if (diff.size <= 4) {                       // brute-forceable in the test
        const truth = enumeratePaths(puzzle, word);
        check(sameSet(starts, truth.starts), `${diff.id}: "${word}" start squares are wrong`);
        check(sameSet(uses, truth.uses), `${diff.id}: "${word}" used squares are wrong`);
      }
    }

    // The anchor word is on the board, and findPath agrees with the solver.
    check(pathSpells(puzzle, puzzle.anchor, puzzle.paths[puzzle.anchor]),
      `${diff.id}: anchor "${puzzle.anchor}" is not traceable`);
    const viaSearch = E.findPath(puzzle.grid, puzzle.size, puzzle.nb, puzzle.anchor);
    check(pathSpells(puzzle, puzzle.anchor, viaSearch),
      `${diff.id}: findPath disagrees on "${puzzle.anchor}"`);
    check(E.findPath(puzzle.grid, puzzle.size, puzzle.nb, 'zzzzq') === null,
      `${diff.id}: findPath invented a path for nonsense`);

    // Bonus words are traceable too, and never also on the list.
    const required = new Set(puzzle.required);
    for (const word of Object.keys(puzzle.bonus)) {
      check(!required.has(word), `${diff.id}: "${word}" is both listed and a bonus`);
      check(pathSpells(puzzle, word, puzzle.paths[word]),
        `${diff.id}: bonus "${word}" has no valid path`);
    }

    if (i < 3) {
      const again = E.generate(diff, seed);
      check(again && again.grid.join('') === puzzle.grid.join('') &&
        again.required.join(' ') === puzzle.required.join(' '),
        `${diff.id}: seed ${seed} is not reproducible`);
    }
  }

  const avg = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(0);
  console.log(diff.id.padEnd(7) +
    ` | failed to build ${misses}/${runs}` +
    ` | words avg ${avg(counts)} (${Math.min(...counts)}-${Math.max(...counts)})` +
    ` | bonus avg ${avg(bonuses)}` +
    ` | longest avg ${avg(longest)}` +
    ` | ${((Date.now() - t0) / runs).toFixed(0)} ms/grid`);
  check(misses === 0, `${diff.id}: ${misses} grids could not be built`);
}

// British English, not American.
console.log('');
for (const w of ['colour', 'realise', 'kerb', 'pavement', 'aluminium']) {
  check(E.dict(w), `"${w}" should be in the British dictionary`);
}
for (const w of ['color', 'favorite', 'realize', 'aluminum']) {
  check(!E.dict(w), `"${w}" should not be in a British dictionary`);
}
console.log('British spellings in, American spellings out: checked 9 words.');
console.log('dictionary: ' + E.words().length.toLocaleString('en-GB') + ' words');

console.log(failures === 0 ? '\nAll checks passed.' : '\n' + failures + ' checks FAILED.');
process.exit(failures === 0 ? 0 : 1);
