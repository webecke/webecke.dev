# Webecke Quest: design

**Status:** a draft for the owner to answer the open questions at the end. Nothing is
built yet. What's done and what's next is [plan.md](plan.md).

Webecke Quest is a board game for a room full of people: everyone's goat walks a trail
on the TV, and between turns everyone plays a short minigame on their phones for
apples. Apples buy flags on the trail's landmarks, and the most flags wins.

It's a game inside a [Webecke Party](party.md) room, so it gets the room's code, seats,
host, TV, pause and wins for free. What's new is that Quest runs other games inside
itself.

## Goals

- **Quest is a game in its own right.** It has a board, turns, money and a winner, and it
  counts as one win in the room.
- **The minigames are the games we already have,** cut down to a minute or two: a brawl,
  an arcade run, a puzzle, a dial. Each one has its rules written once and serves its own
  page, Party and Quest.
- **It needs a TV.** The board is on the TV; phones are each player's controller and
  secret screen.
- **Quick turns for a big group.** Eight people waiting through eight turns one at a time
  is slow, so everyone takes their turn at once (see "A round").
- **Our own game.** Board games with minigames are a genre. This one has its own board,
  money, ways to win and names.

**Not in this design:**
- More than one board. The first board is enough to find out if it's fun.
- Items, shops and power-ups. They're the obvious next thing, after people have played.
- Playing Quest without a TV, or online with people in different houses.

## Words

| Word | Meaning |
| --- | --- |
| **Quest** | One game of Webecke Quest, inside a party room |
| **Trail** | The board: a loop of spaces with forks, drawn on the TV |
| **Goat** | A player's piece on the trail: their own personality goat |
| **Apples** | The money. Won in minigames and found on the trail |
| **Landmark** | A special space. Plant your flag on one by paying apples |
| **Flag** | A landmark you hold. The most flags at the end wins |
| **Round** | Everyone moves, then everyone plays one minigame |
| **Minigame** | A short game played inside Quest, ending in places (first, second…) |

## The picture

```
Party room (code FQRTBK)
└── Now: Webecke Quest, round 4 of 10
    ├── Trail: 30 spaces, 2 forks, 5 landmarks
    ├── Goats: Ann  (at 12, 23 apples, 2 flags)
    │          Ben  (at 7,  41 apples, 1 flag)
    │          Cat  (at 19,  9 apples, 0 flags)
    │          Dan  (at 3,  15 apples, 2 flags)
    └── Minigame: Goat Royale, one life each   (or none: on the trail)
```

An analogy: the party room is the console and the couch. Quest is a game on it that,
like a game show host, hands the stage to a different act each round, then reads the
scoreboard and pays out. Each act (minigame) doesn't know it's on a show. It just plays its
round and says who came first.

## A round

1. **Roll, everyone at once.** Each phone shows a die to stop with a tap. If your path
   reaches a fork, your phone shows the fork and you pick a way before you move. Nobody
   sees anyone else's roll until the TV plays them.
2. **The TV plays the moves,** one goat at a time, last place first, a couple of seconds
   each. Last place first means the player behind gets first chance at a landmark.
3. **Spaces do things as goats land** (see "The trail"). A goat passing a landmark stops
   for a moment: that player's phone offers the flag ("Plant a flag on the Old Mill? 15
   apples"), with a few seconds to decide.
4. **The minigame.** The TV shows its name, a one-line how-to and the controls, and phones
   say Ready. It starts when everyone's ready, or after 15 seconds. Then it plays on its own
   screens: phones and TV switch to the minigame, with a thin Quest strip (round, apples)
   on the TV.
5. **Pay out.** The TV shows the places and apples go up: 10 for first, then 7, 5, 3, and
   1 for everyone else who played. Ties share the place's apples. Team minigames pay each
   winner 8 and each loser 2.

The last three rounds pay double, so nobody is out of it until the end.

**How long:** about 3 or 4 minutes a round. The host picks 6 rounds (about 20 minutes),
10 (about 35) or 15 (about 50) when setting it up.

## The trail

One loop of about 30 spaces with two forks, drawn as a mountain trail. Goats go round and
round it.

