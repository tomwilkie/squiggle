# Development workflow

How the project is built, tested, deployed and kept current. What any of it is in service of
is in [gameplay.md](gameplay.md), [architecture.md](architecture.md) and
[interface.md](interface.md).

## Requirements

Only the requirements about the workflow live here, numbered `WF-1` upwards — see
[DESIGN.md](../../DESIGN.md) for the other three tables and for how the numbering works.

| #    | Requirement                                                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------- |
| WF-1 | Every merge to `main` publishes a new version, and every pull request carries a link to a playable preview of it                   |
| WF-2 | Dependencies and the actions CI runs on are kept current on their own, as pull requests                                            |
| WF-3 | The site answers on a domain of its own, `squiggle.cmp.mov`, and the README sends a reader there                                   |
| WF-4 | Tagging `@claude` on an issue can actually finish the job: run the checks and push a branch                                        |
| WF-5 | Test coverage is measured, and a check stops it slipping                                                                           |
| WF-6 | The prose has a house style of its own, written down where it is read                                                              |
| WF-7 | Several checkouts can run the browser suite at once, and a run never tests a build it did not make                                 |
| WF-8 | Requirement numbers carry a prefix per document, so two branches writing about different parts of the game cannot collide over one |
| WF-9 | Pull requests from bots skip the Claude review; the required checks gate them                                                      |

## Building

`npm run build` typechecks and emits a minified, hashed build into `dist/`, with the
dictionary in its own chunk so a code change does not invalidate a megabyte of cached words,
and the definitions in a second one so they are not downloaded until a definition is asked for.
`npm run build:single` produces the same game as one self-contained HTML file, for contexts
that can only take a single file. Sourcemaps come with it unless `NO_SOURCEMAPS=1` is set,
which is how CI builds what it publishes — see _Deploying_.

## Testing

The unit suite (Vitest) covers the model, the pure parts of the controller, and the deploy helpers:
the generation invariants (_Generation_ in [architecture.md](architecture.md)) across every
difficulty and both kinds of board, the exact board a few codes deal so that shared codes keep
theirs, that the quick word count agrees with the solver (PLAY-36), a brute-force check that a word is counted on one route's squares (PLAY-25), the
reducer's outcomes and transitions, snapshot round trips, the help tiers and opening
shapes, the hit-testing rules, the theme cycle, that the definition lists line up with the word
lists they run parallel to, and that the dictionary is British in both directions. A grid code round
trips through every difficulty and every seed a grid can be dealt, out of a bare code, a fragment or
a fragment carrying a room (UX-2, PLAY-16); the turn mapping is a permutation of the squares the
board already had, two quarter turns make the half turn, and the other way undoes it (UX-3); the
difficulty table gets harder in every direction at once and names an anchor that fits on its own
grid (PLAY-13, PLAY-14); and the guards in `wire.ts` are checked here as well as through a live
relay, because they are the only thing between a hostile client and the event log. The scoring rules
(PLAY-17) get their own suite: the published curve and that it stays superlinear, what a reveal
costs, a bonus word's flat rate, and that no find is ever paid twice — a card totals its words
exactly, and a longer word adds the curve price rather than double it. Those last checks
were run against the scorer with its old crown still in to confirm they fail. What the status block
reports (UX-19) is model arithmetic too, and has a suite of its own: a solo bar and a match split
two ways, a player who has found nothing and a bar that fills, bonus words moving neither segment,
the roster before the relay has welcomed anybody, and which way `standing` calls a win, a loss and a
draw. The deploy helpers are tested because they run nowhere but CI, where a mistake is a red pull
request rather than a failed assertion: that a branch name comes out as a legal preview alias
whatever is in it, that the alias plus the Worker's name still fits a DNS label, and that the
preview URLs are read back from what wrangler recorded. Each of those checks, and each of the others
in this section, was run against a deliberately broken scorer, parser, guard or helper to confirm it
fails. The run is measured as it goes, and the thresholds it is measured against are the CI check
(WF-5) — see _Coverage_.

