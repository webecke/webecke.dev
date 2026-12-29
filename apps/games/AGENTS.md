# Games (games.webecke.dev)

Instructions for coding agents working on this app. Claude Code reads them through
`CLAUDE.md`. The repo-wide rules in [/AGENTS.md](../../AGENTS.md) apply too; this file
covers what you need day to day.

This app runs at `https://games.webecke.dev`, behind the webecke.dev gate: little games
for phones, with no ads. It's public (`"access": "public"` in `app.json`): anyone can
play without signing in. People who are signed in see their picture and Sign out in the
header, and everyone else a Sign in button (the SDK's `login()`, which comes back to the same
page); the app never builds a login.

The games come in seven **game types** (`shared/games.ts`), by whether you think or react,
alone or together: **puzzle** (Waddles, Birdle, Maki Loop, Rounds, Spellweave, Gem Nook, Wordwood, Sudoku), **arcade** (Dungeon Dash, Parry,
Spell Slinger, Tiles, Pulse, Star Slice, Beacon, Gatecrash, Night Shift, Puppy Patch, Turkey Trot, Conductor), **turn based** (Tack, and the table games below: Chess,
Rune Duel, Orbit Artillery, Tidepool, Skyfleet, Heist Night, Four Crowns, Mahjong, Connect 4, Filler, Dots and Boxes and Pen Pals, Emberwild, Chalice and Gambit Grove), **brawl**
(Goat Sumo, Goat Royale, Rang Riot, Bannerfall, Sol & Nox), **party** (Mafia, Undertow, Tuned In, Con Artists, Webecke Quest), **talk** (36 Questions, 20 Questions) and
**scores**, shown as Score tracker (Skull King: score trackers for games played with real cards).

**The front page** (`src/Hub.tsx`) is, from the top: the join box, **Back to your party** under it
(only if this phone sat in a party room in the last hour and the room is still going:
`src/party/back.ts`), and a small **Start a party** link (Webecke Party, below), **Your games** (your
online games with other people, your move first), **Favorites** (just the icons, scrolling
sideways), **Today** (the daily puzzles in one row, scrolling sideways: the ones you still
have to do first, then the ones you've done, each with your favorites first, then in the app's order), **Popular games** (the 5 most played this week,
the first one twice as wide) and **All games** (a search box, the Who's playing? filter, then
a section for each type, each with its Lucide icon in `TYPE_ICONS`). Nothing on it names a
game: it all comes from the games' own lists. A new game shows up by itself, with its
`hook` (a few words for its tile) and, for a daily puzzle, `daily` in `src/games/index.ts`.
Every game has a **favorite star**: on its tiles, and in the header on its own pages
(`src/components/FavoriteStar.tsx`; gold with a white outline when starred). On a phone,
Sign out leaves the header on a game's pages to make room for it (it's on the front page),
and Sign in is only its icon there.
Favorites are an account save (`favorites`, `shared/favorites.ts`): each game keeps whether
it's starred and when that changed, and when two phones disagree, the newer change wins
for that game.

**Your games** comes from **seats** (`shared/seats.ts`, `worker/seats.ts`): every online
game where people take turns writes, each time it saves, who's in it and whose move it is
(`seatStatements`, in the same batch as its own rows; a write lands only if it's newer).
The shared table does it for every table game, and Tack and Pen Pals for their own. A new game that does
the same adds its link to `SEAT_PATHS` and calls `seatStatements`; `tests/seats.test.ts`
checks every game listed there writes them. `GET /api/seats` gives your open games from
the last 30 days, ids only; the page looks names up with `usePeople()`.

**Turn notifications** (`worker/turns.ts`; `"notify": true` in `app.json`) go to the same
games: when a seat gets the move, "Ann played, it's your turn in Chess" ("It's your turn
in Chess" when a game starts or its clock moved it on), when a game ends, who won ("You
won Chess", "Ann won Chess", "Chess ended in a draw"), and playing again: "Ann wants
another game of Chess" to everyone who hasn't asked yet (a table's another game, Tack's
rematch), then "Ben said yes to another game of Chess" when the last one does and it
starts (with ": your turn" for whoever moves first). The words are the same for every game,
and each game's name for them is in `SEAT_NAMES` (`shared/seats.ts`; a test checks it
matches `src/games/index.ts`). Only people who turned them on get them, never someone who
has that game open, never computer players. A tap opens the game (`seatPath`), and each
game's notifications share a tag, so a newer one replaces the last. When a seat hears about
its turn is each game's: a table game's rules may set `notifyTurn` (Mahjong tells you only
about your own turn to draw, not claims or the next hand); left out, every time. The table's
host (`notices` in its `VenueRules`) and Tack's host work them out after a change is saved,
and `sendTurnNotices` sends them and never throws. The switch, "Tell me when it's my turn"
(`src/components/TurnPings.tsx`, the SDK's `usePush()`), is a table's lobby and Tack's
waiting screen; on the front page it's a bell (`TurnBell`) on Your games' title line. They're on by default as far as browsers allow (no site can
turn them on by itself): the first tap on this phone that opens, joins or starts a game
with other people, or moves in one, asks (`useAskForTurns`), once; after that it's the switch. A new
turn-based game gets them by building its seats the same way.

**Starting a turn-based game** is the same few steps in Tack and every table game, each its
own address so Back works: who you're playing (the computer, friends on this phone, or
someone online), then that way's own step. The step frame, the big choice tiles and the
three ways are `src/components/Setup.tsx`; a table game's steps are `src/table/setup.tsx`
and Tack's (which ask classic or ultimate first) `src/games/tack/NewGame.tsx`.

**Playing someone you know** (`worker/invite.ts`, `src/components/PlayWith.tsx`): on the
online step, the last 6 people you played with in any turn-based game are there to tap
(`GET /api/seats/people`, from `seats`; the page looks up their names), or search for
people by name (the
SDK's `usePeopleSearch()`, which finds people in your groups), pick them, and the game
starts at once: the people picked sit first and the first of them moves first (a table
game whose settings say who goes first sets that in `inviteFirst`, as Chess gives them
white; in Tack they're X). It shows in their Your games, and they get "Ann started a game
of Chess with you: your turn". Only a browser can look people up, so the page sends each
person's account id, first name and goat; the Worker takes the id as it is (that's what
decides who plays), checks the goat is one of Account's, and a person's own name and goat
replace the invite's when they open the game (`refreshSeat`). An invited game skips the
lobby, so a table game's settings are on the online step too: a Settings line that says
what they are (`brief`) and opens. They go with the invite as `options`, checked by the
game's `parseOptions`. The clock starts with the game, even if nobody invited has opened it,
and the page says so when one is picked (Chess's waits for the first move: `clockWaits`). **Popular games**
is `GET /api/plays/popular` (`worker/plays.ts`): from the play counts, the games the most
people played in the last 7 days, as ids only, filled up to 5 in the app's order.

Every game's card says how many can play (from 1 when one person can
play the computer) and, with a robot, whether computer players can join a real game, not just
practice (`players` in `src/games/index.ts`). Each game has its own API at `/api/<id>/`, and what games have in
common is shared: the arcade games (all but Pulse, Star Slice and Beacon) share one handler and table, the real-time games
(the arcade games, Spellweave, Goat Sumo, and a Goat Royale brawl or Rang Riot match here) share full screen play
(`src/components/PlayFrame.tsx`), and every game with
leaderboards uses the same board code (`shared/boards.ts`, `worker/boards.ts`,
`src/components/Leaderboard.tsx`).

**A round ends the same way in every game with a leaderboard.** A drawer opens (the
shared `Dialog`: a sheet from the bottom on a phone, a card on a laptop) with how the
round went, then the board it counts on: its top 3, you below a dashed line if you're
further down, and **See all** beside the board's title for the whole board
(`DrawerLeaderboard` in `src/components/Leaderboard.tsx`, with the game's list `dense`
and `limit={DRAWER_TOP}`), then the game's buttons, the main one focused for Enter. **Look
at it** closes it and leaves the round on screen. Signed out, it asks to sign in instead.
Where it is now:

- Maki Loop, a level or the rush cleared: that round's times.
- Waddles, "You did it!": that level's or day's leader bird, on the tries and runs picked
  on the leader bird page, under where this solve landed.
- The arcade games (Dungeon Dash, Parry, Spell Slinger, Tiles, Buzzy Bee, Turkey Trot, Conductor), "Run over"
  (`RunOver` in `src/games/arcade/Arcade.tsx`): the score and the all-time board.
- Star Slice, a level done: levels finished.
- Wordwood, a level or today's search done: that round's times, under where this finish landed.
- Sudoku, a level or today's puzzle solved: that round's times, under where this solve landed.

A round that's lost (a Maki jam, Waddles out of lives, Star Slice out of hearts) doesn't
move you on a board, so it doesn't show one. Birdle has no drawer: a finished daily word
already shows the day's leader bird on its page. A new game with a leaderboard does the same.

**Leaderboard or leader bird.** Only bird games call theirs **leader birds** (on the page
and in their `/leaderbird` addresses): Waddles (penguins) and Birdle. Every other game says
**leaderboard**, at `/<game>/leaderboard`; the shared parts say leaderboard unless a game
passes its own words. The arcade games' and Star Slice's were `/<game>/leaderbird` at first,
and those links forward (`src/App.tsx`). A new game's is a leaderboard unless it's about
birds.

**One join code means one game, across the whole site.** Tables, Webecke Party rooms
(where every other online game plays) and rooms for watching a Skull King score draw from the same codes, and a new one is never a
code either is using (`worker/venue/codes.ts` looks in every list). A code is **6 letters**
with no vowels (`shared/venue.ts`); games opened before codes grew keep their 4-letter
codes, and those still work everywhere (`isCode` takes both). Every game tells people to
join at the front page (`location.host`, games.webecke.dev), not its own address. So any
join box takes any code: the front page's (the gold "Join the party" bar with Sherryl
celebrating, whose **Enter code** button opens the code box in a dialog; on a phone the
dialog drops from the top, since the keyboard covers the shared bottom sheet) and each game's ask
`/api/codes/<CODE>` which game has it, say "Chess. Taking you there…", and go to
`/<game>/<CODE>` (`src/components/CodeJoin.tsx`). A code for one game typed into another
game's box lands in the right game. On the server it's the same: one Durable Object class,
`GameVenue`, one object per code, holding whichever game opened it (a **venue**; see
`worker/venue/`).

The first game is **Waddles**, a logic puzzle: put one penguin in every row, column and
color of ice (a **floe**), with no two penguins touching. It was called Floes at first;
see "The old name" below. Boards come from a seed (`level:12`,
`daily:2026-12-13`), so everyone gets the same board for a level or a day, and each
has exactly one answer.

