# Webecke Party: design

**Status:** the room and Tuned In in it are built (step 1); TV-run games and the stream are next. What's done and what's next is [plan.md](plan.md).

Webecke Party is one room for a group's whole evening: one 6-letter code, one TV,
everyone on their own phone. The host moves everyone from game to game, and the room counts each
person's wins.

It is also the one way to build every live game from now on. Today each live game
(Mafia, Undertow, Tuned In, Goat Royale, Rang Riot, Bannerfall, Sol & Nox) has its own
copy of the same things: people joining by code, the host, reconnecting, the TV, the
lobby. This design writes those once, in the room, and each game brings only its rules
and its screens.

Webecke Quest (a board game with minigames between turns) comes later. This design
doesn't build it, but it leaves room for it: see "Ready for Quest".

## Goals

- **One room for the evening.** One code, one or more TVs, and the host picks the next
  game. Every phone and TV switches to it at once.
- **Anyone can join any game.** A guest types a name; someone signed in gets their name
  and goat.
- **Wins per player** for the room, counted from each game's result.
- **Any device can be the TV,** with someone signed in on it.
- **A TV is optional.** Games that need one say so; the rest work on phones alone.
- **One way to build a live game,** so a new party game is its rules plus its screens.

**Not in this design:**
- Quest itself.
- Table games and Tack. They stay as they are: turn-based board games are a different
  thing.
- Leaderboards across rooms.
- Any change outside `apps/games/`.

## Words

| Word | Meaning |
| --- | --- |
| **Room** | One Webecke Party, under one 6-letter code, for one evening |
| **Seat** | One person in the room, on one phone. A guest or someone signed in |
| **Host** | The seat that runs the room: picks games, starts them, kicks |
| **TV** | A screen everyone can see, opened by someone signed in. Not a seat; it never sees anyone's secrets |
| **Activity** | A game as it runs inside a room: its rules, plus what its phones and TV show |
| **Result** | How an activity ended: who won |
| **Stream** | Fast messages an activity sends between pages that are never saved (controls, positions) |

## The picture

```
Room  (code FQRTBK, one evening)
├── Seats: Ann (host), Ben, Cat (guest), Dan (guest)
├── TVs:   the living-room TV
├── Wins:  Ann 2, Ben 1, Cat 0, Dan 1
├── Shelf: the games the host can pick, with the settings last used for each
├── Next:  the game the host has picked, or none yet
└── Now:   Tuned In, round 3 of 8   (or nothing: the room's lobby)
```

Like a games console: the room is the couch, the TV and the controllers, and stays all
evening. The activity is the cartridge, swapped between games.

## The room

### What it saves

| Field | What |
| --- | --- |
| `code` | The join code |
| `host` | The host's seat |
| `choice` | The game the host has picked to play next (and the one on, or just played), or none: a new room has none |
| `signup` | A game the host picked with fewer spots than people here, while people opt in: the game, its settings and who's in, first come |
| `seats` | Everyone who has joined (below) |
| `wins` | Wins per seat |
| `now` | The activity playing (its id, settings, players and saved data), or none |
| `game` | How many games have started in this room, for play counts |
| `shelf` | The settings last used for each activity, so Play again keeps them |
| `history` | The last 20 games: which activity, who won, when |
| `audio` | The host's sound levels for every TV, 0 to 100: `master` (Volume), `music` and `effects` (80, 50 and 100 to start; a room saved before has these) |
| `version`, `createdAt`, `updatedAt` | As every venue keeps them |

### Seats

Each seat has:

