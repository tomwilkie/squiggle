# Systems and code structure

How the game is put together: the layers, what generates a grid, what is persisted, and the
relay two players share. The rules it all serves are in [gameplay.md](gameplay.md), what it looks
like is in [interface.md](interface.md), and how it is built, tested and shipped is in
[workflow.md](workflow.md).

## Requirements

Only the requirements about structure and systems live here, numbered `ARCH-1` upwards — see
[DESIGN.md](../../DESIGN.md) for the other three tables and for how the numbering works.

| #      | Requirement                                                                                                                               |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| ARCH-1 | One self-contained page that opens straight from disk and plays through with no network; a match (PLAY-16) is the one mode that needs one |
| ARCH-2 | React, TypeScript, model/controller/view separation, compiled and minified, modern single-page-app practice throughout                    |
| ARCH-3 | A hidden developer menu that steps the game back a turn, so a bug can be screenshotted rather than described                              |
| ARCH-4 | A way into that menu on a device with no keyboard, since a bug on a phone is the one worth screenshotting                                 |
| ARCH-5 | A message added to the wire leaves a client that has never heard of it playable, so a match in flight across a deploy survives one        |

**ARCH-1 was narrowed when the match arrived (PLAY-16), and the row says so.** The opening ask was a
page with no network and no backend, and the game on your own is still that page: the dictionary,
the definitions and the generator all ship in the bundle, and `npm run build:single` writes the lot
as one file. Two devices agreeing on who found a word first cannot be done without something between
them, so a match is the one mode that opens a socket — to the relay under _The match relay_ — and no
room on the fragment means no socket at all. The row used to read as the opening ask, with the
narrowing carried as a footnote in _Two players, one board_ in [gameplay.md](gameplay.md); a
requirement its own prose has to contradict is two requirements, so the row was rewritten to the one
that holds (see _Requirements_ in [DESIGN.md](../../DESIGN.md)).

## Structure (ARCH-2)

Where everything lives:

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

**Model.** The dictionary, grid generator (`generator.ts`, with `anneal.ts` and `tally.ts`
under it), solver, and the game itself as a pure reducer over an immutable `GameState`, with
selectors (`tileInfo`, `slotGroups`, `help`, `revealableWords`,
`slotFor`) for everything the screen needs. `scoring.ts` is another such selector: `scoreGame` reads
a `GameState` and adds no state of its own (PLAY-17). `match.ts` is the same idea over a match: a
fold from an event log to owners and scores. `opponentTrace.ts` is a third: a fold from the same log
to the queue of their words waiting to play themselves out, plus the step that walks one across the
grid (UX-15). `notice.ts` decides which changes in a match are worth a system notification
(PLAY-29). `wire.ts` is what travels, and imports nothing at all — see _The match relay_ for why
that matters. Actions carry their own `now`, so even the clock is pure. Nothing here imports React
or touches the DOM, and an ESLint rule enforces that, which is why all of it is unit-testable in
milliseconds without a browser.

**Controller.** React hooks for the parts that are about _this_ runtime: `useGame` (which grid is
loaded, persistence, the URL, announcements), `useEntry` (pointer tracing, typing, the reveal
animation), `useFlash`, `useElapsed` (over `useWallSeconds`, which is also what keeps the lapse of a
pause current, PLAY-19), `useToast`, `useMenu` (the dropdowns, UX-18), `useTheme` (UX-5) and
`useDefinition` (PLAY-11, which is where the lazy import of the glosses lives), `useMatch`,
`useHash`, `useRoom` with `useRematch` beside it (PLAY-16, UX-10, PLAY-27), `useOpponentTrace`
(UX-15), `useCountdown` (PLAY-22) and `useMatchNotices` (PLAY-29), plus
plain modules for storage, the clipboard and the platform's share sheet (UX-17, in `clipboard.ts`
beside the copying it falls back to), `matchSocket` — a plain class, so reconnecting and asking only
for what was missed are testable without a browser — and `opponentTraces`, the clock behind UX-15, a
plain class for the same reason and read through `useSyncExternalStore`. `notices.ts` is the
browser's `Notification` behind two calls, asking and raising, each silent where the API is
missing or refused (PLAY-29). `useDevMenu` watches for the chord and
counts the taps that open the developer menu, and holds nothing but whether it is showing
(ARCH-3, ARCH-4). The
pointer maths in `hitTest.ts` is pure and separately tested — the rule that makes diagonals work
(UX-1) is a unit test, not only a browser test.

**View.** Components that take props and render, with CSS modules and a token file carrying
both themes. No game logic: the closest it comes is choosing which copy goes with an outcome.

A few details worth naming:

