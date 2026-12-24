# Look, layout and interaction

What the game looks like, how it is laid out, and how a player works it. The rules behind any
of it are in [gameplay.md](gameplay.md), and the code it is drawn by is in
[architecture.md](architecture.md).

## Requirements

Only the requirements about the interface live here, numbered `UX-1` upwards — see
[DESIGN.md](../../DESIGN.md) for the other three tables and for how the numbering works.

| #     | Requirement                                                                                                           |
| ----- | --------------------------------------------------------------------------------------------------------------------- |
| UX-1  | Tracing diagonals on a touchscreen must not grab the horizontally or vertically adjacent letter first                 |
| UX-2  | **Share** sends a link to that exact board                                                                            |
| UX-3  | Turn the board: one button, turning clockwise, with shift-click for the other way                                     |
| UX-4  | Bigger counts on the tiles                                                                                            |
| UX-5  | A light / dark toggle                                                                                                 |
| UX-6  | On a phone the board must not swallow every swipe: smaller tiles, wider gaps, and a margin either side to scroll from |
| UX-7  | The page carries the usual diagonal GitHub banner in its top right                                                    |
| UX-8  | Where the page mentions Squaredle, it links to it                                                                     |
| UX-9  | The README shows a screenshot of a board part-way through                                                             |
| UX-10 | Starting a match is reachable from the board itself, not out of the help dialog                                       |
| UX-11 | A new grid's clock must never show a negative time, even for the first second                                         |
| UX-12 | A visibly fatter line joining the letters as you trace them out                                                       |
| UX-13 | The letters must turn in step with the squares, rather than snapping upright after the squares have stopped           |
| UX-14 | _Folded into UX-3_                                                                                                    |
| UX-15 | A word the other player finds plays itself out across your board, almost as if you had swiped it in yourself          |
| UX-16 | Red is for a word you got wrong; a word already found flashes amber instead                                           |
| UX-17 | Sharing a board or an invite opens the device's own share sheet, where it has one, rather than copying the link       |
| UX-18 | One _New game_ control: a menu of every difficulty, with the one being played ticked, replacing the separate selector |
| UX-19 | One progress bar above the grid, split into a segment per player, with a tile each for the words found and the score  |
| UX-20 | The serif is the wordmark's alone; the rest of the interface is one sans-serif face                                   |
| UX-21 | One row of chrome beside the wordmark — new game, share, how to play, theme — with no grid code and no level line     |
| UX-22 | When a match finishes, make it clear who won                                                                          |
| UX-23 | Clicking a word for its definition brings it up as a dialog, hand-built from HTML and CSS rather than the native one  |
| UX-24 | A rematch is offered in the **Share** menu, and only after the game on screen is over                                 |
| UX-25 | The GB badge on the end of the wordmark is drawn on the Union Flag rather than a plain navy pill                      |
| UX-26 | The badge's flag is drawn in pastel tints of the page's own palette, not the flag's correct colours                   |
| UX-27 | A finished match prompts for a rematch on the page, and prompts the other player to accept it, in plain sight         |
| UX-28 | The GitHub banner sits in the top left, where the edge of the page is the edge of the screen on every browser         |

## Input

**Tracing (UX-1).** Hit-testing is deliberately not "whichever tile is under the finger": a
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

**Turning (UX-3).** One ↻ button turns the board clockwise; shift-clicking it, or `[`, turns it
back. A pair of buttons was the first shape, and it was two targets to aim at for a move almost
always wanted in one direction — so the second went and the way back became a modifier, named in the
button's `title` and `aria-label` so it can be found at all. The keyboard keeps both keys, since a
keypress has no modifier left to give up. The ask for the one button arrived later, as UX-14, and
was folded into the row asking for controls at all, because "controls" and "one button" could not
both stand.

A turn is a view change only: it re-lays the tiles through a display-position-to-square
mapping, so **letters stay upright** — the point being that words you kept missing downwards
start reading across. Everything downstream keeps working in the same coordinates. The
animation turns board and path overlay together, dipping to 0.7 scale at the halfway point,
because a square sweeps out a box up to 1.41× its width as it goes round and would otherwise
barge past the edge of a phone screen.