- **A public key** (a short random id): how pages and activities name the seat.
- **A secret** (16 to 40 random characters, made by the phone and kept in
  `localStorage`, like Goat Royale's phone ids). The phone sends it when it connects,
  and the room gives back the same seat. The secret is never sent to any page; only the
  public key is.
- **A name and picture.** A guest types a name (1 to 20 characters, tidied, made
  unique in the room by adding a number). Someone signed in gets their first name and
  goat, as the existing games do.
- **An account id,** kept only on the server, for someone signed in. It lets them get
  their seat back on another device, and lets an activity write records for them. It
  never reaches a page.
- **Online:** whether one of its pages is connected now.

A kicked seat is removed, and its secret can't join again during that game. Kicked
people can rejoin from the lobby, as a new seat.

### The host

- **Opening a room needs sign-in,** like hosting any game today. This keeps the limit
  on how many rooms one person opens at once (5).
- **The host always picks the game.** Opening a room asks nothing else. A game's own
  Host button opens a room with that game already picked (`{ game }` in the request), so
  a Mafia night is a party whose first game is Mafia.
- The host can **hand host** to any seat, a guest included.
- If the host's seat has been offline for 2 minutes, any seat can **take host**, so a
  dead phone doesn't stall the room.
- The host can **end the party**, after a confirm: in the lobby, under Leave the party,
  and during any game from the room's **party menu** (the ⋮ beside This screen is the TV
  at the top of the phone; `src/party/RoomMenu.tsx`), which also has Leave the party for
  anyone seated. A game that opens early (Quest's pick step and The Library) replaces the
  lobby, so that menu is the way out there. A game still going ends with nobody winning; wins already counted stay. Every phone and
  TV is told it's over (`gone`, and their pages say the host ended it), and the room keeps
  nothing open. Its row gets `ended_at`, so its code is free again at once and it stops
  counting toward the opener's 5 rooms.
- The host can **pause** a game for a moment (the button at the top of their phone).
  Every phone and TV shows Paused over the game; nothing anyone sends changes the game
  (the runner's page may still stream what's on its screen), and the room's clock and
  deadlines stop. Resume counts everyone down, 3, 2, 1, and the game carries on with the
  time it had. Pausing again during the count stops it.
  - **How the time stops.** A game only ever sees the room's **game clock**: real time
    less the time it has stood paused (`gameNow` and `gameCtx` in `room.ts`; the room
    keeps `pausedAt`, `resumeAt` and `pausedMs` with the game). Every deadline and time
    a game keeps is on that clock, so a pause changes nothing in the game's own data, and
    a game needs no code for it. The room turns a game's deadline back to real time for
    the alarm, and the alarm also ends the 3, 2, 1.
  - **A game on a page** (`runsOn` `'tv'` or `'page'`) stands still on its own: its
    screens get `paused` in the room's view and stop their loop. Sol & Nox's page counts
    the room's clock again after a pause, since it stood still.
  - **What the screens show holds too.** Countdowns, bars, Quest's wheel, its TV's playback
    and a race's field are worked out on each page from the view's times, on the
    **screens' clock** (`src/party/clock.ts`): the page's own clock less the time it has
    stood paused. The room's pages hold it from the view that says it's paused until its
    Resume's 3, 2, 1 is done (`resumesIn`), so a countdown stays where it was under the
    cover and carries on from there, with no jump. CSS animations under the cover hold
    too, and a run on a phone (a race's game, Undertow's walking and jobs) stands still.
    Outside a party it's the page's own clock.

- The host sets the **sound** for every TV from the Sound button beside Pause on their
  phone: Volume, Music and Sound effects, each 0 to 100. It works in the lobby, with no
  game picked, and during any game, paused too. The sliders send a few times a second
  while they move and once more when let go. A change is saved and goes to every page
  (the room's view has `audio`), but doesn't write the room's row in the database.
- **A TV beeps for a clock's last 5 seconds**, once a second, in every game that shows one
  running down (`src/party/beeps.ts`). It's a sound effect, so the levels and mute here apply.
- **Each TV can mute itself** with its own Sound button (kept on that device), which
  mutes its music and sound effects and nothing on another TV. What a TV plays is: its
  mute × Volume × Music or Sound effects (`src/soundLevels.ts`, each level on a curve).

### TVs

- Any device opens `/party/<CODE>/tv`, **with someone signed in on it**. Signed out, the
  page asks them to sign in first. It connects as a TV, with no seat, as Mafia's and
  Tuned In's TVs do today: nothing of the signed-in person's own reaches it.
- The person signed in on a TV doesn't need a seat, and a seat doesn't need to be the
  TV's person. The room keeps (on the server only) whose account each TV is.
- A room can have several TVs, and they all show the same thing.
- **The lead TV.** For an activity that runs on a TV (Goat Royale, Rang Riot), the
  first TV connected when it starts runs the game. If it drops, the activity pauses
  until a TV is back, and that one becomes the lead.

### The lobby and switching games

Between games, the room is in its **lobby**. A new room has no game picked:

- **Phones** show who's here, the wins, and a Join box for anyone not seated. The host's
  has **Pick a game**, which opens the list of every game on the shelf: its icon, what it
  is, how many play, and a note when it can't start now ("Needs a TV", "Needs 2 more",
  "People opt in"). Everyone else's says "You're in." once they're seated, and never that
  the host is picking or getting a game ready; after a game, only the host's phone has What
  next?. The crown by the host's name in the list is the only sign of who the host is.
- **The TV** shows the code, who's here and the wins, and the games on the shelf going
  by along the bottom (still, for people who reduce motion). After a game, it says how
  the last one went.

Once the host picks one (`choose`), every phone and TV wears that game's look and shows
its banner, "Up next". To start it:

1. The host's phone shows its players and buttons: **Start**, **Settings** (the game's
   settings, in their own dialog, starting from the ones it used last; kept with the
   room when it closes) and **Pick a different game**.
