# Squiggle GB

[![CI](https://github.com/tomwilkie/squiggle/actions/workflows/ci.yml/badge.svg)](https://github.com/tomwilkie/squiggle/actions/workflows/ci.yml) [![Coverage](https://codecov.io/gh/tomwilkie/squiggle/graph/badge.svg)](https://codecov.io/gh/tomwilkie/squiggle)

A word hunt in the style of [Squaredle](https://squaredle.app): find every word hidden in a
grid of letters by tracing a path through touching squares. British English throughout, four
difficulties, grids generated on demand rather than drawn from a puzzle bank.

**[Play it at squiggle.cmp.mov](https://squiggle.cmp.mov)**

![A 4x4 Medium grid half solved: a progress bar above the board with the count and score
under it, found words in green down the right and empty slots beside them, a word part-traced
in amber across the letters, and the counts each tile has picked up along the
way.](docs/screenshot.png)

Built as a React + TypeScript single-page app. See [DESIGN.md](DESIGN.md), and the four
documents it indexes in [docs/design/](docs/design/), for the requirements this was built to
and the decisions behind it.

```sh
npm install
npm run dev        # development server
npm run build      # production build into dist/
npm test           # model unit tests
npm run test:e2e   # plays the built app in Chromium
```

## How it plays

Letters join in any direction — across, down or diagonally — and a word is a path through
touching squares that never reuses a square. Words must be four letters or longer. Drag
across the letters, or type the word and press Enter; typing highlights the path as it goes,
so you can see whether it exists. The squares light up as the word lands: green when it counts,
amber when the word is real but scores nothing — you have found it already, or it is too rare
for the list — and red when you have got it wrong.

One bar above the grid says how much of the list has gone, with a tile under it for the words
you have found and what they have scored, and the clock beside it. Finishing — or giving up —
is announced there too.

The panel lists a slot for every word you still need, grouped by length. The list is the
British dictionary down to the point where words stop being ones anybody uses (SCOWL level
50); trace something rarer — `daws`, `knar` — and the game says so rather than asking you to
have found it.
**Bonus words** are what a British dictionary leaves out but you might well spot anyway:
American spellings, names and places, slang, abbreviations, contractions such as `gonna`. They
are counted separately and never needed to finish a grid, so `colour` is on the list and `color`
is a bonus.

Help arrives as the grid fills up: a third of the way in, each letter shows how many words
start on it; at halfway, how many run through it; at two thirds, the list shows how every
remaining word opens. Where the grid spells a word more than one way the counts follow one of
them, so they count the words you have left rather than the ways of finding them, and any route
still takes the word when you trace it. Letters nothing on the list needs any more fade out, so
a finished grid has faded away entirely. **Reveal a word** traces out a whole word of six
letters or fewer, once a grid.

Finish a grid — or give up on one — and it totals up what you scored. Longer words are worth
disproportionately more (a nine is worth eight fours) and a bonus word is worth a flat 2. Help
costs: a word found after the list starts showing the openings is worth half, and a word the
game revealed is worth nothing, though it still clears its slot. So hanging back until the clues
arrive and then taking the long words does not pay.

Click any word you have found to see what it means and where it was on the grid — definitions
ship with the game, so they work with no network at all.

## Two players, one board

Two of you, two devices, one board. Press **Share** and choose **Start a
match** — the invite link comes with it, into your phone's share sheet where there is one and
onto the clipboard where there is not. Send it to the other player: it carries the board
and the room together, so joining is opening it. The same menu sends a plain link to the board
if you only want to share the puzzle, and offers a way out of a match after you are in one.

A match deals a **new** grid, not the one you have been staring at, and keeps it hidden until
the other player joins — the clock only starts then, so neither of you gets a head start. While
you wait, the screen is the invite link and little else; if nobody turns up, one button hands
you the board to play on your own.

When the other player joins, the board does not appear at once: both screens count five
seconds down first, so you are looking at the grid when it opens rather than reading it while
the other one is still reaching for their phone. Lifting a pause counts you both back in the
same way, and neither count costs your clock a second. A board you are playing on your own
starts the moment it is dealt.

If you have gone to another tab, the browser tells you instead: a notification when the other
player joins, when a pause lifts, and when they offer a rematch, and clicking it brings the game back.
The game asks whether it may when you start a match, or at your first key or tap after you join
one, and never on a board you are playing on your own. Say no and nothing else changes.

The bar above the grid is split between the two of you: your words in green, theirs hatched
grey, with a tile each for the words found and the score. Bonus words are not on it — they sit
on the finder's tile instead, since a cleared list has to read as a full bar.

Whoever finds a word first takes it. The other sees which word went — greyed rather than green,
but still spelled out, so neither of you keeps hunting a slot that has already closed. You see
it arrive, too: their word plays itself out across your board, lighting the letters in order
along the route it takes, in their grey rather than the amber of your own trace. Scores
run as they do on your own, longer words worth disproportionately more, and the round runs
until the board is cleared, so the hard words at the end belong to whoever can find them.

**Pause** stops the match for both of you. The grid and the word list come off both screens —
they are not covered over, they are gone — and the clock stops, so the seconds cost neither
player and neither of you can study the board while the other is away from it. Only whoever
paused can start it again; if they leave it paused for two minutes, the other player can start
it again too, so a match cannot be held hostage. There is no Pause on a board you are playing
on your own: there is nobody to hide it from.

**Give up** in a match concedes it: both boards end, both word lists open, and the other
player wins the match whatever the scores were at the time. The button says so and asks twice
before it takes it, so a mis-tap does not hand the game away. On a board you are playing on
your own it does what it always did — ends the grid and shows you where every word was.
When the board is finished, press **Rematch**, above the board or in the same menu, to offer
another at the same level. The other player is asked to accept, and nothing moves until they do —
the room rides along, so neither of you has to send a link again. Both of you land on the new board together, hidden and counted in the way a match always
starts. On a board you are playing alone the same item deals a fresh grid at the level you are
on, which is what the ticked row of **New game** does.

A dropped connection is not a lost game: your phone locking, or a reload, comes back into the
same match with the same words and the same clock — and comes back paused, if that is how you left it.
Coming back never costs you a count-in the other player is not having: you join theirs where it has
got to, or go straight to the board if it is over. Playing on your own needs no network at all — a match is the
one part that does.

Turn the board with ↻ (or `]`); shift-click it, or press `[`, to turn it back the other way.
The letters ride round with the squares and stay upright the whole time, but words you kept
missing downwards start reading across. In a match a turn is both players': whichever of you
presses it, both boards go round together, so you are always looking at the grid the same way up. The ◐ button cycles the theme between following your
device, light and dark.

**New game** opens a menu of the four difficulties, with the level you are playing ticked.
Picking any of them deals a fresh grid at that level, the ticked one included — that is how you
ask for another board at the level you are already on. Each level is a grid size and the sitting
it works out to:

| Difficulty | Grid | Words to find | Longest word |
| ---------- | ---- | ------------- | ------------ |
| Easy       | 3×3  | 8–16          | 6+           |
| Medium     | 4×4  | 20–32         | 8+           |
| Hard       | 5×5  | 32–50         | 10+          |
| Expert     | 6×6  | 50–80         | 12+          |

Boards used to have blanked-out squares. A link to one of those still opens it as it was.

Grids are seeded. Press **Share** to send a link that rebuilds that
exact grid — through your device's share sheet if it has one, and to the clipboard if it does
not — and paste a bare code into the box in _How to play_ if you are handed one on its
own. Progress is kept per grid, so wandering off to another and coming back does not throw a
session away. Opening the game with no link comes back to the board you were last on, unless you
finished it more than an hour ago, in which case it deals you a fresh grid at the same level.

## Layout

The tree, one line each:

```
src/model/       the game itself: plain TypeScript, no React and no DOM
src/controller/  React hooks binding the model to the browser
src/view/        presentational components and their CSS modules
src/data/        the dictionary, generated from SCOWL
e2e/             Playwright specs, run against a production build
scripts/         the word-list build, and the single-file bundler
docs/            the screenshot in this file
```

The model is where the puzzle lives: the dictionary, the grid generator, the solver, and a
pure reducer over the game state, with selectors for everything the screen needs. It has no
imports from React or the DOM, and ESLint enforces that, so all of it is unit-testable
without a browser. The controller layer owns the parts that are about _this_ runtime —
pointer and keyboard input, persistence, the URL, the clipboard, timers — and the view layer
renders what it is given.

## Commands

Everything `package.json` offers:

|                                   |                                                                 |
| --------------------------------- | --------------------------------------------------------------- |
| `npm run dev`                     | development server with hot reload                              |
| `npm run build`                   | typecheck, then a minified build into `dist/`                   |
| `npm run build:single`            | the same game as one self-contained HTML file in `dist-single/` |
| `npm run preview`                 | serve the production build                                      |
| `npm test`                        | model and controller unit tests (Vitest)                        |
| `npm run test:e2e`                | end-to-end tests against a production build (Playwright)        |
| `npm run lint` / `npm run format` | ESLint (type-aware) and Prettier                                |
| `npm run typecheck`               | `tsc --build`, no emit                                          |

`npm run test:e2e` needs browsers: `npx playwright install chromium`. The Playwright version
moves with the CI runner image, so a bump to it is a browser to install as well as a number.

Node 26 is what CI runs — the LTS release, not the newest — and `@types/node` tracks it.

## Deploying

Merging to `main` publishes the site to [squiggle.cmp.mov](https://squiggle.cmp.mov); opening
a pull request gets you a comment with a link to a playable build of that branch, updated on
every push. Both run from the `deploy` job in `.github/workflows/ci.yml`, after the lint, type,
unit and end-to-end checks have passed, and both go to a
[Cloudflare Worker](https://developers.cloudflare.com/workers/static-assets/) that serves the
built files — described by `wrangler.jsonc`, which is a name and a directory and little else.

A fresh checkout needs the custom domain attached to the Worker — production answers on both
`squiggle.cmp.mov` and the `squiggle.<subdomain>.workers.dev` it comes with, while a pull
request gets `<branch>-squiggle.<subdomain>.workers.dev` — and two repository secrets:
`CLOUDFLARE_API_TOKEN` (a token with the Workers _Edit_ permission) and
`CLOUDFLARE_ACCOUNT_ID` — plus `RELAY_URL` as a repository _variable_ pointing at the match
relay, which is a second Worker (`worker/wrangler.jsonc`) with a hostname of its own. Neither
Worker needs creating; the first `wrangler deploy` of each makes it. Pull requests from forks are skipped, because they cannot read the secrets, and so are the ones Renovate opens on Mondays, Wednesdays and Fridays to
keep npm packages, workflow actions, Node and the runner image current: a dependency bump gets the checks, not a preview.

## The dictionaries

`src/data/words.ts` is generated from [SCOWL](http://wordlist.sourceforge.net/) (Spell
Checker Oriented Word Lists), copyright 2000–2020 Kevin Atkinson, used under its permissive
licence — see `scripts/COPYRIGHT-SCOWL.txt`. 122,235 words.

The `english-words` and `british-words` lists supply the words to find. Everything a British
dictionary leaves out becomes a bonus word instead: `american-words` and SCOWL's plain
`variant_*` lists (American spellings), proper names, upper-case initialisms, abbreviations,
`special-hacker` (slang), the `-ize` (`british_z`) spellings, and the `british_variant_*`
alternates. Anything that turns out to be a British word after all is dropped from the bonus
list, so the two never overlap. The exception is a few contractions, such as `lemme` and `gonna`:
SCOWL counts them as English words, and the game treats them as bonus words.

Definitions come from [WordNet](https://wordnet.princeton.edu/) 3.0, copyright Princeton
University — see `scripts/COPYRIGHT-WORDNET.txt`. `scripts/build_definitions.py` maps the
game's words onto WordNet entries, undoing British spelling and inflections to find them, and
covers about 80% of the list.

To rebuild the word lists from a SCOWL release:

```sh
curl -O http://archive.ubuntu.com/ubuntu/pool/main/s/scowl/scowl_2020.12.07.orig.tar.gz
tar xzf scowl_2020.12.07.orig.tar.gz
python3 scripts/build_wordlists.py scowl-2020.12.07/final
```

And the definitions from a WordNet release:

```sh
apt-get download wordnet-base && dpkg-deb -x wordnet-base_*.deb wn
python3 scripts/build_definitions.py wn/usr/share/wordnet
```
