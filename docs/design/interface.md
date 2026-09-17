# Look, layout and interaction

What the game looks like, how it is laid out, and how a player works it. The rules behind any
of it are in [gameplay.md](gameplay.md), and the code it is drawn by is in
[architecture.md](architecture.md).

## Requirements

Each requirement is tagged with where it came from: **Brief** for the opening ask, and
**F1** onwards for the rounds of feedback that followed. Only the requirements about the
interface live here — see [DESIGN.md](../../DESIGN.md) for the other three tables.

| #   | Requirement                                                                                                           | Source |
| --- | --------------------------------------------------------------------------------------------------------------------- | ------ |
| R5  | Tracing diagonals on a touchscreen must not grab the horizontally or vertically adjacent letter first                 | F1     |
| R6  | Clicking the board's code copies a link to that exact board                                                           | F1     |
| R7  | Controls to rotate the board                                                                                          | F2     |
| R16 | Bigger counts on the tiles                                                                                            | F8     |
| R17 | A light / dark toggle                                                                                                 | F8     |
| R22 | On a phone the board must not swallow every swipe: smaller tiles, wider gaps, and a margin either side to scroll from | F12    |
| R26 | The page carries the usual diagonal GitHub banner in its top right                                                    | F16    |
| R27 | Where the page mentions Squaredle, it links to it                                                                     | F16    |
| R29 | The README shows a screenshot of a board part-way through                                                             | F16    |
| R32 | Starting a match is reachable from the board itself, not out of the help dialog                                       | F18    |
| R34 | A new grid's clock must never show a negative time, even for the first second                                         | F21    |
| R37 | A visibly fatter line joining the letters as you trace them out                                                       | F23    |
| R38 | The letters must turn in step with the squares, rather than snapping upright after the squares have stopped           | F24    |
| R39 | One turn button, turning clockwise, with shift-click for the other way                                                | F24    |
| R42 | A word the other player finds plays itself out across your board, almost as if you had swiped it in yourself          | F27    |
| R44 | Red is for a word you got wrong; a word already found flashes amber instead                                           | F30    |
| R45 | Sharing a board or an invite opens the device's own share sheet, where it has one, rather than copying the link       | F31    |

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

**The letters ride the turn upright (R38).** Turning the `.stage` alone carried the glyphs
through the full 90° with it, and a square is indistinguishable at 0° and 90° while a letter
is not: the board appeared to settle while every letter was still lying on its side, and the
letters then flipped upright in a single frame as the tiles were relaid. That flip was the
whole of the complaint, and it was not a timing bug — the transform reset and the relay are
one React render, and sampling every frame put them at most one frame apart even under 6×
CPU throttling. So each `.tile` runs a mirrored keyframe animation that unwinds the
stage's rotation about the tile's own centre. The keyframe offsets and the timing function
match `.stage` exactly, so the two rotations cancel at every instant: tiles are carried round
the arc without spinning, letters and the corner counts stay readable the whole way, and the
last frame of the animation is already the settled board — held at 319 ms it is pixel-identical
to the board after the relay (maximum channel delta 2, against 230 and 1.1% of pixels before).
A Playwright test samples the composed angle of a tile every frame and requires it to stay
within a degree of upright while the stage passes 45°.

## Presentation

Newsreader for the wordmark over an Archivo UI on cool newsprint. Navy is for anything you
operate, so the other hues stay meaningful: green found, violet bonus, amber both the live
trace and a word that does not count, red a word you got wrong. The other player's word
playing itself out across the board is grey and dashed rather than a hue of their own (R42) —
see _Their word playing itself out_. Both themes are defined token-first, covering all three
viewer states (explicit light, explicit dark, and the unstamped system default).

**Amber is for a word that does not count; red is for a word you got wrong (R44).** Every
outcome that did not score flashed the tiles red, which put a word you had already found, a
word the other player reached first, and a word too rare for the list in the colour of a
mistake. Three of the eight outcomes are the player getting it wrong — too short, not on the
grid, not a word — and those keep the red. The other three are real words that score nothing,
and they flash amber. One classification decides both the tiles and the readout: `verdictOf`
in the model calls an outcome found, bonus, known or wrong, the tiles collapse found and bonus
into the one green, and the readout colours its word by the same verdict. The readout used to
carry a `dupe` tone of its own, over those same three outcomes but printed grey, which is two
classifications of one thing waiting to drift apart. A unit test pins all eight outcomes to
their verdict and to the flash that follows from it, and the tiles carry the kind as
`data-flash` for two browser specs: a word already found flashes amber, and a word too short
to play flashes red.