Each unit test is straight-line: there is no `if`, `for` or `try` in its body, and its expected
values are written as literals rather than worked out with the code's own formula. Cases that differ
only in their input are one `it.each`, with a readable name for each case. An invariant that has to
hold across many generated grids is asserted as the list of what breaks it, expected to be empty, so
a failure names the word or square at fault. Only what the repo does not own is stubbed: the clock,
`Math.random`, `localStorage`, `Notification`, `navigator.share` and `matchMedia`. Each test pins
one behaviour that no other test pins, and a test that duplicates another, or that checks only its
own table of cases, is deleted rather than kept.

The requirement tags get a test of their own, because they are the one thing in these documents that
two branches can silently break for each other: `scripts/requirements.test.ts` fails if a row sits
under another document's prefix, if a document's numbering has a gap, if anything in these documents
or the code cites a tag no table defines, if anything still cites the single sequence the prefixes
replaced (WF-8), or if anything still cites the `F` source tags the tables used to carry. It was run
against each of those defects to confirm it fails.

It reads the code as well as the four documents. Under the shared numbering one tag was taken by
two branches at once; the documents were put right and forty-three comments in `src/`, `worker/`
and `e2e/` were not, so they went on naming the coverage requirement while describing a pause or
the other player's word walking itself across the grid. Nothing was reading those comments
against the table. _The numbers before these_ in [DESIGN.md](../../DESIGN.md) has the rest of
that history and the map from the old numbers to these ones.

The match rules (PLAY-16) get their own suite over the event log: that a word goes to whoever
claimed it first, that a replayed tail changes nothing, that a gap stops the fold rather than
leaving a hole, and that a scoreboard total is the sum of that player's finds and agrees with
the solo scorer on every one of them. The reveal and the clock it gates (PLAY-20) are tested at the
model level, where they live: that one player in the room is not enough and two are, that a
roster in either order still counts, that a log with claims in it opens the board whatever the
roster says, and — over the reducer — that a held clock stays at zero however long the wait,
starts from zero when it is released, banks rather than loses what has already run, is
idempotent so the caller can say what it wants, and leaves a finished grid alone.

Their word playing itself out (UX-15) gets two suites, because it is two things. The choosing is
tested over the log: that their finds are queued and mine are not, that a `welcome` backlog is
skipped whole and the first live find after it still plays, that offering the same log twice
queues nothing twice, that a gap does not strand the queue, and that a flurry drops the stalest
waiting words rather than the one on screen. The clock is tested over fake timers: that a word
lights a tile at a time and then clears, that a second word waits rather than overlapping, that
`prefers-reduced-motion` lights the lot at once, and that a backlog starts no timer at all.
Both the backlog checks were run with the suppression disabled to confirm they fail.

The paused clock (PLAY-19) is model arithmetic, so it is unit-tested rather than only clicked at:
that the clock stops where it stood however long the pause runs, that the paused seconds come
back to neither player, that several pauses add up, that the sub-second remainder survives so
pausing ten times shaves nothing, that a pause which began before this device joined it stalls
nobody afterwards, that nothing — word or reveal — is taken while paused, and that the
snapshot saves the frozen time. Those were run against an `elapsedSeconds` that ignored the
pause, and five of them fail.

The countdown a match opens behind (PLAY-22) is the same arithmetic and tested the same way: what
it reads at each boundary and that zero is the board rather than a sixth number, that a match
start arms one and a solo grid does not, that the five seconds come off nobody's clock at
either end, that a pause cancels one in flight and the resume starts another, and that a grid
ending mid-count has nothing left to count for. What it looks like is two browser specs, both
driving the clock with `page.clock` rather than waiting five real seconds: that a match start
shows the count with no letters and no word list in the page and no typing reaching the game,
and that lifting a pause counts the board back in on both screens with the clock picking up
where it stopped.

A count the relay dated (PLAY-30) is the same arithmetic again, and unit tested over the reducer:
that a count begun before the page loaded shows only what is left of it, that one which has run
out puts the board straight up with the whole match on the clock, that the play the relay banked
before a pause is where the clock resumes and beats what the device had saved, that a rejoin
during a pause reads what the pause froze, that a date the device has not reached counts no more
than five, and that a running clock is left alone. `isMatchClock` is tested for what it refuses. A
browser spec reloads a player two seconds into the count and again a few seconds after it, in
real time rather than under `page.clock` — the relay dates the count on its own clock, and a page
whose clock had been jumped would be counting from a different match — and checks the board
comes back when the other player's did, with no count in front of it and the same clock.