- **State is derived, not synchronised.** No hook copies model state into its own state and
  reconciles it in an effect. The flash is computed from the last feedback, the clock from
  `useSyncExternalStore` over the wall clock, the turn animation from the difference between the
  turn being shown and the turn asked for, and a half-entered word is tied to the grid it belongs to
  so a new grid invalidates it for free. Whether a match is still waiting for its second player is
  derived the same way, from the relay's own roster rather than from a flag a hook sets when
  somebody arrives (PLAY-20). The same rule is why the loaded game and the grid it came from are one
  value rather than two kept in step (see _Sharing and persistence_), and why the other player's
  word playing itself out (UX-15) lives in a plain class read through `useSyncExternalStore` rather
  than in a hook's state: an animation in flight is an external source, not model state copied into
  a component. The react-hooks lint rules said as much about the first cut of it, which did copy.
- **Tiles carry `data-` attributes for their state** (`data-lit`, `data-flash`, `data-spent`,
  `data-starts`, `data-uses`, `data-rival`), and the svg the joining line is drawn in carries
  `data-trace`, with a `data-line` of `own` or `rival` on each of the two polylines inside it. CSS
  module class names are hashed, so tests need something stable to hold, and the counts have to be
  attributes anyway to be drawn by `::before` and `::after` without landing in the tile's text
  content. The same reasoning puts `data-found` and `data-total` on the progress bar with
  `data-segment` and `data-words` on its segments, `data-words`, `data-score` and `data-bonus` on
  the tally tiles under it with `data-you` and `data-player` saying whose each one is, and
  `data-status`, `data-players` and `data-outcome` on the status panel around them (UX-19), and
  `data-paused` on the play area with `data-paused-by` and `data-can-resume` on the pause panel
  (PLAY-19) — a paused board has no tiles to hold on to. The stage the tiles turn on carries
  `data-turns`, which way up they are laid, and `data-spin`, `cw` or `acw` while it is on its way
  round, because in a match a turn can arrive from the other player's press (PLAY-28).
- **The word data is a generated TypeScript module**, not JSON. Every toolchain in the project
  imports it without a loader, and the words arrive as four string literals rather than as 122,235
  object keys.
- **`elapsedSeconds` clamps its delta at zero (UX-11).** `useElapsed` floors the wall clock to whole
  seconds so `useSyncExternalStore` has a stable snapshot, but `runningSince` keeps millisecond
  precision from `Date.now()`, so a grid started mid-second could see the floored clock read up to a
  second behind it — a new grid briefly showed `-1:-1` before this was clamped. `formatClock` also
  clamps, belt-and-braces, since `Math.floor` and `%` both keep the sign of a negative dividend.

## Generation

There are two ways to build a grid, and the seed says which (PLAY-36). `dealFull` builds every new
Medium, Hard and Expert board. `dealWithHoles` builds Easy, and the boards behind codes from before
PLAY-36.

**A full board** is found by simulated annealing, in `anneal.ts`:

1. **Lay an anchor word** along a self-avoiding walk, as step 2 of the older way does. It is not
   touched again, so the board always has its long word.
2. **Fill** the rest from the letter frequencies of common words, and pick the word count to aim
   for at random within the band. Without a target of its own, every board stops just inside the most
   the band allows.
3. **Change one letter, or swap two**, and score the result: words outside the target, squares no
   listed word runs through, letters repeated too often, too few or too many vowels, and too many
   words too rare to list. A better board is kept. A worse one is sometimes kept too, less often as the
   search goes on, which is what stops it getting stuck with the letters it was dealt.
4. **Stop** when nothing is left to score against. After 800 changes it starts again with a new
   anchor, up to 20 times.

Rejecting boards and starting again is what the older way does, and on a full board it nearly
always rejects. Filling the board with interlocking words, the way Strands does, was tried as well:
it failed on 18 of 20 Expert boards, and as a starting point for annealing it was no better than
random letters.

Two things make it affordable. `tally.ts` counts words without keeping them, over one trie of every
British word packed into flat arrays, so no trie is built for each set of letters. And a change that
already leaves the letters too poorly mixed to keep is dropped before any words are counted.

**The search uses only arithmetic that every browser rounds the same way.** `Math.exp` is the usual
way to decide whether to keep a worse board, but its last digit is left to the browser, and one
different answer would deal the two players of a match different boards. `accepts` uses a polynomial
instead.

**A change to either way changes the boards behind codes people have shared.** That includes the
constants in `anneal.ts` and the limits in `difficulties.ts`. The tests pin a board of each kind at
every level. A new way of dealing needs a new range of seeds, as PLAY-36 did, not new pins.