2. If everyone here fits, the host taps Start and everyone here plays.
3. If more people are here than the activity takes, the host taps **Ask who's in**
   instead. Every phone shows **I'm in** and the spots left, first come; anyone can sit
   it out again, and the TV shows who's in. The host starts it with whoever's in (at
   least the game's minimum), or picks another game (back to that game, picked). The
   rest watch.
4. Every phone and TV opens that activity.

**A game that opens early** (`opensEarly`; only Quest so far) skips these steps: it opens
the moment the host picks it (or the room opens with it), with everyone here, the host
alone too, and with no TV yet. Its own first step is where people gather (Quest's teams and
pieces), and everyone who joins the room after lands in it (it takes newcomers). A seat
that was away when it opened sends `join` again when its phone is back, and the room seats
it in the game; for any other game that `join` changes nothing. Opening needs no TV and no
minimum: the game's own start does that (Quest's host taps Start, which needs a TV and 2
people; the room tells the game how many TVs are here, `tvs` in `From`). Its host can change
its settings inside it, and the room keeps them for Play again and next time
(`settingsNow`). If it can't open (more here than it takes, or its rules refuse, as Quest
does past 8 pieces), it's just picked, and opens when the host changes its settings or
picks it again. To leave it for another game the host ends it, then picks none.

While a game is on, the host can **end it** (back to the lobby with the same game picked,
and no winner). When it ends by its own rules, the room adds the wins and the host's
phone asks **What next?**: **Play again** (the same activity, settings and players) or
**Pick a different game**, which goes back to the lobby with none picked.

### Joining and leaving during a game

- **Joining:** each activity says whether people can join mid-game (`joinMidway`). If
  they can (Tuned In), the new seat goes into the game. If not (Mafia), they watch until
  the next one.
- **Leaving:** the room tells the activity, which decides what happens (Tuned In drops
  their clues, or skips their turn on the mic). A seat that only goes offline hasn't left: it's still in the
  game, and comes back when the phone reconnects.

## The activity format

An activity is plain TypeScript with no React, in `shared/`, so it runs in the Durable
Object and in tests. Its pages are separate (see "The pages").

### What every activity has

