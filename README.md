# Squiggle GB

A single-page word hunt in the style of [Squaredle](https://squaredle.app): find every
word hidden in a grid of letters by tracing a path through touching squares. Two things
make it worth building rather than just playing the original:

* **it plays in British English** — every word comes from the British lists in SCOWL, so
  `colour`, `realise` and `kerb` are in and `color`, `favorite` and `realize` are not;
* **it generates grids at four difficulties**, from a gentle 4×4 of everyday words to a
  6×6 with well over a hundred words to find.

`index.html` is the whole game: one file, no build step, no network access, no
dependencies. Open it in a browser and play.

See [DESIGN.md](DESIGN.md) for the requirements this was built to and the decisions behind it.

## How it plays

Letters join in any direction — across, down or diagonally — and a word is a path through
touching squares that never reuses a square. Words must be four letters or longer. Drag
across the letters, or type the word and press Enter; typing highlights the path as it
goes, so you can see whether it exists.

Stuck staring at it? Turn the board with ↺ and ↻, or `[` and `]`. The puzzle does not
move — the tiles are laid out somewhere else and the letters stay upright — but words you
kept missing downwards start reading across. The orientation is saved with the grid.

Tracing does not simply take whichever tile is under your finger. A diagonal drag runs
along the edge of the two tiles between the corners, so those would be grabbed first — a
tile is only taken when the pointer is inside a circle around its middle, which a straight
diagonal misses. The gap between two pointer events is sampled as well, so a fast drag
still collects every tile on the way.

The panel lists a slot for every word you still need, grouped by length. **Bonus words**
are real words you can trace that are too obscure for the list: worth finding, but not
needed to finish the grid. A hint reveals one more letter of the word you are closest to.

Every letter in the grid appears in at least one listed word — the generator will not hand
you a grid with a dead square in it. As you clear the list, letters that no remaining word
runs through fade out, so a finished grid has faded away entirely. A faded letter still
works: bonus words may want it, the list is simply done with it.

| Difficulty | Grid | Vocabulary | Words to find |
| --- | --- | --- | --- |
| Easy | 4×4 | everyday only (SCOWL ≤ 20) | ~20 |
| Medium | 4×4 | wider (SCOWL ≤ 35) | ~35 |
| Hard | 5×5, 4 blanks | wider (SCOWL ≤ 35) | ~65 |
| Expert | 6×6, 9 blanks | wider (SCOWL ≤ 35) | 100+ |

Grids are seeded. Click the grid code beside the board to copy a link that rebuilds that
exact grid — `index.html#medium-c28vq` — and paste a bare code into the box in *How to
play* if you are handed one on its own. Opening a link in a tab that already has the game
running switches grids rather than doing nothing.

Progress is kept per grid, not one slot for the whole game, so wandering off to another
grid and coming back does not throw a session away. Picking a difficulty resumes the last
unfinished grid you had there; *New grid* always deals a fresh one.

## How a grid is made

1. **Blank out** the right number of squares, keeping the letters that remain in one
   connected blob.
2. **Lay an anchor word** — around 60% of the squares, capped at eleven letters — along a
   self-avoiding walk, so every grid has a long word running through it.
3. **Fill the rest** with letters drawn from the frequency of letters in common words.
4. **Solve it**: index the dictionary by which letters each word needs, keep only the words
   this grid could possibly spell, and walk that trie over the grid to enumerate every
   traceable word, with the path that spells it.
5. **Repair**: any square that no listed word passes through gets a fresh letter — leaning
   vowel when its neighbours are all consonants, and the other way round — and the grid is
   solved again. Squares carrying the anchor word are left alone.
6. **Accept** only when nothing is stranded and the word count lands in the band for that
   difficulty; otherwise start over.

A 4×4 takes about 20ms, a 6×6 about 200ms.

## The dictionary

Built from [SCOWL](http://wordlist.sourceforge.net/) (Spell Checker Oriented Word Lists),
copyright 2000–2020 Kevin Atkinson, used under its permissive licence — see
`tools/COPYRIGHT-SCOWL.txt`. 112,245 words ship in the page.

Only the `english-words` and `british-words` lists supply words to find, so American
spellings are excluded by construction; the `british_variant_*` lists are accepted as
bonus words. SCOWL's plain `variant_*` lists are deliberately *not* used — they carry
American spellings. Proper names, abbreviations, contractions, Roman numerals and the
`-ize` (`british_z`) spellings are all left out.

SCOWL's size levels double as a commonness ranking: a word at level ≤ 20 is everyday, ≤ 35
is familiar, and anything rarer is only ever a bonus. That ranking is what the difficulty
tiers are built on.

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
node tools/test_engine.js 15                          # generator + solver
NODE_PATH=$(npm root -g) node tools/test_browser.js   # plays a grid in Chromium
```

Both read the built `index.html` and pull the engine straight out of the shipped page, so
they check what actually ships rather than a copy. The engine test verifies that every
listed word really is traceable, that no square is dead weight, that grids are reproducible
from their seed, and that the dictionary is British.