**The warning amber is a token of its own.** `--warn` is `#b4690e` in the light theme and
`#d5832a` in the dark, deeper than the `--trace` amber rather than the same value. The flash
lands as the trace clears, over the squares the trace was drawn on, so a verdict in the trace's
own colour reads as a swipe still running rather than an answer. Deeper also puts it between
the trace and the red in lightness, which is what tells the three apart. Measured against what
each has to carry: the tile letters on a flashed tile at 4.2:1 in the light theme and 6.5:1 in
the dark; the flashed tile against an unlit one at 4.1:1 and 5.6:1; and the readout's word,
20px and up and bold, against the page at 3.6:1 and 6.3:1.

The toggle (R17) cycles through those same three states — follows your device, light, dark —
rather than flipping between two, so "let the machine decide" stays reachable. It stamps
`data-theme` on the root and sets `color-scheme` to match, which is all the stylesheet needs;
the choice is remembered, and the device setting is read through `useSyncExternalStore` like
any other external source. The counts in the corners of the tiles are sized from the letter
(R16), so they grow with a big 3×3 tile and still fit on a small 6×6 one.

**The line joining the letters is drawn off the tile it runs between (R37).** It was a flat
11px at every size, which is a wire strung between two 91px tiles on a 3×3 and more than the
gap between two 34px ones on a 6×6 phone. It is 0.3 of the tile width, floored at the old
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
links to [Squaredle](https://squaredle.app) itself (R27); the credits either side of it
already linked to SCOWL and WordNet, and the one thing the game is openly modelled on was the
odd one out.

The README's screenshot (R29) is grid `M-c28w7` with exactly half its list found — far enough
in that both tile counts are showing, and the progress bar is honestly half full — plus one
bonus word and a word part-traced, so the amber path and the readout are doing something.
Retaking it means playing to the same place: every other word off the list, so no length group
is finished off and the empty slots stay in shot. It was retaken for R36 — the trace is the
thing the change is about — by playing those same sixteen words and stopping the clock shot at
the same 0:17.

**The clock never counts backwards** (R34). It is a readout of whole seconds over a start time
kept in milliseconds, so the first second of a grid can be arithmetically negative and once read
`-1:-1` on a board a player had only just been dealt. Two clamps stop it, one in the model and
one in the formatting, and _Structure_ in [architecture.md](architecture.md) says why both are
there.

**The board never spans the full width** (R22). It takes every gesture that starts on it —
`touch-action: none`, because a trace can go in any direction and the browser must not steal a
downward one for scrolling — so on a phone a board that reached both edges left nowhere to
scroll from. Below the two-column breakpoint the board keeps 28px of padding either side, which
with the page's own 16px is a thumb's width of ordinary page to swipe on. The tiles came down a
little and the gaps went up to 10px in the same change, which also helps the diagonal rule:
more space between the tiles means more room between their hit circles. A test asserts the
gutters are there at phone width, and that the letters did not shrink to nothing in the
process. The layout is two columns from 900px up and one column narrower than that, with the
board capped per grid size; no horizontal overflow at 390px, including halfway through a turn. All motion is skipped under `prefers-reduced-motion`.

## Sharing a board (R6, R45)

The board's code — `medium-c28w2`, sitting with the board — is a control rather than a label.
Clicking it sends a link that rebuilds that exact grid, which is the whole of sharing a puzzle:
there is no second mechanism, because the code already names the board completely.

**Where the device has a share sheet, the link goes into it (R45).** `navigator.share` is the
same API on iOS Safari and on Android Chrome, and it opens the platform's own sheet, so sending
a board by iMessage, WhatsApp or mail is one gesture rather than a copy, a switch and a paste.
It is feature-detected and nothing else — no user-agent sniffing, no gate on touch — because
Safari on macOS and Chrome on Windows have it and Chrome on Linux does not. An earlier round of
this record said there was no share sheet: that was the right answer about one this project
would have built for itself, out of icons for services it cannot see whether you have, and the
wrong answer about the one the device already has.

Where there is no sheet the clipboard does the work, as it did before; where the clipboard is
refused, as it is in a sandboxed frame, the copy falls back rather than failing silently, ending
at a selectable field in the help dialog. Those three steps run in that order behind every
button that sends a link: **Share this board** and **Share the invite** on the code, the invite
that goes out as **Start a match** starts one, and the button on the waiting screen.
The help dialog's own button sits beside the field it copies from and says **Copy**, because
copying is what it is for.

Two rules come with the sheet:

- **A dismissed sheet is not an error.** Closing it rejects with `AbortError`, which means the
  player has answered: nothing is said, and nothing is copied behind their back. Any other
  rejection is a real one — a permissions policy can bar sharing inside a cross-origin frame,
  which is what an Artifact runs in — and falls through to the clipboard.
- **The buttons say what pressing them does.** Whether there is a sheet is one fact, asked once
  through `canShareLinks` and handed to the view, so **Share this board** and **Copy link** are
  two labels chosen from one table rather than two sets of copy that can drift apart. A share
  that turns out to be barred after all puts the labels back to copying, so a button cannot go
  on offering a sheet that is not coming.

The help dialog takes a bare code typed in, because a link cannot always carry a fragment into
an embedded context. What the code is made of, and how a grid is saved under it, are in
_Sharing and persistence_ in [architecture.md](architecture.md).

In a match the same control carries the invite and the way out (R32), which is the section that
follows.

## A match on the screen (R32, R42)

The rules a match plays by are in _Two players, one board_ in [gameplay.md](gameplay.md),
and what carries them between two devices is in _The match relay_ in
[architecture.md](architecture.md). What follows is what a player sees of it.

### The way in, and what each player sees

**The room rides on the fragment** — `medium-c28w2/7k3qz` — so the link that shares a board is
the link that joins the game on it, and no second sharing mechanism was needed. No room means
no socket is opened at all: the ordinary game is the ordinary game, and R1 holds for it
untouched.

**Starting one is a menu on the board's code** (R32), which is where somebody looks when they
want to play the board with another person. It began buried in the help dialog, behind a
paragraph — which is to say it was as good as unfindable, and the first thing asked for after
the game worked was a way in that was not. The code opens on _Share this board_ and _Start a
match_, and in a match on _Share the invite_ and _Leave the match_ — the two sending items
saying _Copy link_ and _Copy the invite link_ on a device with no share sheet (R45). Starting
one sends the invite in the same gesture, because sending it is the next thing anybody wants.

The URL is the controller's business, so the room lives in `useRoom` rather than in the view
(R13). The view asking for a match must not know where that gets written, and the lint rule
that objected to a component reaching for `window.location` was right about it.

That put one trap in the way, and it is worth knowing about because it looked like the match
was broken rather than the URL. `useGame` keeps the address bar on the grid being played, and
it used to do that by comparing the whole fragment — so the moment a board finished building
it rewrote `code/room` back to `code` and threw the room away. It compares the grid code
instead.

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

### Their word playing itself out (R42)

A word of theirs used to appear as a slot quietly filling in at the side of the screen, which
is the least you can do with it. Instead it **walks the grid**: the tiles light one after another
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

### The waiting screen (R41)

A match keeps its grid out of sight until the second player joins, and there is nothing of the
board to draw while it does (see _The wait for the other player_ in [gameplay.md](gameplay.md)).
**What the waiting player gets instead** is the invite link, big and selectable, with the button
that sends it beside it — **Share** where there is a sheet to share into and **Copy** where
there is not (R45). That screen is exactly where somebody needs it, since sending the link is
the only thing that ends the wait. Under it is the way out: _Play this board on your own_ drops
the room
through `useRoom.leave` and hands them the grid that was dealt, so a player nobody turns up for is
not stuck. The same screen carries the connecting, room-full and disconnected cases, because all
four are "you cannot play yet" and the difference is one line of copy.

### Counting a match in (R49)

Where the board goes, for the five seconds a match counts itself in, there is one numeral. It
is set in the display face at `clamp(88px, 26vw, 128px)` — the largest type anywhere in the
game, and large enough to be read from where the other player is sitting — in the accent navy
that every control and every thing you are waiting on is drawn in. Over it is **Get ready**, in
the same uppercase as the pause panel's heading, and under it a line saying that both of you
are counting and the board opens at zero. The panel is the pause panel's shape and its 300px
minimum height, so the board arriving does not throw the page about.

**Each second lands on a beat.** The numeral is keyed on the count, so every second is a new
element and the animation runs again from the top: 400ms, from 1.35 scale and 0.25 opacity on
to the size and colour the numeral has at rest, with a ring going out behind it over the same
400ms. That leaves the number still for the other 600ms of its second, and it sits with the
320ms of a turn and the 130ms a revealed letter takes rather than against them. The count
itself is read off the wall clock every 200ms, so a number turns within a fifth of a second of
its beat rather than whenever the render that started the timer happened to fall.

**It reads with the animation off.** Both keyframes _end_ on the element as the stylesheet
draws it, so what `prefers-reduced-motion` leaves on the screen — the global rule cuts every
animation to 0.001ms — is the numeral at full size and full opacity, changing once a second.
The ring carries nothing the numeral does not and is gone with the motion. A number that only
reads because it is moving would be no use to the player who has that setting on, and that is
the case the `to` frames are written for.

The element is `#countdown` and carries the number as `data-count`, because CSS module class
names are hashed and the browser specs need something stable to hold — the same reason the
tiles carry their state as `data-` attributes. The countdown itself, what it is for and what it
hides while it runs, is _Counting a match in_ in [gameplay.md](gameplay.md).

## Not built

There is no mobile keyboard input beyond tracing, which matches the original.
