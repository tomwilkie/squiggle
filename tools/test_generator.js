#!/usr/bin/env node
/* Exercises the puzzle generator and the scoring rules straight out of the
   built index.html, so the tests run against exactly what ships.

   Usage: node tools/test_generator.js [runs-per-difficulty] */

const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

const dataMatch = html.match(/<script type="application\/json" id="word-data">([\s\S]*?)<\/script>/);
if (!dataMatch) throw new Error('word data not found in index.html');

const start = html.indexOf('var DIFFICULTIES');
const end = html.indexOf('/* ---8<--- END GENERATOR --- */');
if (start < 0 || end < 0) throw new Error('generator block not found in index.html');
const source = html.slice(start, end);

const factory = new Function('DATA', source +
  '\nreturn {DIFFICULTIES, makePuzzle, scoreGuess, isWord, answerPool, lexicon};');
const G = factory(JSON.parse(dataMatch[1]));

const runs = parseInt(process.argv[2] || '120', 10);
let failures = 0;

function check(cond, msg) {
  if (!cond) { failures++; console.error('  FAIL: ' + msg); }
}

for (const diff of G.DIFFICULTIES) {
  const pool = new Set(G.answerPool(diff.size, diff.tier));
  let widened = 0;
  const t0 = Date.now();
  let misses = 0, seen = new Set();

  for (let i = 0; i < runs; i++) {
    const seed = (i * 2654435761) >>> 0;
    const puzzle = G.makePuzzle(diff, seed);
    if (!puzzle) { misses++; continue; }
    if (puzzle.tier !== diff.tier) widened++;

    const n = diff.size;
    const k = (n + 1) / 2;
    check(puzzle.lines.length === 2 * k, diff.id + ': expected ' + 2 * k + ' lines');
    check(new Set(puzzle.words).size === 2 * k, diff.id + ': words repeat in ' + puzzle.words);

    for (const w of puzzle.words) {
      check(w.length === n, diff.id + ': "' + w + '" is not ' + n + ' letters');
      if (puzzle.tier === diff.tier) {
        check(pool.has(w), diff.id + ': "' + w + '" is outside the difficulty pool');
      }
      check(G.isWord(w), diff.id + ': "' + w + '" is not an accepted guess');
      seen.add(w);
    }

    // Rows and columns must agree on every shared cell.
    for (const line of puzzle.lines) {
      const fromGrid = line.cells.map(([r, c]) => puzzle.grid[r][c]).join('');
      check(fromGrid === line.answer, diff.id + ': grid disagrees with ' + line.label);
      check(line.cells.every(([r, c]) => typeof puzzle.grid[r][c] === 'string'),
        diff.id + ': hole in ' + line.label);

      // The answer itself must score as all green.
      const right = G.scoreGuess(line.answer, line.answer, line.outside);
      check(right.every(m => m === 'green'), diff.id + ': answer not all green');
    }

    // Blocked cells are the odd/odd ones, and only those.
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const blocked = (r % 2 === 1 && c % 2 === 1);
        check(blocked === (puzzle.grid[r][c] === null),
          diff.id + ': cell ' + r + ',' + c + ' blocked-ness is wrong');
      }
    }

    // Determinism: the same seed must rebuild the same puzzle.
    if (i < 5) {
      const again = G.makePuzzle(diff, seed);
      check(again && again.words.join(' ') === puzzle.words.join(' '),
        diff.id + ': seed ' + seed + ' is not reproducible');
    }
  }

  const ms = Date.now() - t0;
  console.log(diff.id.padEnd(9) +
    ' pool ' + String(pool.size).padStart(5) +
    ' | failed to build ' + misses + '/' + runs +
    ' | widened pool ' + widened + '/' + runs +
    ' | ' + (ms / runs).toFixed(1) + ' ms/puzzle' +
    ' | ' + seen.size + ' distinct words used');
  check(misses === 0, diff.id + ': ' + misses + ' puzzles could not be built');
  check(widened === 0, diff.id + ': ' + widened + ' puzzles needed a wider word pool');
}

// Scoring rules.
const marks = G.scoreGuess('spade', 'grape', { z: true, s: true });
console.log('\nscoreGuess("spade" vs "grape"):', marks.join(' '));
check(marks.join(' ') === 'red orange green grey green', 'unexpected marks for spade/grape');
const dup = G.scoreGuess('eerie', 'crepe', {});
console.log('scoreGuess("eerie" vs "crepe"):', dup.join(' '));
check(dup[0] === 'orange' && dup[1] === 'grey', 'duplicate-letter accounting is wrong');

console.log(failures === 0 ? '\nAll checks passed.' : '\n' + failures + ' checks FAILED.');
process.exit(failures === 0 ? 0 : 1);