The relay suite (`npm run test:worker`) runs against a real Worker under `wrangler dev`, two
WebSocket clients at a time, because the property the whole design rests on — that one of two
simultaneous claims wins and the other is told who beat them — cannot be asserted about a pure
function. They cover joining, a third player being turned away, a dropped player taking their
own seat back, a contested word, gapless numbering, a rejoin replaying only the unseen tail,
and rubbish from a client being dropped without reaching the log. Pause (PLAY-19) is the same kind
of property and tested the same way: both screens told, claims refused while it is on, two
pauses inside a round trip settling on the first, only the pauser lifting it, a player who
dropped mid-pause coming back paused and still not the pauser, the pause outliving every socket
in the room, and a lapsed pause being liftable by the other player. That last one needs the
grace to be short, which is why the relay takes it from `PAUSE_GRACE_MS` and this suite is the
only thing that sets it. The rematch (PLAY-27) is a third such property: an offer moving nobody and
not being its maker's to accept, a player who was away for it still being asked (PLAY-32), both players told which
board to move to once it is accepted, two rematches inside a round trip settling on one code and never naming a
second, a player who dropped before it being sent after the others by their `welcome`, one
refused while the room is paused, and a code that is not a grid code dropped. Each was run
against a relay broken in the matching way to confirm it fails.

The match clock a `welcome` carries (PLAY-30) is tested there too: none until the room fills, the
start dated from the second player's arrival and moving on with the relay's clock, the latest
resume dated with nothing banked for a pause that cut the count short, and the play between a
count running out and the next pause banked when that pause lifts. Each was run against the
relay before it learnt to send the clock, and fails there.

That suite needs a state directory of its own, and finding out why cost an hour: a Durable
Object keeps its storage on disk between runs, so the first run passed and every run after it
failed identically, on rooms that were already full and already played. It is worth knowing
that a green relay suite proves nothing if it has been run twice.

End-to-end tests (Playwright) run against a production build, over three projects — a desktop and a
phone viewport, plus a **match** project for the two-player specs — so the phone-specific rules are
checked where they apply rather than asserted about a resized desktop: typing, dragging, the
diagonal and fast-drag cases, the width of the line joining the letters against the size of the
tiles it runs between (UX-12, checked on both viewports and run against the flat 11px to confirm it
fails), bonus words, reveal, turning, definitions, the theme toggle, sharing, reload,
starting a new grid (PLAY-15: the clock back to zero, and no progress carried over), finishing a
grid and what a bare visit comes back to afterwards (PLAY-31: the finished board inside the hour,
a fresh grid at the same level past it, with the clock faked so the hour passes), the scroll gutters (UX-6, skipped on desktop, the one skip in the suite), horizontal overflow
including mid-turn and on every grid at 320px, and the two links out of the page — that the corner is flush with the page's own
top left and points at the repository (UX-7, UX-28), and that the footer credits Squaredle with a link
(UX-8). The page object waits for the grid code it asked for rather than for any grid, so a spec
cannot pass by looking at the previous puzzle.

The match project exists because `vite preview` has no relay in it: it answers 200 to the
WebSocket path and the game sits reconnecting for ever, which is exactly what it looked like
the first time. Those specs run against the real Worker under `wrangler dev` instead, two
browser contexts at once, and check that a word one player finds arrives on the other's screen
marked as theirs and counted on both boards — and that it gets there by playing itself out
across their grid, tile by tile, while the player who swiped it sees no such thing, and that a
reload replays none of it (UX-15), and that a pause takes the tiles out of _both_
pages — counted, not merely looked at — with only the pauser's Resume button live and no Pause
button at all on a solo board (PLAY-19). A rematch (PLAY-27) is driven from both ends too: one
player offers it on a cleared board and neither screen moves, the other's prompt survives a reload
and stays in view at the bottom of the page (PLAY-32, UX-27), and on accepting both screens land on the same new code in the same room,
with the same letters on them, nothing of the finished board carried over and a word still
crossing between them afterwards. On a board played alone the same item deals a fresh grid at the
same level and is not in the menu at all until the board is over (UX-24).