**Levels** (`src/games/waddle/levels.ts`) grow from 5×5 to 8×8 by level 36. From level 50
(`MIXED_FROM`) sizes mix: ordinary levels are dealt 8×8, 9×9 and 10×10 in shuffled runs of
three, and every fifth level (50, 55, 60…) is **hard**, dealt 9×9, 10×10 and 11×11 the same
way, with "Hard" by its title. Every board from 50 is graded (`shared/waddle-grade.ts`, after
Michael Spiegel's "Queens Without Backtracking"): the tiers a person would use, in order
(basics, shapes, counting, what-if), and a board the tiers can't finish needs guessing and
is thrown away. A hard board has no floe under 3 squares (`HARD_MIN_FLOE`) and needs at
least counting. Levels before 50 and the days' puzzles are made as they always were, and
`tests/waddle-levels.test.ts` holds a fingerprint of them, so a change that would alter
them fails. A board can take a moment to make (an 11×11 hard one up to about half a
second), so the next level's is made while you look at the one you've just solved, and
the level Play opens while Waddles' page is open (`makeAhead`). Boards over 9×9 add two
more floe colors (`floe-9` and `floe-10`). Colors that look alike (`SIMILAR` in `view.ts`)
can share a board but never touch, not even at a corner; `tests/view.test.ts` measures the
colors in `styles.css`, so changing one there may mean changing that list.

**Wipes.** When levels from some point on get new boards, everyone past that point goes
back to it and the times from it on go: a **wipe**, listed in `WIPES`
(`shared/waddle-save.ts`), each with a name and the level it takes people back to. The first
is `level-50-2026-12` (to 50). A save remembers the last wipe it went through, and reading
one that missed a wipe applies it, so phones, the account and a page still running from
before all catch up; a copy from before a wipe is merged into the account's, never
replaces it (`SaveSpec.stale`). Rounds and waiting solves are stamped with the wipe too,
and the phone drops those of a wiped level from before it. The Worker turns away a level
solve from a wiped level that doesn't carry the latest wipe's name, and counts a page from
before as far as the wipe's level at most. `migrations/0039` did the leader birds' tables.
To wipe again: add a line to `WIPES` and a migration like `0039`.

It plays with **3 lives** by default: each penguin is checked as it's placed, a wrong
one costs a life, and losing all three starts the level over. **Relaxed** mode (picked
on Waddles' page) has no lives and shows rule breaks in red instead.
**Super penguin** (a switch on Waddles' page) marks × on every square a new penguin rules
out: its row, column, floe and the squares around it. It stays on for every level,
rounds already started included, until it's turned off; a round it was on for at any
point is a super penguin run on the leader birds. A round keeps its mode until it's over. Holding a square for a second puts a **?** on it: a
note that means nothing to the rules.
**Supers Penguin** (a button that showed where the answer's penguins go, for people named
Edmund) was taken out: `migrations/0019` deleted every solve that used it and moved the
furthest board back for anyone who got there only with it, and dropped the `supers`
column `0017` added. The Worker refuses a solve that says it used it, and the phone drops
any such solve or round it still has.

Each time a level starts fresh, its board is **turned or flipped and recolored**
(`view.ts`, `turnPuzzle`): one of eight ways (four turns, and mirrored left to right, top
to bottom or across either diagonal), the same puzzle and answer, a new look. Play again
and Try again always pick a different way and different colors from the go before. A round in progress
is kept until the browser closes (sessionStorage) or for an hour without a move.

The second game is **Birdle**, a word game: guess the hidden five-letter word in six
tries. Each letter sits in an egg that shows a clue: **hatched** (sea blue, with a beak)
for the right letter in the right spot, a **speckled egg** (orange) for a letter that's in
the word somewhere else, and **pale** for one that isn't. Everyone gets the same word
each day (`/birdle/today`, picked by the day's number from `ANSWERS`), and **Practice**
(`/birdle/practice`) gives as many extra words as you like. Daily results go in stats (played, won, streaks, tries), counted from the days each
person has finished, which are an account save; Share copies the clues as emoji, no letters.
Birdle has **leader birds** too, for anyone signed in: today's word (fewest tries,
then quickest, timed from the first letter typed to the last guess) and all time (most
days won, then fewest tries on average). Only each person's first go at a day's word
counts, and practice never does. The page sends the guesses, and the server checks them
and works out the result itself. They show on Birdle's page, under a finished
daily word, and at `/birdle/leaderbird` (`/wins` for all time).

**Maki Loop** (`/maki`; its id is `maki`) is a sorting puzzle: bento boxes of mixed
sushi beside a loop of sushi belt. The belt has a few **seats** (`capacity`, 2 to 4,
spread evenly round the loop and moving together, like Loop Master's belt counter), and
it starts empty. Tapping a box sends its last piece to the box's opening, where it waits
for the next empty seat to pass the box's stop and hops on (a box with a piece waiting
takes none in); the belt carries it round, and it drops into the **first box it reaches** with room: an
empty box (whatever reaches an empty box first claims it, so timing matters) or one with
the same kind on top. A piece can't drop back into the box it came from until it has
gone all the way round. A box with 4 of one kind closes its lid and is done. A tap with
every seat taken (pieces riding, or waiting for a seat) does nothing (the box shakes), and every seat full with nothing able
to land anywhere is a **jam**, which ends the go (Try again starts the same level over).
There are no lives. Close every box to clear it.

- The rules are `shared/maki.ts`, run in **ticks** (`TICK_MS`; the belt moves one cell a
  tick). To the rules the belt is a ring of cells with each box at one of them
  (`trackFor`): straights with a one-cell quarter turn after each, and which side of the
  belt each box sits on. The seats ride round it (`seatCell` says which cell each is on);
  a tick moves them, then pieces land and lift where a seat has just reached a box. Each level has a **shape** (`Shape`): `oval` (a row of boxes
  above the loop and one below), `sides` (a loop standing up, a column either side),
  `island` (two rows back to back inside a long loop: the longest lap) and `shelves` (a
  row above the loop and one inside it). Levels 1 to 3 are ovals, 4 to 6 bring in one new
  shape each, then any shape comes. `src/games/maki/track.ts` lays any track out on the
  page (no React; a test checks no box overlaps another or the belt), with `along` for any
  point between cells, round the turns. A round fills the screen: `MakiPlay` is fixed over
  the page and adds `play-full` on `<html>` while it's open, so the page doesn't scroll or
  bounce, and it never asks the browser for full screen. The wooden table fills
  the column that leaves (`max-w-xl`, the rest of the screen's height), sized via
  `tableSize` at the one scale where the biggest belt fits (`unitPx`), so a box, a piece
  and the belt stay the same size on every shape, and `spreadFor` spreads fewer columns or
  rows out across the bigger table. The how-to-play
  paragraph under the board, and the longer prompt before the first tap, show only on
  level 1; later levels and the daily rush stay to a short line. `Board.tsx` draws each box in its own frame turned
  to face the belt, and runs a frame loop: `MakiPlay` counts ticks off its frames, and every
  frame the seats glide to where the belt is between ticks and each piece hops from where
  it was drawn to its new place (box, opening or seat). The same level and the same taps at the same
  ticks always end the same way, so a round is its taps (`Tap`: tick and box), `replay`
  rebuilds it, and its time is its ticks (the clock starts at the first tap; Pause stops
  it and hides the board, and so does leaving the page).
- Levels come from a seed like Waddles' (`level:12`, `daily:2026-12-15`) and a **recipe**
  (`shared/maki-levels.ts`: kinds of sushi, one spare box, seats on the belt (4 for
  the first levels, then 3, from level 20 sometimes 2, and one more round the island's
  long loop), and whether the boxes start full, partly full or mixed; level 1's all start
  partly full, none empty). Seats are the room to work with: a level with no spare box
  can't be cleared, and with 5 seats even a random greedy player clears almost every one. `makeLevel` deals one and keeps it only if
  `botPlay`, a greedy computer player with some randomness, can clear it in one of 24 goes.
  **Today's rush** (`/maki/today`) is a level everyone gets for the day.
- The belt runs at a **medium pace** on every level: one tick every 250 ms at the normal
  1x (`NORMAL_TICK_MS` in `src/games/maki/speed.ts`; it used to be 150). The **speed
  button** beside Pause switches to 2x (125 ms a tick) and back to 1x, and the choice is
  kept on the phone (`games:maki:v4:speed`). Speed only changes how long a tick takes on
  screen: the rules, the taps and a round's time stay in ticks of `TICK_MS`.
- The levels list on `/maki` shows every level you've reached and the locked ones still
  to come, at least 24 (`LEVELS_SHOWN`) and always `LEVELS_AHEAD` past the level you're
  on (`levelsListed`). It ends with a dashed "…" tile and an "Endless: there's no last
  level" note. Levels are made as you go, so they don't run out.
- Maki Loop has **leaderboards** for signed-in people (`/maki/leaderboard`, with tabs).
  **Farthest** ranks the farthest level reached, built like Star Slice's: levels are kept
  with your progress (an account save), and signed in, the farthest level reached is shared
  (`shareLevel` in `src/games/maki/storage.ts`) when the front page or the board opens and
  after a level is cleared; its short board is under the levels on `/maki`. **Levels**
  (`/maki/leaderboard/level/<n>`) and **Today** (`/maki/leaderboard/today`) rank each
  person's fastest clear of a round, a tie to whoever set it first. A cleared round's taps
  wait in the outbox (`queueClear`, src/waiting.ts) and go to `POST /api/maki/clears`; the
  Worker rebuilds the level (`shared/maki-levels.ts`, the same recipes the page uses) and
  replays the taps, so it checks the round was cleared and times it itself (its ticks,
  whatever speed it was played at). A day's rush takes clears while the day is open. The
  API is `worker/maki.ts`; rows are in `maki_progress` (migration 0022) and `maki_times`
  (0025, each person's best per round).
- A cleared round's drawer shows its time board (see "A round ends the same way" above).
- The eight sushi (`Sushi.tsx`) each have their own shape and their own plate color, so
  none depends on color alone.
- Next: hidden pieces,
  and boosters (more seats, flip a box's order).

**Rounds** (`/rounds`) is a clinical decision game for studying medicine: each case is a
chain of cards, and each card is one call in an emergency, swiped left or right (or the
two buttons under it, or the arrow keys); which choice sits on which side is shuffled each
time. Four meters (patient stability, time, patient trust, hospital resources, 0–100) move
with each choice, and one reaching 0 or 100 ends the case. Dots over the meters show which
ones a choice will move as you lean the card. A choice can jump to a **branch** card (what
happens after a mistake). Cards stay short: the ⓘ button in a card's corner (or the i key)
opens what its vitals, labs and terms mean (`info` on each card). After each case a **debrief** goes through every decision (each
choice is best, acceptable, not indicated or dangerous, with why), the cards not reached,
teaching points, a table and links to the MCAT and EMT training. Finishing a case with 80%
best calls **masters** its diagnosis, and harder tiers unlock as diagnoses are mastered. A
**shift** (`/rounds/shift`) is up to three open cases, unmastered first, with the hospital's
resources carried from one to the next (25–75). Cases are JSON (`shared/rounds/cases/`,
listed in `cases.ts`; `validateCase` in `shared/rounds/rules.ts` says what a case needs),
and anyone can paste or load their own at `/rounds/write`: it's checked and kept. Progress
and written cases are account saves: kept for each person on the phone, and in their
account once they're signed in. The cases
teach real medicine: keep them accurate, and a test plays every path through each one.

**Tack** (`/tack`) is tic-tac-toe in two games: **classic** (3×3) and **ultimate** (nine
small boards in one: where you play in a small board sends the other player to the
matching board; three in a row wins a small board, which then closes for good; being
sent to a closed board lets you play in any open one; a full board with no winner counts
for nobody; three small boards in a row win). It's drawn as a **chalkboard**, in light
and dark mode alike: `.chalk` in `src/styles.css` sets the shared color tokens for Tack's
pages, and `chalk.tsx` has the chalk texture (an SVG filter), marks that draw themselves
in, hand-drawn grids, the yellow strike through three in a row, and confetti.

Tack's page (`/tack`) has a big **New game** button, then **Continue** (your unfinished
games, on this phone and online, your move first), **Join a game** (online games waiting
for a second player), **Watch** (other people's games with a move in the last two weeks)
and your records. New game is a few steps, each its own address (`NewGame.tsx`):
`/tack/new` (which game), `/tack/new/<board>` (who against), then
`/tack/new/<board>/computer` or `/tack/new/<board>/online`. Play it three ways:

- **The computer**, without signing in. Each level is a character (`computers.tsx`):
  **Scribbles** (easy), **Professor Chalk** (medium) and **Deep Slate** (hard), with a
  chalk face. It thinks in a Web Worker (`ai.worker.ts`). Classic Hard looks at every
  game and never loses; ultimate uses Monte Carlo tree search, and the level is how many
  random games it plays (Hard stops at 1.5 seconds). You pick who goes first before each
  game. **Forfeit** gives up a game you've moved in: it counts as a loss. Starting a new
  game against a computer you have a game going with asks first, then forfeits it.
- **A friend on this phone.** "Start over" wipes the game, keeping the score.
- **Online**, signed in: start a game and send its link (`/tack/g/<id>`); the page shows
  the link with Share and Copy while it waits. Anyone signed in who opens the link first
  takes the other seat, and anyone can watch. Each game is a **Durable Object**
  (`TackGame`, one per game, named by its id), and pages talk to it over a WebSocket, so
  moves show up at once. Forfeit gives the round to the other player. After a round,
  both players can ask for a rematch in the same game, which swaps who goes first.

Everyone signed in has **records** (`/tack/records`): wins, losses and draws against each
computer by game, online by game, and against each person.

On phones the ultimate board zooms into the small board you're sent to, with a mini map of
the whole board beside it; from `sm` up the whole board is big enough to play on directly
(`Board.tsx`). From `lg` up a game puts the board on the left and the rest beside it.

**Spellweave** (`/weave`; its id is `weave`) is a match-3 game played level by level along
a map. Its rules are in `shared/weave.ts`, its levels in `shared/weave-levels.ts` (the
first 50 in five chapters of ten, then more made from the level number, with no last
level), and its pages in `src/games/weave/`: the map at `/weave` (`WeaveMap.tsx`)
and a level at `/weave/<n>` (`WeavePlay.tsx`). Swap two gems side by side (swipe, tap one
then the other, or arrows and Enter) to line up three or more of a kind. Each level has a
number of moves and goals: a score, gems of a kind, every **hex stone** broken (a stone
beside a cleared gem cracks; gold-ringed ones take more cracks), every **glyph** under the
gems faded, or **relics** brought down to the bottom row. Some later levels' hex **rises**
every few moves; hex pushed off the top loses the level. Bigger matches leave a **charged
gem**: 4 in a line **Fire** (clears its row or column), an L or T **Nova** (a blast around
it), a 2×2 square **Wisp** (flies to a goal and clears it), and 5 in a line a **Storm** orb
(swap it with a gem to strike every gem of that kind). Swapping two charged gems together
combines them. A swap is one move, however long its cascades run. Moves left when the goals
are met set off a **surge** of points, except on a level whose only goal is a score: it plays
every move (`playsOut`), so a big cascade early doesn't end it. One star
needs the goals; two and three need the level's scores in `stars`, which were set from many
plays by a simple computer player (good enough to win most levels), so they may want
adjusting after people play. Progress (stars and best score per level) is an account save
(`progress.ts`, `shared/weave-save.ts`): kept for each person on the phone, and in their
account once they're signed in; a level opens when the one before is won. Its
**leaderboards** (`/weave/leaderboard`, `/stars`, `/score`; `WeaveLeaderboard.tsx`, top 5
under the map) are read from everyone's Spellweave account save by `worker/weave.ts`
(`GET /api/weave/leaders/<board>`, ranked by `shared/weave-board.ts`), so nothing extra is
sent: signed-in people who have won a level are on them, by account id, with the name they
chose for their account. Spellweave no longer sends runs to the arcade leaderboard; its old
rows, and `weave` in `ARCADE_GAMES`, stay so the API and old boards keep working. A move resolves at once in the rules, which
keep each stage in `frames`; the page plays them back, so pieces slide, fall (further falls
take longer), pop and cast (CSS on `.weave-*` in `src/styles.css`, quieter for people who
reduce motion).

**Gem Nook** (`/gemnook`) is a sorting puzzle: a picture made of round gems, each socket
tinted the color that belongs there. Tap a gem on the wrong color and its touching
misplaced neighbors of that color go into a holding tray at the bottom, as many as fit.
Tap an empty socket to pull a matching gem from the tray. Gems already on their color
stay put. A picture is done when every socket holds its color. Undo and Restart are on
the level page. The first 10 pictures stay as they shipped; later ones are made from
the level number, and there is no last level. The home list shows pictures up through
the next one you can play, plus locked ones ahead. Progress (levels finished) is an
account save (`gemnook`): kept for each
person on the phone, and in their account once they're signed in. There is no
leaderboard.

**Wordwood** (`/wordwood`; its id is `wordwood`) is a word search played level by level,
like Waddles: drag across each word in the list (the line snaps to the nearest of the eight
ways), or tap its first letter and then its last, or use the arrow keys and Enter. A word
counts read either way. Found words stay marked in their own highlighter color, and their
chip in the list is crossed out in it. The letters picked so far show above the grid, where
a finger doesn't cover them.

- Levels come from a seed (`level:12`, `daily:2026-12-24`), so everyone gets the same grid,
  and there's no last level. `recipeFor` in `shared/wordwood.ts` sets how hard each is: the
  grid grows from 6×6 to 12×12 (`sizeFor`), words go from 4 to 16 (`wordCountFor`), each
  theme's easy, middle and hard words mix in (`mixFor`), and the ways words run open in
  steps (`DIR_STEPS`): across and down, then diagonally down (level 4), diagonally up (8),
  backwards (12) and every way (18). A level that brings in a way puts its longest word that
  way and says so above the grid. From level 10 some spare letters come from the hidden words,
  and from level 20 near misses (a word less its last letter) are planted.
- `makePuzzle` checks every grid: each word is in it exactly once, no word hides inside
  another, and the spare letters spell nothing rude (`BLOCKED`, ROT13). The themes and their
  words are `shared/wordwood-words.ts`; each level takes one, every theme once before any
  comes back.
- **Today's search** (`/wordwood/today`) is an 11×11 grid with every way open, the same for
  everyone that day.
- A clock runs while the grid is on screen (Pause hides the letters). **Hint** lights the
  first letter of a word still hidden; the first one of a round asks first, as it costs the
  round its time on the leaderboard. Stars: 3 with no hints, 2 with one, 1 with more.
  Finishing opens a drawer with the stars, the time and how it compares with your best.
- Progress (levels finished, and the best time and most stars on each level and day) is an
  account save (`wordwood`, `shared/wordwood-save.ts`). A round partway through stays in
  sessionStorage. Sound (made with Web Audio) is a switch on its page, kept on the phone; it
  shares Waddles' vibrate switch.
- **Leaderboards** (`/wordwood/leaderboard`: Today, Levels, Furthest) are laid out like
  Waddles' leader birds, for anyone signed in: fastest on each level and each day's search,
  and the highest level each person has cleared. **Every finish is a try**, numbered in the
  order they were played; one without a hint gets a time, and a hinted one gets none but
  still counts as a try. A day takes tries only while it's open. A time board shows each
  person's **first try**, or (**Best try**, the default) that and their fastest too if it
  came later. Today's and the furthest show on Wordwood's page, each round's under its grid
  and in its drawer. The API is `worker/wordwood.ts`; rows are in `wordwood_solves` and
  `wordwood_progress` (migration `0037`, which also put everyone's levels from before on
  the furthest board from their account saves; their old times aren't on the time boards,
  as a save doesn't say if a hint was used). Finishes wait in the outbox
  (`wordwood-solves`, `src/games/wordwood/sync.ts`), and one claimed from a guest's play is
  left out (`earlier`) if it was played before a try the person already has.

**Sudoku** (`/sudoku`; its id is `ninefold`, its first name, so code, saves, the API and
the tables use that): fill the grid so every row,
column and box holds each number once. Every puzzle is made in the browser from a seed
(`shared/ninefold.ts`), has exactly one answer, and can be solved by reasoning alone.

- **Sizes and difficulties.** Classic is 9×9 (Easy, Medium, Hard, Expert); quick play is a
  6×6 mini in boxes 2 tall and 3 wide (Easy, Medium, Hard). How hard a puzzle is comes from
  the steps a person needs (`grade`): 1 is singles, 2 adds locked numbers and pairs, 3 adds
  triples and X-wings, 4 is past those and never made. Each difficulty (`RECIPES`) sets the
  fewest numbers shown, the hardest step allowed and the hardest it should need: Easy
  shows 38, Hard needs pairs or locked numbers, Expert shows about 22 to 25 and needs
  triples or an X-wing when one turns up within a few tries. Expert takes about a tenth of
  a second to make on a laptop, so pages make a puzzle just after they draw ("Making your
  puzzle…") and keep it with the round.
- **Modes.** Quick play (`/sudoku/quick/<difficulty>`) and Classic
  (`/sudoku/classic/<difficulty>`) give a fresh puzzle each time (`freshKey`), kept until
  it's solved or New puzzle. **Levels** (`/sudoku/<n>`) are endless: 6×6s for levels 1 to
  5, then 9×9 Easy (6–12), Medium (13–22), Hard (23–35) and Expert from 36 (`levelRecipe`).
  **Today's puzzle** (`/sudoku/today`) is a 9×9, the same for everyone, easy on Monday
  and harder through the week to expert on Sunday (`dailyDifficulty`). Changing how puzzles
  are made changes every level and past day, so the makers stay as they are.
- **Playing.** Tap a cell, then a number; Notes (the pencil) puts in small notes, and a
  number put in clears it from the notes around it. A wrong number (not the answer's) turns
  red and is a mistake; with the **mistake limit** on (a switch on its page, on by default)
  3 mistakes ends the puzzle, and Start over plays it again from the start. Undo, Erase,
  and Hint, which fills the picked cell or the empty one with the fewest numbers possible.
  A line under the grid says what to do next (tap a cell, pick a number, or that Notes is on).
  The picked cell's row, column and box are lit, and every cell with the same number. A
  finished row, column or box glows. Keys: arrows move, numbers fill, Shift and a number or
  N for notes, Backspace erases, Ctrl+Z undoes. Stars: 3 with no hints or mistakes, 2 with
  one of either, 1 with more. Pause hides the grid; the clock runs only while it's on screen.
- **What it keeps.** Levels finished, the best time and most stars on each level and day,
  and how many quick and classic puzzles of each difficulty you've solved and your fastest,
  are an account save (`ninefold`, `shared/ninefold-save.ts`). The puzzle partway through
  in each place (the level you're on, today's, each quick and classic difficulty) stays on
  the phone, each person's own (`src/games/ninefold/storage.ts`). Sound (Web Audio) and the
  mistake limit are switches kept on the phone; it shares Waddles' vibrate switch.
- **Leaderboards** (`/sudoku/leaderboard`: Today, Levels, Furthest) work like Wordwood's:
  every solve of a level or day is a try, one without a hint gets a time (mistakes cost
  only the seconds), and the furthest board shows the stars of each person's first solve of
  their highest level. Quick and classic play have no leaderboard. The API is
  `worker/ninefold.ts`; rows are in `ninefold_solves` (with `mistakes`) and
  `ninefold_progress` (migration `0038`). Solves wait in the outbox (`ninefold-solves`,
  `src/games/ninefold/sync.ts`).

**Chess** (`/chess`) is a table game (see "Table games" below): against the computer, with
a friend passing one phone, or online by a join code (`/chess/<CODE>`). The host picks
the side they play in the first game (white, black or random; the sides swap each game
after) and a clock, or none. With a clock, each side has minutes for the whole game plus
seconds after each move; no clock runs before white's first move, and running out loses
(a draw if the other side has only a king, or a king and one bishop or knight). chess.js
checks every move and spots mate, stalemate, a position three times, too few pieces to
mate and fifty moves. The computer players look one move ahead (easy, and it slips),
two (medium), or two and then at what's left hanging (hard), quick enough for a phone;
they play from the position alone. The rules and computer players are
`shared/chess-table.ts`; the pages and board are `src/games/chess/` (`ChessPages.tsx`,
`Board.tsx`).

Chess used to be online only, with its own lobby and links (`/chess/g/<id>`). Games
started that way still play out there: `GamePage.tsx` polls `worker/chess.ts` (under
`/api/chess/games`) every 2 seconds, and Chess's page lists your own until they're done.
Once none are left, that code and `chess_games` can go.

**Mafia** (`/mafia`) is the party game (also called Werewolf) for 4 to 20 people in one
room or on a call, each on their own phone. It plays online in a **Webecke Party room**
(below): the Host button on Mafia's page (signed in) opens a room with Mafia picked
(`useOpenParty('mafia')`), and everyone joins at the front page with the room's code, guests
too; anyone there can watch. Its old lobby (its own codes, pages and venue kind) is gone, and
an old game's link (`/mafia/<CODE>`, `/mafia/<CODE>/tv`) goes to wherever its code is now
(`CodeForward`). In the room's settings for Mafia the host picks how many of
each role (Villagers fill the rest), or the suggested setup for however many play
(`suggestRoles`), and the rules: reveal the dead's role, side or nothing; a majority or
the most votes to vote someone out; day and night timers; whether killing starts on night
1; whether the Doctor may protect themself; the Vigilante's bullets. The host plays too,
or **narrates**: they get no role and see every role, every night move and the Mafia's
chat.

- **On the room's TV** (`/party/<CODE>/tv`; `TvBoard` in `TvGame.tsx`) Mafia is the
  game for a big landscape screen the room can see. The room connects a TV as nobody,
  whoever is signed in, so a player can put
  their own laptop on the TV and nothing of theirs (role, night move, notes, the Mafia's
  chat, a narrator's secrets) ever reaches that screen. It fills the screen without
  scrolling: the roles in play across the top bar (a dot for each copy, filled while it's
  alive, when roles are revealed or the game is over; each side's alive/all when only
  sides are; just the roles when nothing is), the skyline with the phase and its clock,
  everyone as a card in their seat (the dead stay put; votes
  fill the accused red), and a column with what's happening now, the news, the graveyard
  and the rules (the winner and the whole story at the end). The page grows with the screen (`data-tv` on
  `<html>` sets the root font size: `min(1.1vw, 1.955vh)`, 12 to 48px, in `src/styles.css`, so
  every 16:9 TV from 720p to 4K shows the same layout, about 91 × 51 rem, and a short or
  4:3 screen goes by whichever side is shorter; anything on a TV page is sized in rem), keeps the screen awake and can go full screen. Each
  time the game moves on (roles dealt, night falls, dawn, the vote, the Hunter, the Mayor,
  the end), a full-screen card (`Curtain.tsx`) shows for 5 to 10 seconds what just happened:
  who died and how, who the Doctor saved, a small line if the Bartender poured a drink,
  then everyone dead so far. It's green for good
  news for the town, red for bad, gold for neither. Tap or Escape closes it; moments that
  come close together wait their turn.

- The roles (`shared/mafia/roles.ts`): town (Villager, Doctor, Detective, Vigilante,
  Bartender, Hunter, Mayor), Mafia (Mafioso, Godfather) and neutral (Jester, Serial
  Killer). Everyone taps something at night, so nobody can tell who has a power: players
  without one pick a "hunch" that does nothing.
- A night resolves in order: the Bartender's drink (that player's move doesn't happen),
  the Doctor's protection, the Detective's finding (the Godfather reads innocent), then
  the killings (the Mafia's pick is the Godfather's, or the most-picked, a tie at random).
  The town hears who the Doctor saved, by name, and that the Bartender poured a drink
  (not who drank it). It ends when everyone alive has moved, at the timer, or when the host ends it.
- A day ends when the timer runs out, or 10 seconds (`CLOSING_MS`) after everyone has voted
  or the host closes the vote, so people can still vote or change their minds. A
  revealed Mayor's vote counts twice. A Hunter who dies gets 90 seconds for a last shot.
- The town wins when no Mafia and no Serial Killer are left; the Mafia when it's at least
  half of those left (and the killer is gone); the killer when one other is left; the
  Jester by being voted out.
- At the end every role is turned over and "What really happened" tells every night's
  moves. The host can play again with the same players and setup, or pick another game.
- Sound and the narrator voice (the phone's own speech, reading the news aloud) are made
  on the phone, nothing downloaded, and off until turned on (`sound.ts`).
- **Practice** (`/mafia/practice`) lets anyone try a role without signing in: pick one
  (or "Surprise me") and play a whole game as it at `/mafia/practice/<role>`, against 8
  computer players, on this phone. It's the real game: the same rules
  (`shared/mafia/game.ts`) run in the page instead of the Durable Object, and the same
  screens show it. The computer players (`shared/mafia/practice.ts`) act at random within
  the rules: the Mafia agrees on one victim and whispers it, a Detective votes for a
  killer they found, and votes pile up. Practice games have no timers, aren't saved, and
  aren't recorded. Each role on Mafia's page opens its practice game.

**Undertow** (`/undertow`) is the other party game: a hidden-traitor game for 4 to 12
people, each on their own phone, walking around a deep-sea station drawn from above.
Most are **divers**, fixing the station; one to three are **Mimics**, things wearing
diving suits. Online, it plays in a **Webecke Party room** (below): its **Host a game**
button (signed in; signed out it offers sign-in) opens a room with Undertow picked
(`useOpenParty('undertow')`), and everyone joins with the room's code at the front page.
The host picks the rules in the room's Settings: the map, Mimics, jobs each, the wait between
ambushes, the talking and voting time, bells each, and whether the one voted up is said to
be a Mimic. Undertow's own lobby, its `/undertow/<CODE>` games and their TV mode are gone;
old links (`/undertow/<CODE>` and `/undertow/<CODE>/tv`) forward to wherever their code is
now (`CodeForward`), and the front page's Back to your party replaces Back to game.

- **Three maps** (`shared/undertow/maps.ts`): **the Station** (nine rooms in a grid, the
  default), **the Wreck** (a liner snapped in two, joined by two crossings) and **the Vents**
  (a mine of odd-shaped caves spreading from a round crater), or **Surprise me**, drawn at random for each dive. The host
  picks in the room's Settings, and practice has the same picker (`MapPicker`). A map is
  data (`MapDef`): rooms (boxes, with `more` boxes joined on for other shapes), corridors, furniture, jobs, fixes, pipes, the bell, where
  everyone gathers, and its colors. `GameMap` (`map.ts`) does walking, seeing and paths
  for any of them. Every map has a `fuse`, a `valve-west` and a `valve-east`. Settings and
  dives from before there was a choice have no map: they're on the Station (`mapOf`).
- **The small map** (`MiniMap` in `MapView.tsx`) is always in the corner of your phone: you,
  the room you're in, your jobs and what needs fixing, never anyone else. Tap it (or M)
  for the big one, with names.
- **Walking.** Arrow keys or WASD, or drag anywhere on a phone (a stick appears under the
  finger). The page moves you at once and sends where you are ten times a second on the
  room's stream; the rules check each step (no faster than you can walk, no walking through
  walls) and sends you back if not (`warp`). Ghosts drift through walls.
- **Your lamp.** You only see what's near you and not behind a wall
  (`lightPolygon` and `canSee` in `shared/undertow/map.ts`). The server sends each page
  only the people inside its lamp (`positions` in `game.ts`), so the page can't cheat by
  looking. Mimics see further; cut lights shrink the divers' lamps.
- **Light and shadow on the page.** `lightPolygon` casts exact rays from the lamp to
  every wall corner, so shadow edges stay still as you walk. `light.ts` (`Lighting`)
  draws the lamp into a small canvas, softens its edge with a box blur (not `ctx.filter`,
  which iPhones ignore) and lays it over the station as fog, with a warm tint where the
  lamp shines. Consoles, the core, the pool and portholes glow through the dark
  (`drawGlow` in `art.tsx`); the station is drawn once at twice its size, with soft
  contact shadows under walls and furniture, and divers cast a soft shadow away from
  your lamp. `Motes` are the specks drifting in the water.
- **Jobs** are little games at stations around the station (`Minigames.tsx`): sonar,
  pressure, cables, barnacles, breakers, keypad and valve. A job only counts if it was
  open for `MIN_TASK_MS`, standing next to it. When every diver's job is done, the divers
  win. Mimics get pretend jobs that count for nothing. Ghosts keep doing theirs.
- **Mimics** ambush a diver in reach (a wait between ambushes), leaving an empty
  helmet. The diver in reach gets a pink ring; the game also counts where that diver
  stood in the last `AMBUSH_LAG_MS`, since the Mimic's phone shows everyone a moment
  late, and the Mimic stays where they are. The diver sees a full-screen "You have
  died!" and carries on as a ghost. Mimics also slip through linked pipes unseen, and
  sabotage: cut the lights (fixed at the fuse box) or crack the hull (shut
  both valves in 45 seconds or the Mimics win).
- **A sabotage looks like an emergency** (`Emergency.tsx`, the `.siren` styles in
  `src/styles.css`), on phones and the TV alike. A cracked hull is a red alarm: the
  screen's edges pulse, a beacon sweeps round, hazard tape runs along the top and bottom,
  and "Hull breach" slams across the middle for a moment when it starts; the last 10
  seconds pulse faster and the clock shakes. Cut lights are the same in amber ("Power
  failure", flickering). Fixing it flashes "Hull sealed" or "Power restored" in green.
  The alarm at the top lists what to fix and where, each with a blinking light until
  it's done (full width on a phone). Nothing flashes more than twice a second, and
  people who reduce motion get the colors and tape without the movement.
- **Meetings.** Reporting a helmet in reach, or ringing the bell (a few
  times each), calls everyone back: talk (chat), then vote; the most votes sends someone
  up to the surface, unless skipping got as many or there's a tie at the top. Ghosts
  chat only with ghosts and don't vote.
- The divers win when every Mimic is gone or every job is done; the Mimics when they're
  as many as the divers, or the hull gives way. The end tells the whole story.
- **On the party room's TV** (`TvGame.tsx`, `UndertowTvScreen`) it's the game for a big
  landscape screen the room can see. The room connects a TV as nobody, and it gets
  `tvView` (`shared/undertow/game.ts`): a watcher's view with no helmets, and never
  anyone's position, since on a screen everyone sees that would give the Mimics away. So it
  shows the map as big as it can, with every room's name and nobody on it. A sabotage
  lights up the rooms to run to, with a sign over each saying what to fix and a green
  check once it's done. Beside it are the crew as far as anyone knows (an ambushed diver looks aboard until found), the jobs bar,
  the meetings (who has voted, the living's chat, the result and the votes) and, at the
  end, who was who and the whole story. It fills the screen without scrolling, grows with
  it (`data-tv`) and can go full screen.
- **Practice** (`/undertow/practice/diver`, `/mimic` or `/any`) is the real rules on
  this phone against seven computer divers (`shared/undertow/practice.ts`): they walk to
  their jobs, ambush when nobody's looking, report helmets they see, say a few lines and
  vote for whoever they saw. Nothing is saved or recorded.

**Tuned In** (`/tuned`; its id is `tuned`) is a space radio party game for 2 to 16
people in one room or on a call, each on their own phone, in the spirit of dial-guessing
party games. It's played in a Webecke Party room (below): its page's **Start a party**
button opens a room with Tuned In picked, and everyone joins at the front page with the
room's code. People can also join after the game starts and get their turns on the mic
too. Its own lobby (`/tuned/<CODE>`, its venue kind and `/api/tuned/`) is gone; old links,
TV ones too, go to wherever the code is now (`CodeForward`), or say it's gone.

- **A prompt** is a channel (a card with two ends, like Cozy and Fancy;
  `shared/tuned/cards.ts`) and where the hidden **signal** is on its dial (notch 0 to
  100). Its clue is up to 80 characters, no digits. A prompt can be swapped twice: a new
  card, and the signal moves too (on the phone it sweeps back and forth and settles,
  `useTuningIn` in `Dial.tsx`).
- **Three or more write together** (`WRITE_TOGETHER`, counted at the start). In the
  `write` phase everyone gets all their prompts at once and locks in a clue for each; they
  can change one until the last is in. A phone shows them one at a time, under a bar with a
  piece for each (tap one to go to it), then as a list once they're all in. The TV shows each person's picture climbing a step
  a clue. Then the clues play one by one (`clueOrder`): a random order, everyone's first
  before anyone's second, and nobody twice running unless only theirs are left. Nobody is
  told whose is next. The host can start with what's in; clues never locked in are left
  out, as are those of someone who leaves. Someone who joins during the writing gets
  prompts; after it, they only tune.
- **Two take turns on the mic**: one gives a clue (or passes), the other tunes, and back.
  Someone who joins gets their turns on the mic too (`nextGiver`).
- **A round.** Everyone but the clue's giver drags their own needle and locks it in (and
  may unlock it until the last one locks). It reveals when every needle is in, or when the
  host or the giver says so. The next one is started by the host, or whoever gave this
  clue (writing together) or is next on the mic (two).
- **Scoring** (`BANDS` in `shared/tuned/online.ts`): right on the signal or one notch off
  scores 5 ("Locked on"), 2 to 6 off 3, 7 to 11 off 2, 12 to 16 off 1, further 0. The one
  on the mic scores **double the median** of the locked needles' points (`cluePoints`), so
  one needle way off can't sink a good clue (0 if nobody locked in). Two players
  are scored the same way: the giver gets double the other's points, and the top score wins.
- **Setup.** The host picks 1, 2 or 3 clues each and a timer (none, relaxed or quick;
  relaxed to start with). Writing together has one clock: the time for a clue, times the
  clues each.
- **Secrets.** Only a clue's giver sees its signal until the reveal, and nobody sees
  anyone else's needle until then, or anyone else's prompts and clues before they play (`view` in `shared/tuned/game.ts`; the tests check it).
  Needles move only on each phone; a needle reaches the game when it's locked.
- **On the TV** (the party room's TV mode, which connects as nobody): the clue, the
  dial, who's locked in, then the reveal with every needle, and the scores. A big clock
  counts down whenever there's a timer. It has **sounds** (`sound.ts`, made on the page;
  `cues.ts` works out which from the game before and after), on until someone turns them
  off; browsers hold them back until someone clicks or presses a key on the page, and it
  shows **Click to turn on sound** until then. Phones make none. The switch (`useSoundSwitch`) and the
  page's one AudioContext are `src/sound.ts`, shared with Quest, Rang Riot and Mafia: a new
  party game's sounds use it too, so a press on a blocked button turns sound on, with a chime.
- **The bands that score show only at the reveal**, on phones and the TV. Before it, a
  clue's giver sees the signal as a single beam, which stays on their phone all through
  the reveal (`known` on the `Dial`). At the reveal everyone's needles show
  first, their faces outside the dial in line with their needles, stacked
  outward in layers where they'd cover each other (`facePlaces`), then the bands open, the answer shoots
  out over everything as a glowing white beam with an arrow, and the points show.
- The dial (`src/games/tuned/Dial.tsx`) is an SVG half circle: drag it, nudge it a notch
  with ‹ ›, or use the arrow keys (it's a `role="slider"`). It shows no numbers.

**Webecke Party** (`/party`; design and plan in `docs/party.md` and `docs/plan.md`) is
one room for an evening of games. Someone signed in starts one (`/party`) and gets a
code like any game's; they're the host, and the host always picks the game. A TV opens
the front page, types the code, and taps **This screen is the TV** (big on the host's
code card, small at the bottom for everyone else).
Everyone joins on their own phone at `/party/<CODE>`: guests type a name (made unique in
the room), people signed in join as themselves with their goat. A phone keeps its seat by
its own made-up id (`games:party:v1:seat`), and an account finds its seat from another
phone. A new room has no game picked, unless a game's own Host button opened it (then that
game is). The host's **Pick a game** opens the list of the
games on the **shelf**; the one they pick (`choice` in the room) shows on every phone and
TV in its own look, "Up next", and the host sets it up (**Settings**, in a dialog; the
room remembers each game's last ones) and starts it. A game that **opens early**
(`opensEarly` in its activity; only Quest) opens the moment it's picked instead, so people
gather in its own first step as they arrive (see Quest below). Everyone here plays if they fit;
with more here than it takes, the host taps **Ask who's in**, every phone gets **I'm in**
(first come, up to its spots; the TV shows who's in), and the host starts it with
whoever's in. After a game the host's phone asks **What next?**: Play again (the same
players) or Pick a different game (back to none picked). The host can end
a game, **pause** it (the button at the top of their phone: Paused over every screen, the
game's clock stopped, then Resume and a 3, 2, 1; `src/party/Pause.tsx`, and in
`docs/party.md`), remove someone (mid-game they can't rejoin until it's over), hand host to
anyone, or **end the party** (after a confirm: in the lobby, under Leave, and during any
game from the **party menu**, the ⋮ beside This screen is the TV at the top of the phone,
`src/party/RoomMenu.tsx`, which also has Leave for anyone seated; it's the way out of
Quest's pick step and The Library, which replace the lobby. Every phone and TV is told
it's over, a game still going ends with no winner, and its code and the host's room count
are free at once), and anyone can take host once the host's phone has been away 2 minutes. A game
that takes newcomers seats people who join mid-game. Each game's winners get a **win**;
the room shows everyone's wins and the last 20 games. **TV mode** (`/party/<CODE>/tv`)
must be signed in and connects as nobody, like Mafia's: the code and wins in the lobby,
with the shelf's games going by while none is picked (`.party-marquee` in
`src/styles.css`), the game picked, and each game's own TV screen during it.

- A game on the shelf is an **activity** (`shared/party/activity.ts`): its rules as plain
  functions (start, parse, apply, join, leave, the clock, what each page sees, and its
  result), known by seat key, never account id. `shared/party/activities.ts` lists them.
  A game sees only the room's game clock (`gameCtx` in `room.ts`), which stands still
  while the host has it paused, so a game needs nothing of its own for pausing, unless it
  runs on a page: its screens then stop their loop while `paused` is in the room's view.
  On the page, anything a game's screens count by time (a countdown, a move's bar, Quest's
  wheel, playback and race fields) goes by the **screens' clock** (`src/party/clock.ts`):
  `screenNow()` and `screenPerf()` in place of `Date.now()` and `performance.now()`,
  `screenTimeout`, `useScreenNow`, and `useScreensHeld()` for a run on a phone to stand
  still. The room's pages hold it while paused (`useHoldScreens`), so countdowns stay where
  they were under the Paused cover and carry on from there after the 3, 2, 1, and every CSS
  animation under the cover holds too (`.screens-held` in `src/styles.css`). A new game's
  screens use it for their clocks; outside a party it's the page's own clock.
  On the page each has a **card** (`src/party/shelf.ts`: name, blurb, look, how many play,
  where it runs; `tests/party-shelf.test.ts` checks it matches the rules) and its
  **screens** (`src/party/screens/<id>.tsx`: banner, settings, phone and TV), its own
  download, fetched when the host picks it (`useScreens` in `src/party/activities.tsx`).
  The lobby needs only the cards, so a phone downloads only the games it plays. Inside a
  party a game's own end screen has no Play again (the room's What next? does that),
  except over a full-screen game (Sol & Nox's level card, Bannerfall's battle).
- **Tuned In** is the first (`shared/tuned/activity.ts`): its own rules, with the room
  doing the lobby, joining, Play again and ending (the room's host counts as its host).
  The top score wins (ties share), with two players too. Its pages reuse Tuned In's own screens (`TunedPlay`, `TunedSettings`, `TunedTvScreen`).
- Each seated player's phone counts a play of the game as it starts
  (`trackPlay(id, 'party:<code>:<game>')`).
- **Where a game runs** (`runsOn`, or `runsNow(data)` for a game where it changes as it goes, like Quest): on the server (its rules decide), on the **lead TV**
  (`'tv'`: the first TV open) or on **a player's page** (`'page'`: the host's if they
  play). That page is the game's **runner** (`runner` in the room's view): only its
  `run` messages reach the rules (`runner()`), the room picks another TV or player's page
  when it goes, and it keeps whose accounts ran it, on the server only. Optional parts:
  a **stream** (`s` messages, many a second, passed on to the runner, TVs, players,
  watchers or everyone and never saved; the rules may `hear` them and change the game
  quietly, in memory, or answer one seat), a **clock** in the Durable Object while the
  game is on and anyone's here, and **records** written when it ends, for signed-in seats
  only (the room binds the account id; retried a minute later if the write fails). A
  game's phone and TV screens get a `stream` port (`src/party/stream.ts`: `send`, and
  `listen` outside React). The tests for these play a made-up game
  (`tests/party-runner.test.ts`).
- **The finale** (`src/party/Finale.tsx`; `beats.ts` has its timing) is how a game with places
  ends on the TV: the podium, 3rd, 2nd, a drumroll, and the winner with a crown and
  confetti, in the middle of the screen; only then it moves aside for everyone from 4th place down, and the game's awards. People who
  tie share a step; when nobody won there's just the list. Tuned In (awards in
  `src/games/tuned/awards.ts`: Clue of the night, Golden ear, Lost in space; its sounds
  play in time), Clash of Quips (who won the Grand Melee), Goat Royale and Rang Riot (`quick`: no drumroll, since
  everyone just watched it) use it; Quest has its own. A new game with places should too.
  Each step's score is hidden until it counts up, as the step comes in (never a 0 while it waits).
  So phones don't give the winner away, a game may set `finaleMs` in its screens: while a
  TV is on, phones that saw the game end say "Look up!" that long first. The host's What
  next? is there throughout.
- **Sound in a party room** (`src/sound.ts`, `src/soundEngine.ts`, `src/soundLevels.ts`). Every
  sound on a page goes through one AudioContext and one mix: a music bus and an effects
  bus into the page's volume, into the speakers. A game's sound effect plays into
  `effectsOut(a)`, music into `musicOut()`; a new party game's sounds do the same, through
  `useSoundButton` and `playing()`, never an AudioContext of its own.
  - **The host's levels.** The Sound button beside Pause on the host's phone
    (`HostButtons` in `src/party/Pause.tsx`, the dialog `src/party/SoundLevels.tsx`) sets
    Volume, Music and Sound effects for every TV (`audio` in the room, `{ t: 'audio' }`;
    `docs/party.md`). It's there in the lobby and during any game, over the Paused cover
    too, and hidden with Pause in full-screen play. The dialog stays outside the buttons'
    `pointer-events-none` row, or a mouse or finger can't drag its sliders. A slider shows
    the host's value as it moves, sends at most every 250 ms and once more when let go
    (`src/party/soundDraft.ts`, `tests/party-sound-levels.test.ts`).
  - **Each TV's mute.** On a party TV every game's Sound button is the TV's own switch
    (`games:party:v1:tv-sound`, kept on that device), top right beside full screen on the
    lobby, Quest (its pick step, The Library, the board, minigames and the big moments),
    Tuned In, Mafia, Rang Riot, Clash of Quips, Undertow, Con Artists, Goat Royale and Bannerfall. It says "Sound on", "Muted" or
    "Click to turn on sound" (`TvSoundButton`). A TV plays at its mute × Volume × the bus,
    each level squared so the sliders feel even, gliding to a change in about a tenth of
    a second. Solo pages play at full with their own switches.
  - **Safari** (the TV is a Mac running Safari): a click, key, mouse button or lifted
    finger anywhere resumes the context there and then (`PRESS_EVENTS`; not `pointerup`,
    which Safari doesn't count for a mouse). The first press on a context that never
    played makes a fresh one inside the press; `interrupted` counts as blocked; focus or
    the page shown again tries to resume; a context that says `running` while its clock
    stands still counts as blocked, and the next press replaces it (the music starts
    again on the new one). `src/soundEngine.ts` has the reasons, and
    `tests/sound-engine.test.ts` plays them with a fake context. Opening a TV at
    `/party/<CODE>/tv?sounddebug` shows what the browser reports (how long it says sound takes to reach the speakers
    among it), with a **Test beep** straight to the speakers (`src/components/SoundDebug.tsx`).
  - **The last 5 seconds beep** (`src/party/beeps.ts`, `tests/party-beeps.test.ts`): whenever a
    party game's TV shows a clock running down, it beeps once a second from 5 to 1, rising;
    phones never do. A clock in the game's view uses `useTimerBeeps(timeLeft, view, key)` (it
    holds for a pause and stops if the clock goes early), and one the TV runs itself (Goat
    Royale's fight, its and Rang Riot's 3, 2, 1) `useSecondBeeps(secs)`. A clock not on the
    screen (Con Artists's reveal) doesn't beep. Quest adds a warning at 10 and a buzz at 0
    (Countdown alerts, below), Tuned In ticks through its last 10, and Sol & Nox only counts
    up. A new party game does the same and adds its line to the test.
  - **Music** plays only on TVs (`useMusic` in `src/music/player.ts`): one song at a time,
    fetched and decoded the first time it's wanted, looping with no gap between its loop
    points, crossfading over 1.5 seconds to the next cue, fading out and in again from the
    same place for a pause. A game's screens say which cue from their view
    (`ActivityScreens.music`); only Quest has music so far, and the lobby plays Team Selection, the
    waiting-room song (`LOBBY_MUSIC` in `PartyPages.tsx`). **To add a song:** put the
    file in `apps/games/music/<cue>.m4a` (AAC-LC, 128 kb/s, 48 kHz stereo, about -16
    LUFS) and its line (title and loop points in seconds) in `src/music/tracks.ts`, with a
    new cue in `MUSIC_CUES` if it's one; `tests/music.test.ts` checks the files and the
    list agree and every loop ends inside its file. The songs are **not** in `public/`:
    the SDK's offline service worker would make every phone download them all. A Vite
    plugin (`webeckeMusic` in `vite.config.ts`) serves them in dev and copies them into
    `dist/music/` after the service worker's list is made.
- **Emotes** (below) work after every game in the room, with nothing for a game to add: each
  seated phone gets the React button (after "Look up!"), and they float up both sides of the TV.
  With a TV on, a phone floats only its own; without one, everyone's. Never saved.
- **The rest of the shelf** (`shared/<game>/activity.ts`, screens in each game's folder):
  **Mafia** and **Undertow** run on the server (Mafia keeps its records; Undertow's clock
  is the room's, and its Leave leaves the dive, not the room: you count as gone, watch the
  rest and get no win; the room's errors show over the dive), as does **Clash of Quips** (`shared/quips/`: prompts in `prompts.ts`), and **Con Artists** (`shared/conartists/`, `src/games/conartists/`, [docs/conartists.md](docs/conartists.md): an art gallery: draw what ridiculous patrons ordered, then bluff about the prompt; its prompts are in `prompts.ts`).
  **Goat Royale** and **Rang Riot** run on the lead TV, the phones' controls streaming to
  it (`shared/tv-brawl.ts`). **Sol & Nox**'s world is the server's, and positions stream
  to everyone; it starts with a step to pick your seat (and partner), and the host's level
  card has Next level, with the same teams. Its front page's online card opens a room with
  it picked. **Bannerfall** runs on a player's page; if that page goes, the next one
  starts the battle over. Its players first pick their seats (a side, and two on two a
  half), then their troops, and it's the only way to play Bannerfall online.

**Webecke Quest** (`/quest`; its id is `quest`; design in `docs/quest.md`) is a party board
game for 2 to 24 people on the room's TV, each on their own phone, played only in a Webecke
Party room (it needs a TV). Minigames pay **marbles**; dice move your piece; at the summit
marbles buy a **Box** (a plain brown shipping box, the family joke). The most Boxes wins,
then marbles: they "won all the marbles".

- **First, everyone picks** (the rules' `pick` phase; `docs/quest.md` has it all), while
  people are still joining the room: Quest opens the moment the host picks it in the room
  (`opensEarly`), with whoever's there and no TV needed yet, and everyone who joins the room
  after lands in it, not on a team yet (a phone away when it opened joins by itself with
  `join`). Solo, everyone is their own piece at once; in Up to 2 or Up to 3 (`pairs`,
  `threes`: the most on a team), people **make a team** or **join** one on their phone, and
  leave or switch until it starts. A team's maker (its first person, on a team of one too) picks its
  **piece** (`TOKEN_IDS`, 14: a lantern, potato, surf boat, cheese, duck, marble, goat bell,
  truck, rocket, teapot, sushi roll, mushroom, pinecone, cactus; never the Box, which is
  only the prize) and **color** (`COLOR_IDS`, 12), each unique (`shared/quest/tokens.ts`).
  The Box was a piece once: a game saved then reads its piece as the lantern (`OLD_TOKENS`,
  `tokenNow`, and `upgrade` in `rules.ts`, which `activity.ts` runs on every way in). The messages are `make`,
  `join` (naming the team by `first`, a person on it), `leave`, `token`, `color`, and the
  host's `go` and `move` (`{ t: 'move', who, to: 'team', first }`, `to: 'new'` or `to:
  'waiting'`; refused from anyone else, onto a full team, or past 8 teams; moving a maker
  hands the picks on, as leaving does), and `settings` (the host changes Quest's settings
  while people pick; teams are kept together where they can be, and the room keeps them
  through `settingsNow`). It starts only at the host's Start, which needs 2 people and a TV
  (`From.tvs`): anyone left goes to the team with room that has fewest, and missing picks
  are filled free at random (`beginGame`). The phone (`Pick.tsx`) is one screen: your team
  (or Make a team) with the maker's pickers right there, folded behind Change once picked;
  every team with Join; and for the host Start, Settings, Different game, Go to the Library
  (`{ t: 'library' }`, see The Library below), and moving people by tapping them on the list.
  The TV (`moments/Picking.tsx`) shows the room's code big and
  the teams forming live: each team a compact card, its piece big in its color with its
  people's faces and names right by it (and Ready! once its piece and color are in), in a
  grid that grows and shrinks with the count and stays centered (`moments/pickLayout.ts`
  picks the columns, card shape, tall or wide, and sizes for the screen, so one team is one
  card in the middle; `tests/quest-pick-layout.test.ts` checks 1 to 8 teams and up to 24
  people fit a 1280×720 and a 1920×1080 TV), and anyone not on a team in a panel at the side.
  Cards pop in and glide to their new spots as teams come and go, faces drop in. The host is
  marked only by the crown by their name; the footer says "Starting soon", then "Everyone's
  ready!", never who starts it.

- **The board** (`shared/quest/maps/`; the host picks one in Quest's settings, Goat
  Mountain by default). A fork's `next[0]` is the short way (straight on, on a grid). The
  Box costs 20 (`BOX_PRICE`), and passing it counts: a goat that passes or lands on the
  Box's space with 20 marbles is **offered** it (the `box` phase). The roller's phone shows
  **Buy the Box (20 marbles)** and **Skip** (`{ t: 'box', buy }`, refused from anyone but
  the roller and outside the step); the TV shows who, what it costs, what they have and
  what they'd have left (`TvBoxOffer`, once it has shown them getting there). It has
  `DECIDE_MS` (30 seconds) like a fork or the Shop (`AUTO_MS` for a goat nobody holds), and time's up
  **buys** it. Bought, the Box moment plays as before; skipped, a short "let the Box go"
  (`{ t: 'box', bought: false, skipped: true }`); either way the walk goes on with the
  steps left. **Landing on a Box space pays `BOX_SPACE_MARBLES` (10), the Box there or
  not** (a `space` event of kind `boxspot`, or `summit`), first, so the offer comes after
  it with the 10 counted. **Landing on Start pays `START_MARBLES` (8)** (kind `start`;
  every map's first space, where the goats begin); passing it doesn't, and nor does any
  slide or gust that puts a goat there, Goat Mountain's from the summit included.
  - **Goat Mountain** (a line): a trail with two forks, each a steep short way and a long
    easy way. The Box waits at the summit, its Box space; a climb always ends there. Landing
    right on it pays the 10, then the offer if they can pay; bought or not, every goat
    slides back to the start after (`slideBack`), then walks on with any steps left, and the
    space they end on acts. The slide is never a landing on Start and pays nothing; with no
    steps left the move is over.
  - **Treasure Isles** (a loop, 34 spaces): round a lagoon, two forks over a reef or round
    an island. **Star Station** (a grid, 38 spaces): one-way corridors, five airlock forks.
    On both the Box sits on one of the map's few `boxspot` spaces (3 or 4, spread round
    the map, at least `BOX_FAR` apart; four beaches, four rooms; `boxMoves`), and once
    bought it's delivered to another (`farSpot`: never the same, at least `BOX_FAR` steps
    away where it can be; on the Isles also at most `boxAhead` steps ahead of a goat who
    could buy it next) with a `deliver` event, and the buyer walks on (and may be offered
    it again, if it lands ahead and they still have 20). Nobody slides back. A rockslide goes back 3 spaces, down either way at random where two ways meet.
  - **Picking a way at a fork:** each way has a letter in a colored badge, in `next` order
    (A gold, B blue, C vermilion; `WAY_LABELS` in `src/games/quest/ways.ts`, which both
    screens import). The TV draws a big arrow down the first steps of each way with its
    badge beside it (`board/ForkSigns.tsx`; `forkWays` places them clear of spaces, the
    goats and each other), and its top bar says "Ann: A, the steep way, or B, the easy
    way?"; the phone's buttons carry the same badges by the way's name.
    `tests/quest-forks.test.ts` checks every fork on every map.
  - Spaces: marbles, thorns, power-ups, the Shop, duels, surprises and Box spots (`land`
    in `shared/quest/rules.ts`). Each map dresses the tiles its own way (`board/SpaceMark.tsx`),
    except the Box's spaces: the summit, a beach and a room are the same gold tile with a
    cardboard box on it on every map, the Box there or not. On every map the TV draws the Box standing on its space's tile (`BoxOnSpot`
    and `Delivery` in `QuestPages.tsx`; `boxFoot` in `board/motion.ts`). It never makes way: goats
    stand on that tile and hop over it as anywhere, drawn in front of the Box and covering it
    (`boxLayer`, which also puts it before or behind goats on nearby spaces). The pages' words for each map (fork names, its Box rule,
    the goats' outfit) are `src/games/quest/maps.tsx`; each map's scene and way between
    spaces are in `board/` (`QuestBoard` picks them). `tests/quest-maps.test.ts` checks
    every map.
- **A round**: last place goes first (round 1 at random), one goat at a time; each rolls on
  their phone (30 seconds, `ROLL_MS`, then it rolls by itself), picks a way at a fork, shops
  and buys or skips the Box, or picks a rival on a Duel space (30 seconds each,
  `DECIDE_MS`). Then
  a minigame for everyone pays 10/7/5/3, then 1; the last 3 rounds pay double. Its intro
  card (`intro`) has **no clock** (`until` is null): it starts once everyone playing has
  tapped Ready (`ready`), or when the host taps Start, ready or not (`start`; refused from
  anyone else and outside the intro), and the host can swap it for another (`skip`).
  Phones say "2 of 4 ready", and the host's adds "start when you like" (the room's host
  now, so whoever takes host gets Start; the card offers Take over as host once the host's
  phone has been away a while). No other phone and no TV says it's waiting on the host.
  Nothing anywhere in a party room tells everyone else what the host will do next (picks
  what's next, is getting it ready, starts it): the host's own phone has the controls, and
  the people list's crown is the only sign of who the host is. 6, 10 or 15
  rounds; solo, pairs or threes (a team shares a goat, a purse and its power-ups, and takes
  turns rolling; its place in a minigame is its best player's). At most 8 pieces.
  **Uneven teams:** each team plays a round's minigame with as many people as the
  smallest team that has anyone, and the extras sit it out (`lineup`): whoever sat out
  the last one plays when a teammate can sit out instead, then fewest sit-outs first
  (`sat`, `satLast`), ties at random. The view's `minigame.out` lists them; their phone
  says "You're sitting this one out. Cheer on …!" and the TV's intro card shows each
  team's lineup and who sits out. A lineup someone left is picked again in the intro if
  it's no longer even. Duels are the two rollers; solo and even teams everyone plays.
- **Power-ups** (`shared/quest/items.ts`; carry 3): double die, steady die (1–3), gamble die
  (0 or 10), extra roll, and a shield that turns down a duel. One picked before the roll can
  be put back (tap it again on the phone: `unuse`), until it's been rolled with. While someone
  shops, the TV shows the Shop (`TvShop`): what's for sale, what they have to spend, and their
  pockets filling as they buy. Landing on a duel puts **Duel!** on the TV (`TvDuelPick`),
  with everyone who could be picked and what each has to lose. The Shop, the duel's pick, the Box
  offer and the top bar's words for them wait until the TV has shown the goat getting there
  (`arrived`; `tests/quest-arrive.test.ts`). **Duels**: landing on one
  picks a rival, for up to 10 marbles or a Box if both have one; the TV shows a face-off
  (`FACEOFF_MS`), then the wheel spins to a duel minigame (`duelWheel`) and its intro card waits
  for the two to be ready, as for a round's (Start, Practice and A different minigame too). The
  view's `duel` has the two pieces and the stakes throughout. A Shield turning one down fills the
  TV too (`ShieldCard`). **Bonus Boxes** (an option, on by default) go to the
  minigame star, the marble finder and the duelist at the end.
- **Minigames** (`shared/quest/minigames/`): each is a `Minigame` (`minigame.ts`: its rules
  as plain functions, like an activity's, and its places). Quest's own are **Quick Draw**
  (tap on GO; after it each phone says how you did, and everyone's place) and **Rock Paper Scissors** (`rps`: a knockout. Each pair plays a best
  of 3, every pair at once, and winners play winners until one is left; an odd one out
  gets a bye, chosen from the seed and never the same person twice running when it can be
  helped. Both pick in secret within 5 seconds (out of time picks at random); a tie throws
  again, and after 3 tied throws in a game a coin toss settles it. No pick reaches anyone
  but its picker until both are in. The rest place by the round they went out in, then
  games won. The TV shows the round's matches, the stages to the final and who's still in;
  the hands are `minigames/rps-art.tsx`). Dial (Tuned In's one dial) was one too, until it
  was taken out of Quest; Tuned In keeps its dial. A game saved with a minigame since taken
  out still loads (`upgrade` in `rules.ts`): it leaves the minigames played and the wheel,
  and if it was the round's, picked or on, the round goes to another one's intro card for
  the same lineup, with no payout for it (The Library goes back to the list). The rest are a
  game's rules fitted to a **kit** (`shared/quest/kits/`, screens in `src/games/quest/kits/`), in a few lines each:
  - **Speed duel** (`speedDuel`): a table game's own rules with 3 seconds a move (out of
    time, a careless computer move is played for you; a tap that comes after, or out of
    turn, is let go quietly, not refused with an error). The clock (`MoveClock` in
    `kits/duel.tsx`) is the seconds as a big number and a bar that empties, green, amber,
    then red; on your phone the same color goes round your board, where you're looking, and
    the other player's clock shows in grey on their move. A computer's move shows none. A duel is one board; a round pairs
    everyone off at once (a computer takes the odd one out), winners first, together. Your
    phone says when your board is over and the others are still playing; the TV says Draw
    between a drawn board's players.
    **Speed Connect 4** (its board is Connect 4's plate, `connect4/Plate.tsx`), **Speed Dots**
    (a 3×3 board, `dots/draw.tsx`; one tap draws a line), **Speed Filler** (a 7×7 board it
    deals itself with Filler's own deal, `filler/Tiles.tsx`) and **Speed Tack** (classic
    tic-tac-toe, fitted to the table's shape in `minigames/tack.ts`; a tied board is wiped
    and played again with the other player starting, and 3 ties is a draw) so far. A board
    taller than wide gives the kit its `aspect`, so the TV fits it; seat colors can follow
    the board (Filler's lands, Tack's X and O).
  - **Score race** (`scoreRace`): everyone plays the same arcade run from one seed, with
    one life; phones report their score as they go (capped at what a run could reach) and
    the TV shows the race live. A run that's over is out (no tries again; the TV marks it
    Out), and the race ends as soon as one player is left: the last one in first, then the
    rest by how long they lasted, then score. A run's time is only a cap; anyone still in
    then places by score. A game may add a `Field`, its game on the TV beside the places,
    with everyone in it: phones stream where they are (`ScoreRunProps.stream`; Quest passes
    a minigame's stream from players to the TVs, tagged with its id, `shared/quest/activity.ts`)
    and the TV draws the rest from the seed. A run's `seed` is its dice and changes as the course is dealt, so a page remembers the seed it started from apart from the run. Where the course scrolls by itself (Buzzy Bee, Turkey Trot) the TV keeps pace with the phones, not its own clock (`minigames/pace.ts`: the middle of everyone's streamed time into the run, each runner drawn offset by how far its own run is from that), and a phone that starts late (reloaded, back from sleep) catches its run up to GO's time (`ScoreRunProps.sinceGo`). Phones start their run on the dot at GO. A race where everyone still in is level (`pack`: Buzzy Bee, Turkey Trot, Star Slice) shows In (no score) and Out on the TV while it runs, and places only at the end. With a `Field` the field fills the stage and the places are a narrow list beside it; a row that changes place jumps there and glows, rather than sliding over the others (`RaceTv` in `kits/race.tsx`). How the fields fit (Buzzy Bee's name tags, Turkey Trot's lanes, Dash's floors) is plain math in `minigames/field-layout.ts` (`tests/quest-race-fields.test.ts`). `clock: false` hides the countdown for a game
    that isn't about time. **Tiles Race**, **Dash Race**, **Parry Race**, **Slinger
    Race**, **Buzzy Bee Race**, **Turkey Trot Race** and **Star Slice Race** so far, each drawn with its game's
    own drawing (`tiles/draw.ts`, `dash/Board.tsx`, `parry/draw.ts`, `slinger/draw.ts`,
    `buzzybee/draw.ts`, `turkeytrot/draw.ts`, Star Slice's `PlayField.tsx`). Tiles Race keeps Tiles' 3 hearts, shown over the keys. Its runs start
    when each player taps Start, so lasting longest says nothing: it sets `byScore`, which
    counts tiles hit (not Tiles' points) and places by them alone, in or out. The last one in
    plays on until they've passed everyone else, and the TV and phones say how many they need. Dash Race sets
    `byScore` too: its monsters move only when you do, so standing still is safe. It counts Dungeon Dash's
    points (gold, and 100 a floor). A race has no boon picks: going down
    or clearing a wave gives a heart back, and Dash's floors come from the seed and the
    depth, so everyone gets the same ones. In Buzzy Bee every bee takes off at GO and a bump is
    out; it's trunks, not time (no clock, a 5 minute cap), and the TV shows everyone's bee in
    one meadow (`glide` in `shared/buzzybee.ts` moves only the meadow), drawn as wide as the stage so the trunks passed stay in view behind, each bee's name beside it and moved up or down where bees bunch up, never covering another (`placeTags`). One meadow rather than a lane each: the bees all fly the same course at the same height range, so lanes would only make each bee tiny. From trunk 25 the race's
    meadow speeds up and the trunks come closer, up to 1.35 times as fast and 0.8 as far apart
    by trunk 60 (`ramp`, `BUZZYBEE_OPTIONS`; by trunks passed, so every phone and the TV's
    `glide` agree); Buzzy Bee's own page never ramps. In Dash Race the TV draws the floors people are on from the seed (`dashFloor`, at most 4, the deepest), in a row or in rows, whichever makes them biggest, never overlapping, with everyone's picture and name on their square, and the leader's floor in gold. Everyone's monsters, gold and potions are their own, so phones stream what's left on their floor (`packLeft`, small enough for the stream's 200 bytes) and the TV shows them all (`dashSeen`): a monster that isn't in the same place for everyone on the floor has a dot in the color of each person it's after, and gold someone there has taken is faint until they all have. Star Slice Race is sudden death (one heart) with a
    steady sky that starts like level 4 and speeds up as it goes (`ramp`): stars, not time, so no clock. In Turkey Trot
    Race Fred sets off by himself at GO and one hit is out; everyone runs the same farm at the same speed, so the last
    one running wins (metres, no clock). The TV draws the farm from the seed (`glide` in `shared/turkeytrot.ts`) in a lane for
    each turkey (stacked, in two or three columns when that makes them bigger), each with its name and color; one that's hit stays down in its lane, the farm stopped where it fell.
  - **Puzzle race** (`puzzleRace`): everyone gets the same small puzzle from one seed; the
    server rebuilds it and checks each answer, so a win can't be faked. It ends once
    everyone but one has solved it (a duel at the first solve). **Waddles Race**
    (a 6×6 board, played as Waddles plays by default: tap for ×, double-tap for a penguin, a wrong
    penguin slips off and costs one of 3 lives, losing all three starts your board over, and super
    penguin is on for everyone: each penguin crosses off the squares it rules out; Undo and Clear
    as in Waddles, no Hint; the moves are `minigames/waddles-board.ts`), **Sudoku Race** (`sudoku`: a 6×6 Easy or Medium from Sudoku's maker;
    the answer is the filled grid; Sudoku's `Grid` in its own colors, `nf-look`, with no
    mistake limit), **Wordwood Race** (a 7×7 with 6 easy words across, down or diagonally
    down; the answer is each word's first and last letters; Wordwood's `Board` and
    `WordList`) and **Maki Race** (`maki`: a level like level 3, 4 kinds on an oval with
    4 seats; the answer is the taps, checked with `replay`; Maki Loop's `Board` and
    `BeltCount`, the 2x button, and Try again after a jam) so far. A puzzle not solved by
    time's up says so on the phone, and only a solve wins (the TV says "Nobody solved it!"
    otherwise, though the places still pay by how far along). A solved phone sends its answer
    until the race has it (again on reconnecting, and every few seconds), and keeps its go in
    `sessionStorage` while the race is on (`kits/saved.ts`), so a reload carries on.
  - **Watch** (`watchGame`): the TV shows something, phones answer, a few rounds. Each
    round is a moment to get ready, the show (the same for everyone, from the round's
    seed), the answer (after the show, or during it for a game whose answer is a moment
    in it, `answerDuring`), then the reveal: the right answer, everyone's answers and
    points. Points add up, most first. The right answer reaches no page before the
    reveal. Each page keeps one start for a round's show (`kits/watch-clock.ts`: the
    earliest view that knew it), so the views that keep coming after it (each answer brings
    one) don't move what the TV draws. In a duel the TV leaves room at the top for the
    duel's names. A game brings its question, scoring, the TV's `Show` and the phone's
    `Answer` (`src/games/quest/kits/watch.tsx`), and can show you your own answer on
    your phone at the reveal (`mine`; it and the points list's `label` get the answer's
    points too, for a game that says where they came from), and a game whose show the answer could be worked out from gives
    phones a `playerClue` instead (only TVs get the `clue`); the answer time and the
    reveal can be longer, or follow the question (`answerMs`, `revealMs`); a show that
    counts itself in can shorten "Round 2 of 3" (`readyMs`) and drop its 3, 2, 1 on the TV
    (`readyCount: false`), and a `Show` that says who's answered itself drops the kit's list
    beside it (`ownAnswered`). `Show` and `Answer` get the minigame's `stream`. **Stop the
    Clock** (`stopclock`): each show opens with a get-ready on the show's own timeline
    (`clockStage`): "Hold your button!" for 3 seconds, then Ready and Set a second each, and
    the TV's stopwatch starts at 0.00 on Go (`goAt`, `CLOCK_LEAD_MS` into the show; the show
    is the get-ready, the target and 3 seconds late), with a tick on Ready and Set and a
    higher note on Go (Quest's `playNote`, a real TV only). It counts up to a target (7 to 13
    seconds, longer each round), its digits vanish 3 seconds after Go, and everyone lets go
    of their button on the target. Phones say "Hold the button now!" until it's held, and
    stream it (`{ r: round, h: 1 }`, again every second) so the TV lights each face that's
    holding, then a check once they've let go. Each phone times its own hold from Go; letting
    go before Go or while the digits show asks you to hold again (`clockLetGo`), and pressing
    late is fine, still counted from Go. Within 0.1 seconds scores 5, then 3, 2 and 1 out to
    a second. At the reveal a timeline shows where everyone let go. **Count the Flock** (`flock`): goats bound across a meadow on the TV for
    about 6 seconds, and everyone types how many; 3 rounds of about 8, 15 and 25, with
    sheep (and a dog) that don't count from round 2. The flock (each runner's lane, way,
    speed and start) comes from the seed, every runner is wholly on screen for at least
    a second; the TV gets the paths, phones only which kinds ran, and no page the count. Exact scores 5, then 3, 2, 1 a
    step off (a step is a tenth of the flock). The reveal counts the goats off and puts
    the guesses on a number line; the art is `minigames/flock-art.tsx`. **Follow the
    Box** (`followbox`): a shell game with Quest's Box and a marble; the Boxes swap
    along arcs from the seed (the TV's clue is the start and the swaps, phones get only
    how many Boxes; `truth` is where it ends up), faster each round (5 swaps, then 8, then 11; the last round has 4 Boxes),
    and phones pick a numbered, colored spot (5 points, 1 or 2 more for a quick one).
    The TV draws it from `startAt`, so a late TV joins mid-shuffle. Over 12 players, the
    final totals are two columns. **Copycat** (`copycat`): the TV lights four marbles
    one at a time, each with its own shape and note, and phones tap the order back; the
    same pattern from the seed, 4, 6, 8 and then 10 lights. A point a light for the run
    before the first slip, +2 for all of it and +1 more for all of it quickly
    (`copycatQuickMs`: 1.8 seconds and 0.45 a light); the how-to says so. The reveal plays
    it again with everyone's face dropping off where they slipped, a bolt on those at the
    flag who were quick, and a key by the headline with what each part is worth; the
    points list beside it says "All 6" (with the bolt) or "4 of 6", and your phone says
    where your points came from ("All 6 right: 6 + 2 for all of it + 1 for quick") or
    what would have got more. The reveal works the parts out from the taps and the points
    (`copycatSplit`), so the view carries no times. So far.

  - **Live** (`liveGame`): a minigame with two sides that runs on the lead TV (`runsOn: 'tv'`)
    with phones as a stick and a button (`LivePad`). The game is a `LiveSim`, plain functions
    stepped 60 times a second from the view's seed; the TV draws it on a canvas and tells the
    rules its `hud` and who won (`run`, to the minigame's `runner`, which checks it). A TV that
    takes over mid-game starts it from the hud and the time so far.

  **Two sides** (`docs/quest.md`, "Two sides"; `shared/quest/sides.ts`, `tests/quest-sides.test.ts`):
  some rounds the colors of the spaces the pieces end on split them, for a minigame of one or two
  against everyone, or half against half. `takeSides` in `rules.ts` decides (`FREE_FOR_ALL` of the rounds are a free-for-all
  whatever the spaces say; sided minigames go round before one comes back), phase `sides` shows
  it on the TV, `split` keeps each piece's side and `mg.sides` who's on each by seat. A sided
  minigame has `sides` and neither `round` nor `duel`, gets its sides in `start`, and gives its
  places with `sidePlaces`. `paySides` pays by side (`SIDE_PAYOUT`). So far: **Troll Bridge**
  (`trollbridge`), **Saucer Attack** (`saucer`), **Hiding in the Herd** (`herd`), **Sleeping Giant**
  (`giant`), **Big Billy** (`billy`), **Round-Up** (`roundup`) and **Marble Jar** (`marblejar`), each
  with its rules in its own file's header.

  **Half against half** (`kits/pairs.ts`, `tests/quest-halves.test.ts`): the one-on-ones, the
  speed duels and Rock Paper Scissors, with each match red (always side `a`) against blue and the
  most matches winning. Each has `halves`, a second `Minigame` with the same id and screens,
  made by `asHalves` from its own words (a speed duel's `halves` in its options); `gameFor(id, sided)`
  in `rules.ts` picks between them, so anything there that runs a minigame goes through it. Its
  data and view have `pairs`, which is how the screens tell (`src/games/quest/kits/pairs.tsx` has
  the sides' count). With 3 or more pieces they're never a free-for-all round (`freeForAlls`);
  with 2, in duels and in The Library they play as before. Ties, uneven sides and leaving are in
  `pairs.ts`'s header.

  **Practice** is the whole room's, and it's the minigame just as a real round plays it, on
  the phones and the TV: on a minigame's intro card, anyone playing it taps **Practice**
  (`{ t: 'practice' }`; refused from anyone not in its lineup and outside the intro) and it
  starts (`practice` in the rules' data says who started it; the phase is `minigame`, with the
  run in `mg.data`, so messages, streams, music and every screen work as ever). All that
  shows it's practice is a **Practice mode** banner across the top (`Practice.tsx`): on every
  phone (`RoomPractice`), with **End practice** (`{ t: 'endPractice' }`, from anyone on a team
  or the host), and on the TV (`TvPracticeBanner`, where the round is said otherwise). When
  the run is over its places show for `PRACTICED_MS` (phase `practiced`; `last`, drawn by
  The Library's `TvResults` and `PracticeResults`), then the room is back on the intro card,
  ready marks as they were (`practiceEnd`: the lineup is checked again, and if everyone left
  is ready it starts), where they can practice again. No marbles, no minigame won, and the
  real one rolls a run of its own when it starts. While it's on, `ready`, `start` and `skip`
  are refused, and the host can still pause. `tests/quest.test.ts` practices every minigame.
  Practice used to be each phone's own run, with the TV left on the intro card; a room saved
  then reads as on the intro card (`upgrade`).

  **How to play** (`src/games/quest/howto.ts`): every minigame has `tips` (a few short,
  plain lines: how it ranks you and how to do well; `tests/quest-howto.test.ts` checks
  each has them). The intro card's **?** (`HowToPlay`) opens a dialog with its `how`, its
  `controls`, how places pay in Quest (`scoringLine`: doubled in the last rounds, a team's
  best place) and the tips. The TV's intro card has a how-to box along the bottom
  (`HowToBox` in `moments/MinigameIntro.tsx`) that goes through the same lines, a long
  `how` in parts (`inParts`), one every `HOWTO_STEP_MS` (5 seconds) with a fade, on the
  screens' clock so it holds while paused; with it there, the card's middle is smaller so
  it all fits a 1280×720 TV. The faces of who's ready wrap in even rows (12 is 6 and 6, not
  11 and 1: `moments/rows.ts`, `tests/quest-tv-fit.test.ts`). A minigame's icon is given
  `size-full` inside a box of the right size, never sized through its svgs, so icons made
  of several parts (Copycat's marbles, the hands, Waddles) stay in their square, here and
  in The Library. A new minigame brings its own `tips`.

  **The layers** (`tests/quest-structure.test.ts` checks them): the spec and the kits know
  no game; a minigame fits one game to a kit; `minigames/index.ts` lists them all (the ids
  come from it); only Quest's rules read the list; and no game imports Quest. So a game
  never needs to know it's in Quest: if Quest needs something from it, like Tiles'
  drawing, the game shares it as its own (`tiles/draw.ts`, `connect4/Plate.tsx`). To add a
  minigame: its rules in `shared/quest/minigames/<id>.ts`, its screens in
  `src/games/quest/minigames/<id>.tsx` (each its own download, fetched when Quest picks it),
  and a line in each `index`. `tests/quest-minigames.test.ts` plays every listed minigame to
  the end, as a round and a duel, with nobody playing and with someone leaving.
- **The Library** (`docs/quest.md`, "The Library"): the minigames on their own, to study up
  for a Quest, with nothing counting. It's a place, not a setting: the host's **Go to the
  Library**, under Settings on the pick card (`Pick.tsx`), sends `{ t: 'library' }` (refused
  from anyone else and outside the pick step), which opens it with **one person or more**
  (Full Quest's Start still needs 2; the activity's `players.min` stays 2 since Quest opens
  early) and a TV: everyone gets their own piece, up to 8, whatever the teams setting
  (`openLibrary`). Quest's settings stay the full Quest's. `library` in the data (`isLibrary`,
  and `library` in the view, which sends phones and the TV to its screens) is the pick
  step's teams and who was waiting, as they were when it opened; Back to Quest setup puts
  them back (`closeLibrary`; anyone who left is off theirs, anyone who joined picks like a
  newcomer). The Library was once a setting, `mode: 'library'`: `parseSettings` drops it
  (the rest kept), and `upgrade` reads a Library saved then, still open, as one now. Its phases are `library` (the list), then `wheel`, `intro` and
  `minigame` as in Quest, then `results` (the places, in `last`). The host's messages:
  `play` (an id, and `two` for a duel-only minigame, or two at random; `few` for who's against
  everyone; `halves` for Two sides, red against blue at random, from 4 people), `spin` (Quest's
  wheel, picking from every minigame that fits, unplayed first, `played` cycling as in
  `pickMinigame`), `again`, `menu`, `skip` (in the intro, back to the list) and `setup`
  (back to the pick step, `closeLibrary`). `libraryFit` says why a minigame doesn't fit how many are here
  (it greys out on phones and the TV). No marbles, no `sat`, and `result` never names a
  winner, so the room counts no wins and no history. People who join play the next
  minigame (`join` takes `ctx` for that); `libraryLineup` keeps an intro's lineup right as
  people come and go. Full Quest's round minigames still need 2 (`ROUND_LEAST`). The
  screens are `src/games/quest/Library.tsx` (`LibraryPhone`, `LibraryTv`, reusing
  `PhaseCard`, `MinigamePhone`, `MinigameTv` and the moments); `tests/quest-library.test.ts`.
  The TV's list is the title, one line under it, the room's code in the corner (once, as on
  every TV screen) and every minigame in three rows that share the height left, with who's
  here along the bottom.
  Practice there is full Quest's, with the same banners, and the host's Back to Quest setup
  waits for it to end; `tests/quest-library-screens.test.ts` renders the phones and TV to check.
  Every minigame but the sided ones (3 or more) takes one player (`players.min: 1`): a score race played alone
  runs until you're out or time's up (`alone` in `kits/race.ts`), a puzzle race until you've
  solved it, a speed duel against the computer.
- **People coming and going**: in the pick step, newcomers pick and leavers free their
  spot. After it, a latecomer joins at the next round (solo, a new piece with a free piece
  and color and the fewest marbles; in teams, the smallest team), and a piece whose people
  all left plays itself.
- **The TV keeps step with the game.** Each change adds events (a roll, a move, a space, a
  Box…), and `showMs` says how long the TV takes to show each; the rules start every wait
  from when the TV will have shown them all (`showUntil`), so phones never run ahead of the
  board. On the TV (`QuestTv` in `QuestPages.tsx`) `usePlayback` plays them in order: the
  die tumbling, goats hopping space by space (a bubble over the walking one counts down the
  spaces still to go as it touches down, `steps`; slides don't count; a TV that reloads
  mid-turn takes it from the game; `tests/quest-steps.test.ts`), what each space did,
  the counts in the standings moving as it happens. It keeps its own count of when it should
  have shown everything, as the rules do, and hurries only when it's behind that (it was away).
  Each game gets a TV of its own (`key` in `src/party/screens/quest.tsx`), since events
  count from 1 again after Play again. Letters and numbers on the board are drawn as
  paths, never HTML in a `<foreignObject>`: Safari can draw that in the wrong place.
  **How pieces move** (`board/motion.ts`, plain math; `board/usePieces.ts` draws them;
  `tests/quest-moves.test.ts`): a walk is one hop a space, `HOP_MS` each on one steady clock,
  along the way the board draws (the trail's curve, a straight corridor): a crouch, an arc
  with a stretch and a lean the way it's going, its shadow staying on the ground, and a
  squash as it lands. A move the rules mark `slide` glides the whole way back along the way
  in one go (the summit's slide down the trail, the short way; a rockslide back space by
  space), and `blown` (a gust) floats straight there through the air; both take
  `slideMs(legs)`, and the camera shows where the slide starts and ends. `showMs` gives a
  move exactly that and `MOVE_REST_MS` more (`movePlan`; the test plays whole games to check
  it). Pieces on one space stand side by side in the order they got there (the Box's space too, in front of the Box), and shuffle over
  smoothly (`SHUFFLE_MS`) to make room before one lands where it'll stand, and to close up
  after one leaves; lower ones are drawn in front by the ground under them. People who reduce
  motion get steps: no arcs, squash or shuffling. The big moments fill the screen (`moments/`): the round
  card, whose turn it is, the **minigame wheel** (`Wheel.tsx`; see below), a minigame's intro (who's ready), the duel's face-off, a Box
  bought (`BoxBought` with the Box opening, `box.tsx`), the payout (people who tie share a step, each with their own column and purse;
  a podium too wide for the screen shrinks to fit), and the final standings with any bonus Boxes (one card per award, everyone who tied for it
  sharing it, `awardGroups`; a tie for the win of more than 4 goes in smaller, even rows). The payout leaves the
  standings showing beside it: each person's marbles fall into their purse one by one, last place first and the winner
  last, and the purse's "+7" and their total in the standings tick up together as each lands (`moments/payoutPlan.ts`
  says when, well within `PAYOUT_MS`; `tests/quest-payout.test.ts`), then the rows slide to their new order. The TV's
  standings order and number places by the counts it has shown, so they never run ahead of the board, and rows slide
  rather than jump. Numbers that count up on the TV (here and in the party's finale) are JavaScript (`src/countUp.ts`),
  not a CSS counter, which Safari leaves on 0 until it's done; one shows its real total until its turn, never a 0. They're set in the map's scene (`moments/scene.tsx`: Goat Mountain
  at dusk, sunset over the Isles, space round the Station). On a map where the Box moves, the board then shows it drifting
  across the water to its new beach or beaming out and into its new room (`Delivery`). Sounds are made on the page (`sound.ts`), on until turned off.
  **Sounds on time** (`src/party/ahead.ts`, `cueLine.ts`, `tests/quest-sound-ahead.test.ts`): a sound whose moment is known
  (the die landing, each hop, what's at the end of a walk, the wheel's pegs and ding, a payout's marbles, a countdown's
  beeps, Copycat's lights, Stop the Clock's count) is asked for with `inMs` and set on the audio clock a little early. It
  makes up for the delay the browser reports, but never more than 45 ms of it (`outputLead` in `src/soundEngine.ts`): over
  AirPlay the picture may be late too, and sounds would come early. A pause, a mute or the page going takes back what
  hasn't played. A new sound with a known moment does the same; notes start at full in 3 ms, with no quiet lead-in.
  **Music** (`src/games/quest/music.ts`, `tests/music.test.ts`): the theme while everyone
  picks pieces and teams, carrying straight on into round 1's card, and for the final
  standings; Team Selection (`lobby`) in The Library's list, wheel and results; the map's song on the board, the wheel and the payout, and its
  final version (`mountain-final`…) in the last 3 rounds; a minigame's song quietly
  (`INTRO_VOLUME`, 40%) on its intro or a duel's face-off and full once it starts: score
  races `arcade`, puzzle races `puzzle`, speed duels and Rock Paper Scissors `showdown`,
  watch games `gameshow`, live ones `arcade`. Tiles Race, Quick Draw, Copycat and Stop the Clock play by ear,
  so they have none and keep the board's song quietly on their intro (`OWN`, where a
  minigame can get a song of its own). `questSoon` loads the next songs early.
  **Countdown alerts** (`src/party/countdown.ts`, `tests/party-countdown.test.ts`): every clock
  someone's choosing against (rolling, a fork, the Shop, the Box offer, the duel's pick of
  a rival) and the minigames' clocks on the TV (a race's time where it shows one, a watch
  game's answer time; not a speed duel's 3-second move clock) beep
  on the TV: a double beep at 10 seconds (skipped by a clock that starts under 10), a beep
  a second from 5 to 1, rising, and a buzz at 0 (`playCountdown`; a minigame's TV screen
  calls `useClockBeeps` from `minigames/types.tsx`). Each mark sounds once,
  however often the page draws; a page opened mid-countdown plays nothing it missed, one
  that slept plays only the latest, and a new view of the same clock doesn't repeat one. It
  goes by the screens' clock (`screenTimeout`), so it's silent while paused. The choosing
  phone buzzes at 10 and 5 (`buzzCountdown` in `QuestPages.tsx`: `navigator.vibrate`, off with the games'
  haptics switch) and its seconds pulse red for the last 5; phones never beep. A goat nobody
  holds gets none.
  **The camera** follows whose turn it is: on a turn the board zooms in (1.8×) on that goat, a little
  ahead of it down the way, and follows it as it hops; at a fork it shows the goat and every way's
  arrow and badge; while the Box is delivered it shows the trip; with no turn it eases back out to
  the whole map. It keeps what it shows clear of the header and the standings and never shows past
  the map's edges; people who reduce motion get cuts, only when the goat would leave the view. The
  framing is plain math (`board/camera.ts`, `tests/quest-camera.test.ts`); `board/useCamera.ts`
  glides between views on the board's `<g>`, so everything drawn in map units moves with it.
  While a turn waits on a choice (`choosingPhase`), anyone on its piece can zoom the TV out to the
  whole map and back from their phone (`LookButton` sends `{ t: 'look', wide }`): `turn.wide`, which
  the rules clear whenever the turn moves on (`decide`, `moved`) and which touches no clock, dice or
  event. The TV waits for the goat to get there first (`wideNow`), and hides the turn's ribbon and the
  Shop, Box offer and duel panels while it's out.
  **The minigame wheel:** the rules pick the round's minigame, then phase `wheel` gives the
  TV `WHEEL_MS` to spin a wheel of the minigames that fit onto it (`shared/quest/wheel.ts`:
  slices and spin from the round, the pick and the start, so every TV, even one opened
  mid-spin, shows the same). Phones learn the pick only when it lands and the intro starts.
  The host's "A different minigame" spins again, shorter (`WHEEL_AGAIN_MS`). People who
  reduce motion see it land without the spin.
- **The art** is drawn in code (`tests/quest-art.test.ts` checks it): the board
  (`board/`: each map's scene, its way between spaces, and the spaces, themed per map), the Box, marbles, dice and power-up cards (`box.tsx`, `marbles.tsx`,
  `dice.tsx`, `art.tsx`), and each team's piece, a token in its color with dark outlines on a little base, wearing
  the map's hat (`tokens.tsx`; the hats are `piece.tsx`; the 12 colors are `PIECE_COLORS`
  in `props.ts`, and the phone marks taken ones with a cross, not color alone). The board
  shows pieces only; minigames show people's own pictures, ringed in their team's color.

**Table games** (most of the turn-based type) are games for 2 to 4 seats played at a shared
**table** (`shared/table/`): online by a join code (`/<game>/<CODE>`, the same
kind of code as Mafia's), against computer players, or with friends passing one phone.
A game brings only its rules (`TableRules` in `shared/table/rules.ts`: deal, move, what
each seat may see, who moves now, how it ended, a clock, a computer player) and lists
them in `shared/table/games.ts`; the table (`shared/table/table.ts`) does the rest: the
lobby, seats (people or computer players at easy, medium or hard; a game whose rules set
`fill`, like Mahjong, starts with computer players in any seat still empty), the host's settings,
computer players moving the moment it's their turn, giving up (a 2-seat game goes to the
other seat; in a bigger one a computer player takes over and the person finishes last),
another game (everyone at the table asks; the seats move round so someone else goes
first), back to the lobby, closing, and records. The same code runs in one Durable Object
per table (a `GameVenue`, named by its code; `worker/table/`, in a venue: `worker/venue/`) and in the page for games on
this phone (`src/table/useTable.ts`). Each table game's API is `/api/<game>/` (open a
table, look up a code, its WebSocket, your unfinished tables, your record). Seats are
known by number; account ids never reach the page.

**Emotes** (`shared/emotes.ts`, `src/emotes/`) are reactions once a game is over, never during
one: at every table online, in Tack online and in party rooms. Twenty-three drawn for
this app (`icons.tsx`: flat shapes with no outlines, in colors that show on light and dark),
not system emoji, and nothing
to type, since the app is public. A React button
opens them. Tapping one floats it up the sides of everyone's screen like a live
stream's, a sticker with a white edge over the sender's goat (`EmoteFloats`; people who reduce
motion see it fade in place). With two players, yours go up the left and theirs up the right
(not on a TV). Only players send them (in a party, anyone seated), five at
once and then two a second (`EmoteLimit`, on the page and the server; more are dropped
quietly). A table and Tack also keep each player's last one beside their name until the
next game, for someone who opens it later. They never notify anyone, make a new version or
write to the database. A new emote goes in `EMOTES` and `ART`.

**Rune Duel** (`/runes`) is the first table game: wizards casting at once. Every wizard
still standing picks one rune in secret (attacks aimed at someone), and when the last
pick is in they all go off together: Spark, Frost (chills: less mana next round), Storm
(breaks a Ward; a Mirror throws it back), Ward, Mirror, Mend and Focus (more mana next
round, but hits do more). Two wizards duel; three or four fight a melee, every wizard for
themself. From round 12 the arena bites everyone, harder each round. Last standing wins;
wizards who fall in the same round share their place. Online tables may have a round
clock (anyone who hasn't picked Focuses). The rules and the computer wizards are in
`shared/runes.ts`; the pages in `src/games/runes/` (`Arena.tsx` is the board: cards,
the round's reveal, the hand of runes, the history). On one phone, a curtain hides each
pick until the next person says they're holding it, and everyone watches each round go
off together.

A table game's pages are mostly shared: `src/table/pages.tsx` builds its front page and
the online, computer and one-phone games from a `TableGameUi` (its name, board, settings
and how-to, and whether moves are secret), and `src/table/routes.tsx` maps its paths
(`src/table/paths.ts`: `/<game>`, the steps of starting a game at `/<game>/new`, `/<game>/new/computer`,
`/<game>/new/friends` and `/<game>/new/online`, `/<game>/play/computer/<foes>/<level>`,
`/<game>/play/friends/<players>`, `/<game>/<CODE>`). The front page has New game, your tables
(with the names of everyone else at each),
joining by a code and your record. Friends' names are kept on the phone for next time
(`src/table/names.ts`). `App.tsx` lists each
table game's pages in `TABLE_GAME_PAGES`. A new table game adds its rules, a `TableGameUi`
and its board, and the line in `App.tsx`.

**Orbit Artillery** (`/orbit`) is moons around planets: 2 to 4 gunners each aim one shot
in secret, then every
shot flies at once, bent by the planets' gravity. A direct hit does 34, landing near
a moon splashes it for up to 16; last moon standing wins. The planets move each game,
and after 20 turns each, the most health wins. Online tables may have a turn clock (a
missed turn fires nothing). The rules, the shot's flight and the computer gunners are
`shared/orbit.ts`; the pages are `src/games/orbit/` (`Field.tsx` is the board). The
flight is worked out once, by the rules, and the page only replays its path.
Aiming is an arrow from your moon with a handle: its direction is the angle, its distance
the power (`aiming.ts` turns one into the other). Dragging anywhere on the field moves the
handle; a finger moves it by as much as the finger moves, so it never hides the handle,
and a mouse click away from the handle puts it there. Under the field (beside it on wide
screens), held buttons turn the shot and change its power a little at a time; the arrow
keys do the same (Shift for bigger steps) and Enter fires. The guide shows the start of
the shot as fading dots, and your last shot stays on the field, faint.

**Tidepool** (`/tidepool`) is two players taking turns on a hex rock pool, 11 shells a
side (Coral starts at the bottom, Pearl at the top) and two rocks that move each game. A
move slides one shell, or a straight line of 2 or 3, one step: along the line it may
shove fewer of the other side's shells (2 push 1, 3 push 1 or 2; rocks and your own
shells stop a shove), sideways only into empty cells. Shove 4 into the sea to win; after
80 moves, fewer lost wins (the same is a draw). Online tables may have a move clock (run
out and your move is skipped). The rules and the computer players (a look-ahead search:
1, 2 or 3 moves deep) are `shared/tidepool.ts`; the board is `src/games/tidepool/Pool.tsx`
(tap shells, then an arrow; moves that arrive together slide in one after another).

**Skyfleet** (`/skyfleet`) is two fleets of airships (Flagship, Frigate, Scout: health,
speed, gun range and sight in `SHIPS`) on an 8 × 10 sky with mirrored cloud banks. Each
side sees only what its ships see; a ship in a cloud only from right next to it. A turn
is: move one ship, then fire one ship at any cell in range, seen or not; a shot hits
every enemy in that cell for 1. Everyone hears every shot (where from, where it landed,
what it hit and sank). Sink the whole fleet to win; after 30 turns each, the most health
left wins. It's made to be played slowly online (the turn clock is off, 1 minute or 5);
on one phone a curtain goes up between turns, since each side's view is secret. `view`
hides every enemy ship your fleet can't see (watchers see none until the end), and the
computer captains play from that same view, never the whole state (a test checks it).
The rules are `shared/skyfleet.ts`; the map is `src/games/skyfleet/SkyMap.tsx`, drawn
with your own fleet at the bottom.

**Heist Night** (`/heist`) is co-op: 2 to 4 thieves (computer crewmates can fill seats)
crack a museum vault and get the gem out of the door, winning or losing together (all
first or all last in the records). Four roles are dealt round the crew, some holding two:
the Lookout sees the guards and where they'll look next, the Hacker sees cameras and
loops one by ending a round next to it, the Safecracker knows the vault and cracks it in
2 rounds (then carries the gem), the Fixer sees pressure plates and disarms one from
next door. Everyone sees the walls, the crew, and a guard within 2 rooms. Each thief can
drop one ping a round (danger or go) for the crew to see. Everyone picks a step in
secret; then the crew moves, plates go off, roles do their thing, guards step, and being
seen raises the alarm (once a round; each plate once more). The alarm full (5) or dawn
(round 30) loses; giving up calls it off for everyone. The rules and the crewmates (who
plan from their own view and the pings, like a person) are `shared/heist.ts`; the board
is `src/games/heist/Museum.tsx`.

**Four Crowns** (`/crowns`) is 2 to 4 kingdoms on a 7 × 7 realm: fields, four lakes, eight
towns (1 crown each), a castle in each corner (1 crown; a kingdom raises armies at its own)
and the throne in the middle (2 crowns). A crown belongs to whoever's army stood on it
last. Each round every kingdom gives each army an order in secret (hold, march to a land
next door, or support one), and when all are in they happen at once: an army is 1 plus
its supports; the strongest army into a land takes it and destroys the one there, a tie
bounces, and an attack on a supporter cuts its support (`adjudicate`). Every 2 rounds a
kingdom holding its castle raises armies, up to 3 more than its crowns. After 12 rounds
the most crowns wins (then armies). With three, the kingdom between the other two starts
with an extra army. Online tables may have a round clock (none, 2 minutes or a day, for a
slow war): armies without orders hold. The rules and the computer kingdoms (greedy on
easy and medium; hard tries several plans against guesses at everyone else's) are
`shared/crowns.ts`; the board is `src/games/crowns/Realm.tsx`, turned so your castle is
bottom left. The kingdoms are Ruby, Sapphire, Emerald and Topaz, by seat.

**Mahjong** (`/mahjong`; its id is `mahjong`) is Hong Kong Mahjong for four, a table game:
online by a join code (up to four people, each on their own phone), against three computer
players, or 2 to 4 friends passing one phone. It's always four seats: the rules set `fill`,
so seats nobody sits in get a medium computer player when the host starts (the host can
add easy or hard ones in the lobby first). 144 tiles: Characters, Dots and Bamboo 1 to 9,
the four winds and three dragons, and the eight flowers and seasons (a setting can leave
them out), set aside when drawn for a tile from the back of the wall. On your turn you
draw, then throw a tile; anyone can claim a thrown tile for a pung, a kong or a win, and
the next player for a chow. Only seats with something to claim are asked, and nobody is
told who is deciding. Ties go win, then pung or kong, then chow; two wins on one tile go
to the first seat after the thrower. Adding the fourth tile to a melded pung can be robbed
by anyone it would let win. A win is four sets and a pair, seven pairs or thirteen orphans,
scored in faan (`FAAN` in `shared/mahjong.ts`, up to a limit of 10) with at least the table's
minimum (0, 1 or 3; 1 by default); the thrower pays double the hand's points, and a
self-drawn win is paid by all three. A game is one hand, the East round or East and South:
the dealer stays on after a win of their own or a drawn hand, and a round ends when every
seat has dealt (at most 12 hands a round). Each hand ends with everyone's tiles, the faan
and the points, and Next hand. Optional clock (relaxed or quick): out of time, a turn throws
the tile just drawn and a claim passes. The rules and computer players (they count how far
a hand is from ready and the tiles still unseen; hard also keeps scoring tiles and plays
safe against a player with three sets out) are `shared/mahjong.ts`; the pages are
`src/games/mahjong/` (`MahjongPages.tsx`, the table `Board.tsx`, the tiles drawn in code in
`Tile.tsx`: an ivory face on a jade back, with each suited tile's number in its corner). A
view's `turns` only ever goes up, so passing one phone knows when to show the curtain.

**Connect 4** (`/connect4`) is two players dropping discs in a board of 7 columns and 6
rows; the first to line up 4 wins, and a full board is a draw. One drop can finish more
than one line, and all of them light up. Out of time, a disc drops in a random open
column. The rules and computer players are `shared/connect4.ts` (hard searches as deep as
a set number of positions allows: a count, not a clock, since time stands still inside a
Worker's request); the board is `src/games/connect4/Board.tsx`, where a whole column is the
button. A tap picks a column and **Send**, top right, drops the disc; the Auto-send switch
beside it (only a lightning bolt on phones) makes one tap do both, kept on the phone and off to
start with. Filler and Dots and Boxes have the same two controls (`src/table/send.tsx`; each
game remembers its own switch). Quest's speed versions have their own boards and always play on one tap.

**Filler** (`/filler`) is two players flooding a board of six colors from opposite corners.
A move picks a color: your whole patch turns that color and takes every tile of it that
touches. You can't pick your own color or the other player's. The first to own more than
half the board wins; a full board split evenly is a draw, and after 6 moves in a row that
take nothing, the most tiles wins. No two touching tiles start the same color. A table
online can be 8 × 7 or 10 × 9. Out of time, a random color is picked. The rules and
computer players are `shared/filler.ts`; the board is `src/games/filler/Board.tsx` (each
color has its own symbol, in `candy.tsx`). Your corner is always bottom left and your score
on the left: the second player's page turns the board half round (`flip`), except when
passing one phone, where it stays put. A tap on a color or a tile picks it and shows what it
would take; **Send** plays it (or Auto-send, as in Connect 4). Going first helps, so a rematch swaps who does.

**Dots and Boxes** (`/dots`) is two players drawing lines between dots. Closing a box makes
it yours and you go again, so `toAct` stays on you and the other player isn't told it's
their turn until it is. It plays to the last line; most boxes wins, and the same is a draw.
A table online can be 4, 5 or 6 boxes a side. Out of time, a random line is drawn. The
rules and computer players are `shared/dots.ts` (hard counts chains, leaves the last boxes
of one to keep control, and searches the endgame); the board is `src/games/dots/Board.tsx`:
a tap picks a line and **Send** draws it (or Auto-send, as in Connect 4), and a run of
boxes replays line by line.

**Pen Pals** (`/penpals`) is two people sharing a book: one picks a word of three (worth
1, 2 or 3) or writes their own (worth 2) and draws it, the other has three guesses (`GUESSES`), then they swap. It never
ends. A solved drawing grows the pair's streak; giving up or running out of guesses ends it.
Hints cost nothing, and the same guess twice counts once. An artist's own
words go fourth in the drawing's `words`; a guess at them needs every word that matters, in
any order (`saysIt`).
It isn't a table game: the rules are `shared/penpals/game.ts` and everything goes through
`/api/penpals/` (`worker/penpals/api.ts`), saved in D1 (migration `0042`; `0043` added a `note` column nothing uses now).

- **The guesser's page never gets the word** (or the word list, or the drawing before it's
  sent): `view()` leaves them out, and tests check the API's answers. Notifications never
  say it either. The words themselves (`words.ts`) are only in the Worker, never the page.
- Every request checks the person is one of the book's two. A book still waiting for
  someone shows its link's holder only who sent it; the first to join gets it.
- Each move names its drawing (`n`), and saves only if nothing changed since it was read
  (`save()` in `store.ts`), so a double tap counts once.
- `PenPalsLive`, a small Durable Object per book, only passes strokes between open pages
  and tells them "changed", so they fetch again. It keeps nothing. An artist's own page is
  the only place an unsent drawing is saved (`storage.ts`).
- Finished drawings stay in the pair's sketchbook until one of them deletes one.

**Goat Sumo** (`/sumo`) is two goats in a shrinking ring, live on one phone laid flat
between two players (`/sumo/play/friend`: the bottom half of the screen is Red's button,
the top half, upside down, Blue's; A and L on a keyboard), or one player against the
computer's goat (`/sumo/play/<easy|medium|hard>`). Each goat's arrow keeps turning; hold
to stop it and wind up, let go to charge that way. Goats bounce apart (heavier and faster
shoves harder); a goat whose middle leaves the ring loses the round, both at once scores
for nobody. The ring shrinks after 5 seconds, and a golden clover now and then makes the
goat that eats it heavy and big for 6 seconds. First to 3 rounds. The rules, physics and
the computer goat are `shared/sumo.ts`; the page draws on a canvas
(`src/games/sumo/SumoPages.tsx`). It keeps nothing, on the phone or the server.
On a touch screen it starts full screen (`PlayFrame.tsx`), so a quick tap never scrolls
the page; the button beside Pause leaves it.

**36 Questions** (`/questions`) is a conversation game for two people on one phone: take
turns reading a question out, and both answer it. A deck is three sets of questions that
go a little deeper each set, then a closing moment (some with a timer). Two ways to get a
deck: one of six ready-made packs of 36 (`shared/questions/packs.ts`: The Classic, First
Dates, Partners, Old Friends, Family, Just for Fun; 12, 24 or all 36 of them), or the deck
maker (`/questions/make`), which deals a fresh deck from a few choices: who you are to
each other, the mood (playful to heartfelt), how deep to go, any topics, and how many
(`shared/questions/generate.ts`: question templates tagged by topic, depth, tone and who
they suit, with a slot filled from a list, dealt by a seed so the same choices and seed
always give the same deck). In a made deck, New question swaps one for another of the
same depth. The questions are our own, in the spirit of the psychology study, none copied
from it. It runs offline: no AI, nothing on the server. The game (`/questions/play`)
fills the screen with no scrolling: one card at a time, whose turn it is, and Back and
Next (or arrow keys, or a swipe). Face each other turns each question to its reader when
the phone lies flat between them. The deck, names and step are kept on the phone
(`deck.ts` is the game; `src/games/questions/`).

**20 Questions** (`/twenty`) is the guessing game: one person thinks of an animal, a
person, a place, a food or a thing, and the rest have twenty yes-or-no questions to guess
it. Three ways to play, each filling the screen with no scrolling: **Pass the phone**
(`/twenty/play`, 2 to 8 players): the thinker picks a kind of thing, can ask for an idea
and can write it down (shown at the end), then the others ask out loud and the thinker taps
Yes, No, Sometimes or Not sure; a guess uses one of the twenty too, a right guess scores
the guesser a point and twenty without one scores the thinker, and thinking passes round
the table (`shared/twenty/friends.ts`). **Stump the phone** (`/twenty/phone`): you think,
the phone asks (`solver.ts`: it weighs everything it knows by your answers, forgiving a
wrong one, asks the question that splits what's left most evenly, and guesses once one
thing stands clear; if you stump it, tell it what it was and it shows where your answers
and its own differed). **Read the phone's mind** (`/twenty/solo`): the phone picks
something and you ask from its list of questions, then type a guess (`solo.ts`). What the
phone knows is `shared/twenty/things.ts`: about 85 questions and over 200 things, each
written as the questions it says yes (or sometimes) to. Add a thing there; the tests check
every thing can be told apart and guessed within twenty. It runs offline: no AI, nothing
on the server.

**Emberwild** (`/ember`) is a game of tribes on a hex map: you against 1 to 3 computer
tribes (easy, normal or hard), on one phone, saved there after every move. Each tribe
starts with a capital and a Spear; cities earn stars each turn, spent on units, techs and
working the land (picking berries, hunting, fishing, farms, mines, lumber camps, markets,
shrines), which grows a city; each new level gives a pick of two rewards. A unit that
ends a turn on a village or an enemy city can take it. Combat goes by attack, defense,
health and where the defender stands (forest, hill, city, walls). 16 techs in a tree of
four, from each tribe's own first one; units on water fight as rafts or longships. Fog
of war hides what you haven't seen; after 30 turns the best score wins, unless one tribe
takes everyone's cities first. The rules are `shared/ember/game.ts` (no React; the map is
`map.ts`, the grid `hex.ts`, the numbers `data.ts`), and the computer's play is `ai.ts`.
The page (`/ember/play`, `PlayScreen.tsx`) is laid out like phone strategy games: the
map fills it (drag, pinch, scroll or +/− to zoom; arrow keys and Enter with a keyboard),
a bar on top shows score, turn and stars, and round buttons along the bottom open the
tribes and the tech tree, jump to the next unit that can still act (N) and end the turn
(E; a second press when units can still act). Tapping a tile brings up a card (a sheet
from the bottom on a phone, at the bottom left on a laptop) with round action buttons and
their prices; tapping one you can't afford says why. Units glide between tiles, damage
floats up, and the other tribes' turns play back on the map (`runComputers` takes a
watcher for this), then the next turn drops in. The tests play whole games between
computer tribes.

**Chalice** (`/chalice`) is real chess in 3, 4 or 5 dimensions: king, queen, rook,
bishop, knight and pawns, with check, checkmate and stalemate. 3D is Raumschach (Ferdinand
Maack, 1907; 5×5×5, 20 pieces a side) with bishops where its unicorns stood; 4D uses the
4×4×4×4 board of Hyperchess and TessChess (32 pieces a side); 5D, which no one has written
down with real pieces, carries the same rules to a 4×4×4×4×4 board (1024 squares, 64 a
side). X runs across; every other direction is forward. Rooks slide along one direction,
bishops along two at once, queens along any straight line (any number of directions the
same distance), kings step one square any of those ways, knights jump 2 and 1. Pawns step
forward along any direction but X and take one forward and one along X (Raumschach's
rule); no double step, en passant or castling. A pawn on the row the enemy king starts on
(the far end of every forward direction, as TessChess has it) becomes a queen. Draws:
stalemate, only kings left, 50 moves each without a capture or pawn move, or a third
repetition (`seen` keeps position numbers since the last capture or pawn move). Each
side's camp is the corner where every forward coordinate is 0 or 1 (`ROWS` in
`shared/chalice/rules.ts` lists the back rows); Garnet mirrors Gold on the forward
directions only, so the kings face each other. Two people on one phone, or you against the
computer (easy, normal, hard), saved on the phone after every move; saves from before the
change (`v: 1`) are dropped. The computer (`ai.ts`) is an alpha-beta search with a node
budget that lets the king be taken inside the search instead of sorting out check move by
move; hard thinks about half a second on a laptop. The page draws the board flat as small
boards (X across, Y down) placed side by side and in rows for Z and W, and in blocks for V
(`layout.ts` picks wide, tall or, in 5D, blocks two by two, whichever gives bigger squares;
"Bigger squares" zooms and scrolls). Each direction has a color, and a tapped piece's lines
light up in them; dots and rings show its legal moves, and a king in check glows red with
the checking pieces outlined. Keys: arrows move inside a small board, with Shift from board
to board, with Alt from block to block; Enter picks and moves, Escape lets go. The tests
check every piece's moves and check against a slow brute-force version in all three
dimensions, mate, stalemate and the draws, and play games between computers.

**Gambit Grove** (`/gambit`) is a chess teacher, on one phone and offline once loaded. Its
id and address are `gambit`; its theme is `grove`. Everything thinks with our own engine
(`shared/gambit/engine.ts`: a 0x88 board, alpha-beta with a transposition table,
quiescence, null moves and a time or node limit; the tests check its move generator with
perft counts), in a Web Worker (`src/games/gambit/engine.worker.ts`, `useEngine.ts`, which
falls back to the page). Its parts:

- **Coaches** (`/gambit/play/<coach>`, `shared/gambit/bots.ts`): Pip, Clover, Hazel, Juno,
  Bruno and Old Wren, Beginner to Expert. The weak ones score every move a ply or two deep
  and add noise (and Pip sometimes plays any move); Bruno and Old Wren search for 0.7 and
  1.8 seconds, with a little variety in the opening. Pick White, Black or Random and how
  much the coach talks (every move, only slips, or nothing).
- **The board** (`src/games/gambit/Board.tsx`): tap a piece and it stays picked, with
  its moves shown, until you tap a square, tap it again or tap elsewhere; or drag it (a
  press that travels more than a few pixels). Against a coach you can **premove** while it
  thinks: pick a piece and a square and they show in blue; it plays the moment your turn
  comes if it's legal then (a pawn reaching the end becomes a queen), and tapping an
  empty square or right-clicking drops it. Which squares you can premove to come from
  how the piece moves on an empty board (`shared/gambit/premove.ts`).
- **The coach** (`shared/gambit/coach.ts`): after each of your moves it searches the best
  move and your move, grades yours by the drop in winning chances (Best, Excellent, Good,
  Inaccuracy, Mistake, Blunder) and says why in plain words: what your move does, or what
  the punishing reply does (forks, pins, skewers, discovered attacks, loose pieces, mates),
  and what was better; plus a habit tip now and then. Show me draws the better move (green)
  beside yours (red). Hint comes in three steps (the idea, the piece, the move), Plan
  suggests up to three aims (threats against you, development, castling, loose pieces,
  open files), Undo takes back your last move. A finished game shows your accuracy, the
  grades and the key moments; tap any move in the list to look back at it.
- **Lessons** (`/gambit/lessons/<id>`, `shared/gambit/lessons.ts`): 13, on basics,
  tactics, strategy and endgames. Each is short reads, positions to solve (the first move
  is checked, then a scripted reply and your next move; any immediate mate counts), and
  for endgames a position to play out against the engine (mate, or make a queen, within a
  number of moves). The tests check every answer is the engine's choice, or for habits
  that every listed answer is a reasonable move.
- **Puzzles** (`shared/gambit/puzzles.json`, `puzzles.ts`): ours, made by
  `tools/make-gambit-puzzles.ts` from games the engine played against itself: a position
  becomes a puzzle when a slip leaves the other side one clear way to win (each solving
  move must beat every other by a wide margin, or mate). Each starts with the slip, shown
  as it's played. **Today's puzzle** (`/gambit/today`) is the same for everyone each day
  (rated 900 to 1900, in the file's shuffled order, starting over after the last) and
  keeps a streak; the **trainer** (`/gambit/puzzles`, or `/gambit/puzzles/<theme>`) picks
  puzzles near your rating (Elo-style, from 1000) and not seen lately. To make more, run
  the tool with a few seeds side by side, then merge (see the top of the file); merging
  works out every puzzle's themes again.
- **Progress** is an account save, `gambit` (`shared/gambit/save.ts`): lessons finished,
  days solved (and solved first try), the trainer's rating and counts, and your record
  against each coach. A game in progress (one per coach), the puzzles seen lately and the
  settings stay on the phone, each person's own (`src/games/gambit/storage.ts`).

**Pulse** (`/pulse`) is a rhythm game. A ring of eight pads sits round the middle of a
dark disc; notes fly out from the middle along eight spokes, and you tap a pad as its note
reaches it. Diamonds are holds (keep the pad down to the end of the tail), and gold notes
joined by an arc are pairs, to hit together. Touch picks a pad by the angle round the
middle (several fingers, and sliding from pad to pad, work); on a keyboard the pads are
W E D C X Z A Q (the keys around S, from the top, clockwise) or the number pad around 5,
and Space pauses. There are three songs, all written for the game as patterns in
`shared/pulse/songs.ts` (melody, bass, chords, drums per section); `compose()` turns one
into notes, and the page synthesizes them once into an AudioBuffer with an
OfflineAudioContext (`src/games/pulse/audio.ts`): no audio files. The charts come from the
same notes (`shared/pulse/chart.ts`): four levels a song (easy, normal, hard, master),
with rules for the grid, the gap between notes, holds, how far the lane jumps and pairs,
and a 1–15 level from notes per second. Judging (`shared/pulse/play.ts`) is ±45 ms
perfect, ±90 great, ±135 good, holds judged at the press and finished at the end; the
score is out of 1,000,000 (90% accuracy, 10% best combo) with grades S+ to D. Timing runs
on the AudioContext's clock: each tap's event time becomes the time being heard
(`heardAt`, from getOutputTimestamp), less the player's offset, which `/pulse/timing`
measures from taps to a click track. Pausing stops the song; carrying on goes back three
seconds with a 3, 2, 1. Best scores are an account save (`shared/pulse/save.ts`): kept for
each person on the phone, and in their account once they're signed in. The tests check the songs, that
the charts get harder level by level, and the judging.

**Tiles** (`/tiles`) is a piano-keys arcade game: four lanes of keys scroll down, and you tap the lane of each dark tile, lowest first (or use D F J K). Each tile you tap plays the next note of the chosen song, made with Web Audio: no sound files. The songs are public-domain tunes in `src/games/tiles/songs.ts`: Ode to Joy first (the default), then Twinkle Twinkle Little Star, Für Elise, Canon in D, Minuet in G, In the Hall of the Mountain King, The Entertainer and Greensleeves. Notes are synthesized in `src/games/tiles/notes.ts`. Pick a song above the keys; the choice is kept on the phone (`games:tiles:song`), and an unknown or missing value falls back to Ode to Joy. Switching songs starts the new tune from its first note. The rules are `shared/tiles.ts`; the page is `src/games/tiles/TilesPlay.tsx`.

**Star Slice** (`/starslice`; its id is `starslice`) is a slicing game in a night sky.
Stars are tossed up from the bottom; drag across them (or tap one) to slice them, with a
finger or a mouse. A comet counts 2 and a smiling moon 3. You get 3 hearts: slicing a
grumpy rock costs one, and so does a star that falls off the bottom. Levels keep coming
(`shared/starslice/levels.ts`): the first 12 stay as they shipped, then later ones are
made from the level number, each needing more stars, with more in the air at once,
thrown faster, and more rocks, with those numbers capped so a high level stays playable.
There is no last level. Finishing one opens the next (`/starslice/<n>`; a level
not open yet says so). The home list shows levels up through the next one you can play,
plus locked ones ahead. Escape or P pauses, and so does leaving the page. The rules
(`shared/starslice/game.ts`) are plain TypeScript in field units (100 × 160) run on a
seeded generator, so the same seed always tosses the same sky; each go rolls a new one.
`createGame` also takes other ways to play a level (`GameOptions`): `endless` (past the
target, until the hearts run out), `steadySky` (the tosses from their own generator, so
slicing doesn't change what comes next), `hearts` (1 for sudden death) and `ramp` (every
so many seconds the sky plays like the next level, keeps one more in the air every 15
seconds, and tosses closer together, down to half the gap), for Quest's Star Slice Race;
without them a level plays as it always has.
`PlayField.tsx` runs their clock and draws them on a canvas inside a `Fit` the field's
shape, in full screen play like the arcade games. The sky is night in both modes.
It came from a builder's request as its own app and moved here before it shipped. Its
**leaderboard** (`/starslice/leaderboard`, and the short one on its page) is how many levels
each signed-in person has finished, a tie to whoever got there first. A level done opens
the drawer with its top 3 and you. The board keeps a count past the old 12.

**Beacon** (`/beacon`) is a tower game with gear, loadouts and upgrades between runs. A
lighthouse stands on a rock in the middle of a dark sea and shoots by itself at the nearest
shades in reach; shades come in from every side in waves: wisps, darts, brutes, spitters
that stop and shoot, swarms, husks (armored: bolts do 35%, the lance, burning and Storm do
full damage), wardens (stop at a distance and halve damage to shades near them, Storm
aside), splitters (burst into four shards), a Leviathan every 10th Endless wave and the Maw
(spills swarms) every 30th. Each one sunk drops sparks. Two ways to play: the
**campaign** (`/beacon/campaign`, `/beacon/level/<n>`), whose levels keep coming: the
first 20 in four chapters stay as they shipped, then later ones are made from the level
number, each a
set number of waves ending with its last wave cleared, with up to 3 stars for the light
left (a star opens the next level; new stars pay sparks). There is no last campaign
level. **Endless**
(`/beacon/play`), waves until the light goes out, with a bonus for each new best wave. In a
run nothing is pressed: everything fights on its own, and abilities go off when they would
help (`wouldHelp` in the rules); the strip under the sea only shows them charging.
Between runs you spend sparks in the **Armory** (`/beacon/armory`) on gear
(`shared/beacon/gear.ts`), levelled up to 10 and opened by campaign level or
Endless wave: 5 lenses (one at a time: Bolt, Chain lightning, Frost, Ember burning,
Lance through a line), 6 abilities (2 slots, a 3rd to buy: Flare, Storm, Tide freezes all,
Ward blocks hits, Surge fires faster, Kindle heals) and 8 augments, defenses that fight by
themselves (1 slot, 2 more to buy: Sentries, towers round the rock that shoot; Thorn Reef, a
ring that hurts what crosses it; Halo, orbs circling close; Kite, fliers on a wide circle
that shoot; Seawall, a ring that holds shades back until it breaks, then rebuilds; Sea
Mines, a ring of mines that blow up and are laid again; Mortar, shells at the thickest
crowd; Storm Spire, chain lightning at the furthest shade). Augments replaced charms
(buffs); a save that bought charms gets every spark back once, and keeps its slots,
and in the **Workshop** (`/beacon/workshop`) on 12 upgrades in three branches (Light:
power, speed, reach, Glint, Prism; Rock: Stone, Mend, Shell, Focus (abilities; its id is
still `flare`); Sparks: Bounty, Tribute, Luck), some opening at a wave or level reached.
Each level's briefing lists its shades and the gear that suits them
(`shared/beacon/campaign.ts`). The run page (`BeaconPlay.tsx`) has full screen play,
pause (P or Escape, and leaving the page), 1×, 2× and 3× speed and sound on or off. The
rules (`shared/beacon/rules.ts`) are plain TypeScript on a seeded generator, ticking 60
times a second: stats from upgrades, gear and loadout, waves and rosters, targeting, the
lenses, abilities and augments, and `autoplay()`, which the tests use to check that a fresh
lighthouse clears level 1 but not level 20, falls in the first Endless waves, and gets
further run after run with upgrades. Sparks are banked every 2 seconds, so closing the
page keeps what was earned. Progress is an account save (`shared/beacon/save.ts`): kept for
each person on the phone, and in their account once they're signed in.

**Gatecrash** (`/gatecrash`; its id is `gatecrash`) is a gate runner. A band of archers
marches up a road on its own; drag left and right (or hold ← → or A D) to steer it through
one gate in each row. Gates add, take away, multiply or divide the band, blue when they'd
grow it now and red when they'd shrink it. The archers shoot ahead all the time: gates
with a target grow by one for every 3 hits, crates break open for coins or archers, and
bandit crowds charge and fight one for one unless shot down first. Spikes and a swinging
blade cost the archers who stand in them. At the end the Gatekeeper takes as many archers
as its number; more archers than that wins, and more left over means more stars. Levels
keep coming (`shared/gatecrash/levels.ts`), made from the level number so every phone
gets the same road; the first 40 stay as they shipped, and there is no last level. Each
is tuned so the computer wins it by picking well and loses it by picking badly, with the
Gatekeeper set from how big a good run gets. The home list shows every level up through
the next one you can play, plus some locked ones ahead, and grows as you win. Every run,
won or lost, earns coins for three upgrades (a bigger band at the start, harder arrows,
more coins; `progress.ts`) on the front page and on the end card of a lost run. The rules (`game.ts`) are plain TypeScript in road units on a
fixed 60 a second step; `PlayField.tsx` runs them and `draw.ts` draws the road on a canvas
from behind the band, inside a `Fit`, in full screen play like the arcade games. Escape or
P pauses, and so does leaving the page.

**Night Shift** (`/nightshift`; its id is `nightshift`) is a side-on tower heist, played alone.
A fox burglar lands on a tower's roof and works down to the street: elevators (stand by a
shaft and its car comes to your floor; walk in and hold up or down to ride, walk out at any
floor), lit doors with a blueprint behind each (up at one goes in), and watchbots that step
out of the plain doors on the fox's floor, never on the roof, and shoot high or low. Duck
under high shots, jump over low ones; standing shoots high, ducking shoots low (under a
ducking bot), and a jump shot can drop a lamp on a bot and put the lights out, when bots
slow down and miss more. With every blueprint the street door opens, for a bonus that's
bigger the quicker it was. A run is tower after tower until the last life goes: each one is
made from the run's seed (`shared/nightshift/tower.ts`), taller (10 floors, then 2 more each
time, to 26) with more blueprints and quicker bots. Its shafts form a chain from the roof
to the street, each overlapping the next, so every tower can be finished; the tests check
that on hundreds of seeds. The rules (`shared/nightshift/game.ts`) are plain TypeScript on a
fixed 60 a second step; `PlayField.tsx` runs them and `draw.ts` draws the tower on a
canvas, with a map of the floors still holding blueprints at its right edge, inside a `Fit`,
in full screen play. A pad under the tower does what the keys do on a phone. Escape or P
pauses, and so does leaving the page. The best score and furthest tower are an account save
(`nightshift`); a run left part way counts toward them too. It has no leaderboard yet.

**Puppy Patch** (`/puppatch`; its id is `puppatch`) is a merge tower-defense of baby puppies, played alone.
Each level is a short backyard: a dirt path from a spawn gate to the Cozy Doghouse, with garden spots
snug beside the path. Puppies sit on the spots, bark at squirrels, chipmunks, raccoons and hedgehogs,
and chip locked baskets that hold new breeds. Two pups of the same breed and level merge, up to 6.
Call a Puppy spends Treats. Clear every wave to finish the level; leftover doghouse HP earns 1–3 stars.
The first 12 levels are named yards; later levels keep coming, cycling the path layouts. `/puppatch`
lists the levels, `/puppatch/<n>` plays level n full screen, and `/puppatch/leaderboard` (`/today`) is
the arcade best-run board. Progress (unlocked level, stars, scores) stays on the phone under
`games:puppatch:v2:progress`. The rules are `shared/puppatch.ts` and the layouts `shared/puppatch-levels.ts`.

**Turkey Trot** (`/turkeytrot`; its id is `turkeytrot`) is an endless runner, played alone:
Fred, a chubby turkey, runs right across an autumn farm by himself, slowly speeding up
from a gentle start to a fast cap. Tap the field, hold the **Jump** button under it, or press Space or ↑ to jump: holding it jumps
higher, and letting go early cuts the jump short. Hold ↓, swipe down and hold, or hold the
**Duck** button under the field to duck; down in the air drops him fast. Hay bales, fences
and pumpkins come singly or in little rows, with tall hay stacks too, spaced by the speed
(the faster he runs, the further apart: `minGap`), so every one can be cleared. From 150 m
hawks fly at three heights (`HAWK_LIFTS`): jump the low ones, duck (or jump) the middle
ones, run under the high ones. One hit ends the run; Space, ↑ or Enter starts the next.
The score is the distance in metres, counting up top right with your best beside it and
flashing (with a chime) every 100 m. It's day or night with the phone's light or dark
mode, and from 700 m, every 700 m, it flips to the other for 200 m (`flipOf` in `draw.ts`;
by distance, so everyone sees it at the same place). Fred's speed goes by distance, not
by anything you press, and the course comes from the run's seed, so a seed is the same
farm for everyone; `tests/turkeytrot.test.ts` runs a bot on many seeds to check every
course can be run. The rules are `shared/turkeytrot.ts` (plain TypeScript on a fixed 120
a second step, no React); the page is `src/games/turkeytrot/` (`TurkeyTrotPlay.tsx`,
the canvas drawing `draw.ts`, the keys, taps and swipes `controls.ts`, the Duck (left) and
Jump (right) buttons and the hint before a run `parts.tsx`, sounds `sound.ts`, the icon). It's an arcade game:
its runs go to its own table, `turkeytrot_scores` (migration `0040`), with the
obstacles cleared as how far it reached. Its theme is `harvest`.

**Conductor** (`/conductor`; its id is `conductor`) is train tracks crossing each other,
played alone, after the train mode (Rail Rush) of the old phone game Traffic Rush, with its
own name, maps and pictures. `/conductor` picks a map and `/conductor/<map>` plays it.
Trains drive in by themselves, each with a **signal** blinking at the edge first
(`WARNING`). **Tap** one to stop it for a moment (`HOLD`): a ring on it runs down, then it
goes again; another tap lets it go early. **Swipe** one the way it's going to speed it up
until it's stopped. Two trains meeting ends the run, and the score is how many got across.
Trains on the same track never hit each other: the one behind slows down.

- Five **maps** (`shared/conductor-maps.ts`), all open from the start: Clover Meadow, Red
  Mesa (tunnels), Horseshoe Harbor (lines that turn back, and a bridge), Spiral Peak (a
  loop over itself) and Grand Central (the hard one). A track is a smooth curve through a
  few points and runs one way, picked by the seed. Four or five are open at the start, and each
  other one opens at so many trains across (`opensAt`); its cleared ground shows before.
- A **bridge** keeps the two tracks on it apart; any other crossing can crash. A **hill**
  is only a picture: trains in its tunnel show faintly, and no crossing is inside one.
- Four kinds of train (`KINDS`), by speed and length: shunters, locals, expresses and
  long, slow freights. Each looks different in shape as well as color. Trains come closer
  together and run a little faster as the score goes up (`heat`).
- On a keyboard each track has a number, shown where its trains come in when there's a
  mouse: it stops the first train on the track or lets it go, and with Shift speeds it up.
- The rules are `shared/conductor.ts` (a fixed 120 a second step, no React). Each car is a
  box that turns with the track, so what crashes is what you see touch.
- `tests/conductor.test.ts` checks every map is fair (angles, bends, room at the edges,
  nothing hidden) and has a bot play it: careful play gets far and doing nothing doesn't.
  Run it after changing a map, speed or timing (`SHOW=1` prints the bot's scores).
- **A new map**: its id in `CONDUCTOR_MAPS` and name in `ARCADE_NAMES` (`shared/arcade.ts`),
  its tracks in `MAPS`, its colors in `LANDS` (`src/games/conductor/draw.ts`), and its best
  in `BEST_SAVES`, `SAVE_IDS`, `SAVE_KEYS`, `SAVE_SPECS` and `src/tutorial/seen.ts`.
- To the arcade code each map is a game of its own (`conductor-<map>`), with its own best
  and leaderboard at `/conductor/<map>/leaderboard` (`arcadePath`). Runs go to
  `conductor_scores` (migration `0041`), a point a train, so the score and how far it
  reached are the same number. Its theme is `railway`.

**Lowstar** (`/lowstar`; its id is `lowstar`) is a squad battler with summons, played
alone. A squad of four heroes climbs a tower whose floors keep coming, a boss every tenth floor. The first 100 floors stay as they shipped. Fights
take turns by speed (`shared/lowstar/battle.ts`: whoever's gauge runs out first moves; the
line along the top shows who's next). The squad shares skill points: a basic hit earns
one, a skill spends one. Hits and turns charge each hero's ultimate, which can cut in
whenever a hero is choosing. Monsters have a guard that only elements they're weak to
crack; a broken guard pushes the monster back, deals extra damage and adds its element's
effect (burn, shock, freeze, delay, cracked armor, slow). Auto plays the squad's turns.
A hero who falls is hurt and sits out the next 3 floors, or comes back early for gold;
when every hero is hurt the squad rests a floor for free. Crystals, earned on floors,
summon heroes (`save.ts`): 30 heroes from 1 to 5 stars, a 4-star at least every 10 pulls
and a sure 5-star by the 40th. Copies make a hero stronger (echoes) and give star shards;
gold levels heroes up, and shards raise any hero to 5 stars. Floors also drop trinkets,
one worn per hero. Everything is earned in the game; nothing costs real money. The
heroes, monsters, bosses and regions are in `data.ts`, the floors in `tower.ts`, all
drawn in code (`art.tsx`). The save is an account save: kept for each person on the
phone, and in their account once they're signed in.

**Goat Royale** (`/royale`) is a live brawl for up to 4 goats on a floating island. A
stick runs; holding the butt button winds up (the goat slows down; a full charge takes
0.7 seconds) and letting go charges the way it faces. A goat rammed by a charge flies, the
further the dizzier it is (each hit adds to its %, shown over its head); bumps just
shove; charging into a rock bonks yourself. Fall off and lose one of 3 lives (the last
goat to ram you within 5 seconds gets the knock-out); you come back in the middle, safe
for a moment and clear-headed. The island crumbles from 40 seconds in, and a golden
clover makes a goat big and heavy for 6 seconds. Last goat standing wins; at 2½ minutes,
most lives, then knock-outs. Two ways to play:

- **Party mode: a big screen and phones**, in a Webecke Party room. The front page's
  **Start a party** (`StartParty` in `RoyalePages.tsx`, `useOpenParty('royale')`; signed
  out, it asks you to sign in) opens a room with Goat Royale picked, and you're its host.
  Put the room on a TV (type the code on the TV's front page, then This screen is the TV);
  up to 4 people join on their phones at games.webecke.dev with the code. The host's phone
  sets the computer goats (off, easy, medium or hard) for empty spots and starts it; the
  lead TV runs the brawl and draws it, and each phone is a stick and a BUTT button
  (`shared/royale-activity.ts`, its screens in `RoyaleParty.tsx`; see Webecke Party). Party
  mode's own TV and controller pages, its venue kind and its API are gone: an old
  `/royale/<CODE>` or `/royale/<CODE>/tv` link goes to wherever its code is now
  (`CodeForward`), or says it's gone.
- **Here** (`/royale/play/<1-3>/<level>`): you against 1 to 3 computer goats, with touch
  controls on a phone, WASD or the arrows and Space on a keyboard, or a game controller;
  another controller that presses a button takes over a computer goat.

The rules and the computer goats (they get between a goat and the middle, then ram it
toward the edge; harder ones wind up just enough and dodge) are `shared/royale.ts`; the goats'
colors are `shared/royale-online.ts`. The pages are `src/games/royale/`: `RoyalePages.tsx`
(the front page and a brawl here), `RoyaleParty.tsx` (its screens in a party room),
`useBrawl.ts` (runs a brawl at 120 steps a second and draws it), `draw.ts` (the canvas) and
`controls.tsx` (the touch pad, keyboard and controllers). Nothing is recorded.

**Rang Riot** (`/rangriot`) is a boomerang brawl for up to 6 critters (Fox, Frog, Owl, Seal,
Bunny and Bee) in big top-down arenas, an original game in the spirit of couch party
brawlers. The stick runs and aims; **RANG** tapped swipes up close (it hits, and knocks
throws and shots away), held winds up and let go throws the way you face, further the
longer it's held. The boomerang flies out, comes back, and is caught to throw again; tap
RANG while it's out to call it back. One stuck on a wall drops (walk over it, or it comes
back to your hand after 6 seconds). **DASH** is a burst that hops over pits and traps;
**FIRE** shoots a ranged power-up. One hit and you're out of the round; the last critter
standing scores, and the first to 3, 5 or 7 points wins. Six arenas (`shared/rangriot/maps.ts`:
Sun Court, Twin Isles, Hedge Maze, Lantern Market, Frostbite Bowl, Portal Works), each
written as its left half and mirrored so both sides are fair, with walls, pits, ice,
crates (they break and can drop power-ups) and portals that take critters, boomerangs and
shots across, keeping their way; a returning boomerang takes a portal when that's quicker.
Power-ups: triple, giant and seeker boomerangs (for the round), a pebble sling, spark
bolts (they bounce, and can hit you) and bramble traps for FIRE, a bubble shield (one hit)
and quick feet. From 45 seconds in, the floor falls away from the edges inward. The camera
zooms to fit the critters still in. Two ways to play:

- **Here** (`/rangriot/play`): a setup screen (who's playing, computer critters and their
  level, the arena or a mix, points to win, kept on the phone as `games:rangriot:v1:setup`),
  then the match. Two people can share a keyboard (WASD side and IJKL or arrows side; U
  joins the second), each game controller joins with any button, and a phone gets touch
  controls. Sound can be turned off (`games:rangriot:v1:sound`).
- **Party mode** is a Webecke Party room with Rang Riot picked (see Webecke Party above).
  The front page's **Start a party** button (signed in; signed out it offers sign-in) opens
  one and goes to it. Put the room on a TV, which runs the match; up to 6 people join on
  their phones at the front page with the room's code (the phone is a stick with RANG, DASH
  and FIRE), and computer critters fill empty spots. The host's phone sets it up and starts
  it, and can pick another game after. Its own old party mode, with its own TV and phone
  pages, is gone: old links (`/rangriot/<CODE>/tv`, `/rangriot/<CODE>`) go to wherever
  their code is now (`CodeForward`).

The rules are `shared/rangriot/rules.ts`, the computer critters `bots.ts` (they dodge, fetch,
walk the shortest way, portals included, and lead their throws; harder ones look more often
and aim better), the critters' colors `online.ts`, and Rang Riot in a party room
`activity.ts`. The pages are `src/games/rangriot/`. Nothing is recorded.

**Bannerfall** (`/bannerfall`; its id is `bannerfall`) is a live battle of knights for
1 to 4 people, an original game in the style of two-castle tug-of-war games. Blue's keep is
at the bottom of a tall field, Red's at the top, each with two towers set well back from
the middle (`TOWER_Y`), and across the middle runs a river (or a gorge, or a chasm) with
narrow bridges over it, always one in the middle. Each player builds a **deck** of six
cards and holds a **hand** of four in battle (`DECK_SIZE`, `HAND_SIZE`, shuffled with the
battle's seed); playing a card sends it to the back of the deck and brings up the next.
A player drags a card onto their own side, behind their deploy line, and lets go (or taps a
card, then the field). Each troop takes the crossing nearest where it was dropped
(`laneOf`), then goes for the nearest enemy tower still standing, and only then the keep
(`goalOf`, `wayTo`), fighting what it meets. **Fallen towers stay down** (they don't heal or
rebuild). A player can tap one of their own troops and give it an **order**: Hold a spot
(stand there, fight what comes in reach), Defend a spot (go after anyone within `DEFEND_R`
of it, then come back) or Attack a spot (march there, then on to the towers); March clears
the order. Knock down the enemy keep to win. Gold comes in at the same rate for every
player, computer players too (`INCOME`; more after 3 and 5 minutes; after 7, walls take
triple damage, so no battle stalls). Each player's **army** has room for only so many
troops (`ARMY_CAP`, counted by each troop's `supply`: a squire takes 1, a champion 5), shown
beside their gold; a full army can't send more until some fall.
The eleven cards (`shared/bannerfall/troops.ts`, each with a `role` and the dearer ones a
`special`): squire, archer, pikeman (braces: a charge doesn't stun it), knight (its charge
hits two and a half times as hard and stuns), friar (heals every friend near it at once),
sapper (blows a tower nearly down), shieldbearer (takes 30% from arrows, stones and tower
shots, and friends just behind it half), barricade (stakes that never move; enemies near
stop to hack through), mangonel (outranges towers), battering ram (only goes for towers and
the keep, never fights troops) and champion (friends near it hit a quarter harder). Each
side has two powers on a timer: a catapult (aim it anywhere) and a rally horn (the whole
side faster and stronger for a while). Towers and keeps shoot anyone near. A side may have
two players: both drop troops anywhere on their side, each with their own gold, deck and
one power (left: catapult, right: rally).

- **Maps** (`shared/bannerfall/maps.ts`): six, the same both ways round, each with three
  crossings (a middle bridge and one each side, or fords at the edges on Ember Pass):
  plain bridges, a muddy market bridge with footbridges, the millstream, a half-frozen
  river with an icy middle bridge, a gorge with spiked bridges and a rope bridge, a chasm
  with one bridge and fords. Troops find their way on a grid (`flowTo`, worked out once per
  map and goal; mud and ice count longer). The tests check every spot a player can drop a
  troop has a way to the enemy keep, and only over a crossing.
- **The rules** (`shared/bannerfall/game.ts`) run at 20 steps a second, the same on every
  page from a seed (each other step goes through troops the other way round, so neither
  side always strikes first). **Computer players** (`ai.ts`: Easy, Normal, Hard, Warlord)
  think inside `step` and play from a hand like a person. Normal and up save gold and send
  a push of up to three cards over one crossing (the toughest in front, the ones that shoot
  or heal behind), mostly at the weakest enemy tower; any of them drops troops in front of
  anything that's crossed to their side, and barricades in its way; harder ones answer what
  they see with the card that beats it and use their powers well.
- **Campaign** (`campaign.ts`): twelve battles against the Ashen Banner (Red), most
  unlocking a card, with up to 3 stars (win, half the keep left, within the time). Stars
  earn honor for the **forge**, which adds 12% health and strength a level (up to 3) in the
  campaign and for one person against the computer. **Decks and forge**
  (`/bannerfall/troops`) keeps three decks (`decks`, `deck`; `loadout` is always the one
  played) and the deck builder: every card with its cost, army room, role, special and
  bars for health, damage, speed and reach.
- **Here** (`/bannerfall/battle`, `/bannerfall/together`): any map, one on one or two on
  two, each seat a person or a computer player. Blue's people play from the bottom of the
  screen, Red's from bars turned round at the top (a tablet lying flat works best).
  Several people can drag at once (each finger is its own drag). Keyboard for one person:
  1–4 pick a card, then click the field or Q W E to drop at a crossing; click a troop, then
  H, D or A and click the spot (M marches); C catapult, V horn, Esc pauses.
- **Online** is a Webecke Party room: the front page's **Start a party** (signed in) opens
  one with Bannerfall picked (`useOpenParty('bannerfall')`), and everyone joins with its
  code at games.webecke.dev. The room's rules are `shared/bannerfall/activity.ts`, its
  screens `src/games/bannerfall/BannerfallParty.tsx`. First everyone **picks a seat**: Blue
  or Red, and two on two the left half (the catapult) or the right (the rally horn). A seat
  holds one person; anyone may move to an empty one or stand up, and someone who leaves
  frees theirs. The host can switch one on one and two on two (three or four always play
  two on two), seat whoever's still standing, and starts once everyone has a seat; computer
  players at the host's level take the empty seats. Then everyone picks a deck (20 seconds,
  or until all are ready), then the battle. One player's page (the room's runner) runs it
  (`src/games/bannerfall/engine.ts`) and streams a snap ten times a second
  (`shared/bannerfall/online.ts`); the others' asks stream to it. A Red player sees the
  field turned round, their keep at the bottom. The old online lobby (its own venue kind and
  `/api/bannerfall/`) is gone; an old `/bannerfall/<CODE>` link forwards to wherever its
  code is now (`CodeForward`).

The battle screen is `src/games/bannerfall/Battle.tsx` (the canvas and each player's bar of
cards and the order row for a picked troop) and `draw.ts` (the field). Campaign stars,
forge levels, the decks and wins are an account save (`bannerfall`). There's no leaderboard and no sound yet.

**Sol & Nox** (`/solnox`; its id is `solnox`) is a platformer for pairs, an original game
in the style of two-character co-op platformers: **Sol** (day) and **Nox** (night) each
need the other to reach the end. Sol wades through sun pools and stands on light bridges;
Nox wades through shadow pools and stands on shadow bridges; each one's pool is deadly to
the other and each falls through the other's bridges (you can jump up through your own,
and through wooden ledges). Brambles and thorn beetles are deadly to both. Levers (down
at one pulls it) and plates (held only while someone stands on them) open gates and move
lifts; two levers on one gate or lift work like a stairwell light, so either flips it
(`wantsOn`). Springs throw you high and platforms drift back and forth. Touching a flag
is a **checkpoint** for the team: someone who dies comes back alone at the team's
furthest flag after 0.9 seconds. A level is done when Sol stands in the sun door and Nox
in the moon door. Ten levels so far (`shared/solnox/levels.ts`), drawn as rows of
characters (`level.ts` says what each is). The last five are long and need the pair at
every step: crossed lanes, a tower of hoists, a ferry, locks where each lever moves two
gates, and all of it at once. `tests/solnox-pair.ts` plays each one as a pair with the
real physics (a plate is down only while the partner really stands on it), and the tests
fail if they can't reach their doors, if a gem, flag, plate or lever is out of reach, or
if they can get stuck. So a room a gate can shut someone in needs something deadly to
them, which sends them back to the team's last flag. `climb` counts a tower's flags from
the bottom up.

It plays on a phone or with a keyboard, and people on both can share a level.

**On a phone** (`touch.tsx`, wherever a finger is the main pointer) the controls are like
Undertow's: touch and drag anywhere on the level and a stick appears under your thumb
(left and right walk; dragging past its edge pulls it along, so turning round is a small
move), with **Jump** (hold it to go higher) and **Lever** (lit when one's in reach) bottom
right. Someone with both characters also gets a **Switch** button, named for the other
one, that hands them the stick; the one left behind stands still, so they hold down a
plate. The camera follows whoever the stick moves (`framePhone`), with ground under the
level for the buttons, until a key is pressed. A level starts full screen on a phone, with
its gems, falls and time in the top bar. Keys still work on a tablet with a keyboard.

Two ways to play:

- **On this screen** (`/solnox/play/<n>`): two on one keyboard, Sol on W A S D and Nox on
  the arrows, or one person on a phone, switching between them.
- **Online, each on your own phone or computer**, in a Webecke Party room: the front page's
  online card opens one with Sol & Nox picked (`useOpenParty('solnox')`; signed out, it
  asks you to sign in), and everyone joins at the front page with its code. The host picks
  the level in its settings. Up to **four teams**, each a Sol and a Nox: first everyone
  **picks a seat** in the room, and you pick your partner by sitting beside them (a seat
  holds one person; anyone may move to an empty one or stand up; someone who leaves frees
  theirs; someone alone on a team may take both seats and play both, on one keyboard or a phone). The
  host starts the level once every team with anyone in it is whole; anyone not sitting
  watches it. Every team plays the same level at once, so they can race or help each
  other (anyone stands on anyone's plate). Each team is day and night in its own shades:
  Sunflower & Midnight, Bumblebee & Indigo, Marigold & Twilight, Lemon & Lavender
  (`TEAM_COLORS` in `shared/solnox/online.ts`). The level ends when every team is through
  its doors; the fastest team wins. The host's level card then has **Next level** (none
  after the last) and **Play it again**, both with the same teams: they send `pick` with
  the seats in the settings, and the level starts at once if everyone playing still has
  their seat and every team is whole; otherwise (someone new, or a partner gone) the seat
  step comes first with those seats kept. Everyone else's card says only "Level done" (and
  "That was the last level." after the last), and the TV too.
  The room's own Play again, and a start from the lobby, pick seats again.
- Sol & Nox's own online rooms (its venue kind, `/api/solnox/`, its lobby) are gone. Old
  links to `/solnox/<CODE>` forward to wherever the code is now (`CodeForward`).

**How it plays online** (like moving your own body while the building manager owns the
switches): each page runs its own character's physics at 120 steps a second
(`shared/solnox/physics.ts`) and streams where it is 15 times a second; the room's rules
(`shared/solnox/activity.ts`) pass that to everyone else, press plates from it, and are
the only ones that flip levers, give gems, move checkpoints, count falls and finish teams,
each checked against where that player last said they were. It sends the world whenever it
changes (`shared/solnox/world.ts`). Gates, lifts, drifting platforms and beetles are worked
out from the time since the level started, so every page draws them in the same place
without being told. Other players are drawn 110 ms behind, smoothed between what arrived.
The pages are `src/games/solnox/`. Nothing is recorded.

Waddles has **leaderboards**, called **leader birds** on the page (the code, file names
and comments say leaderboard; only what people see, and the `/leaderbird` addresses,
say leader bird), for anyone signed in:
fastest on each level, fastest on each day's puzzle, and the highest level each person
has beaten. Waddles' page shows today's puzzle's, then the furthest one; each round's shows under the game.
**Every solve of a round is a try** (an attempt, in the code), numbered in the order
they were played, with super penguin or without. A try gets a time if it was in 3-lives
mode without a hint, however many lives were lost (Hint warns first); a Relaxed or hinted
one gets none but still counts as a try. A day's puzzle takes tries only while its day is
open. Every solved level counts toward furthest. A time board shows each person's
**first try**, or (**Best try**, the default on the page) their first try and, when a
later try was faster, that one too as a second row (each row says which try it was). It
shows every run, with super penguin times marked, or only **organic** ones (without it). Someone whose first try used super penguin isn't on
the organic first-try board. Each time shows the lives left (as fish). The furthest board
shows the lives left on the first try at each person's furthest level. Times, and when each
solve was played, come from the phone's clock.

**Skull King** (`/skullking`) is a score tracker for Skull King, the
pirate trick-taking card game, played with a real deck: the phone does the math and keeps
the scorecard. It uses the game's name only to say what it scores; its look, art and
layout are its own, with none of the publisher's card art or logos. **New game** (`/skullking/new`) takes 2 to 12
names in seating order (names from earlier games are offered), who deals first, the
scoring (**Classic**, or **Rascal** with an optional **Cannonball**), bonus points, the **cards you're using** and the
rounds: the rulebook's plans (Standard 1 to 10, Even Keeled, Skip to the Brawl,
Swift-n-Salty, Broadside Barrage, Whirlpool, Past Your Bedtime) or your own. When
the deck can't give everyone 10, the biggest hands repeat what it can (`cardCap`): 8 players get
9 from the box, 9 get all 10 with the whole expansion pack, and 12 get 7. The expansion's 7s
(−5) and 8s (+5) count only on an exact bid, with Rascal scoring too (`EXACT_ONLY`).

The **cards you're using** (`Sets` in `shared/skullking.ts`) are a checkbox for each optional
card: the Kraken, White Whale, loot and the pirates' powers from the box, and each of the
expansion pack's, with one to check that whole pack. Everything else follows from them: how many
cards can be dealt, which bonuses there are to enter and how many of each, loot partners,
Rascal of Roatan's bet, how many tricks nobody can win, and which cards the guide shows. With
2 players the Wild 15, the 0/14s and Walk the Plank are left out, as the rulebook says, and
Graybeard's ghost gets a row for the tricks he won (`Round.ghost`): he plays the third hand
the rulebook deals, with no bid, score, seat or place in the deal. The
game (`/skullking/play`) is two steps a round: everyone's **bid**, then the **tricks** each
took, with a **Bonuses** sheet per player (14s, captures, loot partners, the bet) and a
count of tricks nobody won. It won't score a round until the tricks add up to the cards
dealt (less any lost) and the bonuses fit the deck (one black 14, one Skull King, two
mermaids…), and each row shows what the player scores as you go. After each round a card
shows the points and the new places; **Fix it** takes the round back. The standings and
the **scorecard** (every round's points, bid/tricks under them) sit under the round on a
phone and beside it from `lg`; tap a scored round to fix it, and the totals follow. The
menu renames players, undoes the last round, ends the game early or throws it away. After
the last round come the final standings (each player's bids made, bonuses and best round)
and **Same crew again**. The rules are `shared/skullking.ts` (the scoring is the current
rulebook's, written out at its top); the game, the last 20 finished games, the names and
the last setup stay on the phone (`src/games/skullking/storage.ts`).

**Share** on the game opens a **room** (signed in; `src/games/skullking/room.tsx`): anyone with
its six-letter code, typed in any join box or by its link (`/skullking/<CODE>`), watches the
score live without signing in (`Watch.tsx`). The phone keeping score is still where the game
lives: it sends the whole game to the room after every change and each time it reconnects,
so scoring works with no signal and the room catches up. Only the person who opened the
room can change it. It stays open from one game to the next, until it's closed, its game is
thrown away, or a day goes by with no change. Bids show to watchers once they're all in.

**How the cards work** (`/skullking/cards`, and in the game's menu and on the watching page;
`Cards.tsx`) says what wins a trick, what a lead does, and what every card does, the
expansion pack's too, with a box to find one. Opened from a game, it starts with only the
cards in it. Each card has a picture (`cardart.tsx`) with the real card's border color, corner
badge and subject, so people can match it to the one in their hand. They're **our own
drawings**: never use the publisher's art, which is copyrighted. It's from the publisher's rulebooks and FAQ
(grandpabecksgames.com), in our own words; check there before changing it. Its bonus points
come from `shared/skullking.ts`.

**A page open across a deploy moves onto the new build.** A deploy replaces the page's files
and restarts every game's Durable Object, so a phone or TV left open through one would run
old screens against new rules and can't fetch its old lazy-loaded files: a game that won't
load, or a blank screen. So the page asks which build is live (`GET /api/build`,
`worker/build.ts`: the main script `index.html` names) when its game connection comes back
after a drop, when it's shown again, when a download fails and when a game or minigame it
doesn't know turns up, and reloads if it isn't that one (`src/build.ts`). Seats survive a
reload. A party TV waits for the game on to end before a routine reload (`holdReloads`),
unless something is broken or new; and since browsers allow full screen only after a press,
a page that was full screen shows "Press any button for full screen" after it reloads
(`src/components/BackToFullscreen.tsx`), and any button, a remote's OK included, puts it
back. If anything on a page still breaks, `ErrorScreen`
(`src/components/ErrorScreen.tsx`, around the whole app) shows "Getting the newest version…"
and reloads, never a blank page; after 3 reloads in 5 minutes it says something went wrong,
with Reload and Front page.

## Run it

```bash
npm run dev      # sets up the local database, runs the Worker and Vite; open http://localhost:5173
npm test         # the games' rules, the leaderboard API (on real SQLite) and the Worker
npm run build    # typecheck + build, as CI does
```

You're signed in locally as the fake user in `.dev.vars` (made from `.dev.vars.example`
on first run). Set it to `anonymous` to see the app signed out.

## Where things go

| Path | What |
| --- | --- |
| `src/App.tsx` | The pages: which path shows what |
| `src/router.tsx` | A tiny router: `usePath()`, `navigate()`, `Link` |
| `src/Hub.tsx` | The front page: the gold bar to join any game by its code (`JoinBar`, an Enter code button that opens `CodeDialog`) and Start a party under it, Your games, Favorites, Today, Popular games, then All games: search, Who's playing? and a section for each game type; every tile has a star and says how many play |
| `src/favorites.ts`, `shared/favorites.ts` | Favorites: the account save's rules (`shared/`), and `useFavorites()`, which every star and the front page share |
| `src/components/FavoriteStar.tsx` | The favorite star: `HeaderStar` (in the header on every game's page, with a short note after each tap) and `TileStar` (on the front page's tiles) |
| `shared/seats.ts`, `worker/seats.ts` | Seats in every online game where people take turns: which games keep them and where each is (`SEAT_PATHS`), the rows a game writes as it saves (`seatStatements`), `GET /api/seats` for Your games, and `GET /api/seats/people` for who you played with last |
| `worker/turns.ts`, `src/components/TurnPings.tsx` | Turn notifications: who hears what when a seat gets the move or a game ends, and sending them; the "Tell me when it's my turn" switch |
| `worker/invite.ts`, `src/components/PlayWith.tsx` | Playing someone you know: checking who a page invites, and the picker: people you played with lately, or a search |
| `shared/emotes.ts`, `src/emotes/` | Emotes: the set and the limit; the drawings (`icons.tsx`), the buttons and what floats up the screen (`Emotes.tsx`) |
| `src/components/Setup.tsx` | The steps of starting a turn-based game, shared by Tack and the table games: the step frame, choice tiles and the three ways to play |
| `src/games/players.ts` | How many play (`playersLabel`), the front page's sections (`byType`): each type's games by the most people who can play at once (`players.max`), ties in `shared/games.ts`' order, and the Who's playing? filter (`suits`) |
| `src/games/index.ts` | Every game as the page shows it (name, tagline, a few words for its tile (`hook`), icon, how many play, theme, and a daily puzzle (`daily`)), keyed by its id, and each game type's icon (`TYPE_ICONS`), so TypeScript checks none is missing; `GAMES` is them in `shared/games.ts`' order |
| `src/games/birdle/` | Birdle's pages, the egg board and keyboard (`Nest.tsx`), the bird art and icon, stats, and what it saves on the phone. Its play page loads lazily, so the word lists only download when someone plays |
| `src/games/tack/` | Tack's pages (`TackPages.tsx` lists them; they load lazily): the front page (`Home.tsx`), the new-game steps (`NewGame.tsx`), a game on this phone (`LocalPlay.tsx`), an online game (`OnlinePlay.tsx`) and records. Also the board (`Board.tsx`, with the phone zoom), the chalk drawing kit (`chalk.tsx`), the computers' names and faces (`computers.tsx`), the computer's Web Worker and hook, its live connection to an online game (`useGameSocket.ts`), and what it keeps on the phone |
| `src/games/mafia/` | Mafia's pages (`MafiaPages.tsx`; they load lazily): the front page (its Host button opens a party room), and its party room screens (`PartyMafia.tsx`). Also the game on screen (`MafiaGame.tsx`: the stage, the town, the host's tools), the room's TV (`TvGame.tsx`, with its full-screen moments in `Curtain.tsx`), the setup (`Lobby.tsx`), each phase (`Play.tsx`), practice against the computer (`Practice.tsx`), the art and skyline (`art.tsx`), its words (`words.ts`: death lines, night questions, the narration), sound and voice (`sound.ts`) |
| `src/table/` | What every table game's pages share: `send.tsx` (Send and the Auto-send switch, for Connect 4, Filler and Dots and Boxes), `useTable.ts` (a table online, or run on this phone) and `parts.tsx` (the page frame, lobby, seats, invite, game over, the pass-the-phone curtain, open a table, your tables, your record), `pages.tsx` (a table game's pages, built from its `TableGameUi`), `setup.tsx` (starting a game, step by step), `names.ts` (friends' names, kept on the phone), and `paths.ts` and `routes.tsx` (its addresses and which page each is) |
| `src/games/runes/` | Rune Duel's pages (`RunesPages.tsx`; they load lazily), the arena (`Arena.tsx`) and the art (`art.tsx`: rune glyphs, icon, sigil) |
| `src/games/rounds/` | Rounds' pages (`RoundsPages.tsx`; they load lazily): the front page, playing a case or a shift (the swipe deck and meters), the debrief, the shift summary and writing a case. Also the portraits, meter icons and icon (`art.tsx`) and what it keeps on the phone (`storage.ts`) |
| `src/games/sumo/` | Goat Sumo's pages and canvas (`SumoPages.tsx`) and icon |
| `src/games/questions/` | 36 Questions' pages (`QuestionsPages.tsx`; they load lazily): the front page, the deck maker and the game. Also how the cards work (`Cards.tsx`), sharing the score (`room.tsx`) and watching one (`Watch.tsx`), the icon (`art.tsx`) and what it keeps on the phone (`storage.ts`) |
| `src/games/ember/` | Emberwild's pages (`EmberPages.tsx`; they load lazily): the front page, and the game (`PlayScreen.tsx`: the bars, cards, tech tree and turn playback). Also the map (`Board.tsx`), the art, all shapes (`art.tsx`), and what it keeps on the phone (`storage.ts`) |
| `src/games/gambit/` | Gambit Grove's pages (each loads lazily): the front page (`Home.tsx`), a game against a coach (`PlayPage.tsx`), a lesson (`LessonPage.tsx`), today's puzzle and the trainer (`PuzzlePage.tsx`). Also the board with arrows and marks (`Board.tsx`), the coach's bubble, grades and move list (`parts.tsx`), the icon and coaches' faces (`art.tsx`), the engine's jobs and its Web Worker (`jobs.ts`, `engine.worker.ts`, `useEngine.ts`), the puzzles' loader and what it keeps on the phone |
| `src/games/chalice/` | Chalice's pages (`ChalicePages.tsx`; they load lazily): the front page and the game. Also the board (`Board.tsx`), how it's laid out flat (`layout.ts`), the pieces and icon (`art.tsx`) and what it keeps on the phone (`storage.ts`) |
| `src/games/starslice/` | Star Slice's pages (`StarslicePages.tsx`; they load lazily): the front page with the levels so far, a level (hearts, pause, the end card) and the leaderboard. Also the canvas (`PlayField.tsx`), the icon (`art.tsx`) and what it keeps on the phone and shares with the leaderboard (`storage.ts`) |
| `src/games/beacon/` | Beacon's pages (they load lazily): `BeaconPages.tsx` has the hub, the campaign map with briefings, the Armory (gear and loadout) and the Workshop; `BeaconPlay.tsx` is a run, Endless or a level, with its ability charge strip and end card. Also shared bits (`parts.tsx`), the canvas drawing and effects (`draw.ts`), the sounds (`sound.ts`), the icon (`art.tsx`) and what it keeps on the phone (`storage.ts`) |
| `src/games/bannerfall/` | Bannerfall's pages (`BannerfallPages.tsx`; they load lazily): the front page, the campaign and a battle's briefing, a battle here (seats, map, loadouts), troops and the forge, and the front page's Start a party. Its party screens (`BannerfallParty.tsx`: settings, picking seats, then troops, the battle on phones and the TV). Also the battle screen (`Battle.tsx`: the canvas, each player's bar of troop cards, dragging, taps and keys), the field (`draw.ts`), where a battle runs (`engine.ts`: here, or from the runner's snaps), the icon and troop pictures (`art.tsx`) and what it keeps (`storage.ts`) |
| `src/games/solnox/` | Sol & Nox's pages (`SolnoxPages.tsx`; they load lazily): the front page (its online card opens a party room with Sol & Nox picked) and a level on this screen. In a party room (`SolnoxParty.tsx`): the banner, the settings, picking seats and the level on a player's page and the TV, and the level card with Next level. Also the canvas and its loop (`Stage.tsx`: keys, 120 steps a second), a phone's stick and buttons (`touch.tsx`), where each character is (`engine.ts`: on this screen, and the room's clock and the others drawn a moment behind; `party.ts`: in a party room), the camera (`camera.ts`), the drawing (`draw.ts`: tiles, gates, lifts, beetles, the characters in their team's shades) and the icon and characters (`art.tsx`) |
| `src/games/nightshift/` | Night Shift's pages (`NightShiftPages.tsx`; they load lazily): the front page with your record, and a run (pause, the cleared and caught cards). Also the canvas and the phone's pad (`PlayField.tsx`), the tower drawing (`draw.ts`), the icon (`art.tsx`) and what it keeps (`storage.ts`) |
| `src/games/turkeytrot/` | Turkey Trot's page (`TurkeyTrotPlay.tsx`; it loads lazily), the canvas drawing and day/night flip (`draw.ts`), the keys, taps and swipes (`controls.ts`), the Duck (left) and Jump (right) buttons and the hint before a run (`parts.tsx`; Quest's race uses them too), sounds (`sound.ts`) and the icon |
| `src/games/conductor/` | Conductor's pages (they load lazily): the maps (`ConductorMaps.tsx`) and playing one, with its taps, swipes and keys (`ConductorPlay.tsx`), the canvas drawing (`draw.ts`), sounds (`sound.ts`) and the icon |
| `src/games/puppatch/` | Puppy Patch's pages (`PuppatchPages.tsx`; they load lazily): the levels list and a full-screen level (pause, the complete and run-over cards). Also the canvas drawing (`draw.ts`), the icon (`art.tsx`), sounds (`sound.ts`) and what it keeps on the phone (`storage.ts`) |
| `src/games/wordwood/` | Wordwood's pages (`WordwoodPages.tsx`; they load lazily): the front page (levels, today's search, the ways words run, settings) and a round (clock, hint, pause, word list, the finish drawer). Also the grid (`Board.tsx`: dragging, tapping and keys), the word list (`WordList.tsx`), the icon, forest and highlighter colors (`art.tsx`), sounds (`sound.ts`), the leaderboards (`WordwoodLeaderboard.tsx`, `ranking.ts` for where a finish landed, `sync.ts` for sending them) and what it keeps (`storage.ts`) |
| `src/games/ninefold/` | Sudoku's pages (`NinefoldPages.tsx`; they load lazily): the front page (levels, today's puzzle, quick play and classic at each difficulty, the leaderboards, settings) and a round (clock, pause, mistakes, undo, erase, notes, hint, the number pad, the finish drawer). Also the board (`Grid.tsx`), the icon (`art.tsx`), sounds (`sound.ts`), the leaderboards (`NinefoldLeaderboard.tsx`, `ranking.ts`, `sync.ts`) and what it keeps (`storage.ts`) |
| `src/games/gatecrash/` | Gatecrash's pages (`GatecrashPages.tsx`; they load lazily): the front page with the upgrades and the levels so far, and a level (pause, the end card). Also the canvas (`PlayField.tsx`), the road drawing (`draw.ts`), the icon (`art.tsx`) and what it keeps on the phone (`storage.ts`) |
| `src/games/lowstar/` | Lowstar's pages (they load lazily): the tower, summons, heroes and a hero (`LowstarPages.tsx`), and a fight (`LowstarFight.tsx`). Also the heroes, monsters and icon drawn in code (`art.tsx`) and what it keeps on the phone (`storage.ts`) |
| `src/games/pulse/` | Pulse's pages (`PulsePages.tsx`; they load lazily): songs and settings, the ring, and the timing check. Also the canvas drawing (`draw.ts`), the music synth and audio clock (`audio.ts`), the icon (`art.tsx`) and what it keeps on the phone (`storage.ts`) |
| `src/games/twenty/` | 20 Questions' pages (`TwentyPages.tsx`; they load lazily): the front page and the three ways to play. Also the icon (`art.tsx`) and what it keeps on the phone (`storage.ts`) |
| `src/games/skullking/` | Skull King's pages (`SkullKingPages.tsx`; they load lazily): the front page with past games, setting up a game, and the game (a round's bids and tricks, the bonus sheet, the scored-round card, the standings, the scorecard and fixing a round, the menu, the final standings). Also the card guide (`Cards.tsx`), the cards' pictures (`cardart.tsx`), the room (`room.tsx`, `Watch.tsx`), the icon (`art.tsx`) and what it keeps on the phone (`storage.ts`) |
| `src/games/orbit/` | Orbit Artillery's pages (`OrbitPages.tsx`; they load lazily), the field (`Field.tsx`) and icon |
| `src/games/tidepool/` | Tidepool's pages (`TidepoolPages.tsx`; they load lazily), the pool (`Pool.tsx`) and icon |
| `src/games/skyfleet/` | Skyfleet's pages (`SkyfleetPages.tsx`; they load lazily), the sky map (`SkyMap.tsx`) and icon |
| `src/games/heist/` | Heist Night's pages (`HeistPages.tsx`; they load lazily), the museum map (`Museum.tsx`), and the icon and role pictures (`art.tsx`) |
| `src/games/rangriot/` | Rang Riot's pages (`RiotPages.tsx`; they load lazily: the front page with its Start a party button, the setup and a match here), its screens in a party room (`RiotParty.tsx`: the lead TV runs the match, a phone is the controller), the match loop (`useRiot.ts`), the canvas and camera (`draw.ts`), the controls (`controls.tsx`: touch, two keyboard players, controllers), sounds (`sound.ts`) and icon and critter faces (`art.tsx`) |
| `src/games/royale/` | Goat Royale's pages (`RoyalePages.tsx`; they load lazily: the front page, with Start a party, and a brawl here), its party room screens (`RoyaleParty.tsx`), the brawl loop (`useBrawl.ts`), the canvas (`draw.ts`), the controls (`controls.tsx`) and icon (`art.tsx`) |
| `src/tutorial/` | The tutorial card every game shows the first time each person opens it (not on TV screens): a few steps, each with a picture. `steps.ts` has each game's steps, `seen.ts` who has seen which (an account save; a game they have progress in counts as seen, so add a new game's save to `PROGRESS` there), `art.tsx` draws the pictures, `Tutorial.tsx` is the card. **How to play** in the header opens it again. A new game needs its steps and pictures, or typecheck and `tests/tutorial.test.ts` fail |
| `src/tv.ts` | What a page on a TV needs (Undertow's and Webecke Party's): growing with the screen, keeping it awake, full screen |
| `src/components/PlayFrame.tsx` | Full screen play for the real-time games (the arcade games, Spellweave, Goat Sumo and a Goat Royale brawl here): a button that pins the game over the whole page (and asks the browser for full screen where it can, not on iPhone), locks scrolling and keeps the screen awake; `Fit` sizes a board to the room it has; `useQuietFocus` focuses a button without scrolling the page |
| `src/games/mahjong/` | Mahjong's pages (`MahjongPages.tsx`; they load lazily: the front page, settings and how to play), the table (`Board.tsx`: the felt from your seat, the tile on offer, what you can do, your hand, the end of a hand, the scores and what happened), the tiles (`Tile.tsx`, and `TileArt` for the tutorial) and the icon (`MahjongIcon.tsx`) |
| `src/games/connect4/` | Connect 4's pages (`Connect4Pages.tsx`; they load lazily), the board (`Board.tsx`), its discs (`Disc.tsx`) and icon |
| `src/games/filler/` | Filler's pages (`FillerPages.tsx`; they load lazily), the board and color buttons (`Board.tsx`), the tiles drawn (`Tiles.tsx`, which Speed Filler shares), the colors and their symbols (`candy.tsx`) and icon |
| `src/games/dots/` | Dots and Boxes' pages (`DotsPages.tsx`; they load lazily), the paper (`Board.tsx`), its drawing (`draw.tsx`: lines, dots, boxes and marks, which Speed Dots shares) and icon |
| `src/games/penpals/` | Pen Pals' pages: home and start (`PenPalsPages.tsx`), the book (`BookPage.tsx`), the sketchbook, a book kept up to date (`useBook.ts`), the draft on the phone (`storage.ts`) and its art |
| `src/games/crowns/` | Four Crowns' pages (`CrownsPages.tsx`; they load lazily), the realm (`Realm.tsx`: the map, giving orders, the kingdoms, the chronicle) and the icon (`art.tsx`) |
| `src/games/undertow/` | Undertow's pages (`UndertowPages.tsx`; they load lazily): the front page (`Home.tsx`: Host a game opens a party room with Undertow picked) and practice (`Practice.tsx`). Its screens in a party room (`Party.tsx`: the phone, the host's rules (`Rules.tsx`) and the TV), the dive (`Screen.tsx`: the reveal, play, meetings and the end), the map on a canvas (`Stage.tsx`: lamps, walking, who's near), its lighting (`light.ts`: fog, soft shadow edges, drifting specks), the buttons and stick over it (`PlayField.tsx`), the small map, the big one and the host's map picker (`MapView.tsx`), the job games (`Minigames.tsx`), meetings (`Meeting.tsx`), the TV's screen (`TvGame.tsx`), how a sabotage looks on both (`Emergency.tsx`: the alarm frame, the splash when one starts or is fixed, what to fix) and the art (`art.tsx`) |
| `src/games/quest/` | Webecke Quest's pages (`QuestPages.tsx`: `/quest`, and its banner, settings, phone and TV in a party room, `src/party/screens/quest.tsx`), the TV's playback of the game's events (`usePlayback.ts`), the minigames' screens (`minigames/`: one file each, `index.tsx` lists them and loads them when picked, `types.tsx` what they all get) and the kits' (`kits/`), the board (`board/`, with how pieces move in `motion.ts` and `usePieces.ts`), each fork's way labels (`ways.ts`), the props (`box.tsx`, `marbles.tsx`, `dice.tsx`, `tokens.tsx`, `piece.tsx`, `art.tsx`, `props.ts`), the pick step on a phone (`Pick.tsx`), practice's banners and the intro card's ? (`Practice.tsx`, the how-to lines in `howto.ts`), the TV's big moments (`moments/`, the pick step's `Picking.tsx` too, laid out by `pickLayout.ts`) and sounds (`sound.ts`) |
| `src/games/tuned/` | Tuned In's pages (`TunedPages.tsx`): the front page (it loads lazily; its Start a party opens a room with Tuned In picked), and the screens a party room shows (`src/party/screens/tuned.tsx`): the setup (`TunedSettings`), a game on a phone (`TunedPlay`: the clue, tuning, the reveal, the end, the room and the host's tools) and on the TV (`TunedTvScreen`). Also the dial (`Dial.tsx`: the signal, the bands, your needle, everyone's at the reveal; `geometry.ts` places them), the TV's sounds (`sound.ts`, `cues.ts`) and the icon (`art.tsx`) |
| `src/party/` | Webecke Party's pages (`PartyPages.tsx`; they load lazily): `/party` (start one, join one, the shelf), a room on a phone (taking a seat, the lobby with Pick a game and the game picked, who's in, What next?, people and wins, tonight's games, and each game), and the room on a TV. Pausing (`Pause.tsx`: the host's button and the cover; `clock.ts`: the screens' clock, which holds while paused). Opening a room (`open.ts`: `useOpenParty(game?)`, for the party's page and a game's Host button, which opens it with that game picked). Each game's card (`shelf.ts`), its screens (`screens/<id>.tsx`, each its own download; `activities.tsx` loads them) the phone's own seat id and last room (`storage.ts`: when it was last there, kept fresh while seated) and Back to your party (`back.ts`: that room, if it was there in the last hour and the room is still going) |
| `src/build.ts`, `shared/build.ts`, `worker/build.ts`, `src/components/ErrorScreen.tsx`, `src/components/BackToFullscreen.tsx` | Moving a page open across a deploy onto the new build, and the screen that shows instead of a blank page when something breaks |
| `src/useLiveSocket.ts` | The live WebSocket to an online game's Durable Object, for Tack and Webecke Party: reconnects by itself, pings to stay open. Messages other than `state`, `error` and `gone` go to its third argument |
| `src/games/chess/` | Chess's pages (`ChessPages.tsx`: the table game's board, settings and how-to, and your games from before) and the board (`Board.tsx`). The old online games' page (`GamePage.tsx`), its API calls (`api.ts`: a 401 sends you to sign in) and hooks (polling, the clock) stay until those games are done |
| `src/games/maki/` | Maki Loop's pages (`MakiPages.tsx`; they load lazily): the front page (`MakiHome.tsx`), a round (`MakiPlay.tsx`: fills the screen; the belt's clock, pause, clear and jam), the board (`Board.tsx`: the belt, boxes and lids, the frame loop that glides the seats and hops pieces between places, tap areas over the boxes), the belt's count (`BeltCount.tsx`), where every cell, box and compartment goes for each shape and the one scale they're drawn at (`track.ts`), the sushi and icon (`Sushi.tsx`), the bar picture on the front page and when a level is cleared (`Scene.tsx`: a noren over the counter, sushi riding the loop), each level's recipe (`levels.ts`) and what it keeps on the phone (`storage.ts`). It shares Waddles' haptics and its vibrate switch |
| `src/games/waddle/` | Waddles' pages, board (`slab.ts` draws each square's ice; `view.ts` picks each round's turn and colors), penguin art, levels, what it saves on the phone, `ranking.ts` (the words for where a solve landed) and `sync.ts`, which gets solves to the leader birds |
| `src/styles.css` | Tailwind, the shared look, and **this app's colors** |
| `src/api.ts` | Calls to the API; a 401 means "not signed in", never a redirect |
| `src/waiting.ts` | What waits on the phone for a leaderboard (Birdle's days, the arcade games' runs, Tack's games against the computer), in the SDK's outbox, stamped with who played it: `waiting(name, …)` gives `add`, `list` and `send` (see "Working offline") |
| `src/saves.ts`, `src/useSaveSync.ts` | Account saves on the phone: `localSave(id, spec)` (each person's copy, claiming the guest's), `syncSaves()` with the account, and the hook `App.tsx` runs it from |
| `src/components/OfflineNote.tsx` | The "no signal" line under the header, and `useOnline()` |
| `shared/saves.ts`, `shared/save-specs.ts` | Account saves: every save's id and phone key, the shapes the page and Worker send, the merge helpers, and every save's rules (`SAVE_SPECS`) |
| `worker/saves.ts` | `GET /api/saves` and `PUT /api/saves/<id>`: each person's saves, merged, never backwards |
| `worker/plays.ts` | `POST /api/plays` (one play, anyone), `GET /api/plays/stats` (admins only) and `GET /api/plays/popular` (the front page's Popular games, anyone, ids only); `readStats` counts any range of days |
| `shared/plays.ts` | The counts' shape, the daily cap, and days, weeks (Sunday to Saturday) and months in Utah time |
| `src/components/CodeJoin.tsx` | Joining by code, for every join box: six letter cells over one field (`CodeCells`, which joins by itself on the sixth letter; an old 4-letter code joins with Enter), asks which game has the code, says where it's taking you and goes there (`CodeJoin`; `JoinBar` and its `CodeDialog` on the front page; `useCodeJoin` for a box drawn its own way, like Rang Riot's) |
| `src/components/CodeForward.tsx` | An old game link with a code (`/mafia/<CODE>`), for a game that now plays in party rooms: asks which game has the code and goes there, or says it's gone |
| `src/components/WaitingToast.tsx` | "Waiting for Ben to accept", for a few seconds after you ask for another game at a table or in Tack |
| `src/components/CopyCode.tsx` | A join code you can tap to copy (`CopyCode`, just the code, with "Copied" over it for a moment), wherever a game shows its code on a phone, and `copyText` (the clipboard, with a fallback for older phones) |
| `src/components/Leaderboard.tsx` | What every game's leaderboards are made of: the page header and tabs, the sign-in prompt, the short board beside a game (`LeaderboardSection`), the board in the drawer when a round ends (`DrawerLeaderboard`) and the list (`BoardList`: the top, then you below a dashed line; `dense` for the drawer). Each game says what a row shows and how to load its board |
| `src/games/arcade/` | What the arcade games (Dungeon Dash, Parry, Spell Slinger, Tiles, Buzzy Bee, Turkey Trot, Conductor) share: the page frame, hearts, boon pick, end of a run (the drawer, then the card over the game) and keys (`Arcade.tsx`), their leaderboards (`Leaderboard.tsx`: all time, shown beside the game and at `/<game>/leaderboard`, and today at `/<game>/leaderboard/today`), and what they keep on the phone (`storage.ts`: each person's best, an account save, and which boons and enemies they've seen) |
| `src/session.ts` | Keeps a signed-in person's pass fresh while the page is open (it lasts 30 minutes) |
| `src/plays.ts` | Counts plays: `trackPlay(game, once?)`, which every game calls when a go starts, and `usePlayStart(game, go)` for a go that starts when a screen opens (see "Counting plays") |
| `src/StatsPage.tsx` | Play stats (`/stats`, `/stats/<day\|week\|month>/<day>`), for admins only: users, registered users, plays and registered plays for each game and all together, by day, week or month |
| `worker/index.ts` | The Worker: `/api/<game>/*` to that game's API (`worker/games.ts`), the page for the rest, with security headers. It also exports the two Durable Object classes: Tack's (`TackGame`) and `GameVenue` |
| `worker/games.ts` | Every game's API by id (`GAME_APIS`; it has to have every game), and `routeApi`, which sends each request to its game (or `/api/codes/` to `worker/venue/codes.ts`) or answers 404 |
| `worker/tack/` | Tack online: `api.ts` (the lobby, starting a game, a game's WebSocket, recording games against the computer, forfeits included, and records), `object.ts` (the Durable Object, a thin shell), `host.ts` (what it does: sockets, saving, writing the lobby and records), `game.ts` (one game's rules: join, move, resign, rematch, cancel) |
| `worker/venue/` | The **venue**: one Durable Object per join code (`GameVenue`), holding one game of any kind: a table, a Webecke Party room, or a room for watching a Skull King score. `object.ts` (`GameVenue`: storage, sockets and alarm, handed to whichever kind holds the code), `core.ts` (`VenueCore`: which kind holds the code, and opening a new kind there only once the old game has let the code go; a code holding a kind that's since been taken out counts as free), `wire.ts` (what a kind plugs in: `Kind`, the tools it gets, the headers the Worker sets), `host.ts` (`VenueHost`: saving, sending each person their own view, the alarm, writing the game's rows and records with retries; tables and Mafia bring their `VenueRules`), `api.ts` (first names, new codes, `openVenue` with the host limit, `venueFor`, `connect` for a WebSocket, which names the kind it expects), `codes.ts` (one set of codes for every game: whether a table, a party room or a score's room is using a code, which has it, and `GET /api/codes/<code>`) |
| `worker/mafia/` | Mafia's API: `api.ts` (your record, from `mafia_records`). Its games are party rooms' (`shared/mafia/activity.ts`) |
| `worker/table/` | Every table game online, in a venue: `api.ts` (open a table, look up a code, its WebSocket, your tables, your record), `venue.ts` (how it plugs into the venue), `host.ts` (the table's `VenueRules`: its rules and its rows, `table_games`, `seats` and `table_records`) |
| `worker/boards.ts` | Reading any game's leaderboard: each game ranks with its own query (`Ranking`), and `readBoard` and `rankOf` run it for the top and for one person |
| `worker/http.ts` | The JSON answers every API sends (`json`, `fail`, `bad`) |
| `worker/arcade.ts` | The arcade games' leaderboard API, one handler for all of them, each at its own address: `POST /api/<game>/scores` and `GET /api/<game>/boards/<daily:day or best>`. |
| `worker/birdle.ts` | Birdle's leader-bird API under `/api/birdle/`: `POST results` (checks the guesses) and `GET boards/<daily:day or wins>` |
| `worker/chess.ts` | The old Chess games' API under `/api/chess/games`: the lobby, a game, and start, join, move, resign and cancel. The rest of `/api/chess/` is the table's (`worker/games.ts`) |
| `worker/starslice.ts` | Star Slice's leaderboard API under `/api/starslice/`: `POST progress` (merges the phone's levels finished, only ever up; returns the account's) and `GET boards/levels` |
| `worker/waddle.ts` | Waddles' leaderboard API under `/api/waddle/` (`?attempt=best` adds each person's best try as its own row when it beat their first; `?without=super` leaves out super penguin runs) |
| `worker/wordwood.ts` | Wordwood's leaderboard API under `/api/wordwood/` (`?attempt=best` as on Waddles') |
| `worker/ninefold.ts` | Sudoku's leaderboard API under `/api/ninefold/`, laid out like Wordwood's |
| `shared/waddle.ts` | Waddles' rules, solver, puzzle maker, hints, lives and super penguin (no React) |
| `shared/waddle-grade.ts` | Waddles' grader: how hard a board is by the tiers a person would use, or `GUESSING` (no React) |
| `shared/maki.ts` | Maki Loop's rules: the belt, taps, ticks, jams, replaying a round, the computer player and dealing levels (no React) |
| `shared/birdle.ts` | Birdle's rules: clues for a guess (doubled letters included), the day's word, sharing (no React, no word lists) |
| `shared/birdle-words.ts` | Birdle's words: `ANSWERS` in daily order, and every word it accepts as a guess |
| `shared/tack/` | Tack's rules for both games (`rules.ts`), the computer player (`ai.ts`), and what the page and the Worker send each other online (`online.ts`). No React |
| `worker/undertow/` | Undertow's API: `api.ts`, only `GET /api/undertow/records` (your record). It plays in party rooms (`shared/undertow/activity.ts`); its own lobby and venue kind are gone |
| `shared/undertow/` | Undertow's maps (`maps.ts`: the Station, the Wreck and the Vents), how a map works (`map.ts`: walls, paths, lamps), what the page and the Worker send each other (`online.ts`), the rules and what each person may see (`game.ts`, run by a party room and by practice), Undertow as a Webecke Party activity (`activity.ts`) and the computer divers (`practice.ts`). No React |
| `shared/quest/` | Webecke Quest: the map's shape and the maps (`map.ts`, `maps/`), power-ups (`items.ts`), the rules (`rules.ts`: turns, spaces, the Shop, duels, rounds, payouts, teams, latecomers, the end, what each page sees, how long the TV takes to show each event), minigames (`minigame.ts`, the kits in `kits/`, and `minigames/`, listed in its `index.ts`) and Quest as a Webecke Party activity (`activity.ts`). No React |
| `shared/tuned/` | Tuned In: the channels (`cards.ts`), scoring, settings and what the page and the room send each other (`online.ts`), the rules and what each person may see (`game.ts`), and Tuned In as a Webecke Party activity (`activity.ts`). No React |
| `worker/party/` | Webecke Party rooms, in a venue: `api.ts` (open a room, check a code, a phone's or TV's WebSocket), `venue.ts` (how it plugs into the venue, and who a page is), `host.ts` (saving, each page's own view, the alarm, the room's row) |
| `shared/party/` | Webecke Party: what a game brings (`activity.ts`), every game on the shelf (`activities.ts`), what pages and the room send each other (`online.ts`) and the room's rules (`room.ts`: seats, the host, opting in, starting and ending games, wins, what each page sees). No React |
| `shared/mafia/` | Mafia's roles, setups and settings (`roles.ts`), what the page and the rules send each other (`online.ts`), the rules and what each person may see (`game.ts`, run by a party room and by practice games), Mafia as a party room's game (`activity.ts`), and the computer players (`practice.ts`). No React |
| `shared/venue.ts` | What venues share with pages: a `Person`, the join codes (also Undertow's and Goat Royale's) and `CodeLookup` (which game has a code) |
| `shared/table/` | The shared table for table games: what a game's rules provide (`rules.ts`), every table game (`games.ts`), one table's lobby, seats, play and records (`table.ts`), and what the page and the Worker send each other (`online.ts`). No React |
| `shared/runes.ts` | Rune Duel's rules and computer wizards (no React) |
| `shared/rounds/` | Rounds' rules (`rules.ts`: checking a case, playing a card, scoring, mastery, unlocking, picking a shift) and its cases (`cases/*.json`, in order in `cases.ts`). No React |
| `shared/sumo.ts` | Goat Sumo's rules, physics and computer goat (no React) |
| `shared/skullking-room.ts` | A Skull King score's room: its messages (the game, checked again by `parseLedger`), who may change it, and what a watcher sees. No React |
| `worker/skullking/` | Watching a Skull King score, in a venue: `api.ts` (open a room, its WebSocket), `venue.ts` (its `VenueRules`, the room's row, and how it plugs into the venue) |
| `shared/skullking.ts` | Skull King: the round plans, the scoring (classic, Rascal, Cannonball, bonuses, loot, the bet, the expansion's bonuses), the checks on a round, the optional cards (`Sets`), and scoring, fixing, undoing and reading back a game. No React |
| `shared/questions/` | 36 Questions: the packs (`packs.ts`), the deck maker (`generate.ts`) and a game (`deck.ts`: steps, whose turn, swapping, reading a saved game back). No React |
| `shared/ember/` | Emberwild: the hex grid (`hex.ts`), the numbers (`data.ts`), the map maker (`map.ts`), the rules (`game.ts`) and the computer tribes (`ai.ts`). No React |
| `shared/gambit/` | Gambit Grove: the engine (`engine.ts`), the coach (`coach.ts`), the coaches (`bots.ts`), lessons, puzzles and their file, the account save, and the ids the router checks (`names.ts`). No React. `tools/make-gambit-puzzles.ts` makes the puzzles |
| `shared/chalice/` | Chalice: chess on a board of 3 to 5 dimensions, the pieces, check and the endings (`rules.ts`) and the computer player (`ai.ts`). No React |
| `shared/starslice/` | Star Slice: the levels (`levels.ts`: the first 12, then more from the level number), the rules (`game.ts`: tossing, gravity, slicing, hearts, winning and losing, on a seed) and its leaderboard's shape (`board.ts`). No React |
| `shared/beacon/` | Beacon: the gear, slots and loadouts (`gear.ts`), the campaign levels and stars (`campaign.ts`: the first 20, then more from the level number), and the upgrades, shades, waves and the run itself (`rules.ts`: targeting, lenses, abilities, augments, sparks, `autoplay()`), and the save (`save.ts`). No React |
| `shared/bannerfall/` | Bannerfall: the troops (`troops.ts`), maps (`maps.ts`), rules (`game.ts`), computer players (`ai.ts`), campaign (`campaign.ts`), what it keeps (`save.ts`), Bannerfall in a party room (`activity.ts`: seats, troops, the runner's word and the stream) and what a battle's pages send each other (`online.ts`: asks and snaps). No React |
| `shared/solnox/` | Sol & Nox: the level format (`level.ts`), the levels (`levels.ts`), physics (`physics.ts`: running, jumping, bridges, ledges, springs, riding lifts, what kills), the world's rules (`world.ts`: levers, plates, gates, lifts, gems, flags, doors, where you come back), the slots, the teams' colors and where a character is as pages stream it (`online.ts`), and Sol & Nox as a Webecke Party activity (`activity.ts`: picking seats, Next level's same teams, the world on the server, the fastest team's win). No React |
| `shared/nightshift/` | Night Shift: the towers from a seed (`tower.ts`), the rules (`game.ts`: walking, elevators, doors, watchbots, shots, lamps, the street door) and what it keeps (`save.ts`). No React |
| `shared/puppatch.ts`, `shared/puppatch-levels.ts` | Puppy Patch: the meadow rules (puppies, baskets, waves, merging) and each level's path, spots, waves and name. No React |
| `shared/turkeytrot.ts` | Turkey Trot: Fred's running, jumping and ducking, the course from the seed, hits and the score. No React |
| `shared/conductor-maps.ts` | Conductor's maps: each one's tracks, bridges, hills and water, and the curves worked out. No React |
| `shared/conductor.ts` | Conductor: the trains, sending and speeding up, crashes and the score. No React |
| `shared/wordwood.ts`, `shared/wordwood-words.ts`, `shared/wordwood-save.ts` | Wordwood: the levels' recipes, making and checking a grid, picking out a word (`snapLine`, `wordAt`) and stars; the themes and their words; the save. No React |
| `shared/ninefold.ts`, `shared/ninefold-save.ts` | Sudoku: making puzzles from a seed (one answer each), solving by search and by reasoning (`grade`), the levels and days, hints, clashes and stars; the save. No React |
| `shared/gatecrash/` | Gatecrash: the rules (`game.ts`: gates, arrows, bandits, traps, the Gatekeeper, and a computer that plays it), the levels (`levels.ts`) and what a run keeps and upgrades cost (`progress.ts`). No React |
| `shared/lowstar/` | Lowstar: the heroes, monsters, bosses and regions (`data.ts`), the floors and what they pay (`tower.ts`: the first 100, then more from the floor number), the save, summons, levels, stars, trinkets and hurt heroes (`save.ts`), and the fight (`battle.ts`: the speed track, skill points, breaks, ultimates, monsters' moves and Auto). No React |
| `shared/pulse/` | Pulse: the songs and `compose()` (`songs.ts`), making each level's chart from them (`chart.ts`), judging, score and grade (`play.ts`), and the bests save (`save.ts`). No React |
| `shared/twenty/` | 20 Questions: the questions and things the phone knows (`things.ts`), with friends (`friends.ts`), the phone guessing (`solver.ts`) and the phone thinking (`solo.ts`). No React |
| `shared/orbit.ts` | Orbit Artillery's rules, shot flight and computer gunners (no React) |
| `shared/tidepool.ts` | Tidepool's rules, the pool's cells and computer players (no React) |
| `shared/skyfleet.ts` | Skyfleet's rules, what each side sees, and computer captains (no React) |
| `shared/heist.ts` | Heist Night's museum, roles, rounds, what each role sees, and computer crewmates (no React) |
| `shared/mahjong.ts` | Mahjong's tiles, deal, turns, claims and kongs, winning hands and faan, the clock, what each seat sees, and the computer players (no React) |
| `shared/connect4.ts` | Connect 4's rules and computer players (no React) |
| `shared/filler.ts` | Filler's deal, flooding and computer players (no React) |
| `shared/dots.ts` | Dots and Boxes' lines, boxes and computer players (no React) |
| `shared/penpals/` | Pen Pals' rules, guess matching, hints and what each person sees (`game.ts`), and its words (`words.ts`, Worker only; the levels are `levels.ts`) |
| `worker/penpals/` | Pen Pals' API, its D1 reads and writes (`store.ts`), and the live strokes (`live.ts`, `object.ts`) |
| `shared/crowns.ts` | Four Crowns' realm, orders and battles, harvests, and computer kingdoms (no React) |
| `shared/rangriot/` | Rang Riot's arenas (`maps.ts`), rules and physics (`rules.ts`), computer critters (`bots.ts`), critters' colors (`online.ts`) and Rang Riot in a party room (`activity.ts`) (no React) |
| `shared/royale.ts` | Goat Royale's rules, physics and computer goats (no React) |
| `shared/royale-online.ts` | The goats' colors (no React) |
| `shared/chess-table.ts` | Chess as a table game: moves, the end of a game, the clock and the computer players (no React) |
| `shared/chess.ts` | The old Chess games' types and limits, and the time controls both use |
| `shared/games.ts` | The game types (`GAME_TYPES`, with the front page's name and line for each) and every game's id (its code and API name: `/api/<id>/`) and type (`GAME_TYPE_OF`). Adding a game starts here |
| `shared/boards.ts` | What every game's leaderboards share, page and Worker: today, a real day, how long a day stays open, when a run was played, a board's shape, the rows a page shows, and `clock` |
| `shared/wordwood-board.ts` | Wordwood's boards: what's a valid round, and what the page sends and gets back |
| `shared/ninefold-board.ts` | Sudoku's boards: what's a valid round, and what the page sends and gets back |
| `shared/waddle-board.ts` | Waddles' boards: what's a valid round and time, and what counts |
| `shared/arcade-best.ts` | The arcade games' personal best as an account save: which games have one (`BEST_SAVES`; not Spellweave), and its rules (`ARCADE_BEST`: the higher score, then the further reached) |
| `shared/birdle-save.ts` | Birdle's account save: each person's finished days, putting two copies together, and the stats counted from them (`statsOf`) |
| `shared/waddle-save.ts` | Waddles' account save: the furthest level and best times, and the wipes (`WIPES`) |
| `shared/birdle-board.ts` | Birdle's boards: what the page sends and gets back |
| `migrations/` | The database schema: `0001_….sql`, then `0002_….sql`, and so on |
| `tests/` | Tests for the rules, the levels, the API (`d1.ts` is SQLite standing in for D1) and the Worker |
| `app.json` | The app's name and who can open it |
| `icon.svg` | The app's icon: browser tab, phone home screen, and "Your apps" |

## Phones first, good on desktop too

Most people will open this on a phone, so build every screen for a phone first. Some
will open it on a laptop, and a phone layout stretched across a wide screen isn't good
enough there. Check it at 375px and at about 1280px wide before calling anything done.

On a phone:

- One column on phones. Use `sm:` and up to add columns or put things side by side.
- Things people tap are at least 44px: the shared `Button` and `Input` already are.
- Fields keep 16px text (`text-base`); anything smaller makes iOS zoom in.
- Wide tables scroll sideways inside `Table`; don't let the page scroll sideways.
- Use the phone's own pickers: `type="date"`, `inputMode`, `NativeSelect`.
- Keep content clear of the notch and home bar: the template's header and page already
  pad with `env(safe-area-inset-*)`.
- The header is sticky, full width and opaque (`Header.tsx`): on an iPhone's home
  screen, iOS colors the status bar from it, and blurs the top of the page without one.
  Something else sticky sits below it (`top-20`, not `top-4`).

On a desktop:

- Use the room on purpose. Text and forms stay readable width (`Container`, 672px);
  lists, boards and dashboards use `<Container wide>` (1024px, and widen the header to
  match) with more columns from `md:` and `lg:`. No lone column of cards in a wide empty
  page, and no text lines running the full width of the screen.
- Everything works with a mouse and keyboard: Tab reaches every control in order with a
  visible focus ring, Enter submits, Escape closes dialogs. The shared components do;
  keep it when you build your own.
- Buttons and fields don't stretch across a wide screen unless they're in a narrow
  column or card.

Both:

- Nothing that only works on hover, swipe or long-press; give it a button too. No tiny
  icon buttons without an `aria-label`.
- Show that something is happening while it saves or loads.
- Check light and dark mode.

## Look and feel

The shared look (`@webecke/ui`, in `packages/ui`) sets fonts, sizes, corners and spacing
for every app, and updates every app when it changes. Use its components
(`Button`, `Card`, `Input`, `Label`, `Alert`, `Badge`, `Avatar`, `Table`, `Container`,
`Dialog` for modals…)
and Tailwind classes. Need one it doesn't have? Copy it from https://ui.shadcn.com into
`src/components/`, in the same style.

**The app is carnival themed; each game can have its own theme.** Colors live in
`src/styles.css`:

- `:root` is the **carnival**: candy red (`--brand`, header and main buttons: white text
  must read on it), gold (`--brand-accent`, one bright highlight: dark text must read on
  it), a cream page with faint tent stripes, and a deep plum page in dark mode. The front
  page wears it, and so does any game without a theme of its own (a new game starts
  that way). The header says **Webecke Games** on every page, in webecke.dev's own fonts
  (`.games-header`): a theme changes its colors, never its type. `src/components/Carnival.tsx` has the tent and bunting.
- Each game has its own theme, `theme: { name, color }` in `GAMES`
  (`src/games/index.ts`). `App.tsx` sets `data-theme="<name>"` on `<html>` on that game's
  pages and the phone's bar color to `color`; `styles.css` overrides the tokens under
  `:root[data-theme='<name>']`, light and dark. The themes so far:
  - Waddles: `polar`, sea blue and sunshine on ice.
  - Birdle: `meadow`, leaf green and chick yellow under a sunny sky.
  - Maki Loop: `kaiten`, indigo and salmon on pale hinoki wood with a faint grain; a
    lantern-lit bar by night. The board (a hinoki counter, a steel-railed belt, black and
    red lacquer boxes with gold-corded lids) is the same in both modes.
  - Chess: `club`, ink black and brass on ivory, serif headings (a theme can set
    `--font-heading`), a faint checkerboard.
  - Mafia: `noir`, blood red and old gold. It's dark in both modes (the game is its own
    world, like Waddles' board), with Didot-style headings, side colors (`--town`,
    `--mafia`, `--neutral`; a `team-<side>` class sets `--team`), and a dawn glow over
    the page during the day (`data-phase="day"` on `<html>`, set by the game page).
  - Undertow: `abyss`, deep-sea blue and glowing teal, with pink for the Mimics
    (`--glow`, `--mimic`). Dark in both modes. A game in progress fills the screen.
  - Tuned In: `tuned`, deep violet space and radio-dial amber, with stars. Dark in both
    modes; the dial's bands have their own colors (`Dial.tsx`), and `.tuned-sky` is the
    nebula behind the banner, the end of a game and the TV.
  - Dungeon Dash: `dungeon`, slate and torch amber on a faint stone-brick wall.
  - Parry: `arena`, steel navy and gold, crossed with faint blade strokes.
  - Spell Slinger: `arcane`, violet and frost cyan, with stars in dark mode.
  - Spellweave: `grimoire`, deep emerald and candle gold on parchment, a dark green
    study by night.
  - Tack: `chalkboard`, a wooden-frame header on slate, the same light and dark. Its
    pages are drawn on `.chalk`, which sets the tokens to chalk on slate.
  - Rune Duel: `sanctum`, ember and gold in a midnight-blue duelling hall, dark in both
    modes, with an old-book serif for headings and each rune's own color (`art.tsx`).
  - Rounds: `ward`, clinical teal and monitor blue on pale scrubs with a faint ECG-paper
    grid; a night shift by night. The verdicts have their own colors (`--verdict-*`).
  - Goat Sumo: `dohyo`, rust red and gold on sand, faint wooden slats; brown by night.
  - Orbit Artillery: `cosmos`, deep space blue with starlight, dark in both modes; each
    gunner has their own color (`Field.tsx`).
  - Tidepool: `tidepool`, sea teal and coral on warm sand, faint ripples; a dark cove by
    night.
  - Skyfleet: `aether`, steel blue and brass under a dusk sky; storm blue by night. The
    fleets are Amber and Azure (`SkyMap.tsx`).
  - Heist Night: `gallery`, ink and torch yellow on pale marble; a dark hall by night.
    The museum map itself is night in both modes.
  - Mahjong: `jade`, deep jade and lantern gold on pale rice paper; a lamplit hall by
    night. The felt (`.mj-felt`) and the tiles are the same in both modes.
  - Connect 4: `connect4`, a blue board on pale sky, with red star and yellow moon discs.
  - Filler: `filler`, glossy candy tiles on pale violet; a dark plum by night.
  - Dots and Boxes: `dots`, blue and orange ink on graph paper; a dark slate by night.
  - Pen Pals: `penpals`, airmail red and blue on ruled writing paper; a lamplit desk by
    night. Envelopes, polaroids and drawing paper stay light.
  - Four Crowns: `heraldry`, wine red and crown gold on vellum, serif headings; a
    candlelit great hall by night. The realm itself is the same in both modes.
  - Bannerfall: `bannerfall`, banner blue and gold on pale meadow; a dark camp by night.
    The field and its troops are the same in both modes.
  - Goat Royale: `skyland`, sky blue and sunset orange on a pale sky; a deep evening sky
    by night. The island, the TV and the phone controller (in its goat's color) are the
    same in both modes.
  - Rang Riot: `riot`, deep teal and boomerang orange on pale sea glass; orange on a deep
    teal night by night. The arenas, the TV and the phone controller (in its critter's
    color) are the same in both modes.
  - 36 Questions: `fireside`, deep wine and candle amber on warm cream; dark ember and
    wine by night. Each card eases in (still for people who reduce motion).
  - 20 Questions: `mystery`, midnight navy and brass on pale paper; brass on deep night
    blue by night. Cards ease in and the newest answer flashes (still for people who
    reduce motion).
  - Emberwild: `embers`, charcoal and campfire orange on warm ash-white; glowing orange
    on a smoky dark by night. The map itself is the same in both modes.
  - Chalice: `chalice`, deep plum and gold on pale lilac; gold on dark plum by night. The
    board is the same in both modes.
  - Gambit Grove: `grove`, chestnut and maple orange on warm parchment, serif headings;
    a lantern-lit dark wood by night. The oak and walnut board is the same in both modes;
    grades have their own colors (`--gg-good`, `--gg-ok`, `--gg-bad`).
  - Pulse: `neon`, deep violet and electric cyan on pale lavender; glowing cyan on
    near-black violet by night. The ring is dark in both modes.
  - Star Slice: `nightsky`, deep night indigo and star gold on pale dawn blue; gold on a
    starry midnight by night. The sky you slice in, and the top of its page
    (`.starslice-sky`), are night in both modes.
  - Beacon: `beacon`, deep sea blue and lamp gold on pale mist; gold on a dark sea by
    night. The sea you play on is dark in both modes.
  - Lowstar: `starwell`, deep rose and star gold on pale blush; rose on a violet night by
    night. The sky over the tower (`.lowstar-sky`) and the fight (`.lowstar-arena`) are
    night in both modes.
  - Gem Nook: `gemnook`, plum and gold on pale lilac; gold on a deep jewel box by night.
  - Wordwood: `wordwood`, moss green and firefly gold on pale birch; gold on a deep forest
    by night. The letter grid is birch paper with dark letters in both modes.
  - Sudoku: `ninefold`, cobalt and coral on cool white, like graph paper; coral on deep
    ink blue by night. The board is white paper with ink numbers by day and slate with
    chalk numbers by night; numbers you put in are cobalt, wrong ones coral red.
  - Skull King: `skullking`, deep sea teal and brass on a warm ruled logbook page; brass
    on a night sea by night. The banner and the round's card (`.skullking-sea`) are the sea in
    both modes; points gained and lost have their own colors (`--skullking-good`, `--skullking-bad`).
  - Sol & Nox: `solnox`, twilight indigo and sunflower gold; gold on a deep night by
    night. The levels, and its banner (`.solnox-sky`, sunset into night),
    are the same in both modes.
  - Turkey Trot: `harvest`, barn red and harvest gold on warm cream; gold on a deep
    autumn night by night. The farm is day or night with the mode, and flips now and then.
  - Conductor: `railway`, engine green and signal amber on pale meadow; a dark green
    night by night. Each map has its own country (`LANDS` in
    `draw.ts`), lit by headlights in dark mode.
  - Webecke Quest: `quest`, alpine slate blue and marble gold on a pale mountain sky; gold
    on a deep night ridge by night. Its banner and screens use `.quest-sky` (dusk over faint
    peaks), and its props (`src/games/quest/art.tsx`: the Box, marbles, dice, power-ups and
    pieces) are the same in both modes.

  The arcade boards are dark in both modes, so a theme's dark page stays a step lighter
  than its board.

Dark mode works itself out from `--brand` and `--brand-accent`; a theme that changes the
page colors sets its dark ones too. `theme-color` in `index.html` is the carnival red.
Use the color tokens (`bg-primary`, `text-muted-foreground`, `bg-highlight`,
`border-border`…), not raw colors, so themes and dark mode keep working.

**The icon is this app's too.** `icon.svg` is the striped carnival tent under a night
sky. When changing it, follow these:

- A square `viewBox` (e.g. `0 0 512 512`) that starts with a full-size `<rect>` in an
  opaque color: phones show see-through parts as black.
- Shapes only, no `<text>` (there are no fonts when it's drawn); turn words into paths.
- Keep the important part in the middle 80%; Android crops icons to circles and squircles.
- Under 64 KB, nothing linked from outside the file.

`npm run build` makes the tab icon, the home-screen icons and the manifest from it, so
people can add the app to their phone's home screen; a bad icon fails the build with
what to fix. Keep `"/icons/"` in `publicPaths` in `app.json`: phones fetch these without
signing in.

## Working offline

Games works with no signal, from the home screen or a browser tab that has opened it
before. The service worker is the SDK's (`webeckeOffline()` in `vite.config.ts`,
`registerOffline()` in `src/main.tsx`); don't write one of your own or add a
`public/sw.js` (CI refuses it).

- Each build saves the app's files on the phone. A new build downloads only files whose
  names changed (Vite puts a hash in every name under `assets/`), keeps the build before it
  (a page still open may need its files) and deletes older ones.
- Pages try the network first, for 5 seconds, then the saved page. `/api/` and
  `/_webecke/` are never saved: on a shared phone, nobody sees someone else's answers.
- `OfflineNote` (under the header) says when there's no signal. With no signal,
  `useUser()` gives the last person signed in here (`offline: true`), so every page acts
  as if they're signed in; the header shows them without Sign out.
- Games against the computer, on one phone, and practice work offline. Live games
  (online Tack, tables, Webecke Party, online) and leaderboards need a
  signal.

**Each person on a shared phone has their own.** What a game keeps on the phone is kept
per person: `<key>@<user id>` for whoever uses this phone (`knownUser()` from
`@webecke/sdk/offline`: the last person signed in, kept while their pass runs out and
with no signal, until they sign out), and `<key>` itself for nobody (the guest; what was
saved before people had their own is the guest's). The next person to sign in on the
phone claims the guest's, merged so it never sets them back. Most phones have one person,
so this is mostly so progress made before signing in isn't lost; a shared phone works, but
isn't what it's built around.

**Account saves** (`src/saves.ts`, `shared/saves.ts`, `worker/saves.ts`) are a game's
progress, kept in the person's account too, so it follows them to another phone:
`localSave(id, spec)` gives the page `load()` and `store()`. Each save has a spec
(`SaveSpec` in `shared/save-specs.ts`): its phone key, `parse` (checks one read back, old
shapes too) and `merge`, which never goes backwards (the most stars, the furthest level,
the best time). The phone sends its copy with the account version it started from: the
same version replaces the account's, anything else is merged. `useSaveSync` (in
`App.tsx`) syncs when the app opens, on sign-in, when the signal comes back and when
the app comes to the front; a store syncs 1.5 seconds later. When the account's copy
comes in, front pages re-read it (`SAVE_ADOPTED`); a game being played isn't restarted.
`GET /api/saves` gives every save; `PUT /api/saves/<id>` takes `{ owner, base, data }`
and refuses (409) a copy kept for someone else. Saves live in `game_saves`
(`migrations/0023`), keyed by `user.id`, 200 KB at most each. A new account save adds
its id to `SAVE_IDS` and its phone key to `SAVE_KEYS` (`shared/saves.ts`), and its spec to
`SAVE_SPECS`; `tests/saves.test.ts` checks every one has rules. The account saves:
`gatecrash`, `chalice-record`, `ember-record`, `beacon`, `pulse-bests`, `weave`,
`lowstar`, `rounds-progress`, `rounds-custom`, `maki`, `waddle-progress`, `birdle-days`,
`gemnook`, `wordwood`, `ninefold`, `gambit`, `favorites` (the starred games), `tutorials-seen` (the games whose tutorial card they've seen), `nightshift`, `bannerfall`, and each arcade game's best (`dash-best`, `parry-best`, `slinger-best`, `tiles-best`,
`buzzybee-best`, `puppatch-best`, `turkeytrot-best`). Every game's scores and progress are one of these or on the server
already (Star Slice's levels, every leaderboard, Tack's records). A game against the
computer that's still going (Tack, Emberwild, Chalice) stays on the phone, each
person's own; games with friends on one phone, settings and party games are the phone's.

**What waits to go to a leaderboard** sits in the SDK's outbox (`@webecke/sdk/outbox`),
stamped with whoever played it, and goes only to that person's account, the next time
they're signed in with a signal: Waddles' solves (`src/games/waddle/sync.ts`), Wordwood's
finishes (`src/games/wordwood/sync.ts`), Sudoku's solves (`src/games/ninefold/sync.ts`), and
Birdle's days, the arcade games' runs and Tack's games against the computer
(`src/waiting.ts`). One played with nobody signed in goes to the next person who signs
in, marked `claimed: true`, and the server keeps it only if it can't set them back:
Waddles, Wordwood and Sudoku skip a claimed solve played before a try they already have, Birdle a claimed
loss, Tack a claimed loss or forfeit; an arcade day only keeps its best anyway. Each game
moved what waited under its own `unsent…` keys into the outbox as the guest's.

Sherryl B Goat, the family mascot, is optional: `<Sherryl pose="waving" />` from
`@webecke/ui` if the app wants something playful. People's profile pictures come as
`user.picture`; show them with `Avatar`.

## Sign-in and data

- `useUser()` (page) and the `user` that `webeckeApp()` passes (Worker) say who's signed
  in. Never read cookies or the `x-webecke-user` header, and never build a login.
- Each game runs in the browser and keeps its progress in the phone's `localStorage`
  (keys start `games:<game>:v1:`), so anyone can play without signing in; see "Working
  offline" for each person's own copy and account saves. Waddles keeps the round in
  progress in `sessionStorage` instead, so it's gone when the browser closes, and its
  progress for each person (`progress@<user id>`). Solves waiting for the leader bird are
  in the outbox (`waddle-solves`). Progress (the furthest level and best times) is an
  account save (`waddle-progress`, `shared/waddle-save.ts`), so it follows each person to
  another phone. Each round there keeps every solve, in the order they
  were played (the first 20), as each is a try on the leader bird. A round's own page
  sends any earlier waiting solve of that round before its own (`sendRound`).
- Waddles' leaderboards live in this app's database (`env.DB`, `webecke-app-games`):
  `waddle_progress` (each person's highest level solved) and `waddle_solves` (every solve
  of each round: its time, mode, super penguin, lives left (`lives`, empty for Relaxed),
  whether a hint was used, when the phone says it was played (`played_at`, which orders
  the tries) and when it arrived (`solved_at`, which breaks ties); rows from before
  migration `0004` have no `played_at` or `lives`). Its `solve_id` is made from when the
  phone says the solve was played, so one sent twice is kept once. Migration `0018` moved
  the first solves from `waddle_times` (the table before tries) over and dropped it. Rows are keyed by `user.id`, never email, and hold no names:
  the page looks names up with `usePeople()`. Only signed-in people can read or write
  them. Signing in shares the phone's progress with the account (`/api/waddle/progress`).
  Every solve is queued on the phone and sent at once; one that couldn't go (signed out,
  no signal, or a pass that ran out while the phone sat idle) stays queued and goes up
  the next time Waddles' page, a level or a leader bird opens signed in (`sync.ts`). A
  solve played signed out goes to the next person who signs in, marked `claimed`; the
  server leaves it out (`reason: 'earlier'`) when it was played before a try they already
  have of that round, so it can't become their first try. The level still counts.
- **The old names.** Waddles was called Floes, then (for a day) Waddle:
  - The game's pages are at `/waddles…`. Its code, storage, API and tables say `waddle`
    (`src/games/waddle/`, `games:waddle:v1:`, `/api/waddle/`, `waddle_…`); people don't
    see those, so they kept that name.
  - `/floes…` and `/waddle…` pages forward to `/waddles…` (`src/App.tsx`), for old links
    and home-screen shortcuts.
  - `storage.ts` moves anything saved under `games:floes:v1:` to `games:waddle:v1:` the
    first time a page reads or writes, merging progress if both are there.
  - Migrations `0001` and `0002` still say `floes_`; `0003` renamed the tables.
- Chess's games are tables now (below). Games from before are in `chess_games` (`migrations/0004`). Players are keyed by
  `user.id`; unlike Waddles, a game keeps each player's first name and goat picture, so
  people who aren't signed in can watch. Writes are one conditional `UPDATE` each (a
  move lands only if the game is still at the move the player saw), as D1 has no
  transactions.
- Rounds keeps, under `games:rounds:v1:`, its progress (`progress`: each case's attempts
  and best, each diagnosis's mastery) and the cases written there (`custom`, checked
  again whenever they're read). Both are account saves (`rounds-progress` and
  `rounds-custom`, `shared/rounds/save.ts`): kept for each person on the phone, and in
  their account once they're signed in. Starting progress over can't undo what another
  phone already sent: when two copies meet, the best of each is kept. A written case
  deleted on one phone comes back from another the same way.
- 36 Questions keeps on the phone, under `games:questions:v1:`, the game in progress
  (`game`: its deck, both names, the step, and Face each other; checked again whenever
  it's read), the last two names (`names`) and the deck maker's last choices (`setup`).
- 20 Questions keeps on the phone, under `games:twenty:v1:`, the game with friends
  (`friends`: names, scores and the round), the last names (`names`), and the games
  against the phone (`phone` and `solo`), each checked again whenever it's read.
- Emberwild keeps on the phone, under `games:ember:v1:`, the game you're playing (`game`,
  checked again whenever it's read), the setup you picked last (`setup`) and your wins,
  losses and best score (`record`, with `record:last` so a game counts once). `record` is
  an account save (`ember-record`); the game (each person's) and setup stay on the phone.
- Chalice keeps on the phone, under `games:chalice:v1:`, the game you're playing (`game`,
  checked again whenever it's read), the setup you picked last (`setup`) and your wins,
  losses and draws against the computer (`record`, with `record:last` so a game counts once).
  `record` is an account save (`chalice-record`); the game (each person's) and setup stay
  on the phone.
- Pulse keeps on the phone, under `games:pulse:v1:`, your settings (`settings`: note
  speed, timing offset, hit clicks, volume), the song and level you picked last (`pick`)
  and your best play of each song and level (`bests`), each checked again when it's read.
  The bests are an account save (`pulse-bests`, `shared/pulse/save.ts`): kept for each
  person on the phone, and in their account once they're signed in; settings and the pick
  are the phone's.
- Spellweave keeps on the phone, under `games:weave:levels:v1`, the stars and best score
  on each level, checked again when it's read. It's an account save (`weave`): kept for
  each person on the phone, and in their account once they're signed in.
- Webecke Quest's puzzle races keep the puzzle you're solving in `sessionStorage`
  (`games:quest:v1:puzzle`: the minigame, the race's seed and your go: Waddles' board and
  lives, Sudoku's grid, Wordwood's words found, Maki's taps and the belt's tick), one at a
  time, so a phone that reloads mid-race carries on (`src/games/quest/kits/saved.ts`).
- Star Slice keeps on the phone, under `games:starslice:v1:`, how many levels you've
  finished (`done`, for each person; the next to sign in takes the guest's if it's
  further). Signed in, its page, the end of a won level and its leaderboard send
  that up (`POST /api/starslice/progress`) and take the account's back if it's further, so
  levels finished signed out count once you sign in. The board is `starslice_progress`
  (`migrations/0020`): each person's levels finished and when they first got there
  (`reached_at`, which breaks ties), keyed by `user.id` with no names. A count only ever
  goes up, in one statement.
- Beacon keeps on the phone, under `games:beacon:v1:save`, your sparks, upgrade levels,
  gear levels, bought slots, loadout, stars on each campaign level, best Endless wave,
  runs, sparks earned, speed and sound (`shared/beacon/save.ts`), checked again when
  it's read; a save from before gear gets the starting kit. It's an account save
  (`beacon`): kept for each person on the phone, and in their account once they're
  signed in. Two copies put together keep the most of everything, and this phone's
  speed, sound and loadout.
- Gatecrash keeps on the phone, under `games:gatecrash:v1`, the stars on each level won,
  coins and upgrades, checked again when it's read. It's an account save (`gatecrash`).
- Night Shift keeps on the phone, under `games:nightshift:v1`, the best score, the furthest
  tower and how many runs, checked again when it's read. It's an account save (`nightshift`).
- Puppy Patch keeps on the phone, under `games:puppatch:v2:progress`, the highest unlocked
  level and the stars and best score on each cleared level. Sound stays under
  `games:puppatch:v1:sound`. Best runs still go to the arcade board (`puppatch-best`).
- Bannerfall keeps on the phone, under `games:bannerfall:v1`, each campaign battle's best
  stars, forge levels, the loadout, and battles won and fought, checked again when it's
  read (a forge worth more honor than the stars give is dropped). It's an account save
  (`bannerfall`); two copies keep the most stars and forge levels. (Online it's a party
  seat, `games:party:v1:seat`; the old `games:bannerfall:page:v1` isn't used anymore.)
- Lowstar keeps, under `games:lowstar:v1`, its crystals, gold, shards, heroes (stars,
  level, echoes, trinket, floors left hurt), squad, trinkets, best floor and summon
  counts, checked again when it's read (`src/games/lowstar/storage.ts`). It's an account
  save (`shared/lowstar/account-save.ts`): kept for each person on the phone, and in
  their account once they're signed in. Auto and fast play stay on the phone, under
  `games:lowstar:prefs`.
- Tack keeps on the phone, under `games:tack:v1:`, the board, level and side picked last
  (`prefs`), each game on this phone with its score (`local:<board>:<opponent>`; Continue
  lists the unfinished ones; games against the computer are each person's on a shared
  phone, a game against a friend the phone's). Finished or forfeited games against the computer wait for
  your records in the outbox (`tack-results`; they were under `unsent`). Those go up
  whenever a Tack page opens signed in, so games played signed out count once you sign
  in, unless they were lost (`kept: false`). The server replays each one's moves
  and records it only if they're legal and the game is over, or, for a forfeit, not over
  yet (it can't check the computer's moves were really the computer's).
- Tack's online games live in their Durable Objects (each object's own storage, key
  `room`). After every change the object writes the lobby's copy (`tack_games`, with a
  `version` so an older write never overwrites a newer one) and each finished round's
  records (`tack_records`, a row per player), from `migrations/0006`, and each player's
  seat (`seats`, `migrations/0026`: whose move it is, for the front page's Your games). If the database
  write fails, the object keeps the records and tries again a minute later (its alarm).
  Like Chess, `tack_games` keeps each player's first name and goat for watchers;
  `tack_records` is keyed by `user.id` with no names (the page looks them up). An object
  nobody opens for 30 days deletes itself; the lobby stops showing waiting games after 2
  days and quiet ones after 14.
- Only games in `tack_games` get a WebSocket, so a made-up id never creates an object.
  The Worker passes the signed-in person to the object in a header it sets itself on a
  fresh request; nothing else from the browser reaches it.
- Tests run in Node, where `cloudflare:workers` doesn't exist: `vitest.config.ts` points
  it at `tests/cloudflare-workers.ts`. Tack's and the table's online tests drive `TackHost`
  and `TableHost` with fake sockets and real SQLite (the
  table's runs on `VenueHost`), and `tests/venue.test.ts` drives `VenueCore` with fake
  kinds; the Durable Object shells themselves only run in `wrangler dev`.
- Mafia's games are Webecke Party rooms' (below). When one ends, the room writes its
  records (`mafia_records`, from `migrations/0009`, a row per signed-in player: role,
  side, won, survived) for Mafia's record (`GET /api/mafia/records`). No names are kept;
  the page looks nothing up, since a record has no other people in it. The old lobby's
  code table, `mafia_games`, was dropped in `migrations/0035`.
- Each person gets the Mafia game as they may see it (`view` in `shared/mafia/game.ts`):
  their own role, their Mafia teammates if they're in the Mafia, the dead's roles or
  sides as the settings say, a revealed Mayor, and everything at the end or to a
  narrating host. Account ids never reach the page: players are known by a made-up
  `key`. The tests check a villager's view has nothing more. Roles are dealt with
  `crypto.getRandomValues`. The phone keeps the sound and voice switches under
  `games:mafia:v1:`.
- Undertow's dives live in party rooms (`shared/undertow/activity.ts`, in the room's
  venue): the room's clock runs ten times a second during a dive, moving the reveal and
  meetings along and sending each page where the people it can see are. Where people
  walk isn't saved; everything else is, as it happens. Each finished dive's records
  (`undertow_records`, a row per signed-in player: role, won, survived, keyed
  `party:<code>:<game>`; from `migrations/0014`) are written by the room; no names.
  `GET /api/undertow/records` adds them up. The old lobby's code table, `undertow_games`,
  was dropped in `migrations/0035`. Each page gets the game as its player may see it (`view` in
  `shared/undertow/game.ts`): a diver sees no one's role but their own, and doesn't learn
  someone was ambushed until the helmet is found; a Mimic sees the other Mimics; ghosts
  know who's gone but not who the Mimics are; the end shows everything. A TV gets
  `tvView`: what someone watching sees, but no helmets and no positions. Roles are dealt
  with the room's secure randomness.
- Table games' tables live in their venues (`GameVenue`, named by the code;
  storage key `game`), from `migrations/0011`. After every change the object writes the
  table's row (`table_games`: game, host, phase, seats, with a `version` and
  `created_at` so an older write never wins), who sits there and whether it's their move
  (`seats`, shared with Tack, for "Your tables" and the front page's Your games; `table_seats`
  had them until `migrations/0026`, which copied them over and stopped writing it; a later
  migration can drop it), and each finished game's results (`table_records`:
  place, seats, how many were computer players), all keyed by `user.id` with no names.
  Only codes in `table_games` get a WebSocket, and only under their own game's address.
  A code nobody has touched for a month can open a new table; a person may host 8
  unfinished tables of a game at once. Games on this phone aren't saved or recorded.
- Tuned In's games live in a Webecke Party room's venue, as its activity (below); players
  are known by their seat key, and account ids never reach the page. Signals and cards are
  drawn with `crypto.getRandomValues` in the Durable Object. Its old lobby's code table
  (`tuned_games`) was dropped in `migrations/0035`. Phones may still hold
  `games:tuned:v1:last` from the old lobby; nothing reads it.
- Goat Royale's party mode is a Webecke Party room now (below), and nothing about a brawl
  is saved or recorded. Its old party mode's code table (`royale_games`) was dropped in
  `migrations/0035`.
- Rang Riot's party mode is a Webecke Party room now, and nothing about a match is saved
  or recorded. Its old party mode's code table (`rangriot_games`) was dropped in
  `migrations/0035`.
- Bannerfall plays online only in Webecke Party rooms now, which keep its seats and troops
  with the room's game; the battle itself is never saved. The old battles' code table
  (`bannerfall_games`) was dropped in `migrations/0035`.
- Sol & Nox plays online only in party rooms now (below): the seats, and the world of the
  level being played (levers, plates, gates and lifts, gems, flags, falls, finish times),
  are the room's game data; where people are is kept only in memory. Its own rooms are
  gone, and their code table (`solnox_games`) was dropped in `migrations/0035`. Nothing is
  recorded.
- Webecke Party rooms live in their venues too (storage key `game`): the seats (each
  with its phones' made-up ids and, signed in, the account id; neither ever reaches a
  page), the host, who's opted in, the game being played (its activity's own data), each
  game's last settings, wins and the last 20 games. After every change the room writes
  its row (`party_rooms`, `migrations/0032`: who opened it, how many seats, the game on,
  with a `version` and `created_at` so an older write never wins, and `ended_at` once the
  host ends it, from `0034`); no names, and no records. Only codes in `party_rooms` of a
  party still going get a WebSocket. A code nobody has used for a day, or whose party
  ended, can open a new room; a person may have 5 going. The alarm runs the game's clock, wakes
  when someone may take host, and retries a failed write a minute later.
- Skull King's rooms live in their venues (storage key `game`): the host, and the game as
  their phone last sent it, player names as typed included, deleted after 30 days unused.
  Each writes its row (`skullking_rooms`, `migrations/0036`: who opened it, a `version` and
  `created_at` so an older write never wins, and `ended_at` once it's closed) with no names
  or scores. Only codes of rooms still open get a WebSocket; a person may have 5 open. The
  phone remembers its room's code under `games:skullking:v1:room`.
- Each venue also keeps which kind of game holds it (storage key `kind`). Until
  `wrangler.jsonc`'s migration `v6`, each kind had its own class (`MafiaGame`,
  `TableGame`, `UndertowGame`, `RoyaleRoom`); `v6` deleted them and their games, and
  `migrations/0015` marks every game that was still open as cancelled.
- Change the schema only with a new migration file; never edit one that has shipped.
  The deploy applies new ones before the new code goes live.
- The arcade games (Dungeon Dash, Parry, Spell Slinger, Tiles, Buzzy Bee, Turkey Trot, Conductor) keep each
  person's best run (score and how far it reached) under `games:<game>:v1:best`. It's an
  account save (`<game>-best`, `shared/arcade-best.ts`): kept for each person on the phone,
  and in their account once they're signed in, so a best set on another phone shows here.
  When the all-time leaderboard loads, your own row there raises it too, so a best sent
  before bests were saved to the account isn't lost.
- Birdle keeps under `games:birdle:v1:` every daily word each person has finished
  (`days`, an account save: `birdle-days`, `shared/birdle-save.ts`: won or lost, tries,
  the guesses for the newest 400 days, and when), today's word while it's being played
  (`day:<date>`, each person's), and the practice round (`practice`, the phone's). The
  stats are counted from `days` (`statsOf`), since two phones' counts can't be put
  together but their days can; the first result of a day stays. What the phone kept
  before (a `day:<date>` for every day and one `stats` for everyone) became the guest's
  `days`, with what the old stats counted that the days can't in `before`, so nobody's
  stats changed. Finished days
  waiting for the leader birds are in the outbox (`birdle-results`; they were under
  `unsent:<date>`). A waiting day goes up the next time a leader bird shows while you're
  signed in (`src/games/birdle/sync.ts`); the server only takes a day from the day before
  to the day after, and a day played signed out only if it was won.
- Birdle's leader birds are in `birdle_results` (`migrations/0005`): each person's first
  finished result for each day, keyed by `user.id` (no names): won, tries, seconds
  (empty if untimed), when the phone says it was played, and when it arrived
  (`solved_at`, which breaks ties).
- Reordering or removing Birdle's `ANSWERS`, or changing `FIRST_DAY` in
  `shared/birdle.ts`, changes the word for every day. Add new answers at the end only.
- Maki Loop keeps on the phone, under `games:maki:v4:` (`v1` to `v3` were from before
  the levels changed, while only the owner played), how far you've got and your best
  times (`progress`, in milliseconds), and the round in progress as its taps
  (`round:<key>` in sessionStorage, gone after an hour untouched). `progress` is an
  account save (`maki`, `shared/maki-save.ts`): kept for each person on the phone, and in
  their account once they're signed in. The speed stays on the phone.
- Changing how Maki Loop deals or plays (`shared/maki.ts`: the belt and its shapes, `TICK_MS`,
  the computer player) or a level's recipe (`shared/maki-levels.ts`) changes levels people
  have already played, and the times on them. Don't, unless the owner asks.
- Changing how Waddles makes puzzles (`shared/waddle.ts`), grades them
  (`shared/waddle-grade.ts`) or which size a level gets (`src/games/waddle/levels.ts`)
  changes boards people have already played. Don't, unless the owner asks, and then with
  a wipe for the levels that change (see "Wipes").
- **Play counts** are in `plays` (`migrations/0024`): a row for each go at a game (see
  "Counting plays"). `player` is `u:<user id>` signed in, or `d:<id>` signed out, where
  the id is a random one the phone made (`games:plays:v1:device`), so the stats can count
  different people without names. One person adds at most 300 plays of a game a day.
  The stats page (`/stats`) and `GET /api/plays/stats` are for admins only and give
  counts, never ids. Rows older than 400 days are deleted when the stats load.
- A public form that takes writes from people who aren't signed in needs the spam
  check: list its paths in `humanCheck` in `app.json` and use `useHumanCheck()`
  (see `packages/sdk/README.md`).

## Counting plays

The stats page (`/stats`, admins only) counts each game's plays and players. **A play is
one go**: a level or a day's puzzle, an arcade run, a match, a party game, a talk
session. Every game reports its own, the same way, from `src/plays.ts`:

- `trackPlay('<id>')` where a go starts: a Start or Play again button, the first move or
  tap of a run, the first guess. Starting a new saved game counts; opening a saved game
  again (Continue, a reload) doesn't, so count where a game is made, not where it's
  loaded.
- `usePlayStart('<id>', go)` when the go starts as a screen opens (a fight, a match, a
  practice game nobody saves): it counts once, and again each time `go` changes, so pass
  a number that goes up with each Play again. `null` counts nothing.
- An online game counts on each seated player's phone (never a watcher's or a TV's) when
  it starts, with a key naming that go: `trackPlay('<id>', `${code}:${round}`)`. The phone
  remembers keys it has counted, so a reconnect or reload doesn't count again.
- The table games count in the shared table code (`src/table/`), so a new table game is
  counted with no extra work.

`tests/plays.test.ts` fails if a game in `shared/games.ts` has no call with its id.

## Drawing

Games where people draw share one sketchpad. A drawing (`shared/sketch.ts`) is its strokes
as short text, never a picture, so it's small, sharp on a TV and can draw itself again.
`SketchPad` (`src/sketch/`) is what people draw on, `SketchView` shows a drawing, with
`playMs` for the replay. Check what a page sends with `parseSketch`, which also caps its
size. Saved drawings name inks and brushes by place, so only add to the end of those lists.
In a Webecke Party, a game that sends drawings sets `bigActs` in its activity.

## Adding a game

1. Give it an id and a game type in `shared/games.ts`. Its section on the front page is
   its type; within it, games with the same most players go in this list's order.
2. Make `src/games/<slug>/` with its pages, and its rules in `shared/<slug>.ts` with
   tests in `tests/`.
3. Add it to `PAGES` in `src/games/index.ts` (name, one-line tagline, a few words for its
   front-page tile (`hook`), its `daily` if it has a puzzle a day, a small icon, how
   many people play and whether computer players can (`players`: shown on its card, and
   its place in its section), and
   its own `theme` when it gets one; until then it wears the carnival. See "Look and feel").
4. Give it an API in `worker/games.ts`, answering under `/api/<id>/`. An arcade game uses
   the shared one (and needs a migration: `arcade_scores` only takes the games it names).
5. Add its paths in `Page` in `src/App.tsx`, under `/<slug>`.
6. With a leaderboard, end a round with the drawer and its board (see "A round ends the
   same way" at the top).
7. Give it a tutorial card: 3 or 4 steps in `TUTORIALS` (`src/tutorial/steps.ts`), each with a picture in `art.tsx` drawn in the game's own look.
8. Count its plays: call `trackPlay('<id>')` where each go starts (see "Counting plays").
   An online game where people take turns also writes its seats (`seatStatements`, and its
   link in `SEAT_PATHS` in `shared/seats.ts`), so it shows in Your games; a table game
   does both already.
9. Check it at 375px and at about 1280px wide, light and dark, before calling it done.

## Don't

- Don't change `wrangler.jsonc` beyond what CI allows (`scripts/check-apps.ts`): no
  routes, domains, other apps' databases, or `WEBECKE_*` settings.
- Don't commit `.dev.vars` or anything secret, or real people's details. Use
  `example.com` addresses in tests.
- Don't change anything outside this folder without the owner's OK.
- Don't deploy. Merging to `main` deploys every app.
