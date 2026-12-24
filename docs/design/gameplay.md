# Game play and dynamics

What a player is asked to do, what the game does back, and the rules a grid is generated and
scored against. The machinery underneath is in [architecture.md](architecture.md); how any of it
looks and feels is in [interface.md](interface.md).

## Requirements

Only the requirements about play live here, numbered `PLAY-1` upwards — see
[DESIGN.md](../../DESIGN.md) for the other three tables and for how the numbering works.

| #       | Requirement                                                                                                                                                     |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PLAY-1  | British English throughout; American spellings are not words here                                                                                               |
| PLAY-2  | Generate puzzles at a range of difficulties                                                                                                                     |
| PLAY-3  | The game is a Squaredle-style **word hunt**, not a Wordle variant on a square grid — a correction to a first attempt that built the latter                      |
| PLAY-4  | Reveal a single unfound word, six letters or fewer, animated the way the original does it                                                                       |
| PLAY-5  | After a number of words are found, each tile shows how many words **start** there                                                                               |
| PLAY-6  | After a further number, each tile shows how many words it is **included in** — both as small numbers in the tiles                                               |
| PLAY-7  | At around two thirds found, the list shows what each remaining word begins with: one letter, two for longer words, and a couple at the end for really long ones |
| PLAY-8  | Letters fade out after they are used up — in no remaining unfound word                                                                                          |
| PLAY-9  | Easy is a 3×3 grid                                                                                                                                              |
| PLAY-10 | Bonus words are things outside an English dictionary — slang, proper nouns, American spellings — not dictionary words the generator chose to leave off the list |
| PLAY-11 | Clicking a word in the list brings up its definition                                                                                                            |
| PLAY-12 | Words nobody would call English — daks, daws, knar — must not be required                                                                                       |
| PLAY-13 | Fewer words on a board                                                                                                                                          |
| PLAY-14 | Hard and Expert boards hold longer words                                                                                                                        |
| PLAY-15 | A new grid starts clean: the clock back to zero, and nothing carried over from the grid before it                                                               |
| PLAY-16 | Two players race the same board live, each on their own device, the first to find a word taking it                                                              |
| PLAY-17 | Words score by length, and a word _Reveal a word_ hands over is worth nothing — but no word counts twice, whatever its length                                   |
| PLAY-18 | The start counts on the tiles sum to the number of words left to find, not more                                                                                 |
| PLAY-19 | A match can be paused: it hides the grid for both players, and only the player who paused it can start it again                                                 |
| PLAY-20 | Starting a match deals a new grid, hidden from both players until the second one joins, so neither gets a head start                                            |
| PLAY-21 | Words found after the list starts showing the openings are worth half, so waiting for the clues and then taking the long words cannot pay                       |
| PLAY-22 | A match counts itself in before the board appears, when it starts and when a pause lifts                                                                        |
| PLAY-23 | **Reveal a word** hands over one word a grid and no more                                                                                                        |
| PLAY-24 | Get rid of the hint: the tiers (PLAY-5–PLAY-7) and _Reveal a word_ (PLAY-4) are the whole of the help                                                           |
| PLAY-25 | Count and shade one way of making each word, so a word the grid spells twice leaves no letter lit that nothing on the list needs — any route still takes it     |
| PLAY-26 | Giving up in a match concedes it: play ends for both players and the win goes to the other one                                                                  |
| PLAY-27 | A finished game can be played again from the share menu: a fresh board at the same difficulty, and in a match the same two players on it                        |
| PLAY-28 | In a match, turning the board turns it for both players, so the two of them always see it the same way up                                                       |
| PLAY-29 | A match notifies a player who is on another tab when it starts and when a pause lifts                                                                           |
| PLAY-30 | A player who reloads or opens the link mid-match joins the count-in where it has got to, and skips it once it is over                                           |
| PLAY-31 | Opening the game a while after finishing a board deals a fresh one, rather than coming back to the board that was finished                                      |
| PLAY-32 | A rematch in a match is offered by one player and accepted by the other, and neither leaves the finished board until it is                                      |
| PLAY-33 | A player who is on another tab is notified when the other player offers a rematch                                                                               |
| PLAY-34 | A player who is on another tab is notified when a rematch starts, whichever of the two reaches it first                                                         |
| PLAY-35 | Contractions such as lemme and gonna are bonus words, never required                                                                                            |
| PLAY-36 | Every square on a new board holds a letter, with no more words to find than before                                                                              |

Requirements met along the way, not asked for explicitly, but needed to make those work:
bonus words (PLAY-1 makes a large dictionary available, and a word found outside it is not
punished), give up, a timer, saved progress, and a way to play a board code that arrives without
a working link (UX-2 cannot rely on the fragment surviving every context — see _Sharing and
persistence_ in [architecture.md](architecture.md)).

## The game

Letters join in any of the eight directions. A word is a path through touching squares that
never reuses a square, and must be four letters or longer. Words are entered by dragging
across the letters or by typing and pressing Enter; typing highlights the path as it goes,
so you can see whether it exists.

Words fall into three kinds:

- **listed words** — British, on the grid, and common enough to be worth asking for: SCOWL
  level 50 or below (PLAY-12). These are the slots, grouped by length;
- **bonus words** — what a British dictionary leaves out but a player may well spot: American
  spellings, names and places, slang, abbreviations (PLAY-10). Counted separately, never required;
