# Squardle GB

A single-page word-grid puzzle in the spirit of [Squardle](https://fubargames.se/squardle/),
with two differences that were the point of building it:

* **it plays in British English** — the answers and the accepted guesses come from the
  British word lists in SCOWL, so it is `colour`, `realise` and `kerb`, and `color` is
  not a word here;
* **it generates puzzles at four difficulties**, from a 3×3 grid of three-letter words
  to a 7×7 grid of eight seven-letter words.

`index.html` is the whole game: one file, no build step, no network access, no
dependencies. Open it in a browser and play.

## How it plays

Every row and column of the grid hides a word — six of them on the standard 5×5 board,
where the four odd/odd cells are blocked out. Pick a line, type a word into it, press
Enter, and the colours tell you how close you were:

| Colour | Meaning |
| --- | --- |
| 🟩 green | right letter, right place — it is locked in |
| 🟧 orange | that letter is elsewhere in *this* word |
| 🟥 red | not in this word, but it does appear somewhere else in the grid |
| ⬛ grey | that letter is nowhere in the grid |

Red is what makes the grid a grid rather than six separate Wordles: it tells you a
letter belongs to one of the crossing words.

Nothing is pre-filled, so you are free to spend a guess on a probe word that ignores
what you already know. Every word you complete earns a guess back.

| Difficulty | Grid | Words | Vocabulary | Guesses |
| --- | --- | --- | --- | --- |
| Easy | 3×3 | 4 × 3 letters | everyday (SCOWL ≤ 35) | 10 |
| Medium | 5×5 | 6 × 5 letters | the most common words (SCOWL ≤ 20) | 12 |
| Hard | 5×5 | 6 × 5 letters | the wider dictionary (SCOWL ≤ 50) | 10 |
| Fiendish | 7×7 | 8 × 7 letters | everyday (SCOWL ≤ 35) | 16 |

Guesses are always checked against the full British list for that word length
(SCOWL ≤ 70), whatever the difficulty — the tier only decides which words can be
*answers*.

Puzzles are seeded: the URL ends up as `index.html#medium-c1tzx`, and that link always
replays the same grid.

## How a grid is generated

The across words fix the letters at the even positions of every down word, so the
generator indexes the answer pool by "letters at positions 0, 2, 4 …", keeps the set of
all prefixes of those keys, and backtracks over the across words — dropping a candidate
the moment it leaves a column with no possible word. Every grid therefore comes out of
the dictionary itself rather than a hand-made puzzle bank, and a 7×7 takes a few
milliseconds.

## The dictionary

The word data is built from [SCOWL](http://wordlist.sourceforge.net/) (Spell Checker
Oriented Word Lists), copyright 2000–2020 Kevin Atkinson, used under its permissive
licence — see `tools/COPYRIGHT-SCOWL.txt`.

Only the `english-words` and `british-words` lists are used for answers, so American
spellings are excluded by construction; British variants (`british_variant_*`) are
accepted as guesses as well. Proper names, abbreviations, contractions, Roman numerals
and the `-ize` (`british_z`) spellings are all left out. SCOWL's size levels double as
a commonness ranking, which is what the difficulty tiers are built on.

## Rebuilding

`index.html` is generated from `tools/template.html` plus `tools/words.json`:

```sh
python3 tools/build.py                    # rewrite index.html
```

To regenerate the word data from a SCOWL release:

```sh
curl -O http://archive.ubuntu.com/ubuntu/pool/main/s/scowl/scowl_2020.12.07.orig.tar.gz
tar xzf scowl_2020.12.07.orig.tar.gz
python3 tools/build_wordlists.py scowl-2020.12.07/final > tools/words.json
python3 tools/build.py
```

## Tests

```sh
node tools/test_generator.js 100          # generator + scoring, run against index.html
NODE_PATH=$(npm root -g) node tools/test_browser.js   # plays a full puzzle in Chromium
```

Both tests read the built `index.html` — the generator test pulls the puzzle logic
straight out of the shipped page — so they check what actually ships rather than a copy.