**A board from an older code, and every Easy one**, is built this way:

1. **Blank out** squares at random, rejecting any arrangement that splits the letters into
   more than one connected blob.
2. **Lay an anchor word** along a self-avoiding walk. Its length comes from the difficulty —
   6–7 letters on Easy up to 12–14 on Expert (PLAY-14) — so every grid has something long running
   through it, and how long is the lever rather than a function of the grid's size. Candidates
   outside that range are passed over, up to 120 draws. The walk itself is bounded (20,000
   steps) because a word that does not fit sends the search exponential.
3. **Fill** the rest from the letter frequencies of common words.
4. **Solve**: index the dictionary by which letters each word needs, keep only the words this
   grid could possibly spell, and walk that trie over the board, collecting every traceable
   word with the first route that spells it. A word the grid spells more than one way keeps
   that route and drops the rest, because the board counts and shades one route per word
   (PLAY-25, see _Help that arrives on its own_ in [gameplay.md](gameplay.md)). Each traceable
   word then falls into one of the three kinds: on the list up to the ceiling, a bonus if the
   dictionary does not have it at all, and otherwise too rare to list.
5. **Repair**: any square that no listed word passes through gets a new letter — leaning
   vowel when its neighbours are consonants and the other way round — and the grid is solved
   again. Squares carrying the anchor are left alone. Up to 25 rounds.
6. **Accept** only when nothing is stranded, the word count is inside the band, and the
   longest word on the list is at least as long as the anchor was asked to be — an anchor whose
   own spelling is too rare to list would leave a board with nothing long to find. Otherwise
   start over, up to 60 times.

**There was a seventh step, and PLAY-25 took it out.** It solved the accepted grid a second time
to collect every route of every word, because the run-through counts on the tiles allowed for
all of them. One route per word is all the board counts, so the routes the accepting solve
already holds are the whole answer, and the puzzle's `starts` and `uses` are views of its
`paths`. The saving is not what makes it worth doing: that pass cost 0.14 ms on a 6×6, measured
on 2026-09-17. What does is having one route where there used to be a set of them.

Invariants a generated grid guarantees, all asserted by the tests: every listed word is really
traceable; every live square is in at least one listed word; a full board has no blank squares and
keeps to its limits on letters and rare words (PLAY-36); the three kinds of word never overlap;
no listed word is above the ceiling, so nothing a player is asked for is one of the rare ones
(PLAY-12); the longest listed word is as long as the difficulty promised (PLAY-14); the word count
is inside the band (PLAY-13); and the same seed rebuilds the same grid. Each word's counted
squares are the squares of the one route the puzzle traces it by, and its counted start is that
route's first square (PLAY-25).

Cost of the older way: around 3 ms for a 3×3, 8 ms for a 4×4, 22 ms for a 5×5 and 70 ms for a 6×6.
Building the trie dominates, so tries are cached by letter-set — a repair usually does not change
which letters are on the board.

Cost of a full board, measured on 2026-12-24 over 150 boards a level: typically 7 ms for a 4×4, 18 ms
for a 5×5 and 46 ms for a 6×6, and at worst 99, 139 and 299 ms. The first board of a visit costs
100 to 200 ms more, for reading the dictionary and packing the trie. All of 3,600 boards came out.

Generation runs on the main thread behind a "building a grid" state, not in a worker. A worker
would need its own copy of the dictionary — the main thread has to keep one anyway to tell
"not a word" from "not on this grid" — and a megabyte twice over costs more than the 150 ms it
would save on the hardest grid.

## Sharing and persistence

This is the machinery under three rules that are stated elsewhere: sharing a board (UX-2, see
_Sharing a board_ in [interface.md](interface.md)), a new grid starting clean (PLAY-15, see _A new
grid starts clean_ in [gameplay.md](gameplay.md)), and a clock that never reads backwards (UX-11,
see _Presentation_ in [interface.md](interface.md)).

Every grid has a code — `medium-c28w2` — that is difficulty plus seed in base 36. **Share**
sends a link to it (`…#medium-c28w2`): into the device's own share sheet where there is one (UX-17,
see _Sharing a board_ in [interface.md](interface.md)), and otherwise to the clipboard; where
the clipboard is blocked, as it is in a sandboxed frame, it falls back to `execCommand` and
then to a selectable field in the help dialog. That dialog also takes a bare code, because a
link cannot always carry a fragment into an embedded context.

**The size of the number in a code says which kind of board it is** (PLAY-36). Codes used to hold a
32-bit seed, so `FULL_BOARDS`, which is 2³², is where the full boards start: anything below it is
dealt with blanks, as it was when it was shared. A new code is the same shape and at most seven
characters after the dash, so storage, the relay and the wire needed no change. The one thing that
does not survive is a match with a page open from before the change: its rematch code drops to 32
bits there, so that player lands on a different board until they reload with the new link.

