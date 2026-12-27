# Off Brief

A drawing and bluffing game for a Webecke Party ([party.md](party.md)): 3 to 8 players,
each on their own phone, best with a TV. Everyone works at an ad agency with ridiculous
clients.

## How it plays

A game is 1 or 2 **quarters** (the last is always Q4). In each:

1. **Draw.** Every phone shows its own secret brief ("Umbrellas for fish"). Everyone draws
   an ad for theirs at once, with no words. **Drop client** trades the brief for another,
   once a quarter, and starts the drawing over.
2. Then the ads go up one at a time, in a random order. For each:
   - **Make up a brief.** The ad draws itself. Everyone but the artist writes what the
     client might have asked for, up to 45 characters.
   - **Vote.** The made-up briefs and the real one, shuffled. Everyone but the artist picks
     the one they think is real, never their own. People in the room who aren't playing
     vote too.
   - **Reveal.** The fakes people fell for come up one at a time with who wrote them, then
     the real one.
3. **Quarterly report.** Everyone's money, as a bar chart, before the second quarter.

At the end: the winner gets the corner office, there are awards for Head of Spin (fooled
the most) and Crystal Clear (drew the ads people got), and phones show every ad with its
real brief.

## Pay

| For | Each |
| --- | --- |
| Finding the real brief | $1,000 |
| Each person who falls for yours | $500 |
| Each person who finds the real brief for your ad | $500 |

With two quarters, the second pays double. The most money wins; a tie shares it.

## Pace

| | Draw | Make up a brief | Vote |
| --- | --- | --- | --- |
| Relaxed | 150 s | 60 s | 35 s |
| Normal | 100 s | 45 s | 25 s |
| Quick | 70 s | 30 s | 18 s |

A reveal stays up 14 seconds and the report 12, or until the host taps Next. Each step ends
early once everyone is done; after the last player's vote, the audience gets 3 seconds more.

## The details

- **Made-up briefs look like real ones:** a capital first and no full stop, whatever was
  typed. One that says the same as the real brief, or as someone else's, is refused in the
  same words either way, so the refusal gives nothing away.
- **The intern** fills in when there are fewer than 4 briefs to pick from, with unused ones
  from the list. Falling for the intern's pays nobody.
- **Nothing drawn is lost.** Phones send the pad every few seconds while people draw. When
  time's up, each phone sends what's on it (the room waits 4 seconds), and if one doesn't,
  its last pad runs. An ad with nothing on it is skipped, and the TV says who missed the
  deadline.
- **Keeping it friendly.** While people vote, the host can strike a brief (whoever picked it
  picks again). **Pull this ad** takes the whole ad off, and nobody is paid for it.
- **Leaving.** The ad of someone who left still runs. With fewer than 3 players left the
  game ends with no winner.
- **What pages see.** No page is sent another player's brief, or which brief is real or who
  wrote one, before the reveal. The money it paid shows once the real brief is out.

## The code

`shared/offbrief/`: `online.ts` (numbers, messages, what pages see), `game.ts` (the rules),
`briefs.ts` (the clients' briefs, our own), `activity.ts`. `src/games/offbrief/`:
`OffBriefPages.tsx` (its page, settings and phones), `OffBriefTv.tsx`, `parts.tsx`,
`reveal.ts`, `art.tsx`. Drawing is the shared sketchpad (`shared/sketch.ts`, `src/sketch/`).
Tests: `tests/party-offbrief.test.ts`, `tests/sketch.test.ts`.
