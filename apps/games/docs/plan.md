# Games: the plan

Everything decided and still to do, so nothing gets lost. Tick items off as they merge.
The design behind the Party items is [party.md](party.md).

## Done

- [x] **Tuned In**, the space radio party game (#207, deployed).
- [x] **Party design doc** (`docs/party.md`), with your decisions.

## Webecke Party

Each step is one pull request, in this order.

- [ ] **0. 6-letter codes.** Built on `claude/hopeful-cray-fh4rww`; waiting to merge.
  - New codes are 6 letters from the same 20 consonants, for every game, not only Party.
  - Old 4-letter codes keep working for games already open.
  - The join box shows 6 cells and joins on the sixth letter. A 4-letter code joins with
    Enter.
  - Every game says to join at games.webecke.dev, not at its own address.
  - The front page's bar says **Join the party**, and its code box became an **Enter code**
    button that opens it in a dialog, with the keyboard up.
  - Tapping a code on a phone copies it.
  - Touches `shared/venue.ts`, `worker/venue/api.ts`, `src/components/CodeJoin.tsx` and
    the code paths in `src/App.tsx`.
- [ ] **1. The room, with Tuned In as its first game.**
  - [ ] The `party` venue kind, the `party_rooms` table and `/api/party/`.
  - [ ] Seats:
    - Guests type a name.
    - People who are signed in get their name and goat.
    - A secret on the phone gets the seat back after a reconnect.
  - [ ] The host:
    - Opening a room needs sign-in, with at most 5 open at once.
    - The host can hand host to anyone.
    - Anyone can take host after the host has been offline 2 minutes.
  - [ ] **Who plays**, picked when the room is opened and changeable later: the host
    picks, or take turns.
  - [ ] TVs:
    - A TV needs someone signed in on it, and there can be several.
    - The lead TV is the one that runs TV games.
  - [ ] The lobby: the shelf of games, the settings each game last used, Play again,
    and the host ending a game.
  - [ ] Wins per player, and the last 20 games.
  - [ ] Co-op games: everyone wins when they do well. For two-player Tuned In, that
    means finishing "Crystal clear".
  - [ ] Shared pages:
    - The phone frame, the TV frame and `/party`.
    - A small **Start a party** button at the top of the front page, beside the join bar.
  - [ ] Shared parts:
    - One socket hook, the people list, one countdown, the code card and the results
      card.
  - [ ] Tuned In as an activity, with its own lobby and room taken out of it.
  - [ ] The stream: sent to the lead TV, to every TV or to everyone.
  - [ ] Tests: everything in party.md's Tests section.
  - [ ] AGENTS.md updated.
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