A link opened in a tab that already has the game running arrives as a fragment change, not a
page load, so `hashchange` switches grids.

Progress is saved **per grid code**, twelve most recent, rather than in one slot — opening
someone else's grid must not throw your own away. Every level in the _New game_ menu deals a
fresh grid (UX-18); a saved one comes back by its code. Published as an Artifact, the page
also hands the runtime a snapshot so a grid in progress survives a republish.

A saved game is only ever written against the grid it was built from, and `useGame` holds the
two together in one reducer value for that reason (PLAY-15). They used to be apart — the grid being
played in one piece of state, the game in another — and moving to a new grid set the first a
render before the second: the save ran with the new code and the old game, filing the outgoing
clock, hints and _gave up_ under the incoming grid, which then loaded them straight back. The
symptom reported was that the clock did not restart; the same write also carried a finished
grid's ending onto a fresh one, and quietly overwrote a shared grid's progress with your own
when a link was opened in a tab already playing. The clock itself was never at fault.

**A bare visit opens the last grid, unless that grid was finished a while ago (PLAY-31).**
`GameState` carries `finishedAt`, stamped by the reducer at the moment a board ends — cleared,
given up on or conceded — and null while it is played; the snapshot carries it too, so it
survives a reload the way the clock does. `lastGrid` reads the last code's saved record and
declines it when the stamp is more than `FINISHED_FOR_MS` old, and `openingRef` then falls
through to the last difficulty and a fresh seed, which is the path a browser with no saved grid
at all already took. The decision is read off the saved record rather than the restored game
because it has to be made before any grid is built: generating the finished grid to discover
that it is finished would cost the hardest grid's 150 ms and then a second build. A record
written before the stamp existed has none, and a cleared board cannot be told from a half-played
one without the puzzle, so an unstamped record is resumed as it always was; `restoreGame` then
stamps a finished board with the moment it was reopened, and the hour runs from there.

## The match relay (PLAY-16)

The rules a match plays by are in _Two players, one board_ in [gameplay.md](gameplay.md); what
follows is how they are carried between two devices.

### How it is built

`src/model/wire.ts` is what travels, and it **imports nothing**. That is the rule that keeps the
relay small: it holds the claim, event, pause and concession shapes, the guards that check a
message before it is believed, and the bounds. A client may say `claim`, `pause`, `resume`,
`concede`, `rematch` or `turn`; the relay answers with `welcome`, `events`, `players`,
`pause` (PLAY-19), `conceded` (PLAY-26), `offered` (PLAY-32), `rematch` (PLAY-27) or `turn` (PLAY-28). Pulling the
dictionary in to talk to the relay would have put a megabyte of word list in the Worker, so `Aid`
is defined here and `scoring.ts` takes it from here rather than the other way round. Nothing else
goes in it either, so the deployed Worker stays a few kilobytes.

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
(see _Scoring_ in [gameplay.md](gameplay.md)). `findValue` is shared with the solo scorer
so a match and a single game cannot drift on what a find is worth, and a test asserts they
agree.

Getting the Durable Object cleanly also meant moving the host off Cloudflare Pages, since a
Durable Object class cannot be defined inside Pages Functions and staying would have meant two
deploys for one app. That move is **done** — it went in on its own, with no behaviour in it,
and _Deploying_ in [workflow.md](workflow.md) describes where the site lives.

### The pause, and how it travels (PLAY-19)

What a pause does to a match, and who may lift one, is in _Pausing_ in
[gameplay.md](gameplay.md). This is how the two screens and the relay come to agree on it.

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
land in the future and stall them. UX-11 still holds: the delta is clamped at zero.
`useElapsed` stops ticking altogether while paused — there is nothing to tick for.

The grace an abandoned pause lapses after is the one thing the relay takes from its environment
(`PAUSE_GRACE_MS`), because a test suite cannot wait two minutes out; nothing else reads it and
the deployed Worker does not set it.

### The hidden board, and the held clock (PLAY-20)

**The new grid comes off the existing path.** `useGame.newGrid` is what every level in the _New
game_ menu already calls (UX-18); it returns the code it moved to, so `startMatch` can hang the room
on that board in the same gesture — `rooms.start(game.newGrid())`. Minting a seed a second way in
`useRoom` would have been the obvious mistake, and would have put half of _Sharing and persistence_
in two places.

