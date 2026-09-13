# Squiggle GB — design

A single-page word hunt in the style of [Squaredle](https://squaredle.app): find every word
hidden in a grid of letters by tracing a path through touching squares. `index.html` is the
whole game — one file, no build step at runtime, no network, no dependencies.

This document records what was asked for, how it works, and the decisions that are not
obvious from the code.

## Requirements

Each requirement is tagged with where it came from: **Brief** for the opening ask, and
**F1**–**F5** for the rounds of feedback that followed.

| # | Requirement | Source |
| --- | --- | --- |
| R1 | One self-contained page that can be opened straight from disk | Brief |
| R2 | British English throughout; American spellings are not words here | Brief |
| R3 | Generate puzzles at a range of difficulties | Brief |
| R4 | The game is a Squaredle-style **word hunt**, not a Wordle variant on a square grid | Correction to a first attempt that built the latter |
| R5 | Tracing diagonals on a touchscreen must not grab the horizontally or vertically adjacent letter first | F1 |
| R6 | Clicking the board's code copies a link to that exact board | F1 |
| R7 | Controls to rotate the board | F2 |
| R8 | Reveal a single unfound word, six letters or fewer, animated the way the original does it | F3 |
| R9 | After a number of words are found, each tile shows how many words **start** there | F4 |
| R10 | After a further number, each tile shows how many words it is **included in** — both as small numbers in the tiles | F4 |
| R11 | At around two thirds found, the list shows what each remaining word begins with: one letter, two for longer words, and a couple at the end for really long ones | F4 |
| R12 | Letters fade out once they are used up — in no remaining unfound word | F5 |

Requirements met along the way, not asked for explicitly, but needed to make the above work:
bonus words (R2 makes a large dictionary available, and finding a real word that is not on
the list should not be punished), a per-letter hint, give up, a timer, saved progress, and a
way to play a board code that arrives without a working link (R6 cannot rely on the fragment
surviving every context — see *Sharing*).

## The game

Letters join in any of the eight directions. A word is a path through touching squares that
never reuses a square, and must be four letters or longer. Words are entered by dragging
across the letters or by typing and pressing Enter; typing highlights the path as it goes,
so you can see whether it exists.

Words are split in two by how common they are:

* **listed words** — what you must find to clear the grid, shown as slots grouped by length;
* **bonus words** — traceable and real, but too obscure for the list. They are counted
  separately and never required.

Every letter in a grid belongs to at least one listed word (see *Generation*), so the board
holds no dead weight. As the list empties, letters that no remaining word runs through fade
out (R12), and a cleared grid has faded away entirely. A faded letter still works — a bonus
word may want it.

## Difficulty (R3)

Difficulty sets the grid, how many squares are blanked out, and how obscure a word may be
before it drops from the list to a bonus.

| | Grid | Blanks | Listed vocabulary | Words to find |
| --- | --- | --- | --- | --- |
| Easy | 4×4 | 0 | SCOWL ≤ 20 (everyday) | 10–28 |
| Medium | 4×4 | 0 | SCOWL ≤ 35 | 22–45 |
| Hard | 5×5 | 4 | SCOWL ≤ 35 | 45–90 |
| Expert | 6×6 | 9 | SCOWL ≤ 35 | 80–200 |

Grids outside the word-count band are thrown away and regenerated, so a difficulty means a
predictable sitting rather than a lucky dip.

## Dictionary (R2)

Built from [SCOWL](http://wordlist.sourceforge.net/) at build time into `tools/words.json`,
then embedded in the page. 112,245 words.

* **In:** `english-words` and `british-words` supply listed words; `british_variant_*` are
  accepted as bonus words only.
* **Out:** `american-words`, `british_z` (the `-ize` spellings), and — the subtle one —
  SCOWL's plain `variant_*` lists, which carry `color` and `favorite`. Also out: proper
  names, abbreviations, contractions, Roman numerals.
* SCOWL's size levels (10, 20, 35, 50, 70) double as a commonness ranking. That ranking is
  the difficulty axis: a word at or below the difficulty's tier is listed, anything rarer is
  a bonus.

## Generation

Given a difficulty and a seed:

1. **Blank out** squares at random, rejecting any arrangement that splits the letters into
   more than one connected blob.
2. **Lay an anchor word** along a self-avoiding walk — about 60% of the live squares, capped
   at eleven letters, ±2 — so every grid has something long running through it. The walk is
   bounded (20,000 steps) because a word that will not fit sends the search exponential.
3. **Fill** the rest from the letter frequencies of common words.
4. **Solve**: index the dictionary by which letters each word needs, keep only the words this
   grid could possibly spell, and walk that trie over the board, collecting every traceable
   word with the path that spells it.
5. **Repair**: any square that no listed word passes through gets a new letter — leaning
   vowel when its neighbours are consonants and the other way round — and the grid is solved
   again. Squares carrying the anchor are left alone. Up to 25 rounds.
6. **Accept** only when nothing is stranded and the word count is inside the band; otherwise
   start over, up to 40 times.
7. **Detail pass**: solve the accepted grid once more, this time collecting *every* route
   each word has (see *Counts*).

Invariants a generated grid guarantees, all asserted by the tests: every listed word is
really traceable; every live square is in at least one listed word; no listed word is also a
bonus; the same seed rebuilds the same grid.

Cost: ~20ms for a 4×4, ~215ms for a 6×6. Building the trie dominates, so tries are cached by
letter-set — a repair usually does not change which letters are on the board.

## Help that arrives on its own (R9–R12)

| Found | What appears |
| --- | --- |
| a third | each letter shows, top left, how many words **start** on it |
| a half | each letter shows, bottom right, how many words **run through** it |
| two thirds | the list shows how every remaining word **opens** |

An opening is one letter up to five (`p••••`), two from six (`ra••••`), and from nine letters
a glimpse of the ending too (`pr•••••••on`). A line under the progress bar names the next
tier and how many words away it is.

**Counts are about the words you have left**, so they fall as the grid clears, and they allow
for *every* route a word has rather than the one the solver happened to keep — a word
traceable from two different squares is counted on both. This is why step 7 of generation
exists. The numbers are held in `data-` attributes and drawn with `::before`/`::after`, so
they stay out of the tiles' text content and nothing downstream has to know about them.

The fade (R12) is the same per-tile count asking a different question, and is not gated
behind a tier: the generator guarantees every letter starts out in at least one word, so the
board can only fade as the list empties.

## Help you ask for

* **Hint** — one more letter of the word you are closest to.
* **Reveal a word** (R8) — picks an unfound word of **six letters or fewer** and walks it
  across the board a letter at a time, tiles lighting in order while the readout spells it
  out. The long words are the puzzle, so they are never given away. A revealed word counts
  towards the total but is drawn hollow in the list and reported separately at the end, so a
  cleared grid still says how it was cleared. Clicking any word in the list traces it the
  same way; any input cuts a trace short.
* **Give up** — ends the grid and lists everything, each word clickable to see where it hid.

## Input

**Tracing (R5).** Hit-testing is deliberately not "whichever tile is under the finger": a
corner-to-corner drag runs along the *edge* of the two tiles in between, which is what made
diagonals unusable on a phone. A tile is taken only when the pointer is inside a circle of
0.48 × tile width around its middle. A straight diagonal passes the orthogonal neighbours'
centres at about 0.71 × the tile pitch, so it misses them with margin to spare. Starting a
trace stays forgiving — a touch anywhere in the tile begins there. The gap between two
pointer events is sampled, so a fast drag still collects every tile on the way rather than
dropping the ones it jumped.

**Typing.** Letters build a word and the page finds and highlights a path for it as you go;
Enter submits, Escape clears. The verdicts are distinct: not a word, a word but not on this
grid, already found, bonus, found.

**Turning (R7).** ↺ and ↻, or `[` and `]`. A turn is a view change only: it re-lays the tiles
through a display-position-to-square mapping, so **letters stay upright** — the point being
that words you kept missing downwards start reading across. Everything downstream keeps
working in the same coordinates. The animation turns board and path overlay together, dipping
to 0.7 scale at the halfway point, because a square sweeps out a box up to 1.41× its width as
it goes round and would otherwise barge past the edge of a phone screen.

## Sharing and persistence (R6)

Every grid has a code — `medium-c28w2` — that is difficulty plus seed in base 36. Clicking it
copies a link (`…#medium-c28w2`); where the clipboard is blocked, as it is in a sandboxed
frame, it falls back to `execCommand` and then to a selectable field in the help dialog. That
dialog also takes a bare code, because a link cannot always carry a fragment into an embedded
context.

A link opened in a tab that already has the game running arrives as a fragment change, not a
page load, so `hashchange` switches grids.

Progress is saved **per grid code**, twelve most recent, rather than in one slot — opening
someone else's grid must not throw your own away. Picking a difficulty resumes the last
unfinished grid there; *New grid* always deals a fresh one. Published as an Artifact, the page
also hands the runtime a snapshot so a grid in progress survives a republish.

## Presentation

Newsreader for the wordmark over an Archivo UI on cool newsprint. Navy is for anything you
operate, so green, orange and violet stay meaningful: green found, violet bonus, amber the
live trace. Both themes are defined token-first, covering all three viewer states (explicit
light, explicit dark, and the unstamped system default). The layout is two columns above
900px and one below, with the board capped per grid size; no horizontal overflow at 390px,
including halfway through a turn. All motion is skipped under `prefers-reduced-motion`.

## Implementation

```
index.html               the game, generated — 1.1MB, mostly dictionary
tools/template.html      the page, with __WORD_DATA__ standing in for the dictionary
tools/words.json         the dictionary, built from a SCOWL release
tools/build_wordlists.py SCOWL  -> words.json
tools/build.py           template + words.json -> index.html
tools/test_engine.js     generator and solver
tools/test_browser.js    the page, in Chromium
```

The page is authored as a fragment (no `<html>`/`<head>`/`<body>`), which `build.py` wraps for
`index.html` and passes through unchanged when publishing as an Artifact. The dictionary rides
in a `<script type="application/json">` block: parsing one string beats parsing 112,245 string
literals, and it keeps the data out of the diff when only the game changes.

## Testing

Both suites read the built `index.html` and pull the engine straight out of the shipped page,
so they test what actually ships rather than a copy.

`test_engine.js` checks the generation invariants above across every difficulty, and
brute-forces every path of every word on the 4×4 grids to confirm the start and used-square
sets the counts are built from. It also checks the dictionary is British in both directions.

`test_browser.js` plays a grid to completion in Chromium: typing, dragging, the diagonal and
fast-drag cases, bonus words, hints, reveal, turning, sharing, reload, phone width. Where a
check exists for a bug that was fixed, it has been run against the broken code to confirm it
fails.

## Not built

No daily puzzle, no accounts or leaderboards, no server. The help tiers are not adjustable;
the word list is fixed at build time. There is no mobile keyboard input beyond tracing, which
matches the original.