- **too rare to list** — British words above level 50, the archaic and the specialist. On the
  grid, accepted when traced, and told so plainly — "a word, but too rare for this list" —
  but never asked for and never dressed up as a bonus.

Getting to three took two goes. The first version listed words up to a commonness level and
made everything rarer a bonus, so the bonus bucket was "words the generator decided not to ask
you for" — arbitrary from the player's side (PLAY-10). The second made every British word on the
grid a listed word, which fixed that but put `daws`, `knar` and `daks` on an Easy grid's list
(PLAY-12): 23% of a typical Easy list came from SCOWL's rarest band, and 11% of it had no
definition at all. The third kind is what lets both rules hold at once.

Every letter in a grid belongs to at least one listed word (see _Generation_ in
[architecture.md](architecture.md)), so the board holds no dead weight. As the list empties,
letters that no remaining word's counted route runs through fade out (PLAY-8, PLAY-25), and a
cleared grid has faded away entirely. A faded letter still works — a bonus word may want it.

## A new grid starts clean (PLAY-15)

_New game_ deals a grid with nothing of the last one on it: the clock back to zero, no _gave up_,
no finishing line, and none of the words you found on the board you have left.

**Picking a level was the one exception, and is not any more** (UX-18). It resumed the last
unfinished grid at that difficulty, on the reading that a difficulty is where you left off
rather than a request for something new. Difficulty and _New grid_ were two controls then; they
are one menu under the label _New game_ now, and a row in that menu cannot mean "deal me a
grid" three times over and "take me back to the board I abandoned" the fourth. Every level in
it deals a fresh grid. The board you walked away from is not lost with the exception: progress
is saved against that grid's own code, so a link to it, or the code typed into _How to play_,
opens it where you left it.

What this rules out is subtler than it sounds, and it was got wrong once: a grid can carry the
previous grid's progress in without anybody asking it to, and the clock is only the part of that
a player notices. _Sharing and persistence_ in [architecture.md](architecture.md) has what went
wrong and the shape that fixed it.

## Coming back to a finished board (PLAY-31)

Opening the game with no link comes back to the board you were last on. **A board finished more
than an hour ago is the exception**: it is put away, and a fresh grid at the same level is dealt
instead. Inside the hour a finished board comes back as it was, because a player who has just
cleared it is still looking at it — reading the list, looking a word up, sharing the score — and
taking it away would be the page throwing their result out. Past the hour they have come back
for another game, and what was reported was opening on last night's finished grid with _New
game_ as the only way off it.

The hour is a guess at the gap between those two rather than a measurement, and it is the one
figure in the rule (`FINISHED_FOR_MS` in `storage.ts`). An unfinished board comes back however
long it has sat: that is saved progress, and PLAY-15 says what happens to it. Nor is the finished
board lost: its link, or its code typed into _How to play_, opens it the way any saved grid is
opened. What is put away is only what a bare visit lands on. _Sharing and persistence_ in
[architecture.md](architecture.md) is how the game knows when a board ended.

## Difficulty (PLAY-2)

Difficulty is the shape of the board, how long the word it is built around is, and how many
words it holds.

|        | Grid | Anchor word   | Words to find |
| ------ | ---- | ------------- | ------------- |
| Easy   | 3×3  | 6–7 letters   | 8–16          |
| Medium | 4×4  | 8–10 letters  | 20–32         |
| Hard   | 5×5  | 10–12 letters | 32–50         |
| Expert | 6×6  | 12–14 letters | 50–80         |

No board is dealt outside its word-count band, so a difficulty means a predictable sitting
rather than a lucky dip.

Two levers, pulled together (PLAY-13, PLAY-14). **The choice of letters** sets the word count:
the generator changes them until the board spells a number inside the band, as _Generation_ in
[architecture.md](architecture.md) describes. **The anchor's length** then sets how
long the longest word is, because the grid is laid out around it — so a harder board is not
a bigger pile of four-letter words. Typical results: 13, 26, 42 and 67 words, with
longest words of 7, 9, 10 and 12 letters. The commonness level keeps that anchor familiar:
_unforgettable_ and _denominators_, not the twelve-letter words nobody knows.

**Boards used to have blanked-out squares, and PLAY-36 took them out.** Medium had 2, Hard 6 and
Expert 9, because a full board of random letters spells far too much: typically 61, 147 and 235
words. Blanks cut that sharply without shortening the longest word, but they read as something
missing. Dropping them and throwing away boards outside the band was not enough: 18 of 40 Hard
boards and 34 of 40 Expert ones never came out. Choosing the letters gets the same word counts from
a full board.

**A full board has limits on its letters**, because the easy way to spell few words is a dull
board, and the first version dealt some with eight of one letter. A letter appears at most 3 times
on Medium and 4 on Hard and Expert, unless the long word needs it more often; vowels are 28% to 45%
of the squares; and a board spells at most 8, 16 or 25 words too rare to list, so that a player is not
forever finding words that earn nothing.

**Codes from before then still deal the board they always did**, blanks and all. _Sharing and
persistence_ in [architecture.md](architecture.md) says how a code tells the two apart. Easy was
always full, so nothing about it changed.

## Dictionary (PLAY-1)