**`matchOpen` is the whole of the reveal rule**, and it lives in the model with the rest of the
match: `players.length >= MAX_PLAYERS || events.length > 0`. The relay keeps a seat for good —
rejoining is not joining — so its roster only ever grows, which is what makes this survive a
locked phone and a reload: every later `welcome` still names both players, and nobody is sent
back to the waiting screen mid-match. The event log is the second way in, for the case where
the roster is not to hand but words have plainly been claimed on this board. `useMatch` derives
`waiting` from it, and the App derives everything else from `waiting`: no hook holds a "have
they arrived yet" flag of its own. What this costs is a beat: a page that has been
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
`elapsed`/`runningSince` pair UX-11 clamps, and the clamp is what keeps a clock started
mid-second from reading `-1:-1` (see _Structure_).

### The concession, and how it travels (PLAY-26)

What giving up in a match means, and what each player is left looking at, is _Giving up in a
match_ in [gameplay.md](gameplay.md). This is how the two screens and the relay come to agree
on it.

**A concession is room state, not an event**, for the reason a pause is not one either: the log
is an append-only record of who found what, replayed to work out the score, and a concession is
a fact about the match rather than a find. It is stored under its own key beside `players` and
the pause, and rebuilt in the same `blockConcurrencyWhile` on every wake, so a room that dozed
off conceded wakes up conceded. Every `welcome` carries it, which is what brings a player who
dropped back to a match that is over rather than to a board nobody else is playing.

**What crosses the wire is how long ago, never when.** A `Concession` carries `forMs` the way a
`Pause` does, and each side counts back from its own `Date.now()`. That is not bookkeeping: the
clock stops where play stopped, so a player who rejoins ten minutes after a concession reads
the time the match took rather than ten minutes more than it.

**The relay answers everything sent after one.** A conceded match is over, so a claim, a pause
and a second concession all come back as the concession itself rather than being appended or
dropped — the treatment a claim sent into a pause gets, and for the same reason: a client told
nothing cannot tell a message that was refused from one that was lost.

**A concession is the one client message that does not wait for the relay's answer** (ARCH-5). A
claim and a pause are sent and nothing changes until the relay decides, because two players
inside one round trip can disagree about either. A forfeit cannot be refused — it is your own
board and your own match to give away — and a client that needed the relay's leave to stop
playing would be the worse thing to ship: a preview build of this site talks to the _deployed_
relay (see _Deploying_ in [workflow.md](workflow.md)), so a page that knows the message and a
relay that does not is the ordinary case on a pull request rather than an exotic one. Pressing
**Give up** therefore ends that board at once and sends the concession, and the answer that
comes back is a no-op on the sender's own screen.

**A client that has never heard of the message is not broken by it** (ARCH-5). `conceded` is a
new `ServerMessage` and a new field on `welcome`, so a page built before this shipped ignores
both and plays on as it did — which is the bug this fixes rather than a new one, and lasts as
long as that tab stays open. Dressing a concession up as something an older client does
understand, a pause it is not allowed to lift, was considered and turned down: it would put a
lie in the protocol for one release's worth of tabs, and a player held behind a pause nobody
pressed is no better off than one hunting a board that has ended. What the relay must not do is
take the message and say nothing, and it does not — the guard in `wire.ts` knows `concede`, and
a room that has been conceded answers whatever arrives.

### The rematch, and how it travels (PLAY-27)

What a rematch is, and what it does to the two players, is in _A rematch_ in
[gameplay.md](gameplay.md). This is why it needs the relay at all, and what it costs there.

**The room a rematch keeps is not the room on the relay.** A player thinks of the room as the
other player, and it is a code on the end of the fragment; a Durable Object is named by the grid
code _and_ that code (see `roomPath` in `wire.ts`), so the moment the board changes both players
are in a different room of the relay's. Keeping the room code is what carries the other player,
and it is not enough on its own: both screens have to be told where the game
went, and the only channel both screens are on is the room they are leaving.

**So the code of the next board crosses the wire, and the relay settles which one.** A press
sends `rematch` with a code and moves nothing; the relay stores the first code it is given as an
offer, with who made it, and broadcasts `offered` with that player's id (PLAY-32). A `rematch` from
the _other_ player is the acceptance: the relay broadcasts the offered code to both sockets — the
sender included — and each screen works out the fragment for
itself: the new code, the room it is already in. That is the rule a pause is settled by, for the
reason a pause needs it. Two players pressing inside a round trip would otherwise mint a board
each and move to different ones, which is the one failure that cannot be recovered from, since
each of them is then alone in a room the other will never join. Here the second of the two presses
accepts the first, and its own code is dropped.

**Offering and accepting are one message**, because which of the two a press is depends on what
reached the relay first, and only the relay knows that. A second press from the player who made the
offer is answered with the offer, so nobody accepts their own.

