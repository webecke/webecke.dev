# Games: the plan

Everything decided and still to do, so nothing gets lost. Tick items off as they merge.
The design behind the Party items is [party.md](party.md).

## Done

- [x] **Tuned In**, the space radio party game (#207, deployed).
- [x] **Party design doc** (`docs/party.md`), with your decisions.
- [x] **0. 6-letter codes** (#210, deployed): 6-letter codes (old 4-letter ones still
  work), join at games.webecke.dev in every game, the **Join the party** bar with an
  **Enter code** dialog, and tap a code to copy it.

## Webecke Party

Each step is one pull request, in this order.

- [x] **1. The room, with Tuned In as its first game** (#211 and #212, deployed): seats
  and guests, the host, opting in, TVs and This screen is the TV, the lobby and shelf,
  wins and the last 20 games, and Tuned In as the first activity.
- [x] **2. The shared parts for the other live games** (#213, deployed).
  - [x] Games run by the **lead TV** or **a player's page** (`runsOn: 'tv' | 'page'`): the
    room picks the page that runs it (its runner), takes only its word, and moves to
    another TV or player's page when it goes. The room keeps whose accounts ran it.
  - [x] The **stream**: players to the runner, the runner to players, to every TV or to
    everyone, passed on and never saved; the rules may hear it and change the game
    quietly (in memory) or answer one page.
  - [x] The **server clock**, while a game is on and anyone is here.
  - [x] **Records** when a game ends, for signed-in seats only, retried when the
    database fails.
- [x] **3. The live games as activities, one pull request each, in parallel.** Each
  game's own pages and codes keep working; moving them onto rooms is step 5.
  - [x] **Mafia** (runs on the server), with its records (#215, deployed).
  - [x] **Goat Royale, then Rang Riot** (run on the lead TV): the phones' controls stream
    to it (#217 and #218, deployed).
  - [x] **Bannerfall** (runs on a player's page) and **Sol & Nox** (the server keeps the
    world; positions stream to everyone) (#221 and #220, deployed).
  - [x] **Undertow** (the server clock) (#216, deployed).
- [x] **4. Clash of Quips** (#219, deployed): 150 prompts of our own, in four groups.
- [x] **4½. Picking a game, and loading only what's played** (#222, deployed).
  - A new room has no game picked; the host's Pick a game opens the list, and every phone
    and TV shows the one picked in its own look.
  - After a game the host gets What next?: Play again, or Pick a different game.
  - The TV shows the shelf's games going by while none is picked.
  - Each game's screens download when it's picked, not with the room.
- [x] **5. One-game rooms.** A game's Host button opens a party room with that game
  picked; its own online lobby, venue kind and host go.
  - [x] **Shared** (#228, deployed): a room can open with a game picked
    (`{ game }` when opening), old game links forward to wherever their code is now
    (`CodeForward`), and a code still holding a game of a kind that's gone counts as free.
  - [x] **Pause** (#228, deployed): the host pauses any game for a moment. Games see
    the room's game clock, which stands still while paused, so timers stop and pick up
    where they were; the games running on a page or TV stand still there. Resume counts
    down 3, 2, 1.
  - [x] **End the party, and Back to your party** (#230, deployed): the host can end
    the whole party, freeing its code at once; the front page offers Back to your party
    for an hour after you were in a room, while it's still going.
  - [x] **Each game**, one pull request each: Rang Riot (#231), Goat Royale (#232), Tuned
    In (#233), Undertow (#234), Mafia (#235), Bannerfall (#236), Sol & Nox (#237). Bannerfall
    and Sol & Nox got a step to pick your seat (and partner), and Sol & Nox a Next level
    button after a cleared level.
  - [x] **Cleanup**: the old games' code lists are gone from `codes.ts`, and
    `migrations/0035` drops their code tables (the record tables stay).
- [ ] Shared parts, once several games are in: one people list, one countdown, the code
  card and the results card. For now the room has its own and each game keeps its own.

## Webecke Quest (after Party)

A board game with minigames between turns. It needs a TV.

- [x] Its own design doc: [quest.md](quest.md) (#240). Next is its build order there.
- [x] Activities inside an activity: Quest runs a minigame and reads its result (`shared/quest/minigame.ts`).
- [x] Quest on Goat Mountain: the board, turns, power-ups, the Shop, duels, rounds, payouts, teams, latecomers, bonus Boxes and the end, with Dial (since taken out of Quest) and Quick Draw, and its TV and phone screens.
- [x] Picking teams, pieces and colors before round 1: make or join a team on your phone, each team's own piece and color, live on the TV.
- [x] Results with places (first, second…), not only winners; where a game runs and its clock's pace can change as it goes (`runsNow`, `clock.ms`).
- [x] Two sides: one or two pieces against everyone, by the colors of the spaces they're on (Troll Bridge, Saucer Attack, Hiding in the Herd, Sleeping Giant, Big Billy, Round-Up, Marble Jar).
- [x] Half against half: the speed duels and Rock Paper Scissors, each match red against blue.
- [ ] **Puzzle races.**
  - Everyone gets the same puzzle from one seed, such as Waddles or Maki Loop.
  - Progress streams to the TV.
  - The server checks the finished answer.
- [ ] **Timed turn-based duels**, Connect 4 style.
  - A timer for each turn, with the board and the timer on the TV.
  - Pairs or a bracket when there are more than two players.
  - Maybe a small wrapper so a short table game's rules can be a minigame.

## Game ideas for later

Each would be our own design, name and prompts, built as a Party activity.

- [ ] **Bluff fact: about us.**
  - Before the game, everyone answers questions about themselves.
  - Then the others write fake answers, and everyone guesses the real one.
- [ ] **Bluff fact.** A strange true fact with a blank: write a fake answer, then find
  the real one.
- [ ] **The faker.**
  - Everyone gets a secret task except one person, who fakes it.
  - Then everyone votes on who the faker was.
- [ ] **Split vote.** Finish a dilemma so the room splits 50/50.
- [x] **Doodle bluff.** Built as Con Artists ([conartists.md](conartists.md)): an art gallery with ridiculous patrons.
  - Draw a strange prompt, the others write fake titles, and everyone picks the real
    one.
  - It brought the shared sketchpad (`src/sketch/`).
- [ ] **Shirt brawl.**
  - Draw pictures, write slogans, mix them into shirts, and vote them through a bracket.
  - The sketchpad is there now.
- [ ] **Hidden hand.** A co-op card game: you can see everyone's cards but your own, and
  you give the others clues.
- [ ] **Silent count.** A co-op game: play your numbers in rising order without
  talking.

## Loose ends

- [ ] `src/useLiveSocket.ts`: under the dev server, StrictMode opens two sockets. The
  old one's close then marks the page "Reconnecting…" after the new one has opened. It
  only happens in dev, but it's confusing.
- [ ] Play Tuned In for real on several phones and a TV. It has only been tested in
  screenshots and unit tests so far.
