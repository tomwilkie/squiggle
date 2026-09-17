# Squiggle GB — design

A single-page word hunt in the style of [Squaredle](https://squaredle.app): find every word
hidden in a grid of letters by tracing a path through touching squares. A React and
TypeScript app, built with Vite. On your own it needs no network and no backend; a live match
(PLAY-16) is the one mode that talks to anything, and what it talks to is a relay of a few
kilobytes.

These documents record what was asked for, how it works, and the decisions that are not
obvious from the code. They are the record of _why_, so a change that leaves them stale is
not finished.

## The four documents

They live in [`docs/design/`](docs/design/), one per kind of decision, because one file was a
conflict on every pull request that touched it and two branches in flight almost always did.
A change lands in the document its decision belongs to, and cites the others rather than
repeating them.

| Document                                                  | What belongs in it                                                                                             |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| [Game play and dynamics](docs/design/gameplay.md)         | the rules: what counts as a word, difficulty, what help arrives when, scoring, what a match does               |
| [Systems and code structure](docs/design/architecture.md) | the layers and the model/controller/view split, generation, persistence and the URL, the match relay           |
| [Look, layout and interaction](docs/design/interface.md)  | tracing, typing and turning, the palette and the themes, layout and phone rules, what a match looks like       |
| [Development workflow](docs/design/workflow.md)           | building, the test suites and the coverage gate, deploying and previews, dependencies, the `@claude` workflows |

Each ends with its own _Not built_ section, for the requirements that were dropped or never
built in that area.

## Requirements

Each requirement is numbered under the prefix of the document it lives in — `ARCH-` for
[architecture.md](docs/design/architecture.md), `PLAY-` for [gameplay.md](docs/design/gameplay.md),
`UX-` for [interface.md](docs/design/interface.md) and `WF-` for
[workflow.md](docs/design/workflow.md) — and **each one lives in exactly one of the four tables**,
the one whose prose explains how it is met. Other documents cite the tag rather than repeating the
row.

**A prefix per document is what keeps two branches out of each other's numbers** (WF-8). Under
one shared sequence every branch in flight reached for the same next free number whatever it was
about, so a change to the grid and a change to the deploy could not both be written without one
of them landing on a number the other had taken. Four sequences clash only when two branches add
a requirement to the same document — and those two are editing the same table and the same prose
in any case.

Numbers are never reused and never renumbered: the prose cites them, and so do commit messages,
pull requests and the issues they came from. A new requirement takes the next free number under
its own document's prefix; if two branches in flight take the same one, the second to land moves
to the next free number and updates its own citations.

**A row says what is wanted, not what was first asked for.** When a later round contradicts a
requirement — the hint that PLAY-17 priced was taken out, the grid code UX-2 was clicked on left the
screen — the two are compacted into one: the earlier row is rewritten to the requirement as it
holds, and the prose that explained the old reading says what changed and why. Where the later row
then says nothing the compacted one does not, it stays in the table reading _Folded into_ the row
that absorbed it, so its number is still defined for the commits and comments that cite it. A table
that keeps two rows arguing with each other is not a record of what was asked for; it is a record of
the order the asks arrived in, which is what the git history is for.

**There was a source column, and it has gone.** Each row named where it came from — **Brief**
for the opening ask, and `F1` onwards for the rounds of feedback that followed — and the tags were
one sequence across the four documents. It went because it said nothing the record does not say
better elsewhere: which round asked for something is in the pull request that landed it, and what
the round asked for is in the prose. What it cost was a number in every row that no reader could
follow anywhere, and a second sequence for two branches to collide over. The registry test fails
on any of those tags left behind.

**A test holds the registry to this.** `scripts/requirements.test.ts` reads the four tables and
fails if a row sits under another document's prefix, if a document's numbering has a gap, if
anything in the documents or the code cites a tag no table defines, if anything still cites the
numbering these prefixes replaced, or if anything still cites the source tags the tables used to
carry. It reads the code as well as the documents, because the comments are where the last set of
citations rotted unseen. It was run against each of those defects to watch it fail.

### The numbers before these

The requirements were one `R1` to `R50` sequence until WF-8, and the prefixes are that decision
reversed. The scars are worth keeping, because they are what the reversal is for.

`R36` was taken by two branches in flight, and the prose went on citing it for the fatter trace
line, the turning letters and the pause long after the table had settled it on coverage. `R44`
was taken twice over as well, by the amber flash (UX-16) and by the halving that follows the
openings (PLAY-21); the two landed minutes apart, the registry test caught the duplicate on `main`,
and the scoring row moved to `R45`. That move collided in turn: the share sheet (UX-17) had taken
`R45` in the same few minutes, so the scoring row went on to `R46`. Six branches in flight were
each told to take the same free number, which is how one collision became three. **The table is
the authority** — that rule settled each of them, but one repair at a time, and the repairs
collided too.

What the mis-citations cost is the other half of it. The four documents were corrected;
forty-three comments in `src/`, `worker/` and `e2e/` were not, and went on naming the coverage
requirement while describing a pause, a hidden board or the other player's word walking itself
across the grid. Nothing read those comments against the table, which is why the registry test
now reads the whole repository rather than the documents alone.

Commit messages, merged pull requests and the issues behind them still cite the old numbers.
They map to the new ones as:

- **[architecture.md](docs/design/architecture.md)** — `R1` → `ARCH-1`, `R13` → `ARCH-2`
- **[gameplay.md](docs/design/gameplay.md)** — `R2` → `PLAY-1`, `R3` → `PLAY-2`, `R4` → `PLAY-3`,
  `R8` → `PLAY-4`, `R9` → `PLAY-5`, `R10` → `PLAY-6`, `R11` → `PLAY-7`, `R12` → `PLAY-8`,
  `R14` → `PLAY-9`, `R15` → `PLAY-10`, `R18` → `PLAY-11`, `R19` → `PLAY-12`, `R20` → `PLAY-13`,
  `R21` → `PLAY-14`, `R23` → `PLAY-15`, `R30` → `PLAY-16`, `R31` → `PLAY-17`, `R35` → `PLAY-18`,
  `R40` → `PLAY-19`, `R41` → `PLAY-20`, `R46` → `PLAY-21`, `R49` → `PLAY-22`
- **[interface.md](docs/design/interface.md)** — `R5` → `UX-1`, `R6` → `UX-2`, `R7` → `UX-3`,
  `R16` → `UX-4`, `R17` → `UX-5`, `R22` → `UX-6`, `R26` → `UX-7`, `R27` → `UX-8`, `R29` → `UX-9`,
  `R32` → `UX-10`, `R34` → `UX-11`, `R37` → `UX-12`, `R38` → `UX-13`, `R39` → `UX-14`,
  `R42` → `UX-15`, `R44` → `UX-16`, `R45` → `UX-17`, `R47` → `UX-18`, `R48` → `UX-19`
- **[workflow.md](docs/design/workflow.md)** — `R24` → `WF-1`, `R25` → `WF-2`, `R28` → `WF-3`,
  `R33` → `WF-4`, `R36` → `WF-5`, `R43` → `WF-6`, `R50` → `WF-7`

[CLAUDE.md](CLAUDE.md) has the rules for keeping all of this true, and for keeping it out of
the way of concurrent work.