| Part | What |
| --- | --- |
| `id`, `name` | Which game it is. The id is the game's id in `shared/games.ts`, so plays count for that game |
| `players` | The fewest and most players it takes |
| `needsTv` | Whether it can only start with a TV in the room |
| `joinMidway` | Whether a new seat joins a game in progress |
| `runsOn` | Where the game runs: `'server'` (its rules decide everything), `'tv'` (the lead TV runs it) or `'page'` (a player's page runs it) |
| `settings` | Its defaults, and checking what the host sent |
| `start` | The game's first data, from its players, settings and the room's dice |
| `parse` | A message from a page, or null when it makes no sense |
| `apply` | What a message does. It knows who sent it: a seat (and whether it's the host), or the lead TV |
| `join`, `leave` | A seat joining mid-game, or leaving |
| `deadline`, `timeout` | Its clock: when it next runs out, and what happens then |
| `view` | What a seat sees, what a TV sees, and what someone watching sees |
| `result` | How it ended, or null while it's going |
| `opensEarly`, `settingsNow` | Optional: it opens as soon as it's chosen, and its host can change its settings inside it (see "The lobby and switching games") |

`apply`, `timeout`, `join` and `leave` return the new data or an error, as
`VenueRules.apply` does today. The dice are the venue's secure randomness.

### The result

```ts
type Result = { winners: string[] };   // seats' public keys; empty for no winner
```

- A game with one winner names them; a tie names everyone tied.
- A team game names everyone on the winning team.
- A game nobody won, or one the host ended, names nobody.
- **A co-op game** (everyone on one side) names everyone when they do well, and nobody
  otherwise.

Wins only need winners. A result may also give everyone's **places** (`places`, seat
keys first to last, each inner list a tie), for Quest, which pays its minigames by
place; a game that leaves them out ranks its winners first and everyone else after
(`placesOf`). The room itself still counts only winners.

### The runner

A game that runs on the TV or a page has a **runner**: the page running it.

- `runsOn: 'tv'`: the lead TV, the first TV open when the game starts.
- `runsOn: 'page'`: the host's page if they're playing, else another player's.

The room keeps the same runner while its page is open, and picks another (the next TV,
or another player's page) when it goes; until then pages say they're waiting. The
runner's messages (`run {…}`) go to the activity's `runner()`, and only the runner's:
anyone else's are dropped. The room keeps whose accounts ran each game, on the server
only. The runner's page knows it's the runner (`runner` in the room's view and in
`Looking`), so it can run the game and send what happened, and a new runner can pick up
from the game's saved data.

### Optional: a stream

Some games send many small messages a second (a stick's position, where a character
is). Those don't go through `apply` and are never saved by the room. An activity that
needs them says, for players' messages and for the runner's:

- **How to check one:** a `parse` that drops anything malformed.
- **Who gets them as they are:** the runner, every TV, the players, the watchers,
  everyone, or nobody. A message never goes back to the page that sent it.

Pages get `s {from, m}`, with the sending seat's key (null from the runner or the
rules). Only players may send; anyone else's are dropped.

An activity can also **hear** players' messages (`hear`), to check a step or press a
plate. What it hears can change the game: **quietly** (kept in memory only, like where
everyone is, ten times a second, and saved with the next change that isn't quiet), or
saved and sent to everyone as usual. It can also answer pages with stream messages of
its own, to one seat or any of the groups above.

Goat Royale's controls are a stream from players to the lead TV. Bannerfall's asks go
from players to the runner and its snapshots from the runner to everyone. Sol & Nox's
positions go from players to everyone, and its rules hear them to press plates.

### Optional: a server clock

For Undertow, whose server moves the game ten times a second. An activity gives `clock`:
how often (at least every 50 ms), whether it's running now, and a `tick` that returns
what changed, quietly or not, and stream messages to send (each page's own view of who
is near). It runs while the game is on and anyone is here, so a quiet room can sleep.

### Optional: records

Mafia keeps a record of each game for each player. An activity gives `records`: a row
for each player, written when the game ends, only for seats signed in (a guest has no
account to keep it in). The room binds the account id first, so it never reaches the
activity. Rows wait in the room and are tried again a minute later if the database
fails, so each is written with `insert or ignore`.

### Where the game runs, and trust

- **`runsOn: 'server'`:** the rules decide everything. A page can only ask; the server
  checks. Nobody can fake a win.
- **`runsOn: 'tv'` and `'page'`:** the runner runs the game and tells the room what happened,
  including the result. The server can't check that, so wins from these games are taken
  on the TV's word. Since a TV needs someone signed in, the room knows whose account ran
  it, and keeps that with the game in `history` (on the server only). For a family app
  that's enough.

## Messages

**From a page:**

| Message | Who | What |
| --- | --- | --- |
| `join {name}` | Someone without a seat | Take a seat (a signed-in person's name comes from their account). From a seat, during a game that opened early and that they're not in: join that game |
| `rename {name}` | A seat | Change their name |
| `leave` | A seat | Leave the room |
| `kick {seat}` | The host | Remove a seat |
| `host {seat}` | The host | Hand host to another seat |
| `take-host` | A seat | Take host, if the host has been offline 2 minutes |
| `choose {activity, settings?}` | The host | Pick the next game (or none), and keep its settings; leaves a game that's over |
| `pick {activity, settings}` | The host | Start a game, or ask who's in |
| `end` | The host | End the game, back to the lobby |
| `lobby` | The host | After a game: a different game (none picked). While people opt in: back to the game picked |
| `again` | The host | Play again |
| `end-party` | The host | End the whole party: every page is told it's gone |
| `pause` | The host | Pause the game; during a Resume's 3, 2, 1, stop the count |
| `resume` | The host | Carry on, after a 3, 2, 1 (`RESUME_MS`) |
| `audio {master?, music?, effects?}` | The host | Set the TVs' sound levels (whole numbers 0 to 100, at least one); any time |
| `act {…}` | Anyone the activity allows | A message for the activity |
| `emote {emote}` | A seat | After a game: a reaction (`shared/emotes.ts`); passed on to every other page, never saved |
| `run {…}` | The runner | A message for the activity from the page running it |
| `s {…}` | As the activity's stream says | A stream message; passed on, never saved |

**From the room:**

| Message | What |
| --- | --- |
| `state {room, you, activity}` | The room as this page may see it, this page's own seat (none for a TV or a watcher), and the activity's view for it |
| `s {from, …}` | A stream message, with who sent it |
| `emote {from, emote}` | Someone's reaction, with their seat |
| `error {message}` | Why a message was refused |
| `gone` | There's no room under this code |

## What each screen sees

| | Room | Activity |
| --- | --- | --- |
| **A seat's phone** | Every seat's public key, name, picture, online and wins, who the host is, the lobby or the game, and its own seat | `view` for that seat |
| **A TV** | The same, with no "you" | `view` for a TV |
| **Someone watching** (on a phone, without a seat) | The same, with no "you" | `view` for a watcher |

**Never sent to any page:** seats' secrets, account ids, and anything an activity's
`view` leaves out. The tests check this for every activity, as Tuned In's tests check
the hidden signal today.

## On the server

- **A new venue kind, `party`,** in `worker/venue/`. Like every kind, it holds its code
  until the room lets it go: a day after the room was last used.
- **The room's host** builds on `VenueHost`: after every change it saves, sends each
  page its own state, writes the room's row, and sets the alarm for the activity's
  clock and database retries. It adds seats, TVs and the stream.
- **A row per room** in a new table, `party_rooms` (`code`, `host_id`, `players`,
  `activity`, `version`, `created_at`, `updated_at`; no names), so `codes.ts` knows the
  code and any join box takes it.
- **The API** at `/api/party/`: open a room (signed in, 5 at once; with a game picked
  if the request names one on the shelf), check a code, and
  the WebSocket (`?seat=<secret>` for a phone, `?tv=1` for a TV, which is refused
  signed out).
- **Records:** an activity that keeps records (Mafia does) writes them only for seats
  with an account.
- **Play counts:** each seated phone counts a play of the activity's game when a game
  starts, keyed `${code}:${game}`, so a reconnect doesn't count it twice. A TV or someone
  watching never counts.

## The pages

**Shared, written once** (in `src/party/`):

- **The room's phone page** (`/party/<CODE>`): the frame (code, people, wins, host
  menu), and inside it the lobby or the activity's phone screen.
- **The room's TV page** (`/party/<CODE>/tv`): the frame, and inside it the lobby or
  the activity's TV screen. It uses `src/tv.ts` (sizing, keeping awake, full screen).
- **Party's own page** (`/party`): open a room, join by code.
- **On the games front page:** a small **Start a party** button at the top, beside the
  gold join bar, going to `/party`. Party isn't a tile in the game sections: it's a way
  to play the games, not one of them.
- **The parts every activity needs:** the room's socket hook, the people list, the
  countdown, the code card with Share, the results card.

**Each activity brings** (in `src/games/<slug>/`):

- **A phone screen and a TV screen.** Each is given the activity's view, `send` for
  its messages and its stream, and the room (seats, host, who you are).
- **A settings screen** for the host.

These, with its banner, are its **screens** (`src/party/screens/<id>.tsx`), each game's
its own download, fetched as soon as the host picks it, so they're usually there before
it starts. The lobby and the list of games need only each game's **card**
(`src/party/shelf.ts`: name, a few words, its look, how many play, where it runs), so a
room downloads only the games it plays. A game's own end screen in a room has no Play
again, since the room asks the host What next?; only one drawn over a full-screen game,
which covers the room's, keeps its own.

## Two examples

### Tuned In (runs on the server)

- `players` 2 to 16, `needsTv` false, `joinMidway` true, `runsOn` server.
- **Rules:** `shared/tuned/game.ts`, keyed by seat instead of account. The room takes
  over joining, leaving, kicking, starting, Play again and ending, so those go from
  Tuned In's messages. Its own are clue, switch channel, play (start with the clues that are in), tune, unlock, reveal, pass and
  next.
- **Result:** whoever scored most (ties share it), with 2 players too.
- **Screens:** today's tuning, reveal and end screens, and today's TV page, without
  their own lobby and room list.

### Goat Royale (runs on the TV)

- `players` 2 to 4 (computer goats fill the rest), `needsTv` true, `joinMidway` true
  (a new player takes over a computer goat), `runsOn` TV.
- **Stream:** a phone's stick and button (`{x, y, b}`), from players to the lead TV.
- **Messages from the lead TV:** what phones should show (their goat's lives and %),
  and the end, with the result.
- **Screens:** the TV runs `useBrawl` as today, and the phone is today's controller.
- **Rang Riot** is the same with 6 players and three buttons. Moving both into rooms
  replaces their two near-identical hosts.

## Ready for Quest

Quest will be an activity whose data holds a minigame, another activity, running
inside it: it passes on that minigame's messages and stream, and reads its result to pay
coins. For that to work later, every activity:

- keeps its data as plain JSON with no functions or classes,
- names its players by seat key, never by account,
- ends with a result.

### Two kinds of minigame Quest will want

Both fit the format; neither needs building for Party.

**Puzzle races** (everyone gets the same Waddles board, first to solve it wins):

- **Each player's page runs its own copy,** made from one seed the activity picks, so
  everyone gets the same puzzle. This is a third place a game can run, beside the server
  and the TV.
- **Progress goes out as a stream** to the TVs (penguins placed, boxes closed), so the TV
  can show everyone's race as it happens. It's never saved, and it's only for show.
- **Finishing goes through the rules,** which check it: the page sends its answer (a
  Waddles board) or its moves (Maki Loop's taps), and the server rebuilds the puzzle from
  the seed and checks them, as Maki Loop's leaderboard does today. So a race's winner
  can't be faked, unlike a TV-run game's.
- The puzzle's rules (`shared/waddle.ts`, `shared/maki.ts`) are reused as they are.

**Turn-based duels with a timer for each turn** (a Connect 4 style game):

- They run on the server like Tuned In. Each turn's timer is the activity's clock
  (`deadline` and `timeout`); running out plays a random move or skips the turn, as the
  game says.
- The TV's view is the board, whose turn it is and the timer, for the room to watch.
- With more than two people, Quest can pair them up or run a bracket; that's Quest's
  design, not the minigame's.
- These are close to table games' rules (`TableRules`: deal, move, who moves, a clock).
  If it helps, one small wrapper could turn a table game's rules into an activity, so a
  short table game could be a minigame without being written twice. Tables themselves
  stay as they are.

**What Party added so these fit:** the stream's "who gets them" takes the TVs as well as
the lead TV or everyone. For Quest itself ([quest.md](quest.md)), an activity may say
where it runs right now (`runsNow`: Quest is the server's, then the TV's while a minigame
on the TV is on), and its clock's pace may depend on its data (`clock.ms` as a function);
the room picks the runner and restarts the clock from them.

## Join codes: 6 letters

Rooms get **6-letter codes** (from the same 20 consonants, so still no words), and so does
every new game of any kind: one code system for the whole site, as now, just longer.

- **Why:** guests join without signing in, so a code is all that keeps a stranger out of
  a room. 4 letters make 160,000 codes; 6 make 64 million, so guessing a live room's code
  is hopeless. Typing 6 letters off a TV is still quick.
- **Old 4-letter codes keep working** for games already open under one (a table can last
  for months). `isCode` accepts 4 or 6; new codes are always 6.
- **The join box** shows 6 cells and joins by itself on the sixth letter. A 4-letter code
  joins with Enter or the Join button.
- **What changes:** `CODE_LENGTH` and `isCode` in `shared/venue.ts`, `newCode` in
  `worker/venue/api.ts`, the join box (`src/components/CodeJoin.tsx`) and the paths in
  `src/App.tsx`. Every game checks codes through `isCode`, so most of it is one change.
  It's its own small pull request, before the room.

## What happens to today's games

Every existing game keeps working on its own pages while this is built. Once rooms
work, each live game's own page can become a one-game room (a room that starts with
that game and has no shelf), and its own venue kind can go. That's a series of later
pull requests, one game at a time.

## Build order

Each step is one pull request:

0. **6-letter codes** for every new game.
1. **The room** (`party` venue kind, seats and guests, TVs, the lobby, wins, the shelf,
   the pages), with **Tuned In** as the first activity.
2. **The shared parts for the other live games:** the runner (lead TV or a player's
   page), the stream, the server clock and records.
3. **The live games as activities,** one pull request each: Mafia; Goat Royale, then
   Rang Riot (on the TV); Bannerfall and Sol & Nox (on a page, and the world on the
   server); Undertow (the server clock).
4. **Clash of Quips,** a medieval quip duel, written as an activity from the start:
   two players answer the same prompt, everyone else votes for the better one. Its own
   design comes before it's built.
5. **One-game rooms:** each live game's own pages move onto rooms, and their own venue
   kinds go.

## Tests

- A guest can join, and reconnecting with the same secret gives the same seat.
- No page ever gets a seat's secret or an account id: checked against every view of
  every activity.
- Only the host can pick, start, end, kick and hand host; take-host works only after 2
  minutes offline.
- A TV must be signed in; a TV's page never gets the account's own things.
- Opting in is first come and stops at the game's spots; starting needs the game's
  minimum; leaving the room gives up a spot.
- A co-op game's win goes to every player, once.
- New codes are 6 letters; a 4-letter code still finds its game.
- Only the lead TV can send a TV-run activity's TV messages.
- Stream messages are passed on and never saved.
- A game's own messages (`act`) are at most 4,000 characters, unless its activity sets
  `bigActs`: then as long as a stream message, for drawings (Con Artists).
- Each game's wins are counted once, even if its result arrives twice.
- Each activity's own tests, as today (Tuned In's hidden signal, Mafia's roles).

## Decided

- Guests pick a name.
- A TV needs someone signed in.
- Co-op games: everyone wins when they do well.
- Who plays when there are too many: chosen when the room is opened (host picks, or take
  turns), changeable later.
- Party is a small button at the top of the games front page, at `/party`.
- `party` is its name in the code and paths.
- Codes are 6 letters.