| Space | What it does |
| --- | --- |
| **Apple patch** | +3 apples |
| **Brambles** | −3 apples (never below 0) |
| **Landmark** | Plant your flag here (when passing or landing) |
| **Surprise** | A card from the Surprise deck, shown on the TV |
| **Challenge** | Pick another player to duel (see "Minigames") for 10 of their apples |
| **Fork** | Pick a way (on your phone, while rolling) |

**Landmarks and flags.** There are five landmarks (the Old Mill, the Lookout, the Hot
Spring, the Rope Bridge and the Summit Bell). An empty landmark costs 10 apples. Taking
one from someone costs its price plus 5, and the apples go to the player who held it. So a
landmark gets dearer each time it changes hands, and holding one pays when it's taken.

**Surprise cards** are short and shown to everyone: an apple shower (everyone +2), a
rockslide (back 3 spaces), a gust (swap places with a random goat), a gift (give 5 apples
to whoever has the fewest), and so on. The deck is shuffled with the room's dice.

**Winning.** After the last round the most flags wins; ties go to the most apples; a tie
in both shares the win. The room counts Quest's winners like any game's.

## Minigames

A minigame is a game that ends in **places**. Quest picks one each round, at random,
from the ones that fit how many are playing, without a repeat until all have been played.
The host can skip a minigame on the intro card.

### Where they come from

| Kind | How it works | First ones |
| --- | --- | --- |
| **Party games, cut short** | An activity Party already has, with a short preset | Goat Royale (one life, up to 4), Rang Riot (one round, up to 6), Tuned In (one dial: everyone guesses, closest first), Clash of Quips (one prompt, everyone answers and votes) |
| **Score races** | Everyone plays the same arcade run on their own phone for 30 to 45 seconds, from one seed. Highest score first | Dash, Tiles, Slinger, Parry, Buzzy Bee |
| **Puzzle races** | Everyone gets the same small puzzle from one seed. First to solve it wins; the server checks the answer | Waddles (a small board), Maki Loop (a small loop) |
| **Duels** | Two players, a timer on every turn, the board on the TV. For Challenge spaces, and two-player Quests | Tack, with 10 seconds a move |
| **Team games** | The room splits into two sides | Sol & Nox (pairs race a short level) |

Score races and puzzle races are where most minigames will come from cheaply: these games
already build a run or a puzzle from a seed, so the same seed gives everyone the same
game.

**Trust:** a puzzle race's winner can't be faked, because the server rebuilds the puzzle
from the seed and checks the answer. A score race takes each phone's score on its word, as
a TV-run game's result is today. It's a family game; if that ever matters, a run can
send its inputs instead and the server replays them, as Maki Loop's leaderboard does.

**While a minigame runs,** everyone playing sees its own screens. Anyone not in it (the
other players during a duel, or people watching) sees it on the TV.

## How it's built

### Quest is an activity that holds another

Quest is an activity (`shared/quest/`) that runs on the server, like Tuned In. Its data
holds the trail, the goats, the round and, while a minigame is on, the minigame's own
data:

```ts
interface QuestData {
  phase: 'roll' | 'moves' | 'flag' | 'intro' | 'minigame' | 'payout' | 'over';
  round: number;
  rounds: 6 | 10 | 15;
  goats: { key: string; at: number; apples: number; flags: number; goat: string }[];
  landmarks: { space: number; holder: string | null; price: number }[];
  minigame: { id: MinigameId; data: unknown; players: string[] } | null;
  // what each phone picked this round, the Surprise deck, the minigames played…
}
```

When a minigame is on, Quest passes things through to it:

- **Messages:** a page sends `{ mg: … }`, and Quest hands it to the minigame's `parse`
  and `apply`.
- **Views:** a page gets the minigame's view, plus a small Quest strip (round, apples,
  flags).
- **Clock, stream and runner:** the minigame's, while it runs (see "What the room
  needs").
- **The end:** when the minigame's `result` comes back, Quest turns its places into
  apples and goes back to the trail.

This works because every activity was written for it ("Ready for Quest" in
[party.md](party.md)): data is plain JSON, players are seat keys, and every game ends
with a result.

