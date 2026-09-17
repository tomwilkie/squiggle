# Squiggle GB — design

A single-page word hunt in the style of [Squaredle](https://squaredle.app): find every word
hidden in a grid of letters by tracing a path through touching squares. A React and
TypeScript app, built with Vite; no network at runtime and no backend.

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

Each requirement is tagged with where it came from: **Brief** for the opening ask, and **F1**
onwards for the rounds of feedback that followed. Requirements are numbered `R1` upwards and
**each one lives in exactly one of the four tables** — the one whose prose explains how it is
met. Other documents cite the tag rather than repeating the row.

Numbers are never reused and never renumbered: the prose cites them, and so do commit
messages, pull requests and the issues they came from. A new requirement takes the next free
number; if two branches in flight take the same one, the second to land moves to the next
free number and updates its own citations.

**A test holds the registry to this.** `scripts/requirements.test.ts` reads the four tables and
fails if a tag appears in two of them, if the numbering has a gap, or if prose cites a tag no
table defines. It was run against each of those three defects to watch it fail.

It has happened more than once, and the scars are worth keeping. `R36` was taken by two
branches in flight, and the prose went on citing it for the fatter trace line, the turning
letters and the pause long after the table had settled it on coverage. **The table is the
authority**, and the citations read `R37`, `R38` and `R40`. `R44` was taken twice over as well,
by the amber flash (F30) and by the halving that follows the openings (F29); the two landed
minutes apart, `scripts/requirements.test.ts` caught the duplicate on `main`, and the scoring
row moved to `R45`. That move collided in turn: the share sheet (F31) had taken `R45` in the
same few minutes, so the scoring row went on to `R46`. Six branches in flight were each told
to take the same free number, which is how one collision became three.

[CLAUDE.md](CLAUDE.md) has the rules for keeping all of this true, and for keeping it out of
the way of concurrent work.
