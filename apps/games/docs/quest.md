# Webecke Quest: design

**Status:** built, with three maps. What's done and what's next is [plan.md](plan.md).

Webecke Quest is a board game for a room full of people. Each player, or each team, picks a
piece and a color, and the pieces travel a map on the TV, one turn at a time. Between turns everyone plays a short minigame on their phone
to win **marbles**. Marbles buy **Boxes**, and whoever has the most Boxes at the end won
all the marbles.

It's a game inside a [Webecke Party](party.md) room, so it gets the room's code, seats,
host, TV, pause and wins for free. What's new is that Quest runs other games inside
itself.

## Goals

- **Quest is a game in its own right.** It has a map, turns, money and a winner, and it
  counts as one win in the room.
- **The minigames are the games we already have,** cut down to a minute or two: a brawl,
  an arcade run, a puzzle, a duel. Each one has its rules written once, and they serve its
  own page, Party and Quest.
- **It needs a TV.** The map is on the TV; phones are each player's controller.
- **Luck and skill both count.** Skill in minigames earns marbles; the dice move you. A
  kid can beat a teenager with good rolls.
- **Big groups work,** with teams sharing a piece so turns don't drag.

**Not in the first version:**
- Playing Quest without a TV, or with people in different houses.

## Words

| Word | Meaning |
| --- | --- |
| **Quest** | One game of Webecke Quest, inside a party room |
| **Map** | Where the game happens. Each map has its own shape and its own theme |
| **Piece** | What moves on the map: a player, or a team. A little token (a lantern, a potato, a surf boat…) in the team's color, dressed for the map. Never the Box: that's the prize |
| **Marbles** | The money. Won in minigames and found on the map |
| **Box** | What wins. A plain brown shipping box, bought with marbles |
| **Power-up** | Something a piece carries and uses on its turn: another die, an extra roll, a shield |
| **Round** | Every piece takes a turn, then everyone plays a minigame |
| **Minigame** | A short game played inside Quest, ending in places (first, second…) |

## The picture

```
Party room (code FQRTBK)
└── Now: Webecke Quest on Goat Mountain, round 4 of 10, teams of two
    ├── Map:    the climb, 20 spaces from the start to the summit, 2 forks
    ├── Pieces: Ann & Ben  (space 12, 23 marbles, 1 Box, a Double die)
    │           Cat & Dan  (space 7,  41 marbles, 0 Boxes)
    │           Eve & Fay  (space 18,  9 marbles, 2 Boxes, a Shield)
    ├── Box:    20 marbles, at the summit
    └── Minigame: Goat Royale, one life each   (or none: on the map)
```

An analogy: the party room is the console and the couch. Quest is a game on it that, like
a game show host, hands the stage to a different act each round, then reads the
scoreboard and pays out in marbles. Each act (a minigame) doesn't know it's on a show. It
plays its round and says who came first.

## Picking teams, pieces and colors