The wait (PLAY-20) has specs of its own: that starting a
match deals a board other than the one being studied and shows no letters at all — the tiles
are not in the DOM and the grid's longest word is nowhere in the HTML of the play area and the
word panel, which is searched rather than the whole page because the page's own copy sooner or
later holds a random board's longest word, as the help dialog held "missing" (#91) — that typing
reaches nothing and the clock is still at zero two and a half seconds later, that both players
see the same letters after the second one joins and the clock then starts from zero, and that a
player nobody turns up for can drop the room and play the board on their own. The first match
spec also reloads a player mid-round, because a seat that is kept is only useful if a reload
comes back to the board rather than to the wait. Where a check exists for
a bug that was fixed, it has been run against the broken code to confirm it fails.

**Each checkout serves on ports of its own, and no run reuses a server it did not start
(WF-7).** The two servers Playwright brings up — the site, and the relay beside it — take a pair
of ports derived from the working directory, so worktrees of this repository can run the suite
at the same time without meeting on one; `SQUIGGLE_E2E_PORT` pins the pair where that is
wanted. Reuse is off for both, having been on outside CI. What reuse skips is not a second
server but the whole command, and the command is `npm run build && npm run preview`: a preview
left running from earlier meant the suite ran against whatever was built then, and across
worktrees against another branch altogether. Two runs during one afternoon of parallel work did
exactly that, one of them reporting 58 failures that belonged to nobody's code — and a run that
passes for that reason is the worse half of the bargain. With reuse off and `--strictPort`, a
port still held fails the run and names itself.

### Coverage (WF-5)

`npm test` measures coverage as it runs: `@vitest/coverage-v8`, a table in the terminal and
`lcov` plus `json-summary` written to `coverage/` for anything that wants to read the run back.
CI needed no new step for it — the `check` job already runs `npm test`, and the thresholds in
`vite.config.ts` are what fails it.

The one step it did gain is a report: after the tests, the `check` job uploads `coverage/lcov.info`
to Codecov, which keeps the history and draws the coverage badge in the README. The upload
authenticates with an OIDC token (`use_oidc`), so the job asks for `id-token: write` and there is
no stored token. It is set not to fail the run: the thresholds here are the gate, and Codecov is
the record.

Measured on 2026-12-13, over everything the unit suite is answerable for: **91.07% of
statements, 91.42% of branches, 89.11% of functions and 91.6% of lines**. `src/model/**` on its
own is 98.11 / 95.91 / 100 / 99.32. The thresholds are those figures rounded down to whole
percent — 91 / 91 / 89 / 91 overall, and a floor of its own for the model at 98 / 95 / 100 / 99,
because the model is the game and it is plain TypeScript with no excuse for a gap. Both gates
were run against a threshold raised above the real number to confirm they fail.

**The thresholds only ever go up.** They are raised when the real number rises, and never
lowered to turn a red build green: a threshold lowered is the gate taken off. That is the whole
point of pinning them at a measured number rather than an aspirational one.