Generated from [SCOWL](http://wordlist.sourceforge.net/) into `src/data/words.ts` by
`scripts/build_wordlists.py`. 122,235 words, in the three kinds _The game_ describes — 60,768
on the list, 49,363 British but too rare to ask for, and 12,104 bonuses.

- **The list:** `english-words` and `british-words`, up to SCOWL level 50 (`LIST_CEILING`).
  Above that the dictionary is into the archaic and the specialist, which a grid accepts
  but never requires (PLAY-12). The words a grid is _built around_ stop earlier still, at level 35
  (`ANCHOR_CEILING`), and Easy at level 20, so the long word holding a board together is one
  anybody would know.
- **The bonuses (PLAY-10):** `american-words` and SCOWL's plain `variant_*` lists (American
  spellings), proper names, upper-case initialisms, abbreviations, `special-hacker` (slang),
  the `-ize` (`british_z`) spellings, and the `british_variant_*` alternates — each
  lower-cased, and dropped again if it turns out to be a British word after all. Names and
  initialisms stop at the middle SCOWL levels, where they are still recognisable.
- **The contractions (PLAY-35)** are bonuses too: `lemme`, `gimme`, `gonna`, `wanna`, `gotta`,
  `dunno`, `kinda`, `sorta` and `betcha`. SCOWL files them under its ordinary English words, so
  they were listed until `lemme` turned up as a word to find
  ([#163](https://github.com/tomwilkie/squiggle/issues/163)). `CONTRACTIONS` in `dictionary.ts`
  marks them, and they keep their place in `words.ts`. An anchor is picked by its place in that
  list, and over 300 boards a level, moving the nine words dealt a different board for about 90%
  of Medium, Hard and Expert codes. Marking them changes 2–5% of those, mostly the boards that
  listed one. A saved game that had found one keeps it as a bonus. Shortened words, such as
  `photo`, `phone` and `fridge`, stay on the list: they are everyday words in a British
  dictionary.
- SCOWL's size levels (10, 20, 35, 50, 70) double as a commonness ranking. In the first version
  the level decided whether a word counted at all; in this one it decides only which words a
  grid is built around.
- The dictionary answers two questions, and the difference matters: `isBritish` decides
  whether a word belongs on a list, `has` whether the game knows the word at all — which is
  what tells "not a word" from "a word, but not on this grid".

## Help that arrives on its own (PLAY-5–PLAY-8, PLAY-18, PLAY-25)

Three tiers open as the list empties, each tied to how much of it has been found:

| Found      | What appears                                                                          |
| ---------- | ------------------------------------------------------------------------------------- |
| a third    | each letter shows, top left, how many words **start** on it                           |
| a half     | each letter shows, bottom right, how many words **run through** it                    |
| two thirds | the list shows how every remaining word **opens**, and finds are worth half (PLAY-21) |

An opening is one letter up to five (`p••••`), two from six (`ra••••`), and from nine letters
a glimpse of the ending too (`pr•••••••on`). A line at the head of the word list names the
next tier and how many words away it is.

**Counts are about the words you have left**, so they fall as the grid clears. A grid spells
some of its words more than one way, and **both counts follow one of those ways** (PLAY-25):
the word's **counted route**, which is the route already kept in `paths` for tracing it out.
Start counts therefore add up to the words left to find (PLAY-18), run-through counts light a
letter for a word only where that one route crosses it, and the numbers, the fade and the
trace-out animation all mean the same way of making the word. The numbers are held in `data-`
attributes and drawn with `::before`/`::after`, so they stay out of the tiles' text content and
nothing downstream has to know about them.

**Counting every route read as a bigger board than there was.** Run-through counts used to
allow for each of a word's routes, on the reading that a letter is in use by a word if any
route of that word crosses it. That reading holds until the list is nearly empty, and then
turns on the player: the last word standing kept every square of every one of its routes lit,
and the extra squares read as another word to find, so the help pointed at words that were not
there. Start counts had been narrowed to one route each a round earlier, for the neighbouring
reason that a sum bigger than the words remaining reads as a hint and is not one; PLAY-25
brings the run-through counts, and with them the fade, in line with that.

**Tracing any route still takes the word.** The narrowing is about the counts and the fade,
not about what counts as a find: the model reads a submitted word by its letters and never
compares the squares traced against `paths`, and the flash lights the route the player drew.
A word found the way the board does not count is an ordinary find.

The fade (PLAY-8) is the same per-tile count asking a different question, and is not gated
behind a tier: the generator guarantees every letter starts out in at least one word, so the
board can only fade as the list empties.

## Definitions (PLAY-11)

Clicking a word you have found does two things: traces it on the board, as it always did, and
says what it means, in a dialog placed clear of the grid (UX-23).

The definitions ship with the game. An API would have been less work, but the page runs in
contexts that block outbound requests entirely, and a feature that only works on some
deployments is worse than none. So `scripts/build_definitions.py` maps every word the game
knows onto [WordNet](https://wordnet.princeton.edu/): as it stands, through WordNet's own
exception lists, by stripping a suffix, and by undoing British spelling, which WordNet does
not have (`colour` → `color`, `realised` → `realized`, `theatres` → `theaters`). The most
common sense wins, examples are dropped, and anything past 90 characters is cut at a word
boundary. That covers 97,925 of the 122,235 words; the rest say so plainly.

The glosses are stored once and referenced by id from lists running parallel to the word
lists, so the dozen words sharing a definition cost a few bytes each rather than a line
apiece. At about 3 MB it is more than twice the rest of the game, so it is loaded on the first
lookup rather than at startup — its own chunk in the normal build, deferred inside the
single-file one.

"The most common sense wins" was the rule from the start, but not what the script did. A WordNet
index line lists a lemma's synsets most common first, and the script took the last of them, so
`tree` was an English actor and `table` was food
([#144](https://github.com/tomwilkie/squiggle/issues/144)). Every word in the test fixtures had
one sense, so nothing pinned which one wins; one of them has two now. Taking the first changed
the definition of 38,130 words and left the coverage where it was.

Undoing British spelling can also reach the wrong word. The rule for `programme` and `kilogramme`
took any `-mme` down to `-m`, which made `lemme` a `lem`, the lunar module
([#163](https://github.com/tomwilkie/squiggle/issues/163)). It matches only `-gramme` now, and
`lemme` was the one word whose definition changed.

## Help you ask for

- **Reveal a word** (PLAY-4) — picks an unfound word of **six letters or fewer** and walks it
  across the board a letter at a time, tiles lighting in order while the readout spells it
  out. The long words are the puzzle, so they are never given away. A grid hands over one word
  and no more (PLAY-23): the reducer refuses a second ask, and the button disables itself and
  says why rather than stopping dead with the same tooltip it had when it worked. The cap is
  `canReveal` in the model, so the reducer, the button and the announcement read one rule
  rather than the view counting `given` for itself. It rides on `given`, which
  the snapshot already holds, so a reloaded grid comes back with its reveal spent. A revealed
  word counts towards the total but is drawn hollow in the list and reported separately at the
  end, so a cleared grid still says how it was cleared. Clicking any word in the list traces
  it the same way; any input cuts a trace short. In a match the cap is per player: `given` is
  local to the device that asked, and the relay carries claims rather than state, so a claim
  marked `given` counts as given only for the player who made it (PLAY-16) and spending your
  reveal leaves your opponent theirs. Scoring is untouched — a word handed over is worth
  nothing, capped or not (PLAY-17).
- **Give up** — ends the grid and lists everything, each word clickable to see where it hid.

**There was a Hint button, and it has been taken out (PLAY-24).** It put one more letter of the
word you were closest to on the list, one press at a time. It went because it was a second route to
what the tiers already do: the openings (PLAY-7) write leading letters onto the same slots on a
schedule, the list showed whichever of the two had given more away, and so a press amounted to
bringing that tier forward for one word. Paying for it cost a scoring rule of its own — a halving
that stacked with the openings' halving to a quarter — and a paragraph on the help screen to
explain the stack. What is left is the tiers, which arrive unasked, and _Reveal a word_, which
hands over a whole word and says so.

## Two players, one board (PLAY-16, PLAY-17)

Two people, two devices, one board. Half of that is already free: a grid code is difficulty
plus seed, generation is deterministic, and a test asserts the same seed rebuilds the same
grid — so both machines build the identical grid, word list and paths out of twelve
characters, with nothing crossing the wire (see _Sharing and persistence_ in
[architecture.md](architecture.md)). What has to be shared is only who has found what.

### Scoring (PLAY-17)

Length is the whole point — the house rule this was built for was "longest word wins"
— so the curve is superlinear, each extra letter worth more than the one before it:

| Letters | 4   | 5   | 6   | 7   | 8   | 9   | 10  | 11  | 12  | 13  |
| ------- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Points  | 1   | 2   | 4   | 7   | 11  | 16  | 22  | 29  | 37  | 46  |

Each step up adds one more than the step before did, which makes a nine-letter word worth
eight four-letter ones without being worth the whole board. Two other curves were on the
table: `(n−3)²` (1, 4, 9, 16, 25, 36) let a single long word decide the evening, and a flat
`n−3` (1, 2, 3, 4, 5, 6) turned the game into a hunt for quantity, which is the opposite of
the rule being encoded.

Points are the currency, so **help costs**. A word found after the list has started showing how
each remaining word opens (PLAY-7) is worth half (PLAY-21). A word handed over by _Reveal a word_ is
worth nothing at all, though it still clears its slot and still counts towards the grid. The
halving rounds up rather than down, which keeps help a penalty rather than a forfeit, and the
side effect is that a four-letter word is too cheap to halve and comes out unscathed.

A find used to be halved a second time for a hint spent on it, and the two stacked to a quarter.
Hints are gone (PLAY-24), so nothing on this side stamps a find that way any more. The stamp stays
in the protocol and `findValue` still halves for it, because a claim sent by a build that still
had hints would otherwise fail the guard in `wire.ts`, and a match in flight across a deploy
would drop the other player's finds on the floor.

**The automatic opening used not to count as help, and now it does (PLAY-21).** The first cut of the
scoring reasoned that the tier arrives on its own and is the same for everybody, so it taints
nobody's word and only pressing Hint does. What that missed is that a player can wait for it: sit on
the board while the other one empties two thirds of the list, read the openings off the long words,
and take them at full price. The curve makes that worth doing — the long words are where the points
are — so a match could be settled by whoever hung back rather than whoever found more. Halving what
comes after the tier leaves the help exactly where it was and takes the profit out of waiting for
it.

**Only finds made after the tier opens are halved.** A word already in keeps what it was worth,
because a score that dropped while a player carried on playing would punish them for carrying
on. This is why each find is stamped as it lands with what the list was showing at the time,
rather than the scorer working it out at the end: by the time a grid is scored the openings are
showing for every word, and there is nothing left to read the answer off.

Bonus words sit outside all of this and score a flat 2 apiece: worth finding, never worth
rivalling the list, because they are off the dictionary by definition (PLAY-10).

**There was a crown, and it has been taken out again.** The first cut of the scoring
carried the house rule twice over: the length curve, _and_ a bonus that scored the longest
word found cold a second time. Playing a match with it made the reason it had to go plain —
an eight-letter word took a score from 36 to 47, so the scoreboard stopped reading as a
count of what each player had found and the second helping needed a line of copy on the
screen to explain itself. The curve already says what the crown was there to say: a nine is
worth eight fours, which is the house rule in the only place it needs to live. So a find is
worth what it is worth, once, and the arithmetic is something a player can do in their head
from the word list alone.

The model already held most of what the scorer needs. `given` (revealed) has been tracked
separately from `found` since long before there was a score, so `scoreGame` is a pure function of
an existing `GameState`. The openings asked for one thing more — `opened`, the words found after
that tier came out — because it is the only part of what a find was worth that a finished grid
cannot be asked for. It is saved with the rest of the
grid, so a resumed game scores what it scored before; a grid saved before finds were stamped
has none, and scores its old finds in full rather than docking them for a tier they may have
been found under.

### The match (PLAY-16)

The decisions in this section were recorded before any of it existed, because they cost more to
re-derive than to write down. All of it is built to them.

- **The first to find a word takes it**, and the other player sees the word itself, not only
  a closed slot. Those two go together: after a word is gone from the list, seeing _which_ word
  it was is information you need to stop hunting it, not a spoiler. The pairing would
  not hold if both players scored a contested word.
- **A round runs until the board is cleared**, which gives the game two halves. The scramble
  for the obvious words is competitive; what is left afterwards is the hard remainder with all
  the cheap words stripped out, which is effectively co-operative. The cost, accepted: a big
  early lead settles the result while there is still board to clear.
- **The help tiers count both players.** PLAY-5–PLAY-7 fire at a third, a half and two thirds
  _found_, and the tile counts are already about the words that are left — on a shared board
  "left" is the union, so the existing selectors are right as they stand. One consequence: a word
  either player finds unlocks a tier for both.
- **`found` becomes the union, with an `owners` map beside it.** This is the choice that keeps
  the blast radius small. Every existing selector — `tileInfo`, `slotGroups`, `help`, the
  PLAY-8 fade, the tier thresholds — asks "what is left on this board", which is a union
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
  the other player got there first. On a home connection that costs perhaps 20–40 ms per
  submission, which nobody can feel; taking a word back off the screen after it has landed is
  the thing that would be felt.
- **A match deals its own grid, and hides it until both players are there (PLAY-20).** Added after
  the fact, and the reason is the one thing the first cut got wrong: starting a match kept the
  board already on screen, which the player who started it may have been staring at for ten
  minutes, and then let them carry on staring at it while the invite was in the post. Both
  halves of that are a head start. So _Start a match_ mints a fresh grid down the same
  path the _New game_ menu takes, hangs the room on that, and shows the waiting screen
  instead of the board until the room has two players.
- **A match is the one mode that needs a network.** "No network at runtime" cannot hold for a
  mode whose entire point is two devices agreeing, so the game on your own still opens from disk
  and plays through with no network, and a match is the exception. ARCH-1 says so in its own
  row — see _Requirements_ in [architecture.md](architecture.md) — rather than being contradicted
  from here.

### Pausing (PLAY-19)

Somebody has to answer the door. **Pause** is in the actions under the board in a match and
nowhere else — on your own there is nobody to hide the board from, and the clock is yours to
lose.

**Hiding is real, not a curtain.** The board and the word list are not rendered while a pause
is on: `App` puts a panel where the `Board` was, so there are no letters in the page for the
player who paused to read out of devtools while the other one is away from the screen. That is
the whole point of the feature — a pause that only dimmed the grid would be a way to buy
reading time, which is the opposite of what was asked for. The word list goes too, because its
slots carry lengths and opening letters and would otherwise be a free minute's planning.

**An abandoned pause lapses after two minutes.** Somebody has to be able to get the board back
if the player who paused never comes back, or a match is held hostage for ever. The rule is
purely the length of the pause: after `PAUSE_GRACE_MS` either player may lift it, the relay
enforces it, and every `Pause` on the wire carries the grace so both screens light the Resume
button at the same moment. The alternative considered and rejected was "after the pauser's
socket has been gone a while", which is truer to the case being guarded against but which the
_other_ client cannot predict — it does not know who is connected, so its button would have to
be a guess the relay refused, and a button that silently does nothing is worse than a rule that
is occasionally impatient. Two minutes is long enough for a door and short enough that nobody
sits waiting on a player who has gone.

The relay is what enforces all of that rather than either screen, and what travels between
them is a duration rather than a time — see _The match relay_ in
[architecture.md](architecture.md).

Lifting a pause does not hand the board straight back: it counts both screens in first (PLAY-22),
because the player who has been away from theirs needs the same five seconds as the one who
has not.

### The wait for the other player (PLAY-20)

Starting a match deals a new grid and keeps it out of sight until there are two of you. The
grid that is dealt, what is drawn while the wait lasts, and the clock that is not yet running
are all one rule: nobody sees the letters before both players can.

**The hiding is real, and it is worth being plain about what it is not.** While a match is
waiting the board, the readout, the actions and the word list are not rendered at all: there
are no letters in the DOM to read out of devtools, no tiles to trace, and `useEntry` is
disabled so typing reaches nothing. What it cannot do is keep the puzzle secret from a
determined player at their own screen — the grid code is in their address bar, generation is
deterministic, and the game's own generator is in the bundle they have already downloaded. So
this stops a head start, not cheating: somebody who opens a console and rebuilds the puzzle
could always have done that, in a match or out of one, and no client-side answer exists while
both machines build the board from twelve characters. Hiding it server-side would mean the
relay knowing the words, which is the one thing the whole design is arranged not to do.

What the waiting player sees instead is in _The waiting screen_ in
[interface.md](interface.md); how the board is kept out of the page, and the clock held with
it, is in _The match relay_ in [architecture.md](architecture.md).

When the second player does arrive, the board still does not come up at once: it comes up
behind a count of five (PLAY-22), which is the section that follows.

### Counting a match in (PLAY-22)

A match starts on a beat rather than on a page load. The moment the second player joins, and
the moment a pause lifts, both screens count five seconds down and the board appears at zero —
long enough to put the phone down, pick the board up and look at it, which is what a race
between two people needs and what neither the wait nor the pause can give on its own.

**A match, and nothing else.** A solo grid opens on the board as it always did: there is nobody
to be fair to, and a gate on every _New grid_ would be in the way of the one thing that button
is for. So the countdown is armed where a match's clock is started — when the room fills, and
when the relay says the pause is over — and a grid outside a match is never handed one.

**Each screen runs its own count, and the relay dates it (PLAY-30).** Each screen counts on its
own clock from the moment it hears the news, so two screens can start and finish a network round
trip apart — one player sees the board perhaps 40 ms before the other. On the evidence of what a
round trip measures on a home connection, a countdown neither player can act on for five seconds
is not where those milliseconds matter. What crosses the wire is only what a screen that was not
there needs in order to join in: the relay's `welcome` says how long ago the room filled, how long
ago the latest pause lifted, and how much play had been banked by then, so a player who reloads
or opens the link again counts in from wherever the count has got to — or, once it is over, goes
straight to the board.

**This was local and deliberately not relayed, and that was reversed.** The count first shipped
with nothing about it crossing the wire, on the grounds that a countdown was a screen's own
business and the protocol should stay a log of finds and pauses rather than a clock
synchroniser. What that cost turned out to be the rejoin, not the milliseconds: every reload, and
every revisit of the link, put the player behind a fresh count of five while the other player was
already playing (issue #98). The record called that the right way round, as the price of stopping
a reload from skipping the count. But the count exists so that neither player sees the board
before the other, and a fresh one on a rejoin does not serve that — it only holds back the player
who has come back. So the relay dates the count, and in durations, the way a `Pause` carries
`forMs`: each screen counts back from its own clock, and the two players' clocks still never have
to agree. It is still not a clock synchroniser. It says when the latest count began, and each
screen runs that count itself — see _The count, and how it travels_ in
[architecture.md](architecture.md).

**The board is not there to read, and neither is the word list.** This is the rule PLAY-19 and
PLAY-20 are both built on, and the countdown is held to it: the `Countdown` panel is rendered
_instead of_ the board, so there are no letters in the page to read out of devtools, and the word
list goes with it because its slots carry lengths and opening letters — five seconds of free
planning is exactly the head start the count exists to deny. Typing reaches nothing either:
`useEntry` is disabled for the duration, the way it is while a match waits.

**The five seconds are nobody's.** The clock does not run through them. `countdownUntil` is a
moment in the game state, and it is where the clock starts: on a match opening the clock is
started at the end of the count rather than at the beginning, and on a resume the reading is
held where the pause froze it until the count runs out. A player who loses five seconds to a
countdown they could not play in would rightly call that a bug.

The edge cases and what each does:

- **A reload mid-count** joins the count where it has got to, and a reload after it lands on the
  board (PLAY-30). A grid built inside a match still arrives with its clock stopped and the same
  path starts it, but from the moment the relay dates rather than the moment the page loaded. So
  a reload shows the board when the other player's screen does: never sooner, which is what
  stops it being a way round the count, and no longer five seconds later. The clock comes back
  as the match's rather than this device's — the play the relay banked, plus the time since the
  count ran out — so a reload cannot move it either way, and the seconds a player was away are
  on it as they would have been had they stayed.
- **Opening the link again**, on another device or in a browser that kept nothing, is the same
  case as a reload and goes the same way: the relay's dates are all it needs.
- **A pause pressed during a count** cancels it; the resume starts a new one. The pause panel is
  what is on the screen in the meantime, so a player is never looking at two of these at once.
- **The other player dropping** changes nothing: the room keeps their seat, so the count runs
  out and the board arrives, the way it does for a player whose opponent has stepped away.
- **A grid that ends mid-count** — the other player clearing the last word on a resume — has
  nothing left to count for, so the count stops and the endcard is what appears.

What it looks like, and the timing of the beat, are in _Counting a match in_ in
[interface.md](interface.md).

### Giving up in a match (PLAY-26)

**Give up** stands in the actions in a match as it does on your own, and in a match it
concedes: play ends for both players and the match goes to the other one, whatever the scores
stood at. A player who had found more words and gives up has still lost it.

Giving up was purely local until this, which was a bug rather than a rule. The board of
whoever pressed it ended and revealed the list, and the other player was told nothing — so
they carried on hunting a board their opponent had abandoned and had already read the answers
off. Three other answers were on the table, and each was turned down:

- **End the match where it stood**, scored on what each of them had taken. It makes giving up
  a way to bank a lead: press it while ahead and the hard remainder, which is the half of a
  round either of you might still have cleared, never gets played.
- **Drop out** — your board ends, theirs carries on, and they are told. That leaves a race
  against nobody: the board is effectively co-operative by then (see _The match_), so what the
  other player is handed is a solo grid they did not ask for.
- **Not offered at all** while a match is live. Somebody has to be able to stop, and a match
  with no way out of it is a match you leave by closing the tab.

A concession needs no arithmetic and no second thought about what the rest of the board was
worth, which is what recommends it over the other three.

**Both boards end, and both lists open.** The conceding player's board ends the way a grid
given up on your own ends: the clock stops, and every word they did not find is in the list to
click for its definition and its place on the grid. The other player's board ends the same way
rather than merely stopping, because the match is over — there is nothing left to hunt, and the
words are what either of them wants at that point. What tells the two screens apart is the
verdict: theirs reads **You win**, with _They gave up_ under it (see _Who won_ in
[interface.md](interface.md)).

**The button says what it costs, and asks twice.** On your own, **Give up** ends a grid and
nothing else, so one press takes it. In a match the first press arms it and the label becomes
**Concede the match?**; the second press concedes. Conceding by mis-tapping a button is the
thing worth guarding against here. An armed button never outlives the moment it was pressed
in: a pause and a count take the actions off the screen with the board, and a board that has
ended disarms it, since there is no match left to give away.

**A match that has ended stays ended.** A player who reloads, or whose phone locked before
they heard, comes back to a conceded match rather than to a live one, the same way they come
back paused (PLAY-19): the relay holds the concession and hands it to whoever joins. How it
travels between the two of them is _The concession, and how it travels_ in
[architecture.md](architecture.md).

**The winner banner used to decline a give-up, and now it does not** (UX-22). A banner was for a
cleared board only, on the reading that a give-up declared no standing: it stopped one board,
sent nothing over the relay, and left the other player playing. That was a holding position
pending this decision rather than a rule of its own, and the decision goes the other way — a
conceded match has a winner, so it gets the banner every other finished match gets.

### A rematch (PLAY-27)

**A rematch is the same game again: the same difficulty, a new board.** The level is kept
because what a player wants after a board is another of the same rather than a different
sitting, and the seed is fresh because the board just finished is finished with. Nothing else
travels: the clock, the score and the words found belong to the grid they were found on, and a
rematch starts as clean as any new grid does (PLAY-15).

**In a match it is the same two players as well**, and that is the part that takes work. The
room rides on the fragment beside the grid code, so keeping the room is what keeps the other
player — but the relay keys a room by both halves, so a new board is a new room on the relay and
the other player's screen would never hear of it. What crosses instead is the code of the board
to move to, over the room they are already in: one screen offers it, the relay settles it, and
both screens move themselves. Neither player sends a link. _The rematch, and how it travels_ in [architecture.md](architecture.md) is how.

**One player offers and the other accepts (PLAY-32).** Until then both stay on the finished board:
the player who asked is told they are waiting, and the other is asked. A rematch is offered once the
board is finished — cleared, given up on, or conceded to you by the other player (PLAY-26) — and
the relay has no way to check that, because it knows no words. It does not need to: a match ends
for both players at once whichever way it ends, so by the time either of them can press
**Rematch** neither of them is playing. Both of them asking at once is agreement, and nobody
accepts their own offer.

**One press used to move both screens, and that was wrong.** The reasoning was that a finished board
taken away costs its player nothing. What it cost was the next one: a player who had looked away
from a finished match missed the new board arriving and the count before it, and came back to a
race already being run.

**An offer has no decline and does not expire.** A player who does not want another ignores it or
leaves, and the one waiting can leave too, by any of the ways off a finished board. The offer waits
in the room, so a player who reloads or whose phone locked comes back to the question. Accepting
one whose maker has since gone lands on the waiting screen (PLAY-20), with the invite to send them.

**The new board arrives the way any match board does**: hidden until both players are on it,
and then counting five seconds down (PLAY-20, PLAY-22). A rematch costs a beat for that, which is
the fairness both of those rules exist for — one player pressed a button a moment ago, and the
other may have been waiting some time for them to.

**On your own there is nobody to agree with and no room to keep**, so a rematch is the fresh grid
at the level being played that _New game_ already deals, down that same path. There is one way of
dealing a grid, with a second door to it at the moment a board is finished; where that door is,
and why it is in the share menu rather than beside the levels, is _Playing it again_ in
[interface.md](interface.md) (UX-24).

### Turning the board in a match (PLAY-28)

**In a match the board is one board, and either player turns it for both.** A press of ↻, a
shift-click or either key turns the grid on both screens, and the other player watches it go round
the way the presser does. On your own nothing changes: the turn is yours alone, as it always was
(UX-3).

**It used to be each screen's own, and that was wrong for the way a match is played.** Two people
racing one board are usually in one room, and the talk across it is about the board — "there is a
long one down the left", "it is the word by the Q". With each screen turned its own way, the left
on one phone was the bottom on the other, and a turn made to read a word across broke every
pointer either player could give. So the orientation became part of the match, like the pause
(PLAY-19): one state for the room, and both screens show it.

**Both players may turn it, and every press counts.** A turn is a quarter turn from wherever the
board stands, and the relay applies the presses in the order they reach it, so two presses inside
a round trip — one from each player, or a quick double tap from one — come to a half turn, as they
would on one screen. Only one player being allowed to turn it was considered and turned down: it
would take away the one control a stuck player has, and a board that turns under you is the price
of sharing it, not a new one — it is the same board the other player is already looking at.

**No turn is taken while the board is hidden.** While the match waits for its second player,
counts itself in, or is paused, there is no board on either screen and nothing to press (PLAY-19,
PLAY-20, PLAY-22). The relay refuses a turn sent into a pause all the same, for the reason it
refuses a claim: the player away from their screen would come back to a board that had moved.

**A finished board still turns for both.** After a clear or a concession (PLAY-26) both players are
looking at the same finished grid and clicking words on the list to see where they were, which is
when pointing at the board matters most, so the turn stays shared until a rematch deals the next
board, which starts upright.

**A player who drops comes back to the board the right way up.** The room holds the orientation
the way it holds the pause and the concession, so a reload or a locked phone lands on the board
the other player is looking at. How it travels is _The turn, and how it travels_ in
[architecture.md](architecture.md).

### Telling a player the match is on (PLAY-29)

**The two moments a match counts itself in are the two it tells you about.** A player who starts
a match and goes to another tab while the invite is in the post, or who is paused on and goes to
read something while the other player answers the door, cannot see the countdown (PLAY-22) that
says the board is coming. So when the second player arrives, and when a pause lifts, the game
raises a system notification — the browser's `Notification` — and clicking it brings the game's
window forward in time for the count. Apart from a rematch offer (below), nothing else raises one: not a word taken, not
a pause starting, not a concession. Those either need no answer or are there to read whenever you
come back.

**A page you are looking at is not notified.** The countdown is already telling you, and a
notification on top of it is noise. So a notice goes only to a page whose `visibilityState` is
`hidden` at the moment the news arrives. Which moments count is `matchNotice` in
`src/model/notice.ts`, decided from two readings of the match and unit tested, and a few of its
answers are worth naming:

- **A room that is full when the screen first hears of it is not an arrival.** A reload into a
  match in progress finds the other player there already; nobody was waiting, so nobody is told.
- **A rematch starting is told whichever player reaches it first (PLAY-34).** It used to be read as
  the case above, so a player who had offered one and gone to another tab heard of it only if they
  happened to reach the new room before the player who accepted. They were waiting, so the screen
  remembers that a rematch was agreed until it hears from the new room, and says so once.
- **A room that fills straight into a pause waits for the resume.** There is no count to come
  back for while the pause panel is up, so the start goes unannounced and the resume is announced
  instead.
- **Reconnecting mid-pause to a pause that is still on** changes nothing, so it announces nothing.

**A rematch offer is the third (PLAY-33).** Nothing is counting down, but the other player is waiting
on an answer, and a finished match is when a player is likeliest to have gone to another tab. Only the
player being asked is told, once an offer; one that was already standing when the page loaded is on the
page and is not announced.

**Permission is asked for once, inside a gesture, and only in a match.** A prompt on page load is
the pattern browsers penalise and players dismiss, and on your own there is nothing to be told
about. The player who starts a match is asked by the **Start a match** press itself, because the
wait that press begins is when they are likeliest to wander off. The player who joins from a link
has made no gesture by arriving, so they are asked at the first key or tap on the page while the
match is on. That can land on the first trace of the race, which is the cost of asking inside a
gesture at all, and it comes at most once a page.

**Nothing complains when it cannot notify.** Where the API is missing, where the player said no,
or where the browser grants permission and then refuses to raise one — Chrome on Android shows
notifications only from a service worker, and this game has none — the match plays exactly
as it did before. A notification is a courtesy on top of the countdown, not a replacement for it.

## Not built

No daily puzzle, no accounts or leaderboards. The live two-player match (PLAY-16) is built — relay,
rules and screen — and recorded under _Two players, one board_, along with the scoring (PLAY-17) it
shares with a solo game. What is not built around it: no lobby beyond a room code on the end of the
link and the waiting screen it opens on (PLAY-20), no names (the tiles under the bar say _You_ and
_Them_), no more than two players, and no spectating. **There is a rematch now** (PLAY-27),
recorded under _A rematch_; this section said there was none, and that is the reversal.

The help tiers are not adjustable; the word list is fixed at build time. And there is no
longest-word bonus any more: one was built and then taken out again, for the reasons under
_Scoring_.

**There is no hint any more either** (PLAY-24). A per-letter hint was one of the things met along
the way rather than asked for, so it has no row of its own to retire; _Help you ask for_ says why it
went. PLAY-17 used to ask that a hint halve a word as well as a reveal voiding one; that half went
with the hint, and the row was rewritten to the rule that holds (see _Requirements_ in
[DESIGN.md](../../DESIGN.md)). _Scoring_ keeps the account of what the hint cost while it was there.
