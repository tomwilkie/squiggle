# Squiggle GB — design

A single-page word hunt in the style of [Squaredle](https://squaredle.app): find every word
hidden in a grid of letters by tracing a path through touching squares. A React and
TypeScript app, built with Vite; no network at runtime and no backend.

This document records what was asked for, how it works, and the decisions that are not
obvious from the code.

## Requirements

Each requirement is tagged with where it came from: **Brief** for the opening ask, and
**F1**–**F27** for the rounds of feedback that followed.

| #   | Requirement                                                                                                                                                     | Source                                              |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| R1  | One self-contained page that can be opened straight from disk                                                                                                   | Brief                                               |
| R2  | British English throughout; American spellings are not words here                                                                                               | Brief                                               |
| R3  | Generate puzzles at a range of difficulties                                                                                                                     | Brief                                               |
| R4  | The game is a Squaredle-style **word hunt**, not a Wordle variant on a square grid                                                                              | Correction to a first attempt that built the latter |
| R5  | Tracing diagonals on a touchscreen must not grab the horizontally or vertically adjacent letter first                                                           | F1                                                  |
| R6  | Clicking the board's code copies a link to that exact board                                                                                                     | F1                                                  |
| R7  | Controls to rotate the board                                                                                                                                    | F2                                                  |
| R8  | Reveal a single unfound word, six letters or fewer, animated the way the original does it                                                                       | F3                                                  |
| R9  | After a number of words are found, each tile shows how many words **start** there                                                                               | F4                                                  |
| R10 | After a further number, each tile shows how many words it is **included in** — both as small numbers in the tiles                                               | F4                                                  |
| R11 | At around two thirds found, the list shows what each remaining word begins with: one letter, two for longer words, and a couple at the end for really long ones | F4                                                  |
| R12 | Letters fade out once they are used up — in no remaining unfound word                                                                                           | F5                                                  |
| R13 | React, TypeScript, model/controller/view separation, compiled and minified, modern single-page-app practice throughout                                          | F6                                                  |
| R14 | Easy is a 3×3 grid                                                                                                                                              | F7                                                  |
| R15 | Bonus words are things outside an English dictionary — slang, proper nouns, American spellings — not dictionary words the generator chose to leave off the list | F7                                                  |
| R16 | The counts on the tiles should be bigger                                                                                                                        | F8                                                  |
| R17 | A light / dark toggle                                                                                                                                           | F8                                                  |
| R18 | Clicking a word in the list brings up its definition                                                                                                            | F9                                                  |
| R19 | Words nobody would call English — daks, daws, knar — must not be required                                                                                       | F10                                                 |
| R20 | Fewer words on a board                                                                                                                                          | F11                                                 |
| R21 | Hard and Expert boards should hold longer words                                                                                                                 | F11                                                 |
| R22 | On a phone the board must not swallow every swipe: smaller tiles, wider gaps, and a margin either side to scroll from                                           | F12                                                 |
| R23 | A new grid starts clean: the clock back to zero, and nothing carried over from the grid before it                                                               | F13                                                 |
| R24 | Every merge to `main` publishes a new version, and every pull request carries a link to a playable preview of it                                                | F14                                                 |
| R25 | Dependencies and the actions CI runs on are kept current on their own, as pull requests                                                                         | F15                                                 |
| R26 | The page carries the usual diagonal GitHub banner in its top right                                                                                              | F16                                                 |
| R27 | Where the page mentions Squaredle, it links to it                                                                                                               | F16                                                 |
| R28 | The site answers on a domain of its own, `squiggle.cmp.mov`, and the README sends a reader there                                                                | F16                                                 |
| R29 | The README shows a screenshot of a board part-way through                                                                                                       | F16                                                 |
| R30 | Two players race the same board live, each on their own device, the first to find a word taking it                                                              | F17                                                 |
| R31 | Words score by length, and a hint halves a word while a reveal voids it — but no word counts twice, whatever its length                                         | F17, F20                                            |
| R32 | Starting a match is reachable from the board itself, not out of the help dialog                                                                                 | F18                                                 |
| R33 | Tagging `@claude` on an issue can actually finish the job: run the checks and push a branch                                                                     | F19                                                 |
| R34 | A new grid's clock must never show a negative time, even for the first second                                                                                   | F21                                                 |
| R35 | The start counts on the tiles should sum to the number of words left to find, not more                                                                          | F22                                                 |
| R36 | Test coverage is measured, and a check stops it slipping                                                                                                        | F23                                                 |
| R37 | The line joining the letters as you trace them out should be visibly fatter                                                                                     | F23                                                 |
| R38 | The letters must turn in step with the squares, rather than snapping upright once the squares have stopped                                                      | F24                                                 |
| R39 | One turn button, turning clockwise, with shift-click for the other way                                                                                          | F24                                                 |
| R40 | A match can be paused: it hides the grid for both players, and only the player who paused it can start it again                                                 | F25                                                 |
| R41 | Starting a match deals a new grid, hidden from both players until the second one joins, so neither gets a head start                                            | F26                                                 |
| R42 | A word the other player finds plays itself out across your board, almost as if you had swiped it in yourself                                                    | F27                                                 |

Requirements met along the way, not asked for explicitly, but needed to make the above work:
bonus words (R2 makes a large dictionary available, and finding a word outside it should not
be punished), a per-letter hint, give up, a timer, saved progress, and a
way to play a board code that arrives without a working link (R6 cannot rely on the fragment
surviving every context — see _Sharing_).

## The game

Letters join in any of the eight directions. A word is a path through touching squares that
never reuses a square, and must be four letters or longer. Words are entered by dragging
across the letters or by typing and pressing Enter; typing highlights the path as it goes,
so you can see whether it exists.

Words fall into three kinds:

- **listed words** — British, on the grid, and common enough to be worth asking for: SCOWL
  level 50 or below (R19). These are the slots, grouped by length;
- **bonus words** — what a British dictionary leaves out but a player may well spot: American
  spellings, names and places, slang, abbreviations (R15). Counted separately, never required;
- **too rare to list** — British words above level 50, the archaic and the specialist. On the
  grid, accepted when traced, and told so plainly — "a word, but too rare for this list" —
  but never asked for and never dressed up as a bonus.

Getting to three took two goes. The first version listed words up to a commonness level and
made everything rarer a bonus, so the bonus bucket was "words the generator decided not to ask
you for" — arbitrary from the player's side (R15). The second made every British word on the
grid a listed word, which fixed that but put `daws`, `knar` and `daks` on an Easy grid's list
(R19): 23% of a typical Easy list came from SCOWL's rarest band, and 11% of it had no
definition at all. The third kind is what lets both rules hold at once.

Every letter in a grid belongs to at least one listed word (see _Generation_), so the board
holds no dead weight. As the list empties, letters that no remaining word runs through fade
out (R12), and a cleared grid has faded away entirely. A faded letter still works — a bonus
word may want it.

## Difficulty (R3)

Difficulty is the shape of the board, how much of it is blanked out, how long the word it is
built around is, and how many words all that works out to.

|        | Grid | Blanks | Anchor word   | Words to find |
| ------ | ---- | ------ | ------------- | ------------- |
| Easy   | 3×3  | 0      | 6–7 letters   | 8–16          |
| Medium | 4×4  | 2      | 8–10 letters  | 20–32         |
| Hard   | 5×5  | 6      | 10–12 letters | 32–50         |
| Expert | 6×6  | 9      | 12–14 letters | 50–80         |

Grids outside the word-count band are thrown away and regenerated, so a difficulty means a
predictable sitting rather than a lucky dip.

Two levers, pulled together (R20, R21). **Blanked-out squares** cut the word count sharply
without shortening anything: a 6×6 goes from about 130 words to about 46 as the blanks go from
6 to 12, while the longest word on it stays at eleven. **The anchor's length** then sets how
long the longest word is, because the grid is laid out around it — so a harder board is not
simply a bigger pile of four-letter words. Typical results: 12, 26, 42 and 61 words, with
longest words of 7, 9, 11 and 13 letters. The commonness level keeps that anchor familiar:
_unforgettable_ and _denominators_, not the twelve-letter words nobody knows.

## Dictionary (R2)

Generated from [SCOWL](http://wordlist.sourceforge.net/) into `src/data/words.ts` by
`scripts/build_wordlists.py`. 122,235 words, in the three kinds above — 60,777 on the list,
49,363 British but too rare to ask for, and 12,095 bonuses.

- **The list:** `english-words` and `british-words`, up to SCOWL level 50 (`LIST_CEILING`).
  Above that the dictionary is into the archaic and the specialist, which a grid should accept
  but never require (R19). The words a grid is _built around_ stop earlier still, at level 35
  (`ANCHOR_CEILING`), and Easy at level 20, so the long word holding a board together is one
  anybody would know.
- **The bonuses (R15):** `american-words` and SCOWL's plain `variant_*` lists (American
  spellings), proper names, upper-case initialisms, abbreviations, `special-hacker` (slang),
  the `-ize` (`british_z`) spellings, and the `british_variant_*` alternates — each
  lower-cased, and dropped again if it turns out to be a British word after all. Names and
  initialisms stop at the middle SCOWL levels, where they are still recognisable.
- SCOWL's size levels (10, 20, 35, 50, 70) double as a commonness ranking. It no longer
  decides whether a word counts, only which words a grid is built around.
- The dictionary answers two questions, and the difference matters: `isBritish` decides
  whether a word belongs on a list, `has` whether the game knows the word at all — which is
  what tells "not a word" from "a word, but not on this grid".

## Generation

Given a difficulty and a seed:

1. **Blank out** squares at random, rejecting any arrangement that splits the letters into
   more than one connected blob.
2. **Lay an anchor word** along a self-avoiding walk. Its length comes from the difficulty —
   6–7 letters on Easy up to 12–14 on Expert (R21) — so every grid has something long running
   through it, and how long is the lever rather than a function of the grid's size. Candidates
   outside that range are passed over, up to 120 draws. The walk itself is bounded (20,000
   steps) because a word that will not fit sends the search exponential.
3. **Fill** the rest from the letter frequencies of common words.
4. **Solve**: index the dictionary by which letters each word needs, keep only the words this
   grid could possibly spell, and walk that trie over the board, collecting every traceable
   word with the path that spells it. Each traceable word then falls into one of the three
   kinds: on the list up to the ceiling, a bonus if the dictionary does not have it at all,
   and otherwise too rare to list.
5. **Repair**: any square that no listed word passes through gets a new letter — leaning
   vowel when its neighbours are consonants and the other way round — and the grid is solved
   again. Squares carrying the anchor are left alone. Up to 25 rounds.
6. **Accept** only when nothing is stranded, the word count is inside the band, and the
   longest word on the list is at least as long as the anchor was asked to be — an anchor whose
   own spelling is too rare to list would leave a board with nothing long to find. Otherwise
   start over, up to 60 times.
7. **Detail pass**: solve the accepted grid once more, this time collecting _every_ route
   each word has (see _Counts_).

Invariants a generated grid guarantees, all asserted by the tests: every listed word is
really traceable; every live square is in at least one listed word; the three kinds of word
never overlap; no listed word is above the ceiling, so nothing a player is asked for is one of
the rare ones (R19); the longest listed word is as long as the difficulty promised (R21); the
word count is inside the band (R20); and the same seed rebuilds the same grid.

Cost: around 3ms for a 3×3, 8ms for a 4×4, 22ms for a 5×5 and 70ms for a 6×6. Building the
trie dominates, so tries are cached by letter-set — a repair usually does not change which
letters are on the board.

## Help that arrives on its own (R9–R12, R35)

| Found      | What appears                                                       |
| ---------- | ------------------------------------------------------------------ |
| a third    | each letter shows, top left, how many words **start** on it        |
| a half     | each letter shows, bottom right, how many words **run through** it |
| two thirds | the list shows how every remaining word **opens**                  |

An opening is one letter up to five (`p••••`), two from six (`ra••••`), and from nine letters
a glimpse of the ending too (`pr•••••••on`). A line under the progress bar names the next
tier and how many words away it is.

**Counts are about the words you have left**, so they fall as the grid clears. The two counts
answer different questions, though, and so behave differently for a word with more than one
route through the grid (R35). **Start counts add up to the words left to find**: each word is
counted once, at the one route already kept in `paths` for tracing it out, even though it may
in fact be startable from several squares — a sum bigger than the words remaining was
confusing rather than informative, not a hint. **Run-through counts allow for every route** a
word has, because a letter genuinely is "in use" by a word if any of that word's routes crosses
it; this is why step 7 of generation exists. The numbers are held in `data-` attributes and
drawn with `::before`/`::after`, so they stay out of the tiles' text content and nothing
downstream has to know about them.

The fade (R12) is the same per-tile count asking a different question, and is not gated
behind a tier: the generator guarantees every letter starts out in at least one word, so the
board can only fade as the list empties.

## Definitions (R18)

Clicking a word you have found does two things: traces it on the board, as it always did, and
says what it means, in a card at the top of the panel.

The definitions ship with the game. An API would have been less work, but the page runs in
contexts that block outbound requests entirely, and a feature that only works on some
deployments is worse than none. So `scripts/build_definitions.py` maps every word the game
knows onto [WordNet](https://wordnet.princeton.edu/): as it stands, through WordNet's own
exception lists, by stripping a suffix, and by undoing British spelling, which WordNet does
not have (`colour` → `color`, `realised` → `realized`, `theatres` → `theaters`). The most
common sense wins, examples are dropped, and anything past 90 characters is cut at a word
boundary. That covers 97,926 of the 122,235 words; the rest say so plainly.

The glosses are stored once and referenced by id from lists running parallel to the word
lists, so the dozen words sharing a definition cost a few bytes each rather than a line
apiece. At about 3MB it is more than twice the rest of the game, so it is loaded on the first
lookup rather than at startup — its own chunk in the normal build, deferred inside the
single-file one.

## Help you ask for

- **Hint** — one more letter of the word you are closest to.
- **Reveal a word** (R8) — picks an unfound word of **six letters or fewer** and walks it
  across the board a letter at a time, tiles lighting in order while the readout spells it
  out. The long words are the puzzle, so they are never given away. A revealed word counts
  towards the total but is drawn hollow in the list and reported separately at the end, so a
  cleared grid still says how it was cleared. Clicking any word in the list traces it the
  same way; any input cuts a trace short.
- **Give up** — ends the grid and lists everything, each word clickable to see where it hid.

## Input

**Tracing (R5).** Hit-testing is deliberately not "whichever tile is under the finger": a
corner-to-corner drag runs along the _edge_ of the two tiles in between, which is what made
diagonals unusable on a phone. A tile is taken only when the pointer is inside a circle of
0.48 × tile width around its middle. A straight diagonal passes the orthogonal neighbours'
centres at about 0.71 × the tile pitch, so it misses them with margin to spare. Starting a
trace stays forgiving — a touch anywhere in the tile begins there. The gap between two
pointer events is sampled, so a fast drag still collects every tile on the way rather than
dropping the ones it jumped.

**Typing.** Letters build a word and the page finds and highlights a path for it as you go;
Enter submits, Escape clears. The verdicts are distinct: not a word; a word, but not on this
grid; a word, but too rare for this list; already found; bonus; found.

**Turning (R7, R37).** One ↻ button turns the board clockwise; shift-clicking it, or `[`,
turns it back. A pair of buttons was the first shape, and it was two targets to aim at for a
move almost always wanted in one direction — so the second went and the way back became a
modifier, named in the button's `title` and `aria-label` so it can be found at all. The
keyboard keeps both keys, since a keypress has no modifier left to give up.

A turn is a view change only: it re-lays the tiles through a display-position-to-square
mapping, so **letters stay upright** — the point being that words you kept missing downwards
start reading across. Everything downstream keeps working in the same coordinates. The
animation turns board and path overlay together, dipping to 0.7 scale at the halfway point,
because a square sweeps out a box up to 1.41× its width as it goes round and would otherwise
barge past the edge of a phone screen.

**The letters ride the turn upright (R36).** Turning the `.stage` alone carried the glyphs
through the full 90° with it, and a square is indistinguishable at 0° and 90° while a letter
is not: the board appeared to settle while every letter was still lying on its side, and the
letters then flipped upright in a single frame as the tiles were relaid. That flip was the
whole of the complaint, and it was not a timing bug — the transform reset and the relay are
one React render, and sampling every frame put them at most one frame apart even under 6×
CPU throttling. So each `.tile` now runs a mirrored keyframe animation that unwinds the
stage's rotation about the tile's own centre. The keyframe offsets and the timing function
match `.stage` exactly, so the two rotations cancel at every instant: tiles are carried round
the arc without spinning, letters and the corner counts stay readable the whole way, and the
last frame of the animation is already the settled board — held at 319 ms it is pixel-identical
to the board after the relay (maximum channel delta 2, against 230 and 1.1% of pixels before).
A Playwright test samples the composed angle of a tile every frame and requires it to stay
within a degree of upright while the stage passes 45°.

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
unfinished grid there; _New grid_ always deals a fresh one. Published as an Artifact, the page
also hands the runtime a snapshot so a grid in progress survives a republish.

A saved game is only ever written against the grid it was built from, and `useGame` holds the
two together in one reducer value for that reason (R23). They used to be apart — the grid being
played in one piece of state, the game in another — and moving to a new grid set the first a
render before the second: the save ran with the new code and the old game, filing the outgoing
clock, hints and _gave up_ under the incoming grid, which then loaded them straight back. The
symptom reported was that the clock did not restart; the same write also carried a finished
grid's endcard onto a fresh one, and quietly overwrote a shared grid's progress with your own
when a link was opened in a tab already playing. The clock itself was never at fault.

## Playing against someone (R30, R31)

Two people, two devices, one board. Half of that is already free: a grid code is difficulty
plus seed, generation is deterministic, and a test asserts the same seed rebuilds the same
grid — so both machines build the identical grid, word list and paths out of twelve
characters, with nothing crossing the wire (see _Sharing and persistence_). What has to be
shared is only who has found what.

### Scoring (R31)

Length is the whole point — the house rule this was built for was simply "longest word wins"
— so the curve is superlinear, each extra letter worth more than the one before it:

| Letters | 4   | 5   | 6   | 7   | 8   | 9   | 10  | 11  | 12  | 13  |
| ------- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Points  | 1   | 2   | 4   | 7   | 11  | 16  | 22  | 29  | 37  | 46  |

Each step up adds one more than the step before did, which makes a nine-letter word worth
eight four-letter ones without being worth the whole board. Two other curves were on the
table: `(n−3)²` (1, 4, 9, 16, 25, 36) let a single long word decide the evening, and a flat
`n−3` (1, 2, 3, 4, 5, 6) turned the game into a hunt for quantity, which is the opposite of
the rule being encoded.

Points are the currency, so **help costs**. A word a hint was spent on is worth half, rounded
up; a word handed over by _Reveal a word_ is worth nothing at all, though it still clears its
slot and still counts towards the grid. The automatic opening (R11) is not help in this sense
— it arrives on its own and is the same for everybody, so it never taints a word; only
pressing Hint does. Rounding up rather than down keeps a hint a penalty rather than a
forfeit, and the side effect is that a four-letter word is too cheap to halve and comes out
unscathed.

Bonus words sit outside all of this and score a flat 2 apiece: worth finding, never worth
rivalling the list, because they are off the dictionary by definition (R15).

**There was a crown, and it has been taken out again (F20).** The first cut of the scoring
carried the house rule twice over: the curve above, _and_ a bonus that scored the longest
word found cold a second time. Playing a match with it made the reason it had to go plain —
an eight-letter word took a score from 36 to 47, so the scoreboard stopped reading as a
count of what each player had found and the second helping needed a line of copy on the
screen to explain itself. The curve already says what the crown was there to say: a nine is
worth eight fours, which is the house rule in the only place it needs to live. So a find is
worth what it is worth, once, and the arithmetic is now something a player can do in their
head from the word list alone.

The model already held everything the scorer needs. `given` (revealed) and `hinted` (per
word) have been tracked separately from `found` since long before there was a score, so
`scoreGame` is a pure function of an existing `GameState` and adds no state of its own.

### The match (R30)

The decisions below were recorded before any of it existed, because they cost more to
re-derive than to write down. All of it is now built to them.

- **The first to find a word takes it**, and the other player sees the word itself, not just
  a closed slot. Those two go together: once a word is gone from the list, seeing _which_ word
  it was is information you need in order to stop hunting it, not a spoiler. The pairing would
  not hold if both players scored a contested word.
- **A round runs until the board is cleared**, which gives the game two halves. The scramble
  for the obvious words is competitive; what is left afterwards is the hard remainder with all
  the cheap words stripped out, which is effectively co-operative. The cost, accepted: a big
  early lead settles the result while there is still board to clear.
- **The help tiers count both players.** R9–R11 fire at a third, a half and two thirds
  _found_, and the tile counts are already about the words that are left — on a shared board
  "left" is the union, so the existing selectors are right as they stand. One consequence: a
  hint costs the player who takes it and unlocks a tier for both.
- **`found` becomes the union, with an `owners` map beside it.** This is the choice that keeps
  the blast radius small. Every existing selector — `tileInfo`, `slotGroups`, `help`, the
  R12 fade, the tier thresholds — asks "what is left on this board", which is a union
  question, so all of them stay correct unedited. Ownership is a parallel
  `Map<string, PlayerId>` that only scoring and the word list consult. Single-player is then a
  match with one player who owns everything, rather than a second code path.
- **Indices cross the wire, not words.** `puzzle.required` is an ordered array and both sides
  have rebuilt it from the grid code, so a find is an index. The relay never learns a word,
  never needs the dictionary, and the rules stay in `src/model/` where they are testable in
  milliseconds. `puzzle.bonus` is a `Set`, so it needs a sorted order to index into.
- **The relay is a Durable Object**, one per room, over a WebSocket. First-finder scoring
  needs an authoritative order for the case where both players submit the same word inside a
  round trip, and a Durable Object is exactly that: single-threaded, one room, one sequence.
  It also holds the event log, so a phone that locks mid-round rejoins from its last sequence
  number instead of losing the match — the likeliest failure in a living room is not the
  network.
- **A word is confirmed before it commits**, rather than applied locally and rolled back if
  the other player got there first. On a home connection that costs perhaps 20–40ms per
  submission, which nobody can feel; taking a word back off the screen after it has landed is
  the thing that would be felt.
- **A match deals its own grid, and hides it until both players are there (R41).** Added after
  the fact, and the reason is the one thing the first cut got wrong: starting a match kept the
  board already on screen, which the player who started it may have been staring at for ten
  minutes, and then let them carry on staring at it while the invite was in the post. Both
  halves of that are a head start. So _Start a match_ now mints a fresh grid down the same
  path the _New grid_ button takes, hangs the room on that, and shows the waiting screen
  instead of the board until the room has two players.
- **This narrows R1.** "No network at runtime" cannot hold for a mode whose entire point is
  two devices agreeing, so it narrows to single-player: the game still opens from disk and
  still plays through with no network, and multiplayer is the one mode that needs one. That is
  a deliberate narrowing rather than a dropped requirement.

Getting the Durable Object cleanly also meant moving the host off Cloudflare Pages, since a
Durable Object class cannot be defined inside Pages Functions and staying would have meant two
deploys for one app. That move is **done** — it went in on its own, with no behaviour in it,
and _Deploying_ describes where the site lives now.

#### How it is built

`src/model/wire.ts` is what travels, and it **imports nothing**. That is the rule that keeps
the relay small: it holds the claim, event and pause shapes, the guards that check a message
before it is believed, and the bounds. A client may say `claim`, `pause` or `resume`; the relay
answers with `welcome`, `events`, `players` or `pause` (R36). Pulling the dictionary in to talk to the relay would have put
a megabyte of word list in the Worker, so `Aid` is defined here and `scoring.ts` takes it from
here rather than the other way round. The deployed Worker is **4.65KB**.

`worker/index.ts` is the Durable Object, one per room, keyed by grid code and room code. It
appends a claim only if that word is unclaimed, and hands a losing claimer **the event that
beat them** — which is what tells their screen the word is gone _and whose it is_, in one
message, rather than a bare refusal. Sockets are hibernated, so the in-memory log is rebuilt
from storage on every wake rather than only at first use; events are stored a key each, so the
log has no size ceiling to keep an eye on. A player who drops keeps their seat: rejoining is
not joining, which is how a round survives a locked phone, and a reconnect closes the socket
it replaces. A third player is turned away.

`src/model/match.ts` is the fold over that log, and everything the game wants to know comes
out of it: who owns what, both scores, whether the board is cleared. Two rules in it are worth
naming. **A gap stops the fold** rather than being skipped: a hole would silently lose whoever
owned the words inside it, and the score and the emptied slots would both be quietly wrong —
so the caller sees the sequence fall short and asks again from there. And **an index this grid does not have still advances the sequence**, because
refusing to would wedge the fold on one bad event for ever.

A match scores each player on what they took and nothing else, so a scoreboard total is the
sum of that player's finds — there is no longest-word bonus for either of them to hold
(F20, see _Scoring_). `findValue` is shared with the solo scorer so a match and a single game
cannot drift on what a find is worth, and a test asserts they agree.

#### On the screen

**The room rides on the fragment** — `medium-c28w2/7k3qz` — so the link that shares a board is
the link that joins the game on it, and no second sharing mechanism was needed. No room means
no socket is opened at all: the ordinary game is the ordinary game, and R1 holds for it
untouched.

**Starting one is a menu on the board's code** (R32), which is where somebody looks when they
want to play the board with another person. It began buried in the help dialog, behind a
paragraph — which is to say it was as good as unfindable, and the first thing asked for once
the game worked was a way in that was not. The code now opens on _Copy link_ and _Start a
match_, and in a match on _Copy the invite link_ and _Leave the match_. Starting one copies the
invite link in the same gesture, because sending it is the next thing anybody wants.

The URL is the controller's business, so the room lives in `useRoom` rather than in the view
(R13). The view asking for a match should not know where that gets written, and the lint rule
that objected to a component reaching for `window.location` was right about it.

That put one trap in the way, and it is worth knowing about because it looked like the match
was broken rather than the URL. `useGame` keeps the address bar on the grid being played, and
it used to do that by comparing the whole fragment — so the moment a board finished building
it rewrote `code/room` back to `code` and threw the room away. It compares the grid code now.

**A submission commits nowhere until the relay answers.** `classify` says what a word would be
without submitting it; a word that would count is sent rather than applied, and lands only when
an event comes back saying whose it is. That is what makes "too slow" possible without ever
taking a word off the screen that had already appeared on it. Once a word is on your screen as
theirs, typing it again is an ordinary duplicate — _"too slow"_ belongs to the moment you
actually lost a race.

**The other player's words are named, and deliberately not green.** Green is what you found;
theirs is grey, still carrying the word, so the slot reads as closed rather than won and one
glance down the list says who has been getting what. Hiding the word would only make you hunt
a slot that had already gone.

#### Their word playing itself out (R42)

A word of theirs used to appear as a slot quietly filling in at the side of the screen, which
is the least you can do with it. It now **walks the grid**: the tiles light one after another
along the route the word takes, with the joining line drawn between them, and then the board
takes it back and the word is theirs on the list. It is the same motion as a revealed word
(R8) and the same timings — 130ms a letter after a 120ms beat, then 700ms of it sitting
there — because the point is that it reads as a word being swiped in, rather than as a
notification.

It costs nothing on the wire. A find already crosses as an index into a puzzle both sides
rebuilt from the grid code, so the receiving screen can look the word up and `puzzle.paths`
already holds a route that spells it — the same route on both machines, since it is whichever
one the generator's solver reached first. Nothing had to be sent, and nothing had to be chosen
at random.

The decisions in it:

- **Theirs is grey and dashed; yours is solid amber.** A sixth hue was the alternative, and it
  would have had to mean something the palette does not already say. Grey is what their finds
  are already drawn in down the word list, so the trace and the slot it fills agree, and the
  dashes carry the distinction where colour cannot — a photograph, a colourblind viewer, the
  corner of your eye. The two lines are drawn separately, and a letter you are holding stays
  yours: their word passing through it does not repaint it mid-swipe.
- **It never plays your own words back at you.** You watched yourself swipe those, and the
  relay hands your own event back to you like any other.
- **It never plays the backlog.** This is the one that would have hurt. A phone that locks
  mid-round comes back and is handed everything it missed in one `welcome`, so the naive
  version replays the whole round as a storm of traces the moment the screen wakes. The socket
  therefore marks how far through the log is _catch-up_ rather than live play, and the queue
  plays nothing at or below that mark. Nothing else in the log can tell the two apart: an event
  looks the same whenever it is heard. There is a unit test for it and a browser test that
  reloads mid-match, and both were run against the suppression disabled to watch them fail.
- **Two words that land together queue rather than overlap.** Two traces on one board at once
  is mush. A word waits for the one in front to finish, and the queue is bounded at four: past
  that the _stalest waiting_ words are dropped, never the one on screen, because taking a
  half-drawn trace away mid-stroke looks like a fault. A dropped animation costs nothing — the
  word is on the list a glance away.
- **It cannot get in the way of your own trace.** It is a separate line and separate state, it
  takes no pointer events, and it is not the entry hook: a word of theirs arriving while you
  are mid-swipe changes nothing about what you are drawing.
- **`prefers-reduced-motion` gets the whole word at once**, held and cleared on the same
  timings, rather than no acknowledgement at all.

The queue and the choosing are `model/opponentTrace.ts` — a fold and a two-step state machine,
unit-tested in milliseconds — and the clock that drives it is `controller/opponentTraces.ts`, a
plain class the screen takes through `useSyncExternalStore`, for the same reason `matchSocket`
is one: a timer in a hook is not testable, and an animation in flight is an external source
rather than model state copied into a component. The tiles carry `data-rival`, like every other
tile state, so the browser test has something stable to hold.

Both players' finds go into the one `found` set, which is what leaves every existing selector
right as it stands: the tile counts, the fade, the help tiers and the progress bar all ask what
is _left_ on the board, and on a shared board that is the union. Ownership is the parallel map
the scoreboard and the word list consult, and nothing else.

#### Pausing (R40)

Somebody has to answer the door. **Pause** is in the actions under the board in a match and
nowhere else — on your own there is nobody to hide the board from, and the clock is yours to
lose.

**Hiding is real, not a curtain.** The board and the word list are not rendered while a pause
is on: `App` puts a panel where the `Board` was, so there are no letters in the page for the
player who paused to read out of devtools while the other one is away from the screen. That is
the whole point of the feature — a pause that only dimmed the grid would be a way to buy
reading time, which is the opposite of what was asked for. The word list goes too, because its
slots carry lengths and opening letters and would otherwise be a free minute's planning.

**The relay decides, not the screen.** A press sends `pause` and hides nothing until the relay
answers, the same rule as a claim and for the same reason: two players pressing inside a round
trip is the same problem as two claiming one word, and the Durable Object is the one thing that
can settle it. The first press in wins; the second is a no-op on a room already paused, and its
sender is told whose pause it is. **Claims are refused while paused**, by the relay rather than
by the screen — a client that kept sending would otherwise bank words behind a pause it called
itself.

**The pause is room state, not an event.** It is stored under its own key rather than appended
to the log: the log is an append-only record of who found what, replayed to work out the score,
while a pause comes and goes, and putting it in there would mean a rejoining player replayed
every pause of the match to discover whether one is on. It is persisted beside `players`, and
rebuilt in the same `blockConcurrencyWhile` on every wake — sockets hibernate, and a room that
dozed off paused has to wake up paused. A player who drops mid-pause comes back paused, from
their `welcome`, and is still barred from resuming if it was not theirs.

**What crosses the wire is a duration, never a timestamp.** Three clocks are involved — two
players and the relay — and none of them agree. A `Pause` carries `forMs`, how long it has run
at the moment of sending, which each side turns into a local time by counting back from its own
`Date.now()`. A timestamp would have been wrong on arrival by whatever the two clocks differ
by, which on a phone left un-synced is minutes.

**The clock stops where it stood.** `GameState` gains `pausedSince`, and `elapsedSeconds` reads
to that moment rather than to now, so the wait costs neither player. Resuming pushes
`runningSince` forward by exactly the length of the pause rather than banking whole seconds, so
ten pauses do not shave ten seconds off; and never past `now`, which is what a player rejoining
mid-pause needs, since the pause began before their own clock did and the shift would otherwise
land in the future and stall them. R34 still holds: the delta is clamped at zero.
`useElapsed` stops ticking altogether while paused — there is nothing to tick for.

**An abandoned pause lapses after two minutes.** Somebody has to be able to get the board back
if the player who paused never comes back, or a match is held hostage for ever. The rule is
purely the length of the pause: after `PAUSE_GRACE_MS` either player may lift it, the relay
enforces it, and every `Pause` on the wire carries the grace so both screens light the Resume
button at the same moment. The alternative considered and rejected was "once the pauser's
socket has been gone a while", which is truer to the case being guarded against but which the
_other_ client cannot predict — it does not know who is connected, so its button would have to
be a guess the relay refused, and a button that silently does nothing is worse than a rule that
is occasionally impatient. Two minutes is long enough for a door and short enough that nobody
sits waiting on a player who has gone.

The grace is the one thing the relay takes from its environment (`PAUSE_GRACE_MS`), because a
test suite cannot wait two minutes out; nothing else reads it and the deployed Worker does not
set it.

#### Waiting for the other player (R41)

Starting a match deals a new grid and keeps it out of sight until there are two of you. Three
things move together, and they are all one rule: nobody sees the letters before both players
can.

**The new grid comes off the existing path.** `useGame.newGrid` is what the _New grid_ button
already calls; it now returns the code it moved to, so `startMatch` can hang the room on that
board in the same gesture — `rooms.start(game.newGrid())`. Minting a seed a second way in
`useRoom` would have been the obvious mistake, and would have put half of _Sharing_ in two
places.

**`matchOpen` is the whole of the reveal rule**, and it lives in the model with the rest of the
match: `players.length >= MAX_PLAYERS || events.length > 0`. The relay keeps a seat for good —
rejoining is not joining — so its roster only ever grows, which is what makes this survive a
locked phone and a reload: every later `welcome` still names both players, and nobody is sent
back to the waiting screen mid-match. The event log is the second way in, for the case where
the roster is not to hand but words have plainly been claimed on this board. `useMatch` derives
`waiting` from it, and the App derives everything else from `waiting`: no hook holds a "have
they arrived yet" flag of its own. What this costs is a beat: a page that has just been
reloaded knows nothing about the roster until the relay's `welcome` lands, so it shows
_Connecting…_ on the waiting screen for that round trip before the board comes back. Guessing
otherwise would mean showing the letters to somebody the relay has not yet said is in a match,
which is the thing this is for.

**The clock is held, not restarted.** A match whose timer had been running while one player
stared at a hidden board is wrong for both of them, so the reducer takes a `clock` action —
running or not, with its own `now` like every other action — and `useGame` asks for `running:
!match.waiting`. It is idempotent on purpose: the effect says what it wants every render rather
than tracking what it last said, and pausing banks what has run instead of losing it. A
finished grid's clock is left alone, because that is the time it took. This is the same
`elapsed`/`runningSince` pair R34 clamps, and the clamp is what keeps a clock started
mid-second from reading `-1:-1` (see _Structure_).

**The hiding is real, and it is worth being plain about what it is not.** While a match is
waiting the board, the readout, the actions and the word list are simply not rendered: there
are no letters in the DOM to read out of devtools, no tiles to trace, and `useEntry` is
disabled so typing reaches nothing. What it cannot do is keep the puzzle secret from a
determined player at their own screen — the grid code is in their address bar, generation is
deterministic, and the game's own generator is in the bundle they have already downloaded. So
this stops a head start, not cheating: somebody who opens a console and rebuilds the puzzle
could always have done that, in a match or out of one, and no client-side answer exists while
both machines build the board from twelve characters. Hiding it server-side would mean the
relay knowing the words, which is the one thing the whole design is arranged not to do.

**What the waiting player gets instead** is the invite link, big and selectable, with the copy
button beside it — that screen is exactly where somebody needs it, since sending it is the only
thing that ends the wait. Under it is the way out: _Play this board on your own_ drops the room
through `useRoom.leave` and hands them the grid that was dealt, so a player nobody turns up for
is not stuck. The same screen carries the connecting, room-full and disconnected cases, because
all four are "you cannot play yet" and the difference is one line of copy.

## Presentation

Newsreader for the wordmark over an Archivo UI on cool newsprint. Navy is for anything you
operate, so green, orange and violet stay meaningful: green found, violet bonus, amber the
live trace. The other player's word playing itself out across the board is grey and dashed
rather than a sixth hue (R42) — see _Playing against someone_. Both themes are defined
token-first, covering all three viewer states (explicit light, explicit dark, and the unstamped
system default).

The toggle (R17) cycles through those same three states — follows your device, light, dark —
rather than flipping between two, so "let the machine decide" stays reachable. It stamps
`data-theme` on the root and sets `color-scheme` to match, which is all the stylesheet needs;
the choice is remembered, and the device setting is read through `useSyncExternalStore` like
any other external source. The counts in the corners of the tiles are sized from the letter
(R16), so they grow with a big 3×3 tile and still fit on a small 6×6 one.

**The line joining the letters is drawn off the tile it runs between (R36).** It was a flat
11px at every size, which is a wire strung between two 91px tiles on a 3×3 and more than the
gap between two 34px ones on a 6×6 phone. It is now 0.3 of the tile width, floored at the old
11px and capped at 20px: the cap is the width of the diagonal channel the tiles' 10px rounded
corners leave at the 8px desktop gap — 8·√2 + 2·10·(√2−1) ≈ 19.6px — and past it a diagonal
stops bridging between the tiles and starts eating the straight edges of the ones it passes.
Measured, with a trace on screen: 20px on every desktop grid, where tiles run from 91px on a
3×3 down to 70px on a 6×6 (0.22 to 0.29 of the tile); 13.8px on a 6×6 at Pixel 7 width, where
the tiles are 46px; and the 11px floor on a 6×6 at 320px, where they are 34px. So it is fatter
everywhere it read thin, and no fatter than it already was where the tiles are smallest. The
tile is measured rather than assumed, because a tile is only as wide as the viewport allows:
the width falls out of the same layout effect that places the line's points, and reaches the
stylesheet as `--trace-width` on the svg. The line keeps its 0.85 opacity — the complaint was
about weight, not colour, and at full opacity it hides the corners of the tiles it crosses.

The GitHub banner (R26) is the familiar diagonal corner, after Tim Holman's github-corners,
recoloured from the tokens so it reads in both themes: the accent navy under a white octocat,
inverting to ink on hover, with the arm's wave stopped by the global `prefers-reduced-motion`
rule along with everything else. It is positioned against the initial containing block rather
than the centred column — a diagonal that stops short of the corner it is meant to fill looks
like a mistake — which also means it scrolls away with the header instead of sitting over the
word list on a phone, where it comes down to 54px. The footer's "A Squaredle-style word hunt"
now links to [Squaredle](https://squaredle.app) itself (R27); the credits either side of it
already linked to SCOWL and WordNet, and the one thing the game is openly modelled on was the
odd one out.

The README's screenshot (R29) is grid `M-c28w7` with exactly half its list found — far enough
in that both tile counts are showing, and the progress bar is honestly half full — plus one
bonus word and a word part-traced, so the amber path and the readout are doing something.
Retaking it means playing to the same place: every other word off the list, so no length group
is finished off and the empty slots stay in shot. It was retaken for R36 — the trace is the
thing the change is about — by playing those same sixteen words and stopping the clock shot at
the same 0:17.

**The board never spans the full width** (R22). It takes every gesture that starts on it —
`touch-action: none`, because a trace can go in any direction and the browser must not steal a
downward one for scrolling — so on a phone a board that reached both edges left nowhere to
scroll from. Below the two-column breakpoint the board keeps 28px of padding either side, which
with the page's own 16px is a thumb's width of ordinary page to swipe on. The tiles came down a
little and the gaps went up to 10px in the same change, which also helps the diagonal rule:
more space between the tiles means more room between their hit circles. A test asserts the
gutters are there at phone width, and that the letters did not shrink to nothing in the
process. The layout is two columns above
900px and one below, with the board capped per grid size; no horizontal overflow at 390px,
including halfway through a turn. All motion is skipped under `prefers-reduced-motion`.

## Structure (R13)

```
src/model/               the game itself: plain TypeScript, no React and no DOM
src/controller/          React hooks binding the model to the browser
src/view/                presentational components and their CSS modules
src/data/words.ts        the dictionary, generated from SCOWL
src/data/definitions.ts  the glosses, generated from WordNet
worker/                  the match relay: a Worker of its own, with its own config
e2e/                     Playwright specs, run against a production build
scripts/                 the word-list and definition builds, the single-file bundler, and
                         the two helpers the deploy job needs
wrangler.jsonc           the Worker that serves the built site and the relay
docs/screenshot.png      the board mid-game, for the README
```

**Model.** The dictionary, grid generator, solver, and the game itself as a pure reducer over
an immutable `GameState`, with selectors (`tileInfo`, `slotGroups`, `help`, `revealableWords`,
`slotFor`) for everything the screen needs. `scoring.ts` is another such selector: `scoreGame`
reads a `GameState` and adds no state of its own (R31). `match.ts` is the same idea over a
match: a fold from an event log to owners and scores. `opponentTrace.ts` is a third: a fold
from the same log to the queue of their words waiting to play themselves out, plus the step
that walks one across the grid (R42). `wire.ts` is what travels, and imports
nothing at all — see _Playing against someone_ for why that matters. Actions carry their own `now`, so even the clock
is pure. Nothing here imports React or touches the DOM, and an ESLint rule enforces that, which
is why all of it is unit-testable in milliseconds without a browser.

**Controller.** React hooks for the parts that are about _this_ runtime: `useGame` (which grid
is loaded, persistence, the URL, announcements), `useEntry` (pointer tracing, typing, the
reveal animation), `useFlash`, `useElapsed` (over `useWallSeconds`, which is also what keeps the
lapse of a pause current, R40), `useToast`, `useTheme` (R17) and `useDefinition`
(R18, which is where the lazy import of the glosses lives), `useMatch`, `useHash`, `useRoom`
(R30, R32) and `useOpponentTrace` (R42), plus plain modules for storage, the clipboard,
`matchSocket` — a plain class, so reconnecting and asking only for what was missed are testable
without a browser — and `opponentTraces`, the clock behind R42, a plain class for the same
reason and read through `useSyncExternalStore`. The pointer maths in `hitTest.ts` is pure and separately tested — the rule that
makes diagonals work (R5) is a unit test, not only a browser test.

**View.** Components that take props and render, with CSS modules and a token file carrying
both themes. No game logic: the closest it comes is choosing which copy goes with an outcome.

Three details worth naming:

- **State is derived, not synchronised.** No hook copies model state into its own state and
  reconciles it in an effect. The flash is computed from the last feedback, the clock from
  `useSyncExternalStore` over the wall clock, the turn animation from the difference between
  the turn being shown and the turn asked for, and a half-entered word is tied to the grid it
  belongs to so a new grid invalidates it for free. Whether a match is still waiting for its
  second player is derived the same way, from the relay's own roster rather than from a flag a
  hook sets when somebody arrives (R41). The same rule is why the loaded game and
  the grid it came from are one value rather than two kept in step (see _Sharing and
  persistence_), and why the other player's word playing itself out (R42) lives in a plain
  class read through `useSyncExternalStore` rather than in a hook's state: an animation in
  flight is an external source, not model state copied into a component. The react-hooks lint
  rules said as much about the first cut of it, which did copy.
- **Tiles carry `data-` attributes for their state** (`data-lit`, `data-flash`, `data-spent`,
  `data-starts`, `data-uses`, `data-rival`), and the svg the joining line is drawn in carries
  `data-trace`, with a `data-line` of `own` or `rival` on each of the two polylines inside it. CSS module class names are hashed, so tests need something
  stable to hold, and the counts have to be attributes anyway to be drawn by `::before` and
  `::after` without landing in the tile's text content. The same reasoning puts `data-status` on
  the scoreboard, and `data-paused` on the play area with `data-paused-by` and `data-can-resume`
  on the pause panel (R36) — a paused board has no tiles to hold on to.
- **The word data is a generated TypeScript module**, not JSON. Every toolchain in the project
  imports it without a loader, and the words arrive as four string literals rather than as
  122,235 object keys.
- **`elapsedSeconds` clamps its delta at zero (R34).** `useElapsed` floors the wall clock to
  whole seconds so `useSyncExternalStore` has a stable snapshot, but `runningSince` keeps
  millisecond precision from `Date.now()`, so a grid started mid-second could see the floored
  clock read up to a second behind it — a new grid briefly showed `-1:-1` before this was
  clamped. `formatClock` also clamps, belt-and-braces, since `Math.floor` and `%` both keep the
  sign of a negative dividend.

## Building

`npm run build` typechecks and emits a minified, hashed build into `dist/`, with the
dictionary in its own chunk so a code change does not invalidate a megabyte of cached words,
and the definitions in a second one so they are not downloaded until a definition is asked for.
`npm run build:single` produces the same game as one self-contained HTML file, for contexts
that can only take a single file. Sourcemaps come with it unless `NO_SOURCEMAPS=1` is set,
which is how CI builds what it publishes — see _Deploying_.

Generation runs on the main thread behind a "building a grid" state, not in a worker. A worker
would need its own copy of the dictionary — the main thread has to keep one anyway to tell
"not a word" from "not on this grid" — and a megabyte twice over costs more than the 150ms it
would save on the hardest grid.

## Deploying (R24)

Merges to `main` publish; pull requests get a preview. Both come out of the `deploy` job in
`.github/workflows/ci.yml`, which needs `check` and `e2e` to pass first — a preview link
nobody can trust, or a production deploy of a build that does not typecheck, is worse than
none.

The host is a **Cloudflare Worker serving static assets**, uploaded from CI with `wrangler
deploy` rather than letting Cloudflare build the repo itself: the build already happens here,
behind the checks, and this way there is one build to reason about instead of two. The Worker
has no `main` — there is no code, only files to serve — so `wrangler.jsonc` is barely more
than a name and a directory. `main` publishes; any other branch runs `wrangler versions
upload` instead, which uploads a version that answers on a preview URL without becoming what
the custom domain serves. The job then rewrites a single comment on the pull request with the
branch's aliased preview URL — one link that follows the branch, plus the immutable
per-version one beside it — rather than leaving a stack of dead links.

This replaced **Cloudflare Pages**, which is where it started and ran happily for some time.
Two things moved it. Cloudflare's own guidance now sends new projects to Workers and says
plainly that Pages is no longer where the work is going; and a Durable Object class cannot be
defined inside Pages Functions, so the multiplayer relay (R30) would have meant a second
deploy of a second artefact alongside the first. The migration is recorded here because it is
the sort of thing that looks arbitrary a year later.

Production answers on **squiggle.cmp.mov** (R28), a custom domain attached to the Worker,
alongside the `squiggle.<subdomain>.workers.dev` hostname it comes with. Nothing in the build
knows about it, and that is the point: `base: './'` and a grid code in the fragment mean the
same artefact serves from any origin, so the domain is Cloudflare configuration rather than an
environment variable the deploy job has to be told about.

The Worker is named `squiggle`, deliberately **not** `squiggle-gb` after the Pages project it
replaced. The two have to run side by side while the domain is moved across, which a shared
name would not allow, and it makes a rollback the whole of moving the domain back.

Branch names need sanitising now, which Pages did silently and Workers does not. A preview
alias takes lowercase letters, numbers and dashes, has to begin with a letter, and together
with the Worker's name and a joining dash has to fit inside a 63-character DNS label — so
`scripts/previewAlias.mjs` reduces a branch name to something that satisfies all three, and
reads the Worker's name out of `wrangler.jsonc` rather than repeating it. The branch this
arrived on has a slash in it and would have failed the upload untouched, so the rule is
load-bearing from the first pull request and is unit-tested accordingly.

Reading back what was deployed needs its own step for a duller reason: `wrangler versions
upload` prints both preview URLs but has no machine-readable output, and
`cloudflare/wrangler-action` exposes only the versioned one. Both are written to the file
`WRANGLER_OUTPUT_FILE_PATH` names, one JSON object per line, so `scripts/previewUrls.mjs`
reads them from there. That is also why the action is gone: with wrangler a pinned
devDependency, the job runs it directly and its version is Dependabot's business like every
other tool here, rather than a string in a YAML file that nothing checks.

GitHub Pages was the first thought and does not fit. A repository gets one Pages site, so
previews would mean publishing into `pr-<n>/` subdirectories of a `gh-pages` branch, and at
4.2MB a build that is a megabyte of dead blobs in the history per preview push, plus a race
whenever two branches deploy at once. It also costs money here: this repository is private,
and Pages from a private repository needs a paid plan while still serving the site publicly.

Two properties of the app make preview URLs free of configuration, and both are worth keeping:
`base: './'` in `vite.config.ts` emits relative asset URLs, so a build runs from any path; and
the grid code lives in the URL fragment, so there is no history routing needing server-side
rewrites. A preview at `<branch>-squiggle.<subdomain>.workers.dev` behaves exactly as the
production site does, share links included — `useGame` reads the fragment and `clipboard.ts` builds share URLs
from `window.location.href`, so both follow whatever origin they find themselves on.

Deployed builds are the `NO_SOURCEMAPS=1` variant: 4.2MB rather than the 9.3MB a local build
writes, and more to the point the source stays unpublished, which a private repository behind
public preview URLs wants. Neither figure is what a player downloads — a cold visit is about
467KB gzipped (the app and the word list), with the 1.07MB gzipped definitions chunk fetched
only when a definition is asked for.

Setting this up on a fresh account is four things, done once: an API token with the Workers
_Edit_ permission, that token and the account ID as the `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` repository secrets, the custom domain attached to the site Worker, and
`RELAY_URL` as a repository **variable** pointing at the relay
(`wss://squiggle-relay.<subdomain>.workers.dev`). Neither Worker needs creating — the first
`wrangler deploy` of each makes it. Pull requests from
forks skip the job, as do Dependabot's: neither can see the secrets, and neither should be
able to deploy anyway.

`npm run deploy:check` is `wrangler deploy --dry-run`, and the `check` job runs it after the
build: a Worker config that will not load is then a red pull request rather than a red `main`.
It does not catch everything, and one gap is worth knowing about.

Two things about previews are worth knowing, and the second **narrows R24**.

**A pull request that introduces a Durable Object cannot upload a version at all.** Migrations
are applied by `wrangler deploy` and refused by `wrangler versions upload` — _"This Worker has
a pending Durable Object migration, which cannot be applied by `wrangler versions upload`"_ —
until the migration has landed in production, which happens on merge. The dry run does not see
it, because nothing is wrong with the configuration; the migration is simply not applied yet.
That one is once per new Durable Object class, and it is the same shape as the bootstrap before
it: a preview is a new version of something already there, so anything that has to exist first
belongs to a deploy.

**There are two Workers, and the reason is preview URLs.** Cloudflare does not generate them
for a Worker that implements a Durable Object:

> Preview URLs are not generated for Workers that implement a Durable Object, including
> Containers and Sandbox Workers.

The relay is a Durable Object, so for one change the site had none — R24's second half went
with it, and the pull request comment carried a line explaining itself rather than a link.
That was recorded here as a narrowing and then undone, because a preview on every pull request
turned out to be worth more than one Worker was: `wrangler.jsonc` is now the site, files and
nothing else, and `worker/wrangler.jsonc` is `squiggle-relay`, code and nothing else. The site
has no Durable Object, so it has its previews back.

What it costs is that the page can no longer assume the relay is wherever it came from.
`VITE_RELAY_URL` tells the build where the relay answers, and CI passes it from a repository
variable rather than a literal, because the hostname is account-specific and nothing else here
knows one. Unset, it falls back to the page's own origin, which is what a deployment serving
both from one place wants and what `wrangler dev` gives you. A preview therefore plays against
the **production** relay, which is harmless: a room is a grid code and a room code, so a
preview and production only meet if two people pick the same pair.

The relay deploys from `main` only. A pull request gets a preview of the site; deploying a
relay per branch would hand two players a different room each, which is the one thing a relay
must not do.

## Dependencies (R25)

Dependabot opens the updates as pull requests, weekly, per `.github/dependabot.yml` — npm and
the workflow actions both, the latter because a Node 20 deprecation sat unread in the
workflows until a deploy log happened to mention it. Routine minor and patch bumps are grouped
into one pull request each for runtime and dev dependencies; majors arrive one at a time,
since those are the ones worth reading. Each gets the full check suite and no preview.

`@types/node` is a third case, and the opposite one: it is not held back, but its major is
meaningless on its own, because it describes the Node that CI runs (24, `node-version` in
`.github/workflows/ci.yml`). A new major there is a prompt to move the runtime in the same
pull request — which is how 24 arrived, the types and the three `node-version` lines together
— rather than a bump to take by itself. Typing against a Node the workflow does not run would
let `scripts/` and the Vite config compile against APIs that are not there.

The runtime is the LTS, not the newest release, and that is now a rule rather than a
preference. Dependabot proposed `@types/node` 26 and the matching move to Node 26 got as far
as CI, where `npx playwright install --with-deps chromium` hung twice in the same place: the
173.9MB Chromium zip downloaded in a second, and then nothing at all until the job was
cancelled eight minutes later. Playwright is pinned at 1.56.1 to match the dev environment's
Chromium, and its installer does not survive Node 26. Node 24 runs the same suite end to end,
so the runtime tracks LTS and `@types/node` tracks the runtime.

`@vitest/coverage-v8` is the other version that is not free to move on its own: it is
released with `vitest` and its peer range is that exact major, so the two go up together or
neither does — which is what Dependabot's grouped dev-dependency pull request is for.

Two dependencies are held back deliberately, and the config says so where someone changing it
will look: TypeScript stays below 6.1 while typescript-eslint's peer range does, and
`@playwright/test` matches the Chromium in the dev environment, so moving it means installing
a browser to match rather than editing a number.

## Asking Claude in an issue (R33)

`.github/workflows/claude.yml` runs `anthropics/claude-code-action` when a comment, issue or
review mentions `@claude`, and `.github/workflows/claude-code-review.yml` runs the same action
over every pull request. Only the first of the two does any work on the repository, and it
needs two things the action's starter template does not give it.

**The job's `permissions:` block is where the runner's token comes from**, and nothing above it
can widen the result. It was left on `contents: read`, so `git push` came back `403: Write
access to repository not granted` — twice, once with the repository and App settings checked in
between, because the message points at the wrong layer. Pushing a branch needs `contents:
write`, opening the pull request needs `pull-requests: write`, and writing back to the issue
that asked needs `issues: write`.

**The action allows file edits, read-only git and the GitHub tools, and nothing else.** Every
command in _Before committing_ — `npm run lint`, `format:check`, `typecheck`, `test`, `build` —
came back "requires approval" in a run with nobody there to approve it, so the change that was
asked for was reasoned about but never executed. `claude_args` adds `npm`, `npx`, `node` and
`git` to that base. The runner also has to be prepared like any other: `actions/setup-node` and
`npm ci` run before the action, on the same Node 24 as `check` in `ci.yml`, because there is no
`node_modules` to lint against otherwise. Playwright's browser is deliberately _not_
pre-installed — `npx playwright install chromium` is one allowed command away on the runs that
change behaviour, and a 174MB download is not worth paying on the ones that answer a question.

## Testing

241 unit tests (Vitest) cover the model, the pure parts of the controller, and the deploy
helpers: the generation invariants above across every difficulty, a brute-force check that the start and used-square
sets allow for every route a word has, the reducer's outcomes and transitions, snapshot round
trips, the help tiers and opening shapes, the hit-testing rules, the theme cycle, that the
definition lists line up with the word lists they run parallel to, and that the dictionary is
British in both directions. A grid code round trips through every difficulty and every seed a
grid can be dealt, out of a bare code, a fragment or a fragment carrying a room (R6, R30);
the turn mapping is a permutation of the squares the board already had, two quarter turns
make the half turn, and the other way undoes it (R7); the difficulty table gets harder in
every direction at once and names an anchor that fits on its own grid (R20, R21); and the
guards in `wire.ts` are checked here as well as through a live relay, because they are the only
thing between a hostile client and the event log. The scoring rules (R31) get their own suite: the published curve
and that it stays superlinear, what a hint and a reveal each cost, a bonus word's flat rate,
and that no find is ever paid twice — a card totals its words exactly, and a longer word adds
the curve price rather than double it (F20). Those last checks were run against the scorer with
its old crown still in to confirm they fail. The deploy helpers are tested because they run
nowhere but CI, where a mistake is a red pull request rather than a failed assertion:
that a branch name comes out as a legal preview alias whatever is in it, that the alias plus
the Worker's name still fits a DNS label, and that the preview URLs are read back from what
wrangler recorded. Each of those checks, and each of the newer ones above, was run against a
deliberately broken scorer, parser, guard or helper to confirm it fails. The run is measured as
it goes, and the thresholds it is measured against are the CI check (R36) — see _Coverage_.

The match rules (R30) get their own suite over the event log: that a word goes to whoever
claimed it first, that a replayed tail changes nothing, that a gap stops the fold rather than
leaving a hole, and that a scoreboard total is the sum of that player's finds and agrees with
the solo scorer on every one of them. The reveal and the clock it gates (R41) are tested at the
model level, where they live: that one player in the room is not enough and two are, that a
roster in either order still counts, that a log with claims in it opens the board whatever the
roster says, and — over the reducer — that a held clock stays at zero however long the wait,
starts from zero when it is released, banks rather than loses what has already run, is
idempotent so the caller can simply say what it wants, and leaves a finished grid alone.

Their word playing itself out (R42) gets two suites, because it is two things. The choosing is
tested over the log: that their finds are queued and mine are not, that a `welcome` backlog is
skipped whole and the first live find after it still plays, that offering the same log twice
queues nothing twice, that a gap does not strand the queue, and that a flurry drops the stalest
waiting words rather than the one on screen. The clock is tested over fake timers: that a word
lights a tile at a time and then clears, that a second word waits rather than overlapping, that
`prefers-reduced-motion` lights the lot at once, and that a backlog starts no timer at all.
Both the backlog checks were run with the suppression disabled to confirm they fail.

The paused clock (R40) is model arithmetic, so it is unit-tested rather than only clicked at:
that the clock stops where it stood however long the pause runs, that the paused seconds come
back to neither player, that several pauses add up, that the sub-second remainder survives so
pausing ten times shaves nothing, that a pause which began before this device joined it stalls
nobody afterwards, that nothing — word, hint or reveal — is taken while paused, and that the
snapshot saves the frozen time. Those were run against an `elapsedSeconds` that ignored the
pause, and five of them fail.

21 relay tests (`npm run test:worker`) run against a real Worker under `wrangler dev`, two
WebSocket clients at a time, because the property the whole design rests on — that one of two
simultaneous claims wins and the other is told who beat them — cannot be asserted about a pure
function. They cover joining, a third player being turned away, a dropped player taking their
own seat back, a contested word, gapless numbering, a rejoin replaying only the unseen tail,
and rubbish from a client being dropped without reaching the log. Pause (R36) is the same kind
of property and tested the same way: both screens told, claims refused while it is on, two
pauses inside a round trip settling on the first, only the pauser lifting it, a player who
dropped mid-pause coming back paused and still not the pauser, the pause outliving every socket
in the room, and a lapsed pause being liftable by the other player. That last one needs the
grace to be short, which is why the relay takes it from `PAUSE_GRACE_MS` and this suite is the
only thing that sets it. Each was run against a relay broken in the matching way to confirm it
fails.

That suite needs a state directory of its own, and finding out why cost an hour: a Durable
Object keeps its storage on disk between runs, so the first run passed and every run after it
failed identically, on rooms that were already full and already played. It is worth knowing
that a green relay suite proves nothing if it has been run twice.

End-to-end tests (Playwright) run against a production build, over three projects — a
desktop and a phone viewport, plus a **match** project for the two-player specs — so the phone-specific rules are checked where they apply rather than
asserted about a resized desktop: typing, dragging, the diagonal and fast-drag cases, the
width of the line joining the letters against the size of the tiles it runs between (R36,
checked on both viewports and run against the flat 11px to confirm it fails), bonus
words, hints, reveal, turning, definitions, the theme toggle, sharing, reload, starting a new
grid (R23: the clock back to zero, and no progress carried over), finishing a
grid, the scroll gutters (R22, skipped on desktop, the one skip in the suite), horizontal
overflow including mid-turn, and the two links out of the page — that the corner is flush with
the page's own top right and points at the repository (R26), and that the footer credits
Squaredle with a link (R27). The page object waits for the grid code it asked for rather than
for any grid, so a spec cannot pass by looking at the previous puzzle.

The match project exists because `vite preview` has no relay in it: it answers 200 to the
WebSocket path and the game sits reconnecting for ever, which is exactly what it looked like
the first time. Those specs run against the real Worker under `wrangler dev` instead, two
browser contexts at once, and check that a word one player finds arrives on the other's screen
marked as theirs and counted on both boards — and that it gets there by playing itself out
across their grid, tile by tile, while the player who swiped it sees no such thing, and that a
reload replays none of it (R42), and and that a pause takes the tiles out of _both_
pages — counted, not merely looked at — with only the pauser's Resume button live and no Pause
button at all on a solo board (R40).

Two more cover the wait (R41): that starting a
match deals a board other than the one being studied and shows no letters at all — the tiles
are not in the DOM and the grid's longest word is nowhere in the page's HTML — that typing
reaches nothing and the clock is still at zero two and a half seconds later, that both players
see the same letters once the second one joins and the clock then starts from zero, and that a
player nobody turns up for can drop the room and play the board on their own. The first match
spec also reloads a player mid-round, because a seat that is kept is only useful if a reload
comes back to the board rather than to the wait. Where a check exists for
a bug that was fixed, it has been run against the broken code to confirm it fails.

### Coverage (R36)

`npm test` measures coverage as it runs: `@vitest/coverage-v8`, a table in the terminal and
`lcov` plus `json-summary` written to `coverage/` for anything that wants to read the run back.
CI needed no new step for it — the `check` job already runs `npm test`, and the thresholds in
`vite.config.ts` are what fails it.

Measured on 2026-09-17, over everything the unit suite is answerable for: **89.44% of
statements, 88.60% of branches, 86.53% of functions and 90.60% of lines**. `src/model/**` on its
own is 97.47 / 93.44 / 100 / 99.44. The thresholds are those figures rounded down to whole
percent — 89 / 88 / 86 / 90 overall, and a floor of its own for the model at 97 / 93 / 100 / 99,
because the model is the game and it is plain TypeScript with no excuse for a gap. Both gates
were run against a threshold raised above the real number to confirm they fail.

**The thresholds only ever go up.** They are raised when the real number rises, and never
lowered to turn a red build green: a threshold lowered is the gate taken off. That is the whole
point of pinning them at a measured number rather than an aspirational one.

**What is not measured, and why.** The generated word and definition modules (`src/data/**`),
the type-only module, the test fixtures and the one line that mounts the app are excluded
because there is nothing there to execute. The whole of `src/view/**` is excluded, and so are
the twelve controller modules whose bodies only run against a real DOM, socket or clipboard —
`useGame`, `useEntry`, `useMatch`, `useRoom`, `useHash`, `useFlash`, `useToast`,
`useDefinition`, `useOpponentTrace`, `matchSocket`, `storage` and `clipboard`. **Those are covered, just not from
here**: the Playwright suite is what drives them, and Vitest's instrumentation cannot see a
browser run, so measuring them would report 0% for code that is exercised end to end every CI
run. The controller ones are named one at a time rather than swept up by a wildcard, so a new
hook is measured — and drags the number down — until somebody decides otherwise in review.
`useOpponentTrace` is the first hook that decision has been taken for: it is a
`useSyncExternalStore` binding over `opponentTraces`, which is itself a plain class and
unit-tested to the hilt, so what is excluded is the wiring rather than the rule. The rule
is measured; the four lines that hand it to React are not.

What is in and scores badly is in on purpose. `useElapsed` and `useTheme` sit at 14% and 18%,
because only their pure helpers can be reached without React; `scripts/inline.mjs` is at 0%,
because nothing tests the single-file bundler yet. Those are honest gaps, and the global
threshold is lower than it could be because of them, which is the right way round: excluding
them would hide the debt and raise the number in the same move.

`perFile` was passed over for that reason too — it would have to be set at whatever the worst
file scores, which is no gate at all — and the per-directory floor on `src/model/**` says what
it was meant to say instead: the pure layer stays near-total while the rest of the tree
ratchets up behind it.

## Not built

No daily puzzle, no accounts or leaderboards. The live two-player match (R30) is built — relay,
rules and screen — and recorded under _Playing against someone_, along with the scoring (R31)
it shares with a solo game. What is not built around it: no lobby beyond a room code on the end of the link and the waiting
screen it opens on (R41), no names (the scoreboard says
_You_ and _Them_), no more than two players, no rematch button, and no spectating.

**Literal 100% coverage is not built, and is not being aimed at** (F23). What was asked for
was 100% and a check to hold it there; what is built is the check, pinned at the real number
and ratcheting up (R36, see _Testing_). The view layer and the browser-bound hooks are covered
by Playwright, which Vitest cannot see, so a 100% figure could only be bought by excluding them
— which is hiding the gap, not closing it — or by writing tests to the metric rather than to
the behaviour, which would make the suite worth less than it is now. The gate stops coverage
falling, which was the half of the ask that has teeth.

R24 holds again in both halves, at the cost of a second Worker and a build that has to be
told where the relay is — see _Deploying_. What is still not there: the relay accepts a socket
from any origin, since a room code is the only thing guarding it, which is proportionate for a
game two people play against each other and would not be for anything else. The help tiers are not adjustable;
the word list is fixed at build time. There is no mobile keyboard input beyond tracing, which
matches the original. No routing library: one screen, and the grid code lives in the fragment.
No state-management library either — a reducer in the model and a handful of hooks around it
is the whole of it. And there is no longest-word bonus any more: one was built and then taken
out again, for the reasons under _Scoring_ (F20).
