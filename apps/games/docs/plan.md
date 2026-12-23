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

- [ ] **1. The room, with Tuned In as its first game.** Built on `claude/hopeful-cray-fh4rww`.
  - [x] The front page's bar: bigger, with Sherryl celebrating, and the code dialog drops
    from the top on a phone so the keyboard doesn't cover it.
  - [x] The `party` venue kind, the `party_rooms` table and `/api/party/`.
  - [x] Seats:
    - Guests type a name.
    - People who are signed in get their name and goat.
    - A secret on the phone gets the seat back after a reconnect.
  - [x] The host:
    - Opening a room needs sign-in, with at most 5 open at once.
    - The host can hand host to anyone.
    - Anyone can take host after the host has been offline 2 minutes.
  - [x] **Who plays**: everyone here when they fit; otherwise people opt in, first
    come, and the host starts it. No setting.
  - [x] TVs: a TV needs someone signed in on it, and there can be several.
  - [ ] The lead TV, which runs TV games: comes with step 3, the first TV-run games.
  - [x] The lobby: the shelf of games, the settings each game last used, Play again,
    and the host ending a game.
  - [x] Wins per player, and the last 20 games.
  - [x] Co-op games: everyone wins when they do well. For two-player Tuned In, that
    means finishing "Crystal clear".
  - [x] Shared pages:
    - The phone frame, the TV frame and `/party`.
    - A small **Start a party** button at the top of the front page, beside the join bar.
  - [ ] Shared parts, for when there's a second game: one people list, one countdown,
    the code card and the results card. For now the room has its own and Tuned In keeps
    its own.
  - [x] Tuned In as an activity, with its own lobby and room taken out of it.
  - [ ] The stream (to the lead TV, every TV or everyone): comes with step 3.
  - [x] Tests: everything in party.md's Tests section.
  - [x] AGENTS.md updated.
- [ ] **2. Clash of Quips.**
  - A medieval quip duel: two players answer the same prompt, and everyone else votes.
  - Our own prompts, family friendly. The host can skip an answer on screen.
  - It needs its own short design first: rounds, scoring and the look.
- [ ] **3. Goat Royale, then Rang Riot, as TV-run activities.**
  - The phones' controls stream to the lead TV.
  - A result from a TV-run game is taken on the TV's word, and the room keeps whose TV
    sent it.
  - Their two near-identical hosts go away.
- [ ] **4. Mafia as an activity.** Records are kept for signed-in seats only.
- [ ] **5. One-game rooms.**
  - Tuned In's and Mafia's own pages move onto rooms.
  - Their old venue kinds go.
- [ ] **6. Bannerfall and Sol & Nox**, which run on a player's page, **then Undertow**,
  which needs a server clock.

## Webecke Quest (after Party)

A board game with minigames between turns. It needs a TV.

- [ ] Its own design doc: the board, coins, turns and how minigames are picked.
- [ ] Activities inside an activity: Quest runs a minigame and reads its result.
- [ ] Results with places (first, second…), not only winners.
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
- [ ] **Doodle bluff.**
  - Draw a strange prompt, the others write fake titles, and everyone picks the real
    one.
  - Needs a drawing canvas.
- [ ] **Shirt brawl.**
  - Draw pictures, write slogans, mix them into shirts, and vote them through a bracket.
  - Needs a drawing canvas.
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
