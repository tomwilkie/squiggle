# Squiggle GB — design

A single-page word hunt in the style of [Squaredle](https://squaredle.app): find every word
hidden in a grid of letters by tracing a path through touching squares. A React and
TypeScript app, built with Vite; no network at runtime and no backend.

This document records what was asked for, how it works, and the decisions that are not
obvious from the code.

## Requirements

Each requirement is tagged with where it came from: **Brief** for the opening ask, and
**F1**–**F16** for the rounds of feedback that followed.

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

## Help that arrives on its own (R9–R12)

| Found      | What appears                                                       |
| ---------- | ------------------------------------------------------------------ |
| a third    | each letter shows, top left, how many words **start** on it        |
| a half     | each letter shows, bottom right, how many words **run through** it |
| two thirds | the list shows how every remaining word **opens**                  |

An opening is one letter up to five (`p••••`), two from six (`ra••••`), and from nine letters
a glimpse of the ending too (`pr•••••••on`). A line under the progress bar names the next
tier and how many words away it is.

**Counts are about the words you have left**, so they fall as the grid clears, and they allow
for _every_ route a word has rather than the one the solver happened to keep — a word
traceable from two different squares is counted on both. This is why step 7 of generation
exists. The numbers are held in `data-` attributes and drawn with `::before`/`::after`, so
they stay out of the tiles' text content and nothing downstream has to know about them.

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

## Presentation

Newsreader for the wordmark over an Archivo UI on cool newsprint. Navy is for anything you
operate, so green, orange and violet stay meaningful: green found, violet bonus, amber the
live trace. Both themes are defined token-first, covering all three viewer states (explicit
light, explicit dark, and the unstamped system default).

The toggle (R17) cycles through those same three states — follows your device, light, dark —
rather than flipping between two, so "let the machine decide" stays reachable. It stamps
`data-theme` on the root and sets `color-scheme` to match, which is all the stylesheet needs;
the choice is remembered, and the device setting is read through `useSyncExternalStore` like
any other external source. The counts in the corners of the tiles are sized from the letter
(R16), so they grow with a big 3×3 tile and still fit on a small 6×6 one.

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
is finished off and the empty slots stay in shot.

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
e2e/                     Playwright specs, run against a production build
scripts/                 the word-list and definition builds, the single-file bundler, and
                         the two helpers the deploy job needs
wrangler.jsonc           the Worker that serves the built site
docs/screenshot.png      the board mid-game, for the README
```

**Model.** The dictionary, grid generator, solver, and the game itself as a pure reducer over
an immutable `GameState`, with selectors (`tileInfo`, `slotGroups`, `help`, `revealableWords`,
`slotFor`) for everything the screen needs. Actions carry their own `now`, so even the clock
is pure. Nothing here imports React or touches the DOM, and an ESLint rule enforces that, which
is why all of it is unit-testable in milliseconds without a browser.

**Controller.** React hooks for the parts that are about _this_ runtime: `useGame` (which grid
is loaded, persistence, the URL, announcements), `useEntry` (pointer tracing, typing, the
reveal animation), `useFlash`, `useElapsed`, `useToast`, `useTheme` (R17) and `useDefinition`
(R18, which is where the lazy import of the glosses lives), plus plain modules for storage and
the clipboard. The pointer maths in `hitTest.ts` is pure and separately tested — the rule that
makes diagonals work (R5) is a unit test, not only a browser test.

**View.** Components that take props and render, with CSS modules and a token file carrying
both themes. No game logic: the closest it comes is choosing which copy goes with an outcome.

Three details worth naming:

- **State is derived, not synchronised.** No hook copies model state into its own state and
  reconciles it in an effect. The flash is computed from the last feedback, the clock from
  `useSyncExternalStore` over the wall clock, the turn animation from the difference between
  the turn being shown and the turn asked for, and a half-entered word is tied to the grid it
  belongs to so a new grid invalidates it for free. The same rule is why the loaded game and
  the grid it came from are one value rather than two kept in step (see _Sharing and
  persistence_).
- **Tiles carry `data-` attributes for their state** (`data-lit`, `data-flash`, `data-spent`,
  `data-starts`, `data-uses`). CSS module class names are hashed, so tests need something
  stable to hold, and the counts have to be attributes anyway to be drawn by `::before` and
  `::after` without landing in the tile's text content.
- **The word data is a generated TypeScript module**, not JSON. Every toolchain in the project
  imports it without a loader, and the words arrive as four string literals rather than as
  122,235 object keys.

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

Setting this up on a fresh account is three things, done once: an API token with the Workers
_Edit_ permission, that token and the account ID as the `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` repository secrets, and the custom domain attached to the Worker. The
Worker itself needs no creating — the first `wrangler deploy` makes it. Pull requests from
forks skip the job, as do Dependabot's: neither can see the secrets, and neither should be
able to deploy anyway.

`npm run deploy:check` is `wrangler deploy --dry-run`, and the `check` job runs it after the
build: a Worker config that will not load is then a red pull request rather than a red `main`.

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

Two dependencies are held back deliberately, and the config says so where someone changing it
will look: TypeScript stays below 6.1 while typescript-eslint's peer range does, and
`@playwright/test` matches the Chromium in the dev environment, so moving it means installing
a browser to match rather than editing a number.

## Testing

110 unit tests (Vitest) cover the model, the pure parts of the controller, and the deploy
helpers: the generation invariants above across every difficulty, a brute-force check that the start and used-square
sets allow for every route a word has, the reducer's outcomes and transitions, snapshot round
trips, the help tiers and opening shapes, the hit-testing rules, the theme cycle, that the
definition lists line up with the word lists they run parallel to, and that the dictionary is
British in both directions. The deploy helpers are tested because they run nowhere but CI,
where a mistake is a red pull request rather than a failed assertion: that a branch name comes
out as a legal preview alias whatever is in it, that the alias plus the Worker's name still
fits a DNS label, and that the preview URLs are read back from what wrangler recorded.

60 end-to-end tests (Playwright) run against a production build, over two projects — a desktop
and a phone viewport — so the phone-specific rules are checked where they apply rather than
asserted about a resized desktop: typing, dragging, the diagonal and fast-drag cases, bonus
words, hints, reveal, turning, definitions, the theme toggle, sharing, reload, starting a new
grid (R23: the clock back to zero, and no progress carried over), finishing a
grid, the scroll gutters (R22, skipped on desktop, the one skip in the suite), horizontal
overflow including mid-turn, and the two links out of the page — that the corner is flush with
the page's own top right and points at the repository (R26), and that the footer credits
Squaredle with a link (R27). The page object waits for the grid code it asked for rather than
for any grid, so a spec cannot pass by looking at the previous puzzle. Where a check exists for
a bug that was fixed, it has been run against the broken code to confirm it fails.

## Not built

No daily puzzle, no accounts or leaderboards, no server. The help tiers are not adjustable;
the word list is fixed at build time. There is no mobile keyboard input beyond tracing, which
matches the original. No routing library: one screen, and the grid code lives in the fragment.
No state-management library either — a reducer in the model and a handful of hooks around it
is the whole of it.
