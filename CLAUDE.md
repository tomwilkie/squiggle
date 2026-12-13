# Working on Squiggle GB

A Squaredle-style British English word hunt: React + TypeScript, Vite; no network and no
backend on your own, and a relay Worker for the two-player match. [README.md](README.md) is for
a player or a newcomer; **the design record is [DESIGN.md](DESIGN.md) and the four documents it
indexes**, in
[`docs/design/`](docs/design/) — the requirements this was built to, and every decision that is
not obvious from the code. Read the one your change belongs to before changing behaviour, and
follow the requirement tags back to what was actually asked for.

How the prose itself reads — voice, headings, the word list, and where this repo departs
from Google's style guide — is the `docs-style` plugin from
[`tomwilkie/skills`](https://github.com/tomwilkie/skills), which `.claude/settings.json` enables
for this repo. This file says what goes where; that one says how the sentences read.

## Keep the design record up to date

**Any change to behaviour, structure or tuning lands with the matching design edit in the same
commit.** The record is the record of _why_, so a change that leaves it stale is not finished.

Put the edit in the one document the decision belongs to:

| Document                                       | Decisions about                                                        |
| ---------------------------------------------- | ---------------------------------------------------------------------- |
| [gameplay.md](docs/design/gameplay.md)         | the rules of play: words, difficulty, help, scoring, what a match does |
| [architecture.md](docs/design/architecture.md) | the layers, generation, persistence, the URL, the match relay          |
| [interface.md](docs/design/interface.md)       | input, layout, palette and motion, what is on the screen               |
| [workflow.md](docs/design/workflow.md)         | building, testing and coverage, deploying, dependencies, the workflows |

[DESIGN.md](DESIGN.md) is the index and the rules for the requirement tags; it changes when the
map does, which is rarely. In particular:

- **New requirement or feedback** → add a row to the requirements table _of that one document_,
  with the next free number under that document's own
  prefix — `ARCH-`, `PLAY-`, `UX-` or `WF-` — and cite that tag where the prose explains how it
  is met. Do not renumber existing rows; they are referenced from the prose, from commit
  messages and from the issues they came from. Cite a requirement that lives in another document
  by its tag rather than copying its row.
- **Changed tuning** — difficulty table, dictionary ceilings, word counts, timings — → update
  the figures, and re-measure rather than guessing. Numbers in these documents are meant to be
  real.
- **New invariant, verdict, hook, selector, script or generated data file** → it goes in the
  relevant list. _Generation_, _Input_, _Structure_, _Building_ and _Testing_ all enumerate
  things and go stale silently.
- **A decision reversed** → say so, and why. _The game_ and _Dictionary_ both explain a rule
  that was got wrong twice first; that history is the most useful part of the record.
- **A requirement dropped or not built** → move it to that document's own _Not built_ section
  rather than deleting it.

Tune the README too when what a player sees changes. It describes the same game in the same
voice, one level up.

Audit the whole of the document you are in, not only the paragraph you remember writing,
whenever a run of changes has gone in — per-turn edits drift, and several sections had gone
stale that way before.

### Write so that two branches do not collide

This was one file, and concurrent pull requests conflicted in it almost every time. The split
is what fixes that; these rules are what keep it fixed.

- **Edit inside the document your change belongs to, and leave the others alone.** A gameplay
  change has no business reflowing a paragraph in _Deploying_.
- **Do not reflow paragraphs you are not changing.** Prettier owns the wrapping, so a rewrapped
  paragraph is a whole-paragraph conflict for whoever else is in that file. Change the sentence,
  not the shape of the text around it.
- **Never write a figure that the next pull request moves.** No counts of tests, specs,
  requirements, hooks, files or lines: "241 unit tests", "the twelve controller modules" and
  "three details worth naming" were all stale or wrong by the time they were split up, and each
  one is a conflict between two branches that each add one of the thing being counted. Say what
  is covered and let the code be the count.
- Figures that record a **measurement or a decision** stay, and are worth re-measuring: the
  difficulty bands, the dictionary sizes, animation timings, bundle sizes, the coverage numbers
  and the date they were taken. Those move when behaviour moves, which is when somebody reads
  them anyway.
- **Requirement numbers are per document, and the prefix is not decoration.** `PLAY-7` is the
  seventh row of gameplay.md and belongs nowhere else, which is what stops a branch changing the
  grid and a branch changing the deploy from reaching for the same number. Two branches adding
  to the _same_ document still can: whichever lands second moves to the next free number and
  updates its own citations.
- **Append where appending reads as well as inserting.** Two branches adding to the end of a
  list do not conflict; two rewriting the same paragraph do.

## Architecture rules

The model/controller/view split is enforced, not aspirational:

- `src/model/**` is plain TypeScript. No React, no DOM — ESLint's `no-restricted-imports` fails
  the lint run on either. Game logic belongs here, which is what makes it testable in milliseconds.
- `src/controller/**` is hooks and plain modules binding the model to _this_ runtime: input,
  persistence, the URL, the clipboard, timers, lazy imports.
- `src/view/**` takes props and renders. The closest it comes to logic is picking which copy
  goes with an outcome.

Two habits to keep:

- **Derive state, never synchronise it.** No hook copies model state into its own and reconciles
  it in an effect; external sources (the wall clock, `prefers-color-scheme`) come through
  `useSyncExternalStore`. The react-hooks lint rules are on, and they say so.
- **Tiles carry `data-` attributes** for state (`data-lit`, `data-flash`, `data-spent`,
  `data-starts`, `data-uses`). CSS module class names are hashed, so e2e tests need something
  stable to hold, and the counts must be attributes anyway to be drawn by `::before`/`::after`.

## Before committing

Run the checks CI runs, in this order:

```sh
npm run lint && npm run format:check && npm run typecheck && npm test
npm run build
npm run test:e2e   # when behaviour changed
uv run ruff check . && uv run ruff format --check . && uv run pytest   # when scripts/*.py changed
```

CI runs exactly these. Prettier owns formatting of everything, Markdown included, so run
`npm run format` after editing a doc.

Tests are not optional for a bug fix: **write the check, run it against the broken code to
confirm it fails, then fix.** The documents claim this has been done for every fixed bug, and
that claim must stay true. Model-level rules (the hit-testing geometry, the generation invariants)
get unit tests rather than only browser tests.

## Every change lands through a pull request

**Nothing goes onto `main` directly.** Work on a branch, push it, and open a PR — a one-line
fix and a doc edit as much as a feature. `.github/workflows/ci.yml` runs the checks in _Before
committing_ on every PR, and a diff nobody can read before it merges is the thing this rule
exists to stop.

**Opening it is part of finishing the work, not a separate decision.** Push the branch and
open the PR without being asked, and without stopping to check whether one is wanted — a
pushed branch nobody has been shown is an unfinished change.

- The body says what changed and _why_, and names the checks that were run. Where a bug is
  being fixed, say what the cause turned out to be, not only the symptom reported.
- A behaviour change carries its design edit in the same PR, per _Keep the design record up to
  date_ — the commit rule and the PR rule are the same rule.
- Getting CI green is the author's job, not the reviewer's. A red PR is work outstanding.
- Unrelated changes get their own PR. One branch that fixes a bug and re-tunes the dictionary
  is two reviews wearing one coat.

## Things that have bitten before

- **Python `text.replace(...)` silently no-ops** when Prettier has reflowed the lines you were
  matching against. A help dialog shipped describing a rule that had already changed because of
  this. Assert the match count in any scripted edit.
- **`String.replace` interprets `$&`** in the replacement — `scripts/inline.mjs` uses
  function-form replacements and asserts no leftover references survive.
- **TypeScript is pinned to `~6.0.3`** because typescript-eslint's peer range stops earlier
  than 6.1.
- **Playwright and the CI runner image move together.** `ci.yml` pins `ubuntu-26.04` rather
  than `ubuntu-latest`, because the alias moving to 26.04 broke a Playwright release that had
  no dependency list for it. `@playwright/test` is 1.65.1, the first release that supports that
  image; the dev environment's browsers are at `/opt/pw-browsers` and must match it, so never
  run `playwright install` there.
- **The e2e web server must bind explicitly.** `vite preview` with no `--host` binds whatever
  `localhost` resolves to first, which on an IPv6-first CI image is `::1` alone, while Playwright
  polls `127.0.0.1` — a silent 180-second timeout with no test ever running. The webServer command
  passes `--host 127.0.0.1`, and pipes stdout/stderr so a server that fails to start says why.
- **`reuseExistingServer` skips the build, not just the server.** Playwright skips the whole
  webServer command when something already answers on the port, and that command is
  `npm run build && npm run preview` — so a preview left running means the suite is run against
  a build it did not make. Across worktrees that is another branch's build, and the run is
  noise either way it lands. Reuse is off, and each checkout derives its own ports (WF-7).
- **The `codeSplitting` group's `name` is order-sensitive:** definitions must be matched before `src/data/`, or the
  3 MB gloss table gets swept into the eagerly loaded dictionary chunk.
- **The generated data modules are TypeScript, not JSON**, and are string literals rather than
  objects. Rebuild them with `scripts/build_wordlists.py` / `scripts/build_definitions.py`; the
  two must stay in step, and `src/model/definitions.ts` throws if they drift.