**What is not measured, and why.** The generated word and definition modules (`src/data/**`),
the type-only module, the test fixtures and the one line that mounts the app are excluded
because there is nothing there to run. The whole of `src/view/**` is excluded, and so are
the controller modules whose bodies only run against a real DOM, socket or clipboard —
`useGame`, `useEntry`, `useMatch`, `useRoom`, `useHash`, `useFlash`, `useToast`,
`useDefinition`, `useMenu`, `useOpponentTrace`, `useCountdown`, `useMatchNotices`, `matchSocket`,
`storage` and `clipboard`. **Those are covered, but not from here**: the Playwright suite is what drives
them, and Vitest's instrumentation cannot see a
browser run, so measuring them would report 0% for code that is exercised end to end every CI
run. The controller ones are named one at a time rather than swept up by a wildcard, so a new
hook is measured — and drags the number down — until somebody decides otherwise in review.
`useOpponentTrace` is the first hook that decision has been taken for: it is a
`useSyncExternalStore` binding over `opponentTraces`, which is itself a plain class and
unit-tested to the hilt, so what is excluded is the wiring rather than the rule. The rule
is measured; the four lines that hand it to React are not. `useMenu` is the second, taken with
UX-18: it is two document listeners and a boolean, with nothing in it to reach without a DOM, and
the Playwright specs open both menus it drives, dismiss them two ways and choose from them.
`useCountdown` (PLAY-22) is the third, on the same grounds and the same shape as the first: the
count itself is `countdownLeft` in the model, unit tested at every boundary, and the hook is
the interval that reads it. `useMatchNotices` (PLAY-29) is the fourth: which changes are worth a
notification is `matchNotice` in the model, and asking and raising are `notices.ts`, both unit
tested; the hook is the page's visibility and a listener for the first gesture of a match, and
the match specs drive it with a stand-in `Notification`.

What is in and scores badly is in on purpose. `useElapsed` and `useTheme` sit at 14% and 18%,
because only their pure helpers can be reached without React; `scripts/inline.mjs` is at 0%,
because nothing tests the single-file bundler yet. Those are honest gaps, and the global
threshold is lower than it could be because of them, which is the right way round: excluding
them would hide the debt and raise the number in the same move.

`perFile` was passed over for that reason too — it would have to be set at whatever the worst
file scores, which is no gate at all — and the per-directory floor on `src/model/**` says what
it was meant to say instead: the pure layer stays near-total while the rest of the tree
ratchets up behind it.

**The relay is measured by its own run, with its own thresholds.** `npm run test:worker`
instruments `worker/index.ts` with Istanbul's counters before `wrangler dev` bundles it, and
`worker/relayCoverage.ts` reads the counters back out of workerd through the inspector before the
relay suite stops the Worker. So the figure is what the relay suite really runs against a real
Worker, not what a unit test could reach with a fake. It is Istanbul rather than V8, the one
exception to `@vitest/coverage-v8`, because workerd keeps the inspector's Profiler domain for its
own CPU profiler, and V8's coverage cannot be taken through it. The report goes to
`coverage/worker/` — a table, `lcov` and `json-summary` — and the thresholds in
`vitest.worker.config.ts` fail the `check` job. They are separate from the unit thresholds
because the Worker is not in the unit run at all: no unit test imports it, so there it would
read 0% for code the relay suite runs every CI run. The `check` job uploads
`coverage/worker/lcov.info` to Codecov under the `worker` flag, authenticated with an OIDC token
and set not to fail the run, because the thresholds are the gate and Codecov is the record. Only
`worker/index.ts` is measured; the rest of `worker/` is the suite, its coverage reader and the
Worker's config.

The relay's figures, from the relay suite, measured on 2026-12-13:

|                   | Statements | Branches | Functions | Lines  |
| ----------------- | ---------- | -------- | --------- | ------ |
| `worker/index.ts` | 95.8%      | 91.74%   | 90.47%    | 99.34% |
| Its threshold     | 95%        | 91%      | 90%       | 99%    |

The gate was checked by raising the lines threshold to 100% and watching the run go red.

**The Python build scripts have a floor of their own.** `scripts/build_wordlists.py` and
`scripts/build_definitions.py` are run by hand, so CI is the only place they are checked: the
`python-lint` job runs `ruff check` and `ruff format --check`, and `python-test` runs `pytest`
with `pytest-cov` and uploads the report to Codecov under the `python` flag. The tests run each
script's `main()` on a few lines of SCOWL-shaped and WordNet-shaped input in
`scripts/tests/fixtures/` and compare the whole module it writes, so neither dataset is
downloaded in CI. The tools are pinned in `pyproject.toml` and `uv.lock`, the Python version in
`.python-version` and the uv version in `ci.yml`, all of which Renovate moves. Measured on
2026-12-13: **100% of lines and branches**, and `fail_under` in `pyproject.toml` is 100. The
guards that no real SCOWL or WordNet input reaches were deleted rather than tested, and both
scripts were checked to regenerate `words.ts` and `definitions.ts` byte for byte afterwards.

