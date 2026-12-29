# Con Artists

A drawing and bluffing game for a Webecke Party ([party.md](party.md)): 3 to 8 players,
each on their own phone, best with a TV. Everyone is an artist at a gallery with
ridiculous patrons.

## How it plays

A game is 1 or 2 **nights** (Opening night, then Closing night). In each:

1. **Draw.** Every phone shows its own secret prompt ("THE LAST SLICE OF PIZZA"). Everyone draws
   theirs at once, with no words. **Drop patron** trades the prompt for another,
   once a night, and starts the drawing over.
2. Then the pieces are hung one at a time, in a random order. For each:
   - **Make up a prompt.** The piece draws itself. Everyone but the artist writes what the
     patron might have asked for, up to 45 characters.
   - **Vote.** The made-up prompts and the real one, shuffled. Everyone but the artist picks
     the one they think is real, never their own. People in the room who aren't playing
     vote too.
   - **Reveal.** The fakes people fell for come up one at a time with who wrote them, then
     the real one.
3. **Tonight's sales.** Everyone's money, as a bar chart, before the second night.

At the end: the winner gets a museum wing, there are awards for Master Forger (fooled
the most) and Crystal Clear (drew the pieces people got), and phones show every piece with its
real prompt.

## Pay

| For | Each |
| --- | --- |
| Finding the real prompt | $1,000 |
| Each person who falls for yours | $500 |
| Each person who finds the real prompt for your piece | $500 |

With two nights, the second pays double. The most money wins; a tie shares it.

## Pace

| | Draw | Make up a prompt | Vote |
| --- | --- | --- | --- |
| Relaxed | 150 s | 60 s | 35 s |
| Normal | 100 s | 45 s | 25 s |
| Quick | 70 s | 30 s | 18 s |

A reveal stays up 14 seconds and the night's sales 12, or until the host taps Next. Each step ends
early once everyone is done; after the last player's vote, the audience gets 3 seconds more.

## The details

- **Made-up prompts look like real ones:** every prompt is all capitals with no full stop,
  whatever was typed.
- **Writing the real prompt** by luck is fine. It's taken like any other and nothing says so,
  but it goes up only once, so there are fewer to pick from. Whoever wrote it votes as usual.
  One that says the same as someone else's made-up prompt is refused.
- **The intern** fills in when there are fewer than 4 prompts to pick from, with unused ones
  from the list (one fewer for each player who wrote the real one, down to 2 in all).
  Falling for the intern's pays nobody.
- **Nothing drawn is lost.** Phones send the pad every few seconds while people draw. When
  time's up, each phone sends what's on it (the room waits 4 seconds), and if one doesn't,
  its last pad runs. A piece with nothing on it is skipped, and the TV says who had
  nothing to hang.
- **Keeping it friendly.** While people vote, the host can strike a prompt (whoever picked it
  picks again). **Take this piece down** removes the whole piece, and nobody is paid for it.
- **Leaving.** The piece of someone who left still goes up. With fewer than 3 players left the
  game ends with no winner.
- **What pages see.** No page is sent another player's prompt, or which prompt is real or who
  wrote one, before the reveal. The money it paid shows once the real prompt is out.

## The code

The game was set at an ad agency first, so the code still calls a piece an `ad` and a night
a `quarter`.

`shared/conartists/`: `online.ts` (numbers, messages, what pages see), `game.ts` (the rules),
`prompts.ts` (the patrons' prompts, our own, and what makes a good one), `activity.ts`. `src/games/conartists/`:
`ConArtistsPages.tsx` (its page, settings and phones), `ConArtistsTv.tsx`, `parts.tsx`,
`reveal.ts`, `art.tsx`. Drawing is the shared sketchpad (`shared/sketch.ts`, `src/sketch/`).
Tests: `tests/party-conartists.test.ts`, `tests/sketch.test.ts`.
