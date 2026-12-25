# Clash of Quips: design

A medieval party game of witty answers, played only in a Webecke Party room
([party.md](party.md)). Two players answer the same prompt, and everyone else votes for
the better answer. Our own game: its own name, words, prompts, look and rounds.

- **Id** `quips`, type `party`. 3 to 16 players, each on their own phone.
- **Runs on the server** (`runsOn: 'server'`): the rules decide everything.
- **No TV needed** (`needsTv: false`). It plays on phones alone; a TV shows the duels big.
- **People who join mid-game** don't play that game (`joinMidway: false`). They have a
  seat, so they vote with the audience.

## Words

| Word                | Meaning                                                                       |
| ------------------- | ----------------------------------------------------------------------------- |
| **Prompt**          | A line to finish or a question, like "The worst thing to find in your helmet" |
| **Duel**            | One prompt, two players' answers, and the vote between them                   |
| **Round**           | Everyone writes, then every duel of that round is voted on, one at a time     |
| **The Grand Melee** | The last round: everyone answers one prompt, and everyone votes               |
| **Unhorsed!**       | The bonus for taking every vote in a duel                                     |
| **Struck**          | An answer the host took off the screen                                        |
| **The audience**    | Seats in the room that aren't playing this game                               |

## The rounds

A game is 1 or 2 rounds of duels (the host picks; 2 by default), then the Grand Melee.

**Each round of duels:**

1. **Writing.** Every player gets 2 prompts and writes an answer to each.
2. **Duels.** One at a time: the prompt and its two answers, with nobody's name, and a
   vote. Then the result, with names.
3. **Scores** so far.

**Pairing.** The players are put in a random circle, and a round has as many prompts as
players: prompt 1 goes to the 1st and 2nd players, prompt 2 to the 2nd and 3rd, and so on,
the last to the last and the 1st. So everyone answers exactly 2 prompts, against two
different rivals (with 3 or more). Round 2 makes a new circle, keeping as few of round 1's
pairs as it can. Duels are shown in an order where the same player isn't in two in a row,
where that can be done.

**The Grand Melee.** Everyone answers the same prompt. All answers show at once, numbered,
with no names. Everyone votes for one answer that isn't their own.

**Prompts** are our own, family friendly, some with a medieval flavor
(`shared/quips/prompts.ts`, about 150). Each game deals the prompts it needs with the
room's dice at the start, so no prompt comes twice in a game.

**Answers** are up to 60 characters, tidied like names (no control characters, single
spaces). Once sent, an answer is locked in.

## The timers

The host picks a **pace**. Every phase has a deadline (the activity's `deadline` and
`timeout`), and ends early when everyone is done.

| Phase               | Relaxed | Normal | Quick | Ends early when                                               |
| ------------------- | ------- | ------ | ----- | ------------------------------------------------------------- |
| Writing (2 prompts) | 120 s   | 90 s   | 60 s  | Every player has sent both                                    |
| Voting on a duel    | 30 s    | 20 s   | 15 s  | Every player who may vote has, then 3 s more for the audience |
| The Melee's writing | 75 s    | 60 s   | 45 s  | Every player has sent theirs                                  |
| The Melee's vote    | 40 s    | 30 s   | 20 s  | Every player has voted, then 3 s more                         |
| A duel's result     | 8 s     | 8 s    | 8 s   | The host taps Next                                            |
| Scores              | 12 s    | 12 s   | 12 s  | The host taps Next                                            |

The rules can't see who's online, so "everyone" means every player still in the game. The
audience gets the 3 extra seconds, and otherwise the full timer.

**A missing answer** becomes **"(no answer: the scroll was blank)"**. It shows, but it
can't get votes. **A missing vote** just doesn't count.

## Voting

- **On a duel:** every seat in the room except the two in it. That's the other players
  and the audience. TVs and pages without a seat don't vote.
- **In the Grand Melee:** every seat, for any answer but their own.
- One vote each. You can change it until the vote closes.
- Every vote counts the same, a player's or the audience's.
- The two in a duel see both answers and "Everyone else is voting".

## Scoring

|                 | Each vote | Unhorsed! |
| --------------- | --------- | --------- |
| Round 1         | 100       | +200      |
| Round 2         | 200       | +400      |
| The Grand Melee | 300       | (none)    |

**Unhorsed!** goes to the answer that took every vote in a duel, with at least 2 votes,
against a rival answer that stood (not blank or struck). With 3 players and no audience a
duel has only one voter, so nobody is unhorsed.

## Ties and the winners

- A tied duel: both get their votes' points; nobody is unhorsed.
- The game: the top score wins, and a tie shares the win. If nobody scored, nobody wins.
- The room gives each winner a win (`result`).
- If fewer than 2 players are left, the game ends with no winner.

## The host's strike

During a duel's vote or its result (and the Melee's), the host's phone has **Strike**
under each answer, for one that's unkind or not for this room.

- A struck answer shows crossed out, marked "Struck by the host", and gets no votes.
  Votes already on it don't count, and those voters may vote again while the vote is open.
- Its rival can't be unhorsed by it.
- The host can **Restore** it while that duel is still on screen. Its votes count again.
- Answers are named by their place on screen, never by who wrote them, so striking tells
  the host nothing.

## Secrets

- **Nobody sees whose answer is whose until the votes are in.** During a vote, pages get
  only the answers' text, in a shuffled order. Each writer's own page marks theirs.
- **Nobody sees anyone's answer before its duel.** While people write, a page gets only its
  own answers. Answers of duels not shown yet aren't sent.
- **A page never sees another player's prompts before they're shown**: while writing, each
  player gets only their own prompts; the TV and the audience get none.
- Who voted for what shows only in the result.
- The tests check all of these, for players, the audience, a watcher and a TV.

## Leaving

- A player who leaves is out: their prompts they hadn't answered become blank, and the
  phase ends early if everyone left has answered. Their sent answers still play.
- They aren't paired in the next round.
- Fewer than 2 players left ends the game with no winner.

## The screens

**A phone** (375px first; wider screens put things side by side):

- **Writing:** your two prompts, one at a time, with a field, a counter (60) and Send;
  then "Your quills are down" and who's still writing. The audience sees "The players are
  writing" and who's done.
- **A duel's vote:** the prompt on a scroll, and the two answers as big banners, one red
  and one blue. Tap one to vote; your vote is marked, and you can change it. In the duel:
  "Your duel. Everyone else is voting." The host's Strike is under each answer.
- **A duel's result:** each answer with its writer, votes, who voted and points; the winner
  marked, and **Unhorsed!** when it's earned.
- **Scores**, and at the end the final standings, the champions, and Play again for the
  host.
- **The host** also has End the game, and Next on results and scores.

**The TV** (1920×1080, no scrolling): the room's code in the corner; the round's title and
who's done while people write (a quill or a seal for each); the prompt and the two banners
during a vote, with how many have voted and the timer; the result with names and votes; the
scores in one or two columns; the Melee's answers as a grid of up to 16 cards; and the
party's finale at the end (a podium up to the champions, then who won the Melee). Never anyone's prompts or answers before they're shown.

**Its own page** (`/quips`) says how to play and has **Start a party** (`/party`). It's a
Party-only game: there's no other way to play it.

**The look** (`quips` theme): royal purple and gilt on parchment by day; a torch-lit
castle hall by night. The duel's two banners are madder red and woad blue.