### A minigame

```ts
interface Minigame {
  activity: Activity;           // the same rules Party uses, or ones made only for Quest
  settings: unknown;            // its short preset: one life, one round, 45 seconds
  players: { min: number; max: number };
  sides?: 'pairs' | 'halves';   // a team game
  how: string;                  // one line for the intro card
  controls: string;             // "Tilt to steer, tap to jump"
}
```

The screens are the activity's own phone and TV screens (`src/party/activities.tsx`),
loaded when the minigame starts, inside Quest's frame.

### What the room needs

Small changes inside `apps/games/` (`shared/party/`, `worker/party/`), each tested:

1. **Places in results.** `Result` gains `places?: string[][]`: seat keys in order, each
   inner list a tie. A game that only names winners still works: Quest puts the winners
   first and everyone else after.
2. **Where a game runs, now.** `runsOn` is fixed for each activity today. Quest runs on the
   server but its minigame may run on the TV (Goat Royale) or a page. An optional
   `runsNow(data)` lets an activity say where it runs at the moment, and the room picks
   a runner from that (`worker/party/host.ts`).
3. **The clock's pace, now.** In the same way, `clock.ms` can be a number or a function of
   the data, so a minigame's clock runs while it's on.
4. **The stream** already goes to the TVs or the runner (Party added that for Quest).
   Quest's `stream` passes each message to the minigame's.

### Screens

- **TV:** the trail with every goat, the landmarks in their holders' colors, a scoreboard
  down the side, and the round. During a minigame, the minigame's TV screen with the Quest
  strip.
- **Phone:** your goat, apples, flags and place; the die and the fork while rolling; the
  flag offer; Ready on the intro card; then the minigame's phone screen.
- **Guests' goats.** Someone signed in walks the trail as their own personality goat. A
  guest gets one of the goats nobody in the room is using, for this Quest.

### People coming and going

- **Someone's phone goes** mid-Quest: their goat stays. The room rolls for them and takes
  the first way at a fork, they pass up flags, and they come last in minigames until
  they're back.
- **Someone arrives late:** see the open questions.

## Build order

Each step is one pull request:

1. **The room's part:** places in results, `runsNow`, and the clock's pace. No game changes.
2. **Quest on the trail:** the trail, rolling, forks, moves, spaces, landmarks and flags,
   rounds, payouts and the end, with its TV and phone screens. One minigame to start, Tuned
   In's one dial, since it already runs on the server.
3. **Then in parallel, one pull request each:**
   - Score races (one shared frame, then Dash, Tiles, Slinger, Parry, Buzzy Bee).
   - Puzzle races (Waddles, Maki Loop).
   - Goat Royale and Rang Riot as minigames (they run on the TV, so they use `runsNow`).
   - Duels: Tack with a turn timer, and Challenge spaces.
   - Clash of Quips' one prompt, and Sol & Nox in pairs.
4. **After a real Quest night:** tune the trail, the apples and the prices; then items,
   and a second trail.

## Open questions

1. **Theme and names.** Goats on a mountain trail, apples for money, flags on landmarks.
   Keep it, or another theme?
2. **How to win: flags on landmarks** (this draft), **or one place to buy a point**: pass
   the Summit Bell and ring it for 20 apples, once each time round. Flags are more back
   and forth (you can take someone's), the bell is simpler.
3. **Everyone rolls at once** (this draft), or **one at a time** with the room watching
   each roll? At once is about 4 times faster with 8 people. One at a time has more
   suspense on each roll.
4. **How many players?** This draft says 2 to 8 (8 goats fit on the trail and the
   scoreboard). With more people in the room, should the rest watch, or play in pairs
   sharing one goat?
5. **Late arrivals:** watch until the next Quest, or join at the next round with as many
   apples as whoever has the fewest and no flags?
6. **Bonus flags at the end:** three surprise awards (most minigames won, most apples
   found on the trail, most landmarks taken from others), worth a flag each? They're fun to
   reveal, but they can change the winner at the last moment.
7. **Score races on the page's word.** Fine for family, or should the first score races
   be only the games that can replay a run on the server?