## Deploying (WF-1)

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
Two things moved it. Cloudflare's own guidance sends new projects to Workers and says plainly
that Pages is not where the work is going; and a Durable Object class cannot be
defined inside Pages Functions, so the multiplayer relay (PLAY-16) would have meant a second
deploy of a second artefact alongside the first. The migration is recorded here because it is
the sort of thing that looks arbitrary a year later.

Production answers on **squiggle.cmp.mov** (WF-3), a custom domain attached to the Worker,
alongside the `squiggle.<subdomain>.workers.dev` hostname it comes with. Nothing in the build
knows about it, and that is the point: `base: './'` and a grid code in the fragment mean the
same artefact serves from any origin, so the domain is Cloudflare configuration rather than an
environment variable the deploy job has to be told about.

The Worker is named `squiggle`, deliberately **not** `squiggle-gb` after the Pages project it
replaced. The two have to run side by side while the domain is moved across, which a shared
name would not allow, and it makes a rollback the whole of moving the domain back.

Branch names need sanitising here, which Pages did silently and Workers does not. A preview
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
devDependency, the job runs it directly and its version is Renovate's business like every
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
public preview URLs wants. Neither figure is what a player downloads. Measured on 2026-09-26,
a cold visit fetches 483 kB gzipped: the HTML, the stylesheet, the app and the word list,
which is everything `index.html` names apart from the web fonts from Google. The 1.07 MB
gzipped definitions chunk is fetched only when a definition is asked for.

Setting this up on a fresh account is four things, done once: an API token with the Workers
_Edit_ permission, that token and the account ID as the `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` repository secrets, the custom domain attached to the site Worker, and
`RELAY_URL` as a repository **variable** pointing at the relay
(`wss://squiggle-relay.<subdomain>.workers.dev`). Neither Worker needs creating — the first
`wrangler deploy` of each makes it. Pull requests from
forks skip the job, because they cannot see the secrets and may not deploy anyway. So do
Renovate's, which can see the secrets: a dependency bump gets the checks, not a preview.

`npm run deploy:check` is `wrangler deploy --dry-run`, and the `check` job runs it after the
build: a Worker config that does not load is then a red pull request rather than a red `main`.
It does not catch everything, and one gap is worth knowing about.

Two things about previews are worth knowing, and the second **narrows WF-1**.

**A pull request that introduces a Durable Object cannot upload a version at all.** Migrations
are applied by `wrangler deploy` and refused by `wrangler versions upload` — _"This Worker has
a pending Durable Object migration, which cannot be applied by `wrangler versions upload`"_ —
until the migration has landed in production, which happens on merge. The dry run does not see
it, because nothing is wrong with the configuration; the migration is not applied yet.
That one is once per new Durable Object class, and it is the same shape as the bootstrap before
it: a preview is a new version of something already there, so anything that has to exist first
belongs to a deploy.

**There are two Workers, and the reason is preview URLs.** Cloudflare does not generate them
for a Worker that implements a Durable Object:

> Preview URLs are not generated for Workers that implement a Durable Object, including
> Containers and Sandbox Workers.

The relay is a Durable Object, so for one change the site had none — WF-1's second half went
with it, and the pull request comment carried a line explaining itself rather than a link.
That was recorded here as a narrowing and then undone, because a preview on every pull request
turned out to be worth more than one Worker was: `wrangler.jsonc` is the site, files and
nothing else, and `worker/wrangler.jsonc` is `squiggle-relay`, code and nothing else. The site
has no Durable Object, so it has its previews back.

What it costs is that the page cannot assume the relay is wherever it came from.
`VITE_RELAY_URL` tells the build where the relay answers, and CI passes it from a repository
variable rather than a literal, because the hostname is account-specific and nothing else here
knows one. Unset, it falls back to the page's own origin, which is what a deployment serving
both from one place wants and what `wrangler dev` gives you. A preview therefore plays against
the **production** relay, which is harmless: a room is a grid code and a room code, so a
preview and production only meet if two people pick the same pair.

The relay deploys from `main` only. A pull request gets a preview of the site; deploying a
relay per branch would hand two players a different room each, which is the one thing a relay
must not do.