**Either side can be older than the other** (ARCH-5). A page that has never heard of `offered`
ignores it and shows no prompt, but its **Rematch** item still accepts. A relay built before offers
settles on the first press and moves both players, as it always did.

**It is room state, not an event.** The log is an append-only record of who found what on _this_
board and is replayed to work out the score; a board that is finished with has nothing more to add
to it. So the code sits under a key of its own beside `players`, the pause and the concession
(PLAY-26), rebuilt in the same
`blockConcurrencyWhile` on every wake — and, because a room keeps saying it, a player who dropped
before the rematch is sent after the others by their own `welcome` rather than being left on a
board nobody else is on. The offer is held the same way until it is accepted, and the `welcome`
carries who made it.

**The relay cannot check that the board was finished, and does not pretend to.** It knows no
words, so a cleared grid and a fresh one look the same to it; what it can settle is which of two
codes a room moves to, which is the half neither client can. Offering the rematch only on a
finished board is the screen's business (UX-24). It does refuse one while the room is paused, for
the reason it refuses a claim: the board is hidden, and moving it out from under the player who is
away from their screen is the thing a pause exists to stop.

**A conceded room takes a rematch, and that is the one thing it still takes.** A conceded match
answers everything sent to it with the concession itself (PLAY-26), which is right for a claim and
wrong for this: a conceded match is exactly the finished match a rematch is for, and refusing it
would strand both players on the board they have finished with. So the rematch is read before the
concession is checked, and carries the pause guard itself. A relay test concedes a room and then
rematches it, because the ordering of those two guards is the whole of the rule.

**A grid code is checked on the way in and again on the way out.** It is the one thing a client
says that the relay hands to the other player verbatim, and it ends in an address bar, so
`isGridCode` in `wire.ts` holds it to the shape of a code and the client parses it properly —
`rematchTarget` in `code.ts` — before any of it reaches the fragment. A code this build cannot
turn into a grid leaves the screen where it is.

The new board then behaves as any match board does: a fresh room with no players in it yet, so
both screens wait and then count in (PLAY-20, PLAY-22), and the old room is left holding a
finished log that nothing reads again — except to answer the browser's Back button. A player who
goes back to the finished board opens a socket to the room they left, hears the code it agreed,
and is sent forward again, which is the right answer: a room that has moved on is not somewhere
either player can wait for the other. What it costs is an entry in the history, which is what
starting a match and leaving one cost too.

### The turn, and how it travels (PLAY-28)

Why both players' boards turn together is _Turning the board in a match_ in
[gameplay.md](gameplay.md). This is how the two screens and the relay keep them together.

**The relay decides, not the screen.** A press sends `turn` and moves nothing; the relay turns the
room's board and broadcasts where it now stands to both sockets, the sender included, and each
board turns when that lands. That is the rule a pause and a claim are settled by: two presses
inside a round trip are the case the Durable Object exists for, and a screen that turned first and
asked second would disagree with the other one for as long as the two messages crossed. The cost
is a round trip before the board moves, perhaps 20–40 ms on a home connection, which is small
beside the 320ms the turn then takes to play.

**The ask is relative and the answer is absolute.** The client sends a `direction`, 1 or −1, and the
relay sends back `turns`, the whole orientation from 0 to 3. Asking for an absolute orientation was
the alternative, and it loses presses: a screen that sends "make it 1" computes that from the last
answer it heard, so a double tap inside a round trip, or a press from each player, asks for the
same orientation twice and turns the board once. A quarter turn is what a press means, and the
relay applying them one at a time in its one order is what makes every press count. The answer is
absolute for the other half of the problem: it replaces rather than adds, so a screen can never
drift a quarter turn out of step, and a message missed across a reconnect is put right by the
`welcome`.

**The orientation is room state, not an event**, stored under its own key beside `players`, the
pause, the concession and the rematch, and rebuilt in the same `blockConcurrencyWhile` on every
wake. The log is the record of who found what, and which way up the board is has no bearing on the
score. Every `welcome` carries it, which is what brings a player who reloads back to the board the
way the other one is looking at it. A rematch is a different room on the relay, so the next board
starts upright.

**The rule for a quarter turn lives in `wire.ts`.** The relay turns the board too, and `wire.ts` is
the one model module it imports, so `turnOrientation` is there and `turnBy` in `grid.ts` calls it —
one rule for which way is clockwise, for the reason `Aid` lives there (see _How it is built_).

**The relay reads a turn before the concession, and after the pause.** A conceded room answers
everything else with the concession (PLAY-26), but both players are still looking at the finished
board and reading the words off it, so a turn is let through the way a rematch is. A paused room
answers a turn with the pause, for the reason it refuses a claim.