**The letters ride the turn upright (UX-13).** Turning the `.stage` alone carried the glyphs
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

**In a match the button turns both boards (PLAY-28).** The control, the keys and the animation are
the same; what changes is that the other player's board goes round too, with the same spin, so a
turn neither of them pressed is still seen to happen rather than the letters jumping to new
places. The turn waits on the relay's answer before it plays, on the presser's screen as well as
the other one, so the two animations start a round trip after the press and together. The rules
are in _Turning the board in a match_ in [gameplay.md](gameplay.md).

## Presentation

Newsreader for the wordmark over an Archivo UI on cool newsprint (UX-20). Navy is for anything you
operate, so the other hues stay meaningful: green found, violet bonus, amber both the live
trace and a word that does not count, red a word you got wrong. The other player's word
playing itself out across the board is grey and dashed rather than a hue of their own (UX-15) —
see _Their word playing itself out_. Both themes are defined token-first, covering all three
viewer states (explicit light, explicit dark, and the unstamped system default).

**The serif dresses the wordmark and nothing else (UX-20).** It had spread to the status head of
a finished board, the countdown, the waiting screen, the paused board and the help dialog's
heading, so the screen carried two voices where it wanted one and the serif had stopped saying
anything by being everywhere. Each of those takes `--font-ui` now, and `--font-display` is left
defining one rule, with a comment beside the token saying which. **The word chips and the grid
code keep the monospace `--font-slot`, and that is a decision rather than a leftover**: a slot
prints a word still to be found as a dotted mask, and the dots line up under a fixed-width face
alone. The web font request asks for the weights the styles use and no others — Newsreader at 600
for the wordmark, Archivo at 400, 600 and 700.

Two browser specs hold it there. One sweeps every style rule the document carries and requires
each selector naming `--font-display` to be one the wordmark itself matches, which covers the
countdown, the waiting screen and the paused board without driving a match to put them on screen.
The other reads the resolved `font-family` off the help dialog's heading, a finished board's
announcement and a word chip, asserting the stack rather than the face, because `loadWebFonts`
attaches the stylesheet after first paint. Both were run against the rules before they changed,
and the sweep named every one of them.

**Amber is for a word that does not count; red is for a word you got wrong (UX-16).** Every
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

The toggle (UX-5) cycles through those same three states — follows your device, light, dark —
rather than flipping between two, so "let the machine decide" stays reachable. It stamps
`data-theme` on the root and sets `color-scheme` to match, which is all the stylesheet needs;
the choice is remembered, and the device setting is read through `useSyncExternalStore` like
any other external source. The counts in the corners of the tiles are sized from the letter
(UX-4), so they grow with a big 3×3 tile and still fit on a small 6×6 one.

**The line joining the letters is drawn off the tile it runs between (UX-12).** It was a flat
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