## Dependencies (WF-2)

Renovate opens the updates as pull requests, on Mondays, Wednesdays and Fridays, per `renovate.json` — npm, the
workflow actions, the Node version in the workflows and the runner image, the actions because a
Node 20 deprecation sat unread in the workflows until a deploy log happened to mention it.
Every action is pinned to a commit SHA with its version in a comment, and Renovate moves both.
Nothing is proposed until it has been out for three days. Routine minor and patch bumps are
grouped into one pull request each for runtime and dev dependencies, and the actions travel
together in one more; npm majors arrive one at a time, since those are the ones worth reading.
Each gets the full check suite and no preview. Renovate replaced Dependabot in December 2026,
because every repository here uses the one bot; Dependabot's vulnerability alerts stay on.

`@types/node` is a third case, and the opposite one: it is not held back, but its major is
meaningless on its own, because it describes the Node that CI runs (26, `node-version` in
`.github/workflows/ci.yml`). A new major there is a prompt to move the runtime in the same
pull request — which is how 24 arrived and 26 after it, the types and every `node-version`
line together — rather than a bump to take by itself. Typing against a Node the workflow does not run would
let `scripts/` and the Vite config compile against APIs that are not there.

The runtime is the LTS, not the newest release, and that is a rule rather than a
preference. It is what kept the first proposal of `@types/node` 26 out, in September 2026: 26
was not yet LTS, and the matching move to Node 26 got as far as CI, where
`npx playwright install --with-deps chromium` hung twice in the same place: the 173.9MB
Chromium zip downloaded in a second, and then nothing at all until the job was cancelled
eight minutes later. Playwright was 1.56.1 at the time, and its installer did not survive
Node 26, so the runtime stayed on 24 and the types with it. Node 26 became Active LTS on 28
October 2026, with 24 moving to Maintenance the week before, and Playwright had moved to
1.65.1 by then; the runtime followed in November 2026, and the same install ran clean.

`@vitest/coverage-v8` is the other version that is not free to move on its own: it is
released with `vitest` and its peer range is that exact major, so the two go up together or
neither does — which is what Renovate's grouped dev-dependency pull request is for.

One dependency is held back deliberately, and the config says so where someone changing it
looks: TypeScript stays earlier than 6.1 while typescript-eslint's peer range does.

`@playwright/test` used to be held back too, at 1.56.1, to match the Chromium pre-installed in
the dev environment. That pin was reversed in November 2026, when GitHub moved `ubuntu-latest`
from 24.04 to 26.04 and `npx playwright install --with-deps chromium` on `main` failed with
"Playwright does not support chromium on ubuntu26.04-x64": 1.56.1 predates that image and has
no dependency list for it, so a merge that did not touch Playwright turned CI red. Two things
changed together. Every job in `ci.yml` names `ubuntu-26.04` rather than `ubuntu-latest`, so
the image moves when somebody chooses rather than when the alias does; and `@playwright/test`
is 1.65.1, the first release that lists that image. The browser still has to match the
library, so a Playwright bump is still an install as well as a number — in CI the workflow
does it, and in the dev environment the pre-installed Chromium is brought up to the build the
new release asks for.

## Claude in an issue (WF-4)

`.github/workflows/claude.yml` runs `anthropics/claude-code-action` when a comment, issue or
review mentions `@claude`, and `.github/workflows/claude-code-review.yml` runs the same action
over every pull request. Only the first of the two does any work on the repository, and it
needs two things the action's starter template does not give it.

**The job's `permissions:` block is where the runner's token comes from**, and no setting
elsewhere can widen the result. It was left on `contents: read`, so `git push` came back `403: Write
access to repository not granted` — twice, once with the repository and App settings checked in
between, because the message points at the wrong layer. Pushing a branch needs `contents:
write`, opening the pull request needs `pull-requests: write`, and writing back to the issue
that asked needs `issues: write`.