**On the screen the orientation is derived, not copied.** `useMatch` hands over the relay's
`turns`, and `useGame` returns it as the board's orientation in a match and the game's own `turns`
otherwise; nothing copies one into the other. The game state's own `turns` is left alone in a
match, and the `Board` animates the difference between the orientation being shown and the one
asked for as it always has, so the other player's press plays on this screen the way this
player's own does (UX-3, UX-13).

**A relay that has never heard of a turn leaves the board this screen's own** (ARCH-5). A relay built
before this sends no `turns` in its `welcome` and drops a `turn` it does not recognise, so a
client that waited on it would have a dead button — and a preview build talks to the deployed relay
(see _Deploying_ in [workflow.md](workflow.md)). So `turns` is optional on `welcome`, the socket
reads a missing one as null, and a null turns the board locally, the way a solo game does. A page
built before this reads the new field and message as nothing, and keeps turning its own board.

### The count, and how it travels (PLAY-22, PLAY-30)

What the count-in is for, and why a rejoin joins it rather than starting another, is _Counting a
match in_ in [gameplay.md](gameplay.md). This is how a screen that was not there for the start of
a count finds out where it has got to.

**The `welcome` carries a `MatchClock`, and nothing else does.** It says three things, all of them
durations: `startedAgoMs`, how long ago the room filled; `resumedAgoMs`, how long ago the latest
pause lifted, or null if none has; and `playedMs`, how much play the match had banked when that
latest count began. It is null until the room fills. The live messages carry none of it — a
screen that hears the room fill or a pause lift is there for the start of the count, and counts
from the moment it hears — so the field only ever reaches the screen that needs it: one that
reloaded, reconnected or opened the link again.

**Durations, for the reason a pause is sent as one.** The relay dates the match on its own clock
and sends how long ago, and `matchSocket` counts back from its own `Date.now()` into a `CountIn`:
when the latest count began on this device's clock, and the play banked before it. The two
players' clocks never have to agree, and neither has to agree with the relay's. `isMatchClock` in
`wire.ts` holds the shape to account on the way in — every figure a finite, non-negative number,
and nothing in it older than the match itself — and a clock that fails it is treated as no clock
at all.

**The relay banks play at each resume, which is the one thing it has to know about a count.** It
stores the start, the latest resume and the play banked under a key of its own beside the pause,
rebuilt in the same `blockConcurrencyWhile` on every wake. The start is stamped when the room
fills. When a pause lifts, the relay adds the stretch from the end of the previous count to the
moment the pause began — nothing, if the pause cut the count short — and stamps the resume. That
needs the length of a count, so `COUNTDOWN_MS` moved from `game.ts` into `wire.ts`, which the
model re-exports; the relay knows that five seconds is how long a count lasts and nothing else
about it. Banking at the resume rather than at the pause is what keeps a `welcome` sent during a
pause right: the figure is still the play before the count that the pause interrupted, so the
rejoining screen's reading freezes where the pause froze everybody else's rather than counting
that stretch twice.

**The reducer starts the clock from the relay's dates, not from the page loading.** The `clock`
action takes an optional `dated` count. When a match's clock starts with one, `runningSince` is
the moment that count runs out and `elapsed` is the play the relay banked, whatever this device
had saved; `countdownUntil` is set only if that moment is still to come, so a count that has run
out puts the board straight up. The start is never taken from a moment this device has not
reached yet, which keeps a relay date that is wrong from putting more than five on the screen. A
clock that is already running is left alone, which is what a reconnect needs: it is welcomed
again, and the game it is playing is not restarted. Each screen floors its reading a stretch at
a time and the relay banks milliseconds, so a rejoining screen can read up to a second per pause
apart from the other one — the same order of error the count itself has, and nothing either
player can use.

**Either side can be older than the other** (ARCH-5). A page built before this ignores the field
and counts five from the moment it hears, as it always did; a page talking to a relay that does
not send it gets no `dated` count and does the same. A room that filled before the relay learnt
to stamp it has no start to send, and plays the same way until it is finished with.

## Stepping a turn back (ARCH-3)

A hidden developer menu takes the game back one dispatch at a time, so a bug can be caught on the
way past and screenshotted rather than described from memory.

**A chord opens it, and so does a gesture.** Ctrl+Alt+D toggles the menu. `useEntry` drops every
keystroke carrying Ctrl, Alt or Meta before it looks at anything else, so the chord cannot collide
with tracing a word, typing one or turning the board, and `useDevMenu` stops listening while the
help dialog has the screen. It reads `event.code` rather than `event.key`, because holding Alt
rewrites `key` on several keyboard layouts and a chord that works on one layout and not another is
worse than no chord. With the menu shut there is nothing of it in the page — no button, no markup,
no attribute — because it is rendered only while it is open. It stays open until it is closed,
which is what lets it be screenshotted.