Every Quest starts with a pick step (the rules' `pick` phase), before round 1, and it
happens while people are still joining the room: there's no second lobby. Quest **opens as
soon as the host picks it** in the room (`opensEarly`; see [party.md](party.md)), with
whoever is there, the host alone too, and no TV needed yet. Everyone who joins the room
after lands straight in it, not on a team yet, and a phone that was away when it opened
joins it by itself when it's back. The TV shows it live as it happens, and each phone does
its part. If Quest can't open yet (9 or more people on Solo, more than 8 pieces), it's just
picked, and opens once the host's Settings fit.

- **Solo:** everyone is their own piece at once, and picks a piece and a color.
- **Pairs and threes:** the setting is the most on a team (Up to 2, Up to 3). On their
  phone, everyone **makes a team** or **joins** one with room. Whoever makes a team (its
  first person) picks its piece and color, even on a team of one; if they leave it, the
  next person on it picks, and the picks stay. People can leave or switch teams until it
  starts. At most 8 teams.
- **The host can move anyone** (`{ t: 'move', who, to }`): onto a team with room (`to:
  'team'`, named by a person on it, `first`, as joining is), onto a new team of their own
  (`'new'`, if there's room for another team), or off any team to wait (`'waiting'`).
  Moving a team's maker hands the picks to its next person, as leaving does. Anyone else
  gets "Only the host can move people.", and a full team "That team is full.".
- **No two teams have the same piece or the same color.** 14 pieces (`TOKEN_IDS` in
  `shared/quest/tokens.ts`): a lantern, a potato, a surf boat, a cheese, a duck, a marble,
  a goat bell, a truck, a rocket, a teapot, a sushi roll, a mushroom, a pinecone and a
  cactus. The Box used to be a piece too; it's only the prize now, and a game saved back
  then reads its Box piece as the lantern (`OLD_TOKENS`). 12 colors (`COLOR_IDS`): red, orange, yellow, lime, green, teal, sky, blue,
  purple, pink, brown and white.
- **The host can change the settings** while people pick (`{ t: 'settings', settings }`):
  the map, rounds, teams and Bonus Boxes. Changing the teams keeps people together where it
  can: to Solo, each team's maker keeps its piece and everyone else gets their own (refused
  past 8 people); to smaller teams, a team's last people go back to "not on a team yet";
  from Solo to teams, everyone starts as a team of one. The room keeps the new settings
  for Play again (`settingsNow`).
- **It starts** when the host taps Start. It never starts by itself: people are still
  arriving, and the host knows when everyone's in. Start needs 2 people and a TV in the
  room (the room tells Quest how many TVs are here). Then anyone not on a team goes to the
  team with room that has the fewest people, or makes their own if there's room for
  another team, and any team still missing a piece or a color gets a free one at random.
  If everyone ended up on one team, the last of them makes a second. Quest needs 2 pieces.
  If the host's phone goes away, anyone can take over as host from the pick screen once
  it's been gone 2 minutes, as in the room's lobby.
- **The TV** (`Picking`, `moments/Picking.tsx`) shows the room's code big, top right, for
  anyone still to join, and every team as a compact card: its piece big in its color, with
  its people's faces and names right by it. The cards stand in a centered grid that grows
  and shrinks with how many there are (`moments/pickLayout.ts`), so one team is one card in
  the middle and eight teams of three still fit a 1280×720 TV. A card pops in, its piece
  bounces in and the card glows its color when the maker picks, faces drop in when people
  join and slide away when they leave, and cards glide to their new spots. Anyone not on a
  team waits in a panel at the side. The host shows only as a crown by their name. Along the
  bottom, "Starting soon", and "Everyone's ready!" when all is set (it never says who starts it).
- **The phone** (`Pick.tsx`) is one screen. At the top, your team: Make a team if you're
  not on one; once you are, your piece as it'll stand on the board, and if you made the
  team, the grid of pieces and the colors right there (ones another team has are greyed
  and crossed), folded behind Change once both are picked; everyone else on the team sees
  "Ann is picking." Then every team, with Join on the ones with room, and who's not on a
  team yet. The host also has Start, Settings (Quest's settings in a dialog) and Different
  game (back to the room's lobby with no game picked), Go to the Library under them (see
  The Library), and moves people by tapping them on the list: a sheet says where they can go (teams with room, a new team, off their team).

## A round

1. **Turns, one piece at a time,** last place first (fewest Boxes, then fewest marbles).
   Each round the order is worked out again.
2. **On your turn,** your phone shows your power-ups, if any (use one now or keep it),
   then the die. Tap to stop it. The TV shows the roll and your piece moving. At a fork,
   your phone asks which way: each way is a letter in a colored badge (A, B), and the TV
   draws a big arrow down the start of each way with the same badge, so everyone can see
   which is which. A turn has 30 seconds to roll, or the die rolls itself, and 30 seconds
   to pick a way at a fork, or it takes the first way.
   The TV stays in close on your piece. Whenever it's waiting on you (to roll, pick a way,
   shop, buy the Box or call a duel), **See whole map** on your phone zooms the TV out to
   the full map, and **Zoom back in** returns to your piece. Anyone on the piece can tap
   it. While it's zoomed out, the TV puts away its turn banner and its Shop, Box and duel panels. It goes back
   in by itself when you make your move, and it never changes the clock.
3. **The space you land on does its thing** (see "Goat Mountain"). Passing a Shop stops
   you there to decide (30 seconds). **Reaching the Box** (passing or landing on its
   space) with enough marbles stops you there too: your phone shows **Buy the Box (20
   marbles)** and **Skip**, and the TV shows the offer (who, what it costs, what they have
   and what they'd have left) so the room sees the moment. In a team, whoever is rolling decides. It has the
   same 30 seconds as a fork or the Shop, and time's up buys it: Boxes win the game. Then
   you walk on with the steps you had left. Without the marbles, nothing stops you.
   **Every one of these clocks warns as it runs out** (`src/party/countdown.ts`): the
   TV gives a double beep at 10 seconds, a beep each second for the last 5 (each a little
   higher) and a short buzz at 0 if nobody chose; the phone that must choose buzzes at 10
   and at 5 (where phones can, and not with buzzing turned off), and its seconds go red and
   pulse for the last 5. Phones make no sound. A goat nobody holds gets none of it.
4. **The minigame.** The TV shows its name, a one-line how-to, the controls and who's
   ready; phones say Ready ("2 of 4 ready"; the host's adds "start when you like").
   Neither says it's waiting on the host. There's no clock: it starts once everyone
   playing is ready, or when the host taps Start, ready or not (`{ t: 'start' }`, only the
   host's, only on the intro card). If the host's phone has been away 2 minutes, the card lets anyone take over as host and
   start it. Then phones and TV switch to the minigame, with a thin Quest strip (round,
   marbles) on the TV.
5. **Pay out.** The TV shows the places and the marbles go up: 10 for first, then 7, 5, 3,
   and 1 for everyone else who played. Ties share the place's marbles. A minigame with
   two sides pays by side (see "Two sides").

The last three rounds pay double, so nobody is out of it until the end.

**How long:** the host picks 6, 10 or 15 rounds. A round is about 3 minutes with 4 pieces
and about 5 with 8, so the setup screen shows the time for the pieces in the room.

## Teams

The host picks **Solo**, **Up to 2** or **Up to 3** (`solo`, `pairs`, `threes`) when
setting up; people pick their own teams in the pick step.

- **A team is one piece:** one piece on the map, one purse of marbles, one Box count, one
  set of power-ups. So 8 people in pairs take 4 turns a round, not 8.
- **Its players take turns rolling,** one after another each turn. Any of them can pick
  the way at a fork, use a power-up or decide at the Shop.
- **Every team plays a round's minigame with the same number of people:** as many as the
  smallest team that still has anyone. When teams are even, that's everyone. On a bigger
  team the extras **sit it out**, picked fairly (`lineup` in `rules.ts`): whoever sat out
  the last one plays if a teammate can sit out instead, then whoever has sat out least,
  ties at random. Quest counts each person's sit-outs (`sat`, `satLast`). A team's place
  is its best player's place, among equal numbers. Some minigames are two sides, made of
  whole teams; a duel is always the two rollers.
- **Sitting out:** the phone says "You're sitting this one out. Cheer on Ann and Ben!", and
  the TV's intro card shows each team's piece, who's in for it and who sits out. If
  someone leaves before it starts, the lineup is picked again when it's no longer even;
  once it's running, it plays on without them.
- **The board shows pieces only,** never profile pictures. Whose turn it is shows the
  team's piece big with the name of who's rolling, and their small picture beside it in a
  team. Minigames show people's own pictures, ringed in their team's color.

Solo suits up to about 5 people; teams suit more. There are at most 8 pieces, so pairs
take up to 16 people and threes up to 24.

## Goat Mountain: the first map

A **line**: one way from the start to the summit, about 20 spaces, with two forks. Each
fork has a short, steep way (fewer spaces, more Thorns) and a long, easy one.

**The Box waits at the summit.** Reach it (passing counts) with 20 marbles and you're
offered a Box: buy it or skip it, then go back to the start. Arrive with less and you go
back to the start anyway, with your marbles. Land right on the summit (no steps left) and
it pays 10 marbles first, so 10 can be enough to buy. Steps left over keep going from the
start: a 6 with 4 to go at the summit walks 4 more from the bottom, and the space it ends on
counts as usual. Sliding back to the start never counts as landing on Start, so it pays
nothing. On the TV the Box sits on the summit's tile, and a goat that gets there
stands on the tile in front of it, covering it. So a climb is only worth making if you saved up, and "two spaces from the top
with 14 marbles" is a real worry. Buying one tears the Box open on the TV: inside, a Box.

| Space | What it does |
| --- | --- |
| **Start** | +8 marbles for landing on it (not for passing it, or starting there, or sliding back to it from Goat Mountain's summit) |
| **Marbles** | +3 marbles |
| **Thorns** | −3 marbles (never below 0) |
| **Power-up** | A random power-up, free |
| **Shop** | Buy power-ups with marbles (when passing or landing) |
| **Duel** | Pick another piece to duel (see "Duels") |
| **Surprise** | A card from the Surprise deck, shown on the TV |
| **Fork** | Pick a way |
| **Box space** | The summit, a beach, a room: +10 marbles for landing on it, the Box there or not; the Box is offered here when it's here. It looks the same on every map: a gold tile with a cardboard box on it |

**Surprise cards** are short and happen to everyone or to you: a marble shower (everyone
+2), a rockslide (back 3 spaces), a gust (swap places with a random goat), a gift (give 5
marbles to whoever has the fewest). The deck is shuffled with the room's dice.

### The other maps

The host picks the map in Quest's settings; Goat Mountain is the default. Each map has its
own shape and theme. The spaces, the marbles and the price of the Box stay the same, and
the pieces dress for the map (a beanie, a pirate hat, a headset with an antenna; the surf
boat goes bare).

| Shape | Theme | The Box |
| --- | --- | --- |
| **Line** | Goat Mountain: climb to the summit | Waits at the summit; buy it, then back to the start |
| **Loop** | Treasure Isles: hop round a ring of islands | Washes up on one of four beaches. Once someone buys it, it washes up on another |
| **Grid** | Star Station: one-way corridors, a way picked at airlocks | Beamed into one of four rooms. Once bought, it's beamed into another |

**Treasure Isles** is a loop of 34 spaces, clockwise round a lagoon, with no end: you go
round and round. Two forks each have a short cut over a reef (fewer spaces, more Thorns)
and a long way round an island. Four of the spaces are beaches, spread round the ring
(west, north-east, east and south), none on a fork's way, so both ways reach them.

**Star Station** is 38 spaces on a grid of corridors (4 columns by 3 rows of airlocks).
Every corridor runs one way: the outside clockwise, the middle row west, one middle shaft
down and the other up, so there's always a way on and every space can be reached. Five
airlocks are forks (straight on or turn); four are rooms, spread out: half way up the west
side, the middle of the top, the bottom-right corner and the middle of the bottom (none in
the top-left corner, where the TV's die shows).

On both, **the Box sits on one beach or room** at a time, drawn standing on that space's
tile (goats that get there stand on the tile in front of it, covering it, as on every map). Passing it or landing on it with
20 marbles offers it: buy it or skip it, and you keep walking. Then it's delivered to another beach or room,
picked with the game's dice, never the same one and, where there's room, at least 5 steps
away (`BOX_FAR`), so nobody can camp on it. On the Isles it also washes up at most 10 steps
ahead of a goat who could buy it next (`boxAhead`; the buyer, if nobody else has 20
marbles): everyone sails round the same way, so a Box washed up just behind the pack would
otherwise wait a whole lap. The TV shows it washing up or beaming in
(`deliver`, 3 seconds). Passing it without 20 marbles does nothing; landing on it without
says so. **Landing on any beach or room pays 10 marbles, the Box there or not**
(`BOX_SPACE_MARBLES`; not for passing it). With the Box there, the 10 come first and then the
offer, so the 10 can make the price. Nobody slides back to the
start, and a buyer may be offered it twice in one turn if it lands ahead of them and they
still have the marbles. The harbour and the docking bay are Start: landing there pays 8.

The TV's big moments (the round card, a Box bought, the payout…) are set in the map's
scene: the mountain at dusk, sunset over the sea and Skull Island, or space round the
station.

The Surprise deck is the same on every map. A rockslide (a big wave, an airlock jam) takes
you back 3 spaces, round the loop past the harbour if need be, and where two ways meet,
down either at random; a gust (a
squall, a teleporter glitch) swaps you with another goat.

## Power-ups

A piece carries up to 3 and uses one at the start of its turn, before rolling.

| Power-up | What it does |
| --- | --- |
| **Double die** | Roll two dice and add them |
| **Steady die** | Rolls only 1 to 3, for landing just where you want |
| **Gamble die** | Rolls 0 or 10 |
| **Extra roll** | Roll again after you move |
| **Shield** | Turn down one duel |

They come from Power-up spaces (free, random) and the Shop (for marbles). Prices are set
when we first play it.

## Duels

**Land on a Duel space** and you pick another piece and the stakes (30 seconds, the same
as a fork or the Shop):

- **Marbles:** 10 of theirs against 10 of yours.
- **A Box:** only if you both have one. The loser gives one Box to the winner.

The duel is a two-player minigame on your phones, shown on the TV for the room to watch:
first a face-off card (who against whom, for what), then the wheel spins to its minigame
(only duel ones are on it), then the same intro card as a round's (see "Minigames"): it
starts once the two are ready or the host starts it, they can practice first, and the host
can spin for another. In teams, each team sends whoever is rolling this turn. If one of the
two leaves before it starts, a teammate takes over, or the duel is off if they have none. A Shield turns a duel down: the TV
shows the challenger bounce off it. Duels are quick: Quick
Draw, and Connect 4, Dots and Boxes, Filler and Tack with only 3 seconds a move, so the
room isn't waiting on them.

It's a risk for the one who calls it too, so nobody can take from the leader for free, and
losing a Box always comes from losing a game you played, never from a lucky landing.

## Winning

After the last round, the most Boxes wins, then the most marbles; a tie in both shares
the win. The TV says the winner "won all the marbles". The room counts Quest's winners
like any game's: in teams, everyone on the winning team.

**Bonus Boxes**, a host setting, on unless the host turns it off: before the winner, three
awards, each worth a Box: the most minigames won, the most marbles found on the map, and
the most duels won.

## Minigames

A minigame is a game that ends in **places**. Quest picks one each round, at random, from
the ones that fit the people playing, without a repeat until all have been played. A big
wheel of minigames on the TV spins and lands on it before its intro card; phones hear which
only once it lands. The intro card has no clock: the host starts the minigame (or it starts
once everyone playing is ready), and can skip it for another, when the wheel spins again.

**Practice.** On the intro card, anyone playing the minigame can tap Practice, and the whole
room plays it for practice: the minigame itself, on the phones and the TV, just as in a real
round, with a Practice mode banner across the top of every screen and an End practice button
for everyone in the game. When it's over the TV and phones show its places for a few seconds,
then everyone is back on the intro card, with who's ready as it was, to practice again or
play. Nothing counts: no marbles, and no minigame won. The real one is a fresh run (its own
course, puzzle or show), so practice is never a preview of it. While it's on, Start, I'm ready
and A different minigame wait (the host can still pause). If the last one not ready left
meanwhile, the real one starts when practice ends.

**How to play.** The intro card's **?** opens how to play it: its line on how, the
controls, how places pay in Quest and a few tips (each minigame's `tips`). The TV's intro
has a box along the bottom that shows the same lines one at a time, a new one every 5
seconds, and holds while the party is paused.

| Kind | How it works | First ones |
| --- | --- | --- |
| **Party games, cut short** | An activity Party already has, with a short preset | Goat Royale (one life, up to 4), Rang Riot (one round, up to 6), Clash of Quips (one prompt: everyone answers and votes) |
| **Score races** | Everyone plays the same arcade run on their own phone, from one seed, with one life: when your run's over you're out, no tries again. It ends as soon as one player is left, who wins; the rest place by how long they lasted. A run has a cap (40 seconds to a few minutes), and anyone still in then places by score. Tiles and Dash go by score instead, because lasting longest says nothing there: a Tiles run starts when its player taps Start, and Dash's monsters move only when you do. Their places go by tiles hit or by points, in or out, and the last one in plays on until they've passed everyone else, go out, or time's up (equal scores share a place). Where everyone plays one course (Buzzy Bee's meadow, Turkey Trot's farm, Dash's floors), the TV draws it with everyone on it, from what their phones stream (in Dash, their monsters and gold too). No boon picks: a run is pure play | Dash, Tiles, Slinger, Parry, Buzzy Bee, Turkey Trot, Star Slice |
| **Puzzle races** | Everyone gets the same small puzzle from one seed. First to solve it wins; the server checks the answer. It ends once everyone but one has solved it, so nobody waits on the last | Waddles (a small board), Sudoku (a 6×6), Wordwood (a small grid), Maki Loop (a small loop) |
| **Duels** | Two players, a timer on every turn, the board on the TV | Connect 4, Dots and Boxes (3×3), Filler (7×7) and Tack (classic; a tie is played again, up to 3 boards), with 3 seconds a move (run out and a careless move is played for you; a big 3, 2, 1 and a bar count it down on the TV and the phones, with the color round your own board on yours). In a round they're half against half (see "Two sides") |
| **Watch** | The TV shows something, phones answer, three or so rounds. Closest or quickest scores most | Stop the Clock, Follow the Box, Count the Flock, Copycat |
| **Two sides** | One or two teams against everyone else, split by the spaces they're on (see "Two sides") | Troll Bridge, Saucer Attack, Hiding in the Herd, Sleeping Giant, Big Billy, Round-Up, Marble Jar |
| **Quest's own** | Made for Quest, with no game behind them | Quick Draw (tap on GO), Rock Paper Scissors (a knockout: pairs play a best of 3, all at once, and winners play winners until one is left; a bye for an odd one out; the rest place by the round they went out in, then games won). With 3 or more pieces, a round's Rock Paper Scissors is half against half instead |

Score races and puzzle races are where most minigames will come from cheaply: those games
already build a run or a puzzle from a seed, so the same seed gives everyone the same game.

**Built as kits.** Each kind is a kit (`shared/quest/kits/`): the clock, the reports, the
places and the TV's screens, written once. A game joins by fitting its own rules to a kit in
a few lines (`shared/quest/minigames/<id>.ts`), so Quest knows about games and no game knows
about Quest. A speed duel also works as a round's minigame: everyone pairs off at once, red against
blue (or, with only two pieces, and in The Library, everyone for themselves, the winners
sharing first place). The first of each: Speed Connect 4 (then Speed Dots, Speed
Filler and Speed Tack), Tiles Race and Waddles Race.

**Trust:** a puzzle race's winner can't be faked, because the server rebuilds the puzzle
from the seed and checks the answer. A score race takes each phone's score on its word, as
a TV-run game's result is today, and Stop the Clock each phone's own time (from Go,
within the show). It's a family game.

**Stop the Clock** opens every round with a get-ready, so nobody is caught out: the TV says
**Hold your button!** (each face lights up as that phone's button goes down), then
**Ready… Set… Go!**, and the stopwatch starts at 0.00 on Go. Phones show the same, in step:
"Hold the button now!" until it's held, then Ready, Set and Go. Every hold is timed from Go.
Letting go before Go, or in the 3 seconds the digits still show, doesn't count: the phone
asks you to hold again. Someone who wasn't holding at Go can still press and let go on the
target; their time counts from Go all the same.

**While a minigame runs,** everyone in it sees its own screens. Anyone not in it (the
others during a duel, or people watching) sees it on the TV.

## Two sides

Some rounds, the spaces your pieces end their turns on pick the sides. Blue spaces (marbles,
power-ups, the Box's, Start) make a piece blue, and thorns make it red. Everything else is
green (surprises, duels, the Shop), and a coin flip makes it blue or red. Then
(`shared/quest/sides.ts`):

| The smaller side | The minigame |
| --- | --- |
| Nobody | Free-for-all |
| 1 piece, of 3 or more | One against everyone |
| 2 pieces, of 6 or more | Two against everyone |
| Even, or one apart | Half against half |
| Anything else (3 against 5) | Free-for-all |

- **About half the rounds are a free-for-all.** A coin flip makes half of them one whatever the
  spaces say (`FREE_FOR_ALL`); in the rest the greens turn whichever way makes sides, and now and then
  the spaces can't. Any round can have sides, and two in a row can. A minigame with sides doesn't
  come back till the others that fit have been played.
- **A team stays together:** it's one piece, so all its people are on one side.
- **The TV shows it** (`sides`, `SIDES_MS`) between the last turn and the wheel: each piece's
  color, the coin flips, then the two sides. The wheel then has only minigames that fit. A
  round that ends up a free-for-all goes straight to the wheel. Sides have a symbol as well as a color.
- **If someone leaves** before it starts and a side is empty, or there are too few people, the
  wheel spins again for a free-for-all. The same goes when two would no longer face more than two. The host's "A different minigame" picks another with
  sides.
- **It pays by side** (`SIDE_PAYOUT`), since a whole side wins together: the few win 12 each,
  everyone else 6 each when they win, and losing pays 2. Half against half pays 8 and 2. The
  last three rounds double it, as always.
- **In The Library** the host picks who's the few (one, or two with 5 or more people), or leaves
  it to chance. Play again gives someone else a go. For half against half there's **Two sides**
  above the list, with 4 or more people (see The Library).

**Half against half** (`shared/quest/kits/pairs.ts`) is for the one-on-ones: Speed Connect 4,
Speed Dots, Speed Filler, Speed Tack and Rock Paper Scissors. Each match is one person from red
against one from blue, all at once, and the side that wins the most matches wins.

- **They're a round's only this way.** The free-for-all wheel leaves them out, unless there are
  just two pieces: those never split, so it's one against one, or team against team. Duels on the
  board use them as ever. Races, Quick Draw and the watch games are always free-for-alls.
- **Uneven sides:** as many matches as people on the bigger side. A computer plays
  for each person the smaller side is missing, and a match it wins counts for that side.
- **A drawn board** counts for neither side. **Level on matches,** the side that got to that many
  first wins; both at the same moment, or nobody won any, it's a coin toss.
- **Every match is played out,** even once a side can't be caught.
- **Rock Paper Scissors** is one best of 3 each, with no knockout.
- **If someone leaves,** a computer finishes their board; in Rock Paper Scissors whoever they
  were playing wins the match. A side that's all gone loses.
- **The TV** has each side's count over the matches, with everyone's side by their name (red on
  the left). Your phone has the count too, with who you're playing.

**Live minigames** (`shared/quest/kits/live.ts`) run on the lead TV, as Goat Royale does: phones
are a stick and a button, and what's on that TV is what happened. The rules keep the sides, the
seed and what the TV last said, and the lead TV tells any other where everyone is once a
second, so another TV can take over. If none does, time runs out and the
game's `onTime` side wins.

- **Troll Bridge.** Goats cross one ridge after another, with 5 bridges, then 4, 3 and 2 (two
  goats alone cross three ridges). On each, the troll hides under a bridge and every goat picks
  one, in secret, while the room talks and lies out loud. The goats walk out and the troll flings
  everyone on its bridge. Two trolls take turns, a ridge each. The goats win if enough of them
  cross the last ridge: one in five, rounded up.
- **Saucer Attack** (live). Seen from the side: UFOs fly along the sky and drop bombs on goats
  running left and right on a strip of ground. A mark shows where each will land, about a second
  ahead. A goat in the air when it lands is safe, even right under it, but needs a moment after
  each jump before the next. Two UFOs drop half as often each. The goats win if a third of them
  (at least one) last 45 seconds.
- **Hiding in the Herd** (live). A field of goats that all look and walk alike; a few are people,
  who find their own goat on their phone. Hunters share water balloons (four more than there are
  sneaks), and one splashes every goat inside the crosshair's ring, sneak or not. A flag rings a few seconds after it's reached, so it gives nobody away, but a sneak's
  third flag rings at once: that goat glows gold with its name, and no balloon can touch it. It
  plays on till every sneak is splashed or safe, and the sneaks win if two in three are safe. They
  also win, however many are splashed, if the hunters run out of balloons with a sneak still out
  there; time up (2 minutes), anyone still out there counts as splashed. Each sneak
  also earns marbles of their own, on top of their side's: one a flag, and two more for never
  being splashed (`bonus`, doubled in a double round).
- **Sleeping Giant** (live). Goats creep toward the giant's marbles and freeze when it opens its
  eyes, after a short stir (which it can fake). A goat's phone is one button: hold to creep, let
  go to stop, at once. Let go during the stir and you're never caught. Caught moving, a goat
  starts over, once it has let go. A giant alone hardly rests between looks. The goats win if a
  third of them get there in 60 seconds.
- **Big Billy** (live). One enormous goat (or two) and everyone else shove each other off a
  crumbling mountaintop. Small goats climb back after 3.5 seconds; a Billy who falls is out. The
  goats win when every Billy is off. A Billy still up at 60 seconds wins; knocking every goat off at
  once doesn't. Billy is tuned for the goats to win about two in three.
- **Round-Up** (live). Dogs chase goats round a hedge maze, and a touch sends one to the pen. A
  goat that waits at a gate for four seconds or more (longer with more goats for each dog) lets
  everyone out, but not while a dog is close.
  A push toward a gap just before it, or just after, still takes it, and the phone's stick trails
  the thumb (`ways`, `src/games/quest/kits/steer.ts`), so a turn is always a short move. The dogs win when enough are
  penned at once (the TV says how many); at 60 seconds the goats do.
- **Marble Jar.** The TV shows a pile of things for 4.5 seconds and everyone guesses how many. The
  few get a longer look, on their phones. Each side's answer is its middle guess, and the closer one
  takes the round. First to 3.

## The Library

**The Library** is Quest's minigames on their own, to study up for a Quest or try one out:
no board, no dice, no Shop or Box, no marbles and no wins. It isn't a way to play Quest but
a place to go from its setup: the host's phone has **Go to the Library** under Settings in
Quest's pick step ("Practice the minigames. Nothing counts. One person is enough."), and it
opens at once. It needs the TV, like Quest, but **one person is enough** (Full Quest's Start
needs two). Quest's settings (map, rounds, teams, Bonus Boxes) don't change and don't apply
here; everyone is their own piece, for a color, up to 8, whatever the teams.

- **The host's phone** has **Spin the wheel** and, under it, **every minigame**: its icon,
  name and how to play. One that doesn't fit how many are here is greyed out, with why
  (Dial needs 3). A duel-only minigame (none yet) with more than two here asks the host who
  plays, or picks two at random. Everyone else's phone shows the same list ("Every
  minigame") to read up on, without saying the host is picking.
- **Two sides** (with 4 or more here) switches the list to the minigames that can be half against
  half: everyone's split at random into red and blue, as evenly as can be, and Play again splits
  them again. The wheel and "As usual" play those the other way, everyone for themselves.
- **Spin the wheel** spins Quest's wheel on the TV, picking from every minigame that fits,
  the ones not played yet first, so they all come up before any comes again. A minigame
  picked from the list counts as played too.
- **A minigame plays as in Quest:** its intro card (how to play, I'm ready, the host's
  Start, Practice, and the host's A different minigame, which goes back to the list), the
  minigame, then its places on the TV and every phone. The host gets **Play again** (the
  same minigame, a fresh seed) or **Pick another**; nobody else is told what's next.
- **Practice** is the whole room's, as in Quest (above): the minigame plays on the phones
  and the TV under a Practice mode banner, then it's back to the intro card. Until it ends,
  the host can't go back to the list or to setup.
- **The TV** shows "The Library", the room's code, every minigame (greyed where it doesn't
  fit) and who's here, then the wheel, the intro, the minigame and its places.
- **One player:** a score race runs until you're out (or time's up), and a puzzle race
  until you've solved it (or time's up). Quick Draw, the speed duels (against the
  computer) and the watch games play as they do with more. With two or more, everything
  is as in Quest.
- **Coming and going:** anyone who joins the room is in the list and plays the next
  minigame (one who joins mid-minigame watches it); anyone who leaves is gone from it. If
  the minigame in its intro no longer fits, it's back to the list; a duel whose player left
  gets someone else. The host can go **Back to Quest setup** (to play the full Quest with
  whoever's here) or **Leave The Library**. Back in setup, the teams, pieces and colors are
  as they were before the Library: anyone who left is off their team, and anyone who came
  in the Library picks like anyone arriving.
- **Nothing counts:** the room records no winner or history for it.

## People coming and going

- **Someone's phone goes** mid-Quest: their piece stays. The die rolls itself on their turn,
  forks take the first way, the Shop and Duel spaces pass, the Box is bought if they can pay, and they come last in minigames
  until they're back. In a team, their teammates carry on for them.
- **During the pick step,** someone who arrives picks like everyone else (solo, they get
  their own piece at once), and someone who leaves frees their spot; a team left empty is
  gone.
- **Someone arrives late,** after it: they join at the next round. With teams, they join
  the smallest team. Solo, they get a new piece at the start, with a free piece and color
  nobody has, as many marbles as whoever has the fewest, and no Boxes.

## How it's built

### Quest is an activity that holds another

Quest is an activity (`shared/quest/`) that runs on the server, like Tuned In. Its data
holds the map, the pieces, the round and, while a minigame is on, the minigame's own data:

```ts
interface QuestData {
  phase: 'pick' | 'turn' | 'decide' | 'intro' | 'minigame' | 'payout' | 'bonus' | 'over';
  map: MapId;
  round: number;
  rounds: 6 | 10 | 15;
  teams: 'solo' | 'pairs' | 'threes';
  pieces: {
    players: string[];          // seat keys; one when solo; the first picks for the team
    token: TokenId | null;      // the piece, picked in the pick step
    color: ColorId | null;
    roller: number;             // whose turn to roll, in a team
    at: number;                 // the space
    marbles: number;
    boxes: number;
    powerUps: PowerUpId[];      // up to 3
  }[];
  turn: number;                 // which piece is moving, in this round's order
  waiting: string[];            // not on a piece yet: in the pick step, or latecomers
  sat: Record<string, number>;  // how many minigames each person has sat out (uneven teams)
  satLast: string[];            // who sat out the last one
  box: { space: number; price: number };
  minigame: { id: MinigameId; data: unknown; players: string[] } | null; // players: this one's lineup
  // the Surprise deck, the minigames played, the tallies for Bonus Boxes…
}
```

While a minigame is on, Quest passes things through to it:

- **Messages:** a page sends `{ mg: … }`, and Quest hands it to the minigame's `parse`
  and `apply`.
- **Views:** a page gets the minigame's view, plus a small Quest strip.
- **Clock, stream and runner:** the minigame's, while it runs (see "What the room
  needs").
- **The end:** when the minigame's `result` comes back, Quest turns its places into
  marbles and goes back to the map.

A minigame taken out of Quest (Dial) can still be in a saved game. Every way in reads the
data through `upgrade` (`shared/quest/rules.ts`), which drops it from the minigames played
and the wheel. If it was the round's minigame, picked or on, the round goes to the intro
card of another one for the same lineup (no marbles paid for the one that's gone); in The
Library it goes back to the list.

This works because every activity was written for it ("Ready for Quest" in
[party.md](party.md)): data is plain JSON, players are seat keys, and every game ends
with a result.

### A minigame

```ts
interface Minigame {
  activity: Activity;           // the same rules Party uses, or ones made only for Quest
  settings: unknown;            // its short preset: one life, one round, 45 seconds
  players: { min: number; max: number };
  sides?: { shape: 'few' | 'half'; a: SideRole; b: SideRole }; // two sides of whole teams, only ever played that way
  halves?: Minigame;            // the same one half against half, for a one-on-one
  duel?: true;                  // two players, for Duel spaces
  how: string;                  // one line for the intro card
  controls: string;             // "Tilt to steer, tap to jump"
}
```

The screens are the activity's own phone and TV screens (`src/party/activities.tsx`),
loaded when the minigame starts, inside Quest's frame.

### A map

A map is data, not code (`shared/quest/maps/`): its spaces (kind, position on the TV,
where each leads), where the Box can be (`boxSpots`) and whether it moves once bought
(`boxMoves`). A map without `boxMoves` is a line: the Box waits at its summit and everyone
slides back after a buy. The line, the loop and the grid are three shapes of the same
data, so a new map is mostly drawing: its scene and its way between spaces in
`src/games/quest/board/`, its words (fork names, how its Box works, its outfit) in
`src/games/quest/maps.tsx`.

### What the room needs

Small changes inside `apps/games/` (`shared/party/`, `worker/party/`), each tested:

1. **Places in results.** `Result` gains `places?: string[][]`: seat keys in order, each
   inner list a tie. A game that only names winners still works: Quest puts the winners
   first and everyone else after.
2. **Where a game runs, now.** `runsOn` is fixed for each activity today. Quest runs on the
   server but its minigame may run on the TV (Goat Royale) or a page. An optional
   `runsNow(data)` lets an activity say where it runs at the moment, and the room picks a
   runner from that (`worker/party/host.ts`).
3. **The clock's pace, now.** In the same way, `clock.ms` can be a number or a function of
   the data, so a minigame's clock runs while it's on.
4. **The stream** already goes to the TVs or the runner (Party added that for Quest).
   Quest's `stream` passes each message to the minigame's.

### Screens

- **TV:** first the pick step (above). Then the map with every piece, the Box, a scoreboard down the side (Boxes, marbles,
  power-ups) and the round. During a minigame, the minigame's TV screen with the Quest
  strip. Its clocks beep as they run out: a score or puzzle race's time (not one with no
  clock, like Buzzy Bee's), and a watch game's answer time; a speed
  duel's 3 seconds a move doesn't, or it would beep all game.
- **Phone:** first the pick step. Then your piece's marbles, Boxes, power-ups and place; on your turn, power-ups,
  the die and the fork, and See whole map for the TV; the Shop, the Box (Buy or Skip) and the Duel when you reach them; Ready on the
  intro card (or that you're sitting it out), and the host's Start; then the minigame's
  phone screen.

## Build order

Each step is one pull request:

1. **The room's part:** places in results, `runsNow`, and the clock's pace. No game
   changes.
2. **Quest on Goat Mountain:** the map, turns, forks, spaces, the Box, rounds, payouts,
   teams, latecomers and the end, with its TV and phone screens. One minigame to start:
   Tuned In's one dial, since it already runs on the server. *Done, with more than planned:
   power-ups and the Shop, duels (with a face-off on the TV, played as Quick Draw), bonus
   Boxes, and a second minigame, Quick Draw. Dial was later taken out of Quest, as it
   didn't make sense there; Tuned In keeps its dial.*
3. **Then in parallel, one pull request each:**
   - Duels: Connect 4 and Tack with a very short turn timer (3 seconds a move).
   - Score races (one shared frame, then Dash, Tiles, Slinger, Parry, Buzzy Bee).
   - Puzzle races (Waddles, Sudoku, Wordwood, Maki Loop).
   - Goat Royale and Rang Riot as minigames (they run on the TV, so they use `runsNow`).
   - Clash of Quips' one prompt, and Sol & Nox as two sides.
4. **After a real Quest night:** tune the map, the marbles, the prices and the power-ups.
   Then the next maps: treasure islands (the loop) and the space station (the grid), with
   the Box that moves. *Done: Treasure Isles and Star Station.*