**The action allows file edits, read-only git and the GitHub tools, and nothing else.** Every
command in _Before committing_ in [CLAUDE.md](../../CLAUDE.md) — `npm run lint`, `format:check`,
`typecheck`, `test`, `build` — came back "requires approval" in a run with nobody there to approve
it, so the change that was asked for was reasoned about but never run. `claude_args` adds
`npm`, `npx`, `node` and `git` to that base. The runner also has to be prepared like any other:
`actions/setup-node` and `npm ci` run before the action, on the same Node 26 as `check` in
`ci.yml`, because there is no `node_modules` to lint against otherwise. Playwright's browser is
deliberately _not_ pre-installed — `npx playwright install chromium` is one allowed command away
on the runs that change behaviour, and a 174MB download is not worth paying on the ones that
answer a question.

**The review skips pull requests from bots (WF-9).** A bot's pull request is a dependency or
release bump, and the required checks already gate it. The job's `if:` in
`claude-code-review.yml` skips a pull request that a bot opened and a push that a bot made, so it
never reaches the action, which would otherwise refuse the run unless the bot were named in
`allowed_bots`. Every repository here does the same. `claude.yml` is left alone, because Renovate
never mentions `@claude`.

## House style (WF-6)

The documents have a voice, and it lived only in the documents until this skill. It is written down in
the `docs-style` skill, where an agent picks it up without
being told and a person can argue with it in review.

It is [Google's developer documentation style guide](https://developers.google.com/style)
adapted, rather than a style invented here: second person, present tense, active voice with the
actor named, the condition before the instruction, sentence-case headings, no `easy` or `simply`,
no directional language, and link text that says where it goes. The adaptations are marked as
adaptations — **British spelling, quotation marks punctuated logically, `19 January 2017` in
prose but ISO 8601 for a numeric date, spaced em dashes, the serial comma only where it removes
an ambiguity** — so that somebody reading the skill can tell a deliberate departure from a
mistake.

Two things it deliberately does not do. It does not repeat CLAUDE.md: that file says which
document a change belongs in, the skill says how the sentences read, and where they disagree
CLAUDE.md wins. And it does not carry the guide's API-reference conventions, because there is no
reference documentation here to apply them to.

**The documents were brought into line with it**, which is where the rules met the prose that
already existed. The pass swapped the word list (`in order to`, `e.g.`, `once` where it meant
after), replaced directional references with the name of the section they meant, took `should`
out of anything that was a rule, dropped `simply` and `just`, anchored or deleted the timeless
words, and renamed the five headings that opened on a gerund — which is why _Two players, one
board_ was once _Playing against someone_. One rule bent in the process: CSS lengths and
durations (`11px`, `130ms`) are values rather than measurements, so they keep no space, and the
skill says so rather than leaving 20 measurements looking like mistakes.

It changed no claim, no measurement and no identifier, and that is checked rather than asserted:
the requirement tags, every number, every URL and every code span come out of the restyled
documents as the same multiset they went in as. A style pass over a record whose worth is that
it is true has to be able to show that.

The skill was written from [`errata-ai/Google`](https://github.com/errata-ai/Google), the Vale
ruleset that encodes the guide rule by rule with a link back to each source page, because
`developers.google.com` is blocked by the egress proxy of the environment these agents run in and
the primary source could not be read. The skill says so where a reader sees it. Check it
against the guide if you can reach it, and correct what is wrong.

The skill was moved out to [`tomwilkie/skills`](https://github.com/tomwilkie/skills), a plugin
marketplace, so that other projects can share it, and `.claude/settings.json` enables it here.
Nothing in it was specific to this game except its examples and its links to this file and
CLAUDE.md, which became generic in the move. A correction to the style now lands as a pull
request there, not here.

## Not built

**Literal 100% coverage is not built, and is not being aimed at.** What was asked for
was 100% and a check to hold it there; what is built is the check, pinned at the real number
and ratcheting up (WF-5, see _Coverage_). The view layer and the browser-bound hooks are covered
by Playwright, which Vitest cannot see, so a 100% figure could only be bought by excluding them
— which is hiding the gap, not closing it — or by writing tests to the metric rather than to
the behaviour, which would make the suite worth less than it is. The gate stops coverage
falling, which was the half of the ask that has teeth.

WF-1 holds in both halves again, at the cost of a second Worker and a build that has to be told
where the relay is — see _Deploying_.