The GitHub banner (UX-7) is the familiar diagonal corner, after Tim Holman's github-corners,
recoloured from the tokens so it reads in both themes: the accent navy under a white octocat,
inverting to ink on hover, with the arm's wave stopped by the global `prefers-reduced-motion`
rule along with everything else. It is positioned against the initial containing block rather
than the centred column — a diagonal that stops short of the corner it is meant to fill looks
like a mistake — which also means it scrolls away with the header instead of sitting over the
word list on a phone, where it comes down to 54px. The footer's "A Squaredle-style word hunt"
links to [Squaredle](https://squaredle.app) itself (UX-8); the credits either side of it
already linked to SCOWL and WordNet, and the one thing the game is openly modelled on was the
odd one out.

**The banner is in the top left (UX-28).** It was in the top right, where the pattern usually
goes and where UX-7 asked for it. On the outer display of a folding iPhone, Safari 27.1 moves its
controls into a strip down the right of the screen and fills the strip with the page's own
background colour. The page's viewport stops at the strip, so a banner pinned to the right stands
short of the edge of the screen, with nothing to tell the page from the strip beside it. The left
edge of the page is the edge of the screen there. Sweeple, which has the same banner, hit this
first and made the same move
([sweeple#66](https://github.com/tomwilkie/sweeple/pull/66)). The drawing is mirrored in CSS
rather than redrawn.

The README's screenshot (UX-9) is grid `M-c28w7` with exactly half its list found — far enough
in that both tile counts are showing, and the progress bar is honestly half full — plus one
bonus word and a word part-traced, so the amber path and the readout are doing something.
Retaking it means playing to the same place: every other word off the list, so no length group
is finished off and the empty slots stay in shot. It was retaken for UX-12 — the trace is the
thing the change is about — by playing those same sixteen words and stopping the clock shot at
the same 0:17, and again for UX-18 and UX-19, which replaced the controls above the board and
the four readings under them. It was retaken again for UX-21, which put the controls on
the wordmark's row and took the code and the level off the screen, and for PLAY-25, which
narrowed the run-through counts the shot is far enough in to show. It was retaken once more for
UX-25, the badge being in the top left of the shot: playing the recipe again put the flag there
and left every other pixel of the page as it was. UX-28 moved the banner across the shot, and
only the header was recaptured for it: nothing below that strip had changed.

The rest of the recipe, so the next retake is arithmetic rather than hunting: the sixteen are
every other entry of `required` counting from the first, which is what leaves `evils` for the
part-trace; the bonus word is `lucile` — the longest the grid allows off the list, and the only
kind of word that can be one — and the part-trace is that word's first three squares, left
mid-drag so the line is drawn and the readout has something to say. The viewport is 1120 × 842
at twice the scale, which is the whole page down to the footer with nothing clipped: the height
is the page's own, and it came down from 1000 when UX-21 took two bands of chrome off the top
and left the old shot a quarter empty.

**The clock never counts backwards** (UX-11). It is a readout of whole seconds over a start time
kept in milliseconds, so the first second of a grid can be arithmetically negative and once read
`-1:-1` on a board a player had only just been dealt. Two clamps stop it, one in the model and
one in the formatting, and _Structure_ in [architecture.md](architecture.md) says why both are
there.

**The board never spans the full width** (UX-6). It takes every gesture that starts on it —
`touch-action: none`, because a trace can go in any direction and the browser must not steal a
downward one for scrolling — so on a phone a board that reached both edges left nowhere to scroll
from. Below the two-column breakpoint the board keeps 28px of padding either side, which with the
page's own 16px is a thumb's width of ordinary page to swipe on. The tiles came down a little and
the gaps went up to 10px in the same change, which also helps the diagonal rule: more space between
the tiles means more room between their hit circles. A test asserts the gutters are there at phone
width, and that the letters did not shrink to nothing in the process. The layout is two columns from
900px up and one column narrower than that, with the board capped per grid size; no horizontal
overflow from 320px up, including halfway through a turn. A test checks every grid at 320px, the
narrowest width worth supporting: the `svg` that draws the line is a replaced element, so with no
size of its own it kept the 300 × 150 default box whatever the board measured, and pushed the page
24px sideways there until it was given the board's size (#92). All motion is skipped under
`prefers-reduced-motion`.

## The chrome across the top (UX-21)

**One row: the wordmark, then New game, Share, How to play and the theme.** Three bands of
chrome stood between the title and the letters — the controls on a row under the wordmark, a
line of prose naming the level and the sitting it deals, and a tile above the board carrying
the grid's code. All three pushed the board down the screen, and two of them said something a
player reads once. The controls sit on the wordmark's own line now, and the other two are
gone.

**The share control came up from the board, and says _Share_.** Its face used to be the grid
code — `M-c28w7` over the word "share" — which named the board where a label saying what
pressing it does was wanted. The menu behind the button carries **Share this board**, **Start a
match** and **Leave the match** (UX-2, UX-10, UX-17), and **Rematch** on a board that is over
(UX-24).

**The code went rather than moved.** It is the end of the address in the browser's own bar,
which is where somebody who wants it copies it from, and the help dialog prints it beside the
field holding the whole link. No short copy of it was kept anywhere else: a code in two places
is two things to keep in step, and the fragment is the one that cannot drift.

**Below 700px the wordmark takes its own line and the controls centre under it.** Measured on
2026-09-17 in Chromium, the four controls come to 367px and the wordmark to 188px, so the row
wants 569px before the gap between them and the ribbon's gutter — more than a phone has.
Under the breakpoint the wordmark is the full width of the header and the controls wrap
beneath it, which is the restacking the rest of the page gets at 900px (UX-6). The menus come with a rule
of their own: below the breakpoint they hang from the ends of the controls row rather than
from their own triggers, because a 232px menu anchored to the right of a button in the middle
of a 412px screen starts left of the page. A browser test opens both menus at both widths and
requires them to be on the screen.

**The row keeps out from under the corner ribbon.** The ribbon is positioned against the page
rather than the centred column (UX-7), so it comes down over the column's left-hand end on
any viewport narrower than 1144px. The row takes 64px of left padding from 701px to 1144px;
below 701px the wordmark's own line clears the ribbon without help. A test measures the
wordmark and the four controls against the ribbon and requires no overlap, at both the desktop
and the phone project's width.

**The GB badge flies the Union Flag (UX-25).** It was a navy pill, which made it one more thing
in `--accent` on a page where navy means something you operate. What it carries now is the
flag's own geometry on a 60 × 30 field — the white saltire six across with the red one
counterchanged at four inside it, then St George's cross, 10 of white under six of red —
rather than a stripe pattern that reads as the flag from across the room. The counterchange is
the part a freehand Union Flag loses, and it is what tells the flag from its own mirror image at
the size this one is drawn. Measured on 2026-09-18 in Chromium, the pill is 34.5 × 17.2px
where the wordmark's `clamp` tops out and 28.1 × 13.4px at 320px, so it stays within 5% of the
flag's own 2:1 and nothing is stretched to fit. It is drawn as an inline `svg` in `Chrome.tsx`
rather than as a background image, so the geometry stays something a reader can check.

**The three colours are pastel (UX-26), which reverses the first answer.** The flag went on in
its own #012169, #c8102e and white, on the argument that a flag which changed hue would be a
different flag. That is a good argument about a flag and the wrong one about a 34px badge: a
block of saturated primaries, on a page of cool newsprint where the loudest thing until then was
a navy button, read as something stuck onto the wordmark rather than part of it. Taking those
three down in saturation was the next answer and only half of one — it made the badge quieter
without making it belong. What is drawn now is tints of the page's own hues: #7e9bbd off
`--accent`, #c98e88 off `--bad`, and #eff3f2 for the pale, a shade off `--panel`. They stay
fixed rather than becoming tokens, for the half of the first argument that still holds: the
badge is one thing in both themes. That is the exception to the token-first rule in
_Presentation_, and a browser test reads the three resolved under each theme and requires them
to match, which is what catches a later change wiring one to a token or to `currentColor`.

**Pastel turns the letters over.** The first drawing put white letters over the flag outlined in
navy, because "GB" lands on the arm of St George's cross and white on white wants holding apart.
A pastel flag leaves them nowhere light to sit, so they are navy now — #1a3f70, a step darker
than `--accent` — outlined in the flag's own pale rather than the other way round. `--on-solid`
is no help in either direction: it is white under the light palette and near-black under the
dark one, while the flag is the same flag in both. Measured on 2026-09-18, the letters reach
3.7:1 against the field, 3.9:1 against the cross and 9.4:1 against the pale, and the outline is
what holds them off the first two at the size the badge is drawn.

## Starting a grid (UX-18)

**New game** is one control. It opens a menu of the four levels, each with the sitting it deals
as its second line, and a tick against the one the board on screen was dealt at. Choosing any of
them deals a fresh grid at that level, the ticked one included — asking for another grid at the
level you are already on is picking the row with the tick on it.

**This replaced a segmented control beside a _New grid_ button**, and the pairing was the
mistake: two controls for one decision, sitting next to each other, one of which changed the
level without the word "new" anywhere on it while the other dealt a grid without saying which
level it would be. Folding them together also settles what picking a level does, which the two
of them disagreed about — see _A new grid starts clean_ in [gameplay.md](gameplay.md).

**The level is named in the menu and nowhere else**, which reverses what this section decided
first. A line of prose under the controls used to name it at the head of the sitting it deals,
on the reasoning that the menu is shut whenever you are playing and a tick nobody can see does
not tell a player where they are. What that cost was a band of text across the page, above the
board, restating a choice made a moment earlier, and UX-21 asked for it to go. The tick is the
whole of it now: the level is something you set rather than something you watch, and the menu
is one press away when you want to check. The browser specs read it off the tick as well — see
_The chrome across the top_.

It opens, closes and reads like the share menu because it is the same menu behaviour, out of
the same hook — `useMenu`, which closes on Escape and on a pointerdown anywhere outside, and
hands focus back to the trigger. Escape is taken on the capture phase and stopped there,
because the board is listening for Escape too and clears a half-typed word with it; a second
copy of that handler is exactly the kind of thing that drifts, which is why there is one. The
items are `menuitemradio` with `aria-checked` rather than plain menu items, since what they
offer is a choice among four levels rather than four unrelated commands.

## Where the board stands (UX-19)

Four readings counted the same board at once: a _found_ tile saying `12/32`, a _bonus_ tile
beside it, a scoreboard panel naming both players, and a second progress bar over the word
list. In a match they did not even agree, because the tiles counted both players' finds
together while the scoreboard counted each player's own, and a fifth card arrived at the end
to say the same figures once more. The repetition was the complaint; what it cost was that
nothing on the screen said how the race stood.

**One bar, above the grid, cut into a segment per player.** The segments are listed words, so
together they are what the list has lost and the remainder is the empty track. Yours is drawn
first on both screens, so the same glance reads the same way for either player.

**Bonus words are counted and kept off the bar.** A board with every listed word taken has to
read full, and a bar bonus words could push past its own end says something no player can act
on. They go on their finder's tile instead, as a quiet aside in the violet they wear
everywhere else: they still score (see _Scoring_ in [gameplay.md](gameplay.md)) and they still
have their own group in the word list.

**A tile for each player under the bar, and the clock beside them.** A tile is the words that
player has found, whose they are, and what those finds have scored — the two figures the
scoreboard used to carry, in the place the eye is already looking. On your own it is one tile
and one segment, and the rest of the screen is the same screen, which is what keeps a match
from being a second design to keep in step.

**Two lines, not three.** The tile reads `12/32 found` over `47 points`: the count against the
whole list rather than on its own, so the tile answers "how far" without the bar's label being
read first. The label sits beside the figure instead of below it, which is what buys the third
line back. In a match the player takes that place — `You 12/32` against `Them 9/32` — because
two tiles have to be told apart and the word doing it cannot also be "found". Below 420px the
label gives up its letter-spacing before it gives up a letter: three tiles across a 320px screen
had truncated _Them_ to `Th…`, which names nobody.

**Yours is green, theirs is the grey their finds already wear.** Green is found everywhere
else — the slots, the tiles of a word landing — and grey is already what their name on a slot
is drawn in, so the bar agrees with the list beneath it rather than asking for a hue of its
own. Colour is not the whole of it: their segment is hatched, the way their word traced across
your board is dashed (UX-15), each tile says **You** or **Them** in words, and a swatch on the
tile matches the segment it belongs to. A player who has found nothing gets a segment of no
width rather than a sliver that overstates them.

**Your own label is the accent, so your tile is the one the eye finds first.** **You** takes the
navy that marks anything you operate; **Them** keeps the muted grey every other label on the bar
is drawn in. Against the panel the tiles sit on, the navy measures 8.01:1 in the light theme and
6.90:1 in the dark — both past the 4.5:1 that WCAG AA asks of `10.5px` text, so the label keeps
the weight it had rather than needing a heavier one to carry the colour (measured from the tokens
on 2026-09-17). This is the one rule `data-you` has, and it picked out nothing for as long as it
named `<small>`: folding the four readings into one bar moved the label from a `<small>` to
`<span class="who">`, the selector kept the old element name, and so both labels sat in the grey
and the accent never landed. `e2e/match.spec.ts` reads the colour each label resolves to against
a probe of each token, in both themes, and was run against the broken rule to watch it fail.

**The board's code kept its own row above the bar, and has since gone** (UX-21). It was the way into
sharing a board and into a match (UX-2, UX-10) when the three tiles beside it left, so it stayed
then; UX-21 moved the way in up to the wordmark's row as **Share** and took the code off the screen
— see _The chrome across the top_.

**A finished board says so where the figures are.** The heading over the bar becomes _Grid
cleared_ or _Grid revealed_, at 22px in the UI face (UX-20), and a line under the tiles says what it
cost: on your own, every word and the time it took, with any revealed words and bonus words
named. Giving up says how many you had and points at the list, which is where the rest of the
words are. A match ends on a banner naming the winner rather than a line, whether the board was
cleared or one of them gave up on it (PLAY-26) — see _Who won_ (UX-22).

**The relay's own news has moved here too.** _Connecting_, a room that already has two players
and a dropped socket were the scoreboard's lines. The waiting screen still carries all four
states in full while a match is short of a player (PLAY-20); the panel has the short version, for
a socket that drops after the match has started.

**The spacing is the block's, not each piece's.** Nothing in it sets a margin of its own — the
gaps between the label, the bar and the tiles are the grid's — so the rhythm holds when a
second tile arrives mid-match. The tiles share the width of the bar, the clock taking only
what it needs, and come down in padding and type size below 420px, where three of them sit
across a 320px screen without wrapping. The board's own gutters are untouched (UX-6).

The figures are the model's: `model/progress.ts` turns the game state and the match log into
one reading — the total, each player's words, bonus words and score, and the width of each
segment — and is unit-tested on a solo board, a board split between two players, a player on
nothing, a full bar and a bonus word moving neither segment. The panel takes props and picks
the words to go with them. The bar carries `data-found` and `data-total`, each segment
`data-segment` and `data-words`, and each tile `data-words`, `data-score` and `data-bonus`,
for the same reason every tile state is an attribute — see _Structure_ in
[architecture.md](architecture.md).

## Sharing a board (UX-2, UX-17)

The board's code — `medium-c28w2` — names the board completely, so a link carrying it rebuilds
that exact grid, and that is the whole of sharing a puzzle: there is no second mechanism.
**Share**, in the row across the top, is what sends it (UX-21). The code itself is in the
address bar and in the help dialog rather than on the button.

**Where the device has a share sheet, the link goes into it (UX-17).** `navigator.share` is the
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
button that sends a link: **Share this board** and **Share the invite** in the **Share** menu,
the invite that goes out as **Start a match** starts one, and the button on the waiting screen.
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

In a match the same control carries the invite and the way out (UX-10), which is the section that
follows.

## Playing it again (UX-24)

What a rematch does is in _A rematch_ in [gameplay.md](gameplay.md) (PLAY-27); this is where it is
asked for.

**It is an item in the Share menu, and it is there only when the game is over.** A board that is
still being played has nothing to rematch, so the item is not in the page at all until the grid has
ended, whichever way it ended — the same rule the menu already follows for _Start a match_ and
_Leave the match_, which are never both there either. It is the first item while it is there,
because after a finish it is what the menu is being opened for.

**That menu rather than _New game_, for what it does with the other player.** On the face of it a
rematch is a new grid, and the New game menu deals those; what makes it a rematch is that in a
match it takes both players with it, and the Share menu is where everything to do with the other
player lives. The two second lines say which it is: _a new board, once you both agree_ in a match,
and _a new board at this level_ on your own.

**A finished match asks on the page as well (UX-27).** The menu alone left the other player with
nothing to see, so `RematchPrompt` stands above the game from the moment a match ends. It reads
_Play again?_ with a **Rematch** button; once that is pressed, the player who pressed it is told
they are waiting and the other gets **Accept rematch** (PLAY-32). It carries `data-offer` — `none`,
`mine` or `theirs` — and its line is a live region, so a screen reader hears the offer arrive. The
menu item is still there, and does the same thing. A solo board has nobody to ask and no prompt.

**The other player's offer stays on the screen.** What a player does with a finished board is read
down the word list, which on a phone is well below anything at the top of the page, so the prompt
is sticky while there is an offer to answer, and only then. It sits outside the board's own column
because a sticky element stops at the end of its parent.

**On your own it deals what the ticked row of _New game_ deals.** One press does the same thing as
two — open the New game menu, choose the level with the tick against it — and it is the same call
underneath, so there is one way of dealing a grid rather than two to keep in step. What it buys is
the word at the moment a player wants it: **Rematch** says in one press what the ticked row of a
menu of four levels says in two, and the moment a board is finished is the moment that reads as
the obvious thing to do next.

**Nothing marks a rematch on the new board.** No count of how many have been played, no line
saying which board this followed: it is a grid like any other, dealt at the same level, and the
board it came from is in the history of the address bar for anybody who wants it back.

## A match on the screen (UX-10, UX-15)

The rules a match plays by are in _Two players, one board_ in [gameplay.md](gameplay.md),
and what carries them between two devices is in _The match relay_ in
[architecture.md](architecture.md). What follows is what a player sees of it.

### The way in, and what each player sees

**The room rides on the fragment** — `medium-c28w2/7k3qz` — so the link that shares a board is
the link that joins the game on it, and no second sharing mechanism was needed. No room means
no socket is opened at all: the ordinary game is the ordinary game, and ARCH-1 holds for it
untouched.

**Starting one is an item in the Share menu** (UX-10), which is where somebody looks when they want
to play the board with another person. It began buried in the help dialog, behind a paragraph —
which is to say it was as good as unfindable, and the first thing asked for after the game worked
was a way in that was not. The menu hung off the board's code until UX-21 took the code off the
screen. It opens on _Share this board_ and _Start a match_, and in a match on _Share the invite_ and
_Leave the match_ — the two sending items saying _Copy link_ and _Copy the invite link_ on a device
with no share sheet (UX-17). A finished board adds _Rematch_, first in the menu (UX-24).
Starting one sends the invite in the same gesture, because sending it
is the next thing anybody wants.

The URL is the controller's business, so the room lives in `useRoom` rather than in the view
(ARCH-2). The view asking for a match must not know where that gets written, and the lint rule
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

### Their word playing itself out (UX-15)

A word of theirs used to appear as a slot quietly filling in at the side of the screen, which
is the least you can do with it. Instead it **walks the grid**: the tiles light one after another
along the route the word takes, with the joining line drawn between them, and then the board
takes it back and the word is theirs on the list. It is the same motion as a revealed word
(PLAY-4) and the same timings — 130ms a letter after a 120ms beat, then 700ms of it sitting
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
right as it stands: the tile counts, the fade and the help tiers all ask what is _left_ on the
board, and on a shared board that is the union. Ownership is the parallel map the word list and
the status panel's segments consult, and nothing else.

### The waiting screen (PLAY-20)

A match keeps its grid out of sight until the second player joins, and there is nothing of the
board to draw while it does (see _The wait for the other player_ in [gameplay.md](gameplay.md)).
**What the waiting player gets instead** is the invite link, big and selectable, with the button
that sends it beside it — **Share** where there is a sheet to share into and **Copy** where
there is not (UX-17). That screen is exactly where somebody needs it, since sending the link is
the only thing that ends the wait. Under it is the way out: _Play this board on your own_ drops
the room
through `useRoom.leave` and hands them the grid that was dealt, so a player nobody turns up for is
not stuck. The same screen carries the connecting, room-full and disconnected cases, because all
four are "you cannot play yet" and the difference is one line of copy.

### Counting a match in (PLAY-22)

Where the board goes, for the five seconds a match counts itself in, there is one numeral. It
is set in the UI face (UX-20) at `clamp(88px, 26vw, 128px)` — the largest type anywhere in the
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

### Who won (UX-22)

A cleared match ended in the same 13px as the socket note above it: `You win, 12 points to 9,
in 04:31.` Everything either player wanted was in that sentence, and both of them had to go
looking for it. So the standing takes the panel's full width, with the winner as the first
thing in it — **You win**, **They win** or **A draw** — and the two scores and the time in the
small line under it.

**Size, weight and colour make it, not a second face.** The verdict was drafted in the serif,
which the wordmark has since been given sole use of (UX-20); that reversal took away the
sharpest thing marking the banner off from the panel around it, and the other three are what
put the prominence back. It is 28px against the status head's 22px — a point more than the
serif it replaced — in the heaviest weight the page loads, tracked in at -0.015em the way the
wordmark is. On a 320px screen it gives up three of those points and is still the largest type
in the panel, which is the whole of what the banner was for.

**The words carry the result and the colour repeats them.** Green for a win and red for a loss
are what found and wrong mean everywhere else on the screen, and a draw takes the grey that
belongs to neither player; all three are a 2px edge and the heading's colour against the
ordinary panel, so nothing rests on a hue a player cannot tell apart, in either theme. It is
the same rule the segments and the tiles are drawn by (UX-19).

**Every finished match gets one, cleared or conceded** (PLAY-26). A cleared board is settled on
the points, and the small line under the verdict prints them. A match somebody gave up on is
settled by the concession however the points stood, so the line says which of them gave up and
leaves the scores to the tiles, where both of them are anyway. A solo board is untouched —
`standing` in `model/progress.ts` returns null for one player, which is what the panel switches
on, so a match whose second player never arrived reads as the solo game it turned into.

**It used to decline a give-up, and that has been reversed** (PLAY-26). The rule was that a
banner belonged to a cleared board alone, because a give-up stopped the board of whoever
pressed it, sent nothing over the relay and left the other player playing — so there was no
standing to declare. That was a holding position pending the rules decision rather than a rule
of its own, and the decision went the other way: giving up in a match concedes it, so it has a
winner and the banner names them.

The banner is `#finish`, the element the line it replaces used, and carries `data-result` of
`won`, `lost` or `drawn` with `data-how` of `cleared` or `conceded` beside it: the class names
are hashed, and `e2e/match.spec.ts` clears a board between two browsers, gives another one up,
and reads the result off both screens. The scores it prints are the tiles' own `data-score`
(UX-19).

## What a word means (UX-23)

Clicking a word you have found does two things at once, and they pull against each other: it
says what the word means (PLAY-11), and it traces the word out across the grid. The definition
was a card at the top of the word list, which on a desktop put it a column away from the board
and pushed the list down every time it opened. A dialog reads as the answer to the click — but
a dialog with a backdrop over the page would cover the very trace that same click had drawn.

So there is no backdrop and no focus trap: this dialog is not modal. It is a `div` carrying
`role="dialog"` and `aria-modal="false"` rather than a `<dialog>` element, because `showModal`
brings exactly the backdrop and the trap it has to do without. Opening it moves focus into it,
and closing it hands focus back to the word in the list — but only where the dialog still held
it, which is what focus falling back to the body says. It says the same three things the card
did: the gloss, "No definition to hand for that one." where WordNet has none, and "Looking it
up…" while the table is still arriving (PLAY-11).

It is docked to the foot of the viewport rather than floated beside the word that opened it.
The grid is the top of the single column on a phone and the left column from 900px up, so the
bottom edge is the one place clear of it at every width: from 900px up the dialog goes to the
bottom right, over the list it was clicked in, and narrower than that it spans the page's own
16px gutters, capped at 420px and centred. A browser spec measures the dialog against every
square of the grid and fails if the two boxes meet. It rises 8px and fades in over 150ms,
which the global `prefers-reduced-motion` rule flattens along with everything else.

Three things put it away, and they are one dismissal: the × in its corner, Escape, and a
pointer anywhere outside the box. The board counts as outside, so a trace that starts on the
grid closes the dialog and still runs — no gesture is eaten.

**Escape had two jobs, and takes them in turn.** The document-level key handler in `useEntry`
clears whatever is half-typed, and it stays live while the dialog is open, because a dialog
that does not cover the board has no business stopping play. The dialog takes Escape in the
capture phase and stops it there, so `useEntry` never sees that keypress and every other key
reaches it as usual: with the dialog open Escape closes the dialog and leaves the typing
alone, and with it closed Escape clears the typing again. The help dialog answers the same
question the other way round — it is modal, and `entry.enabled` goes false while it is open —
which is right for a panel you read instead of playing under.

## Not built

There is no mobile keyboard input beyond tracing, which matches the original.