**Five taps on the wordmark inside two seconds open it too (ARCH-4).** A chord wants a keyboard,
and the bugs most worth screenshotting are the ones that happen on a phone, so the title carries
the second way in. `useDevMenu` keeps the times of the run in a ref rather than in state — a count
on the screen's critical path would rerender the page four times on the way to opening a menu —
and opens the menu when five of them fall inside one two-second window. The window is measured from
the first tap of the five rather than from one tap to the next, so drumming slowly on the title
never adds up to the gesture however long it goes on; a tap simply drops out of the run as it ages
past the window. Five is well clear of the two or three a heading gets from somebody reading it,
which is what keeps a player from ever meeting the menu by accident.

**It counts `pointerdown`, not `click`.** The count then follows the finger landing rather than a
click the browser may hold back while it waits to see whether a second tap is coming, and it takes
only the primary pointer and the left button, so a pinch on the header and a right-click on the
title are not four fifths of the way in. The handler never calls `preventDefault`: the wordmark was
not interactive before this and still is not, so the title can be selected, read out and scrolled
from exactly as before. The one style it needs is `touch-action: manipulation` on the heading,
which stops a phone reading the second tap of the five as double-tap-to-zoom, and leaves panning
and pinching the page alone. The gesture opens the menu rather than toggling it, because the way
back out on a phone is the panel's own **Close** button.

**Neither way in is written into the page.** The handler hangs off the `<h1>` itself rather than
off the row of chrome it shares (UX-21), so the taps that count are the ones that land on the
wordmark and the controls beside it are left alone — a drumming on the row adds up to nothing.
React attaches it without leaving an attribute behind, so the wordmark stays a heading with a class
and an id: no role, no tab stop, no label, no `data-` attribute for a reader or a screenshot to
notice. The e2e suite taps the title twice and asserts exactly that, taps the tagline five times to
show the binding is the heading and not the header, and runs the gesture on the Pixel 7 project as
well as the desktop one — below 700px the wordmark takes the full width of its own line, which is
the case the gesture exists for.

**The history is a stack of past `GameState`s, and it lives in the model** beside the reducer that
makes it possible. Every state the reducer returns is immutable, so keeping the one from before
each action costs a reference and undoes anything — a find, a revealed word, a turn of the
board, a give-up — with no inverse action to get wrong. Inverses were the alternative, and each of
them would have been a second place for a rule to live. `historyReducer` wraps `gameReducer`,
`undo` steps back one, and `HISTORY_LIMIT` bounds the stack at 20 so an hour-long grid does not
hold every state it ever had. The other candidate home was `useGame`, which needs no model change
and is excluded from the coverage gate; it was turned down because a stack of game states is game
state, and the model floor (see _Coverage_ in [workflow.md](workflow.md)) is a reason to write the
unit tests rather than a reason to keep the stack out of reach of them.

**Only what a player did goes on the stack.** `submit`, `reveal`, `turn` and `giveUp` push
the state before them; the clock, the relay's pause, a find the relay confirmed and the tiers of
help already announced do not, because those are the game keeping itself straight and stepping back
over one would undo nothing anybody did. An action the reducer refused pushes nothing either: it
changed no state, so there is nothing to come back to and a step would move the screen not at all.

**The stack is not persisted, and a step back is.** `toSnapshot` reads the present state and
nothing else, so a save is the size it always was and a reloaded grid has nothing behind it to step
back to. The save runs off the loaded value that a step back replaces, so `localStorage` follows
the screen back rather than being left a find ahead of it. A new grid starts a new stack, for the
reason a new grid starts clean (PLAY-15): the states behind it belong to a board nobody is looking
at any more.

**A step back is off in a match.** The relay log is append-only and the other player has already
been shown the claim, so nothing local can un-send it; undoing anyway would leave this screen
disagreeing with the board both players read, silently and for the rest of the round. The menu
still opens in a match, with the button dead and a line saying why. The model refuses a step into a
pause for its own reason (PLAY-19): the state behind a pause was running, and restoring it would
put the board back on screen while the other player is away from theirs.

## Not built

The relay accepts a socket from any origin, since a room code is the only thing guarding it,
which is proportionate for a game two people play against each other and would not be for
anything else. No routing library: one screen, and the grid code lives in the fragment. No
state-management library either — a reducer in the model and a handful of hooks around it is
the whole of it.
