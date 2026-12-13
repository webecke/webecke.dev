# Games (games.webecke.dev)

Instructions for coding agents working on this app. Claude Code reads them through
`CLAUDE.md`. The repo-wide rules in [/AGENTS.md](../../AGENTS.md) apply too; this file
covers what you need day to day.

This app runs at `https://games.webecke.dev`, behind the webecke.dev gate: little games
for phones, with no ads. It's public (`"access": "public"` in `app.json`): anyone can
play without signing in. People who are signed in see their picture and Sign out in the
header; the app never builds a login.

The first game is **Waddles**, a logic puzzle: put one penguin in every row, column and
color of ice (a **floe**), with no two penguins touching. It was called Floes at first;
see "The old name" below. Boards come from a seed (`level:12`,
`daily:2026-12-13`), so everyone gets the same board for a level or a day, and each
has exactly one answer.

It plays with **3 lives** by default: each penguin is checked as it's placed, a wrong
one costs a life, and losing all three starts the level over. **Relaxed** mode (picked
on Waddles' page) has no lives and shows rule breaks in red instead.
**Super penguin** (a switch on Waddles' page) marks × on every square a new penguin rules
out: its row, column, floe and the squares around it. It stays on for every level,
rounds already started included, until it's turned off; a round it was on for at any
point is a super penguin run on the leader birds. A round keeps its mode until it's over. Holding a square for a second puts a **?** on it: a
note that means nothing to the rules.

Each time a level starts fresh, its board is **turned or flipped and recolored**
(`view.ts`, `turnPuzzle`): the same puzzle and answer, a new look. A round in progress
is kept until the browser closes (sessionStorage) or for an hour without a move.

The second game is **Birdle**, a word game: guess the hidden five-letter word in six
tries. Each letter sits in an egg that shows a clue: **hatched** (sea blue, with a beak)
for the right letter in the right spot, a **speckled egg** (orange) for a letter that's in
the word somewhere else, and **pale** for one that isn't. Everyone gets the same word
each day (`/birdle/today`, picked by the day's number from `ANSWERS`), and **Practice**
(`/birdle/practice`) gives as many extra words as you like. Daily results go in stats on
the phone (played, won, streaks, tries); Share copies the clues as emoji, no letters.
Birdle has **leader birds** too, for anyone signed in: today's word (fewest tries,
then quickest, timed from the first letter typed to the last guess) and all time (most
days won, then fewest tries on average). Only each person's first go at a day's word
counts, and practice never does. The page sends the guesses, and the server checks them
and works out the result itself. They show under a finished daily word and at
`/birdle/leaderbird` (`/wins` for all time).

**Tack** (`/tack`) is tic-tac-toe for two people on one phone, or against a beatable
computer. It all runs in the browser; the score lasts until the page closes.

**Chess** (`/chess`) is played online between two people: start a game (pick a side and
a clock, or no clock), share its link (`/chess/g/<id>`), and someone signed in joins.
Anyone can watch. The page asks for the latest every 2 seconds while a game is on. Its
games live in this app's database (`chess_games`), and every move is checked on the
server with chess.js (`worker/chess.ts`).

Waddles has **leaderboards**, called **leader birds** on the page, for anyone signed in:
fastest on each level, fastest on each day's puzzle, and the highest level each person
has beaten. Waddles' page shows the furthest one; each round's shows under the game.
**Only each person's first solve of a round counts** on a time board: one with super
penguin and one **organic** (without it). That first solve gets a time if it was in
3-lives mode without a hint, however many lives were lost (Hint warns first); a Relaxed
or hinted first solve uses up that turn, and replays never count. Every solved level
counts toward furthest. A time board shows every run, with super penguin times marked,
or only organic ones, and each time shows the lives left (as fish). Times, and when each
solve was played, come from the phone's clock.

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
| `src/Hub.tsx` | The front page: the list of games |
| `src/games/index.ts` | Every game in the app; add new ones here |
| `src/games/birdle/` | Birdle's pages, the egg board and keyboard (`Nest.tsx`), the bird art and icon, stats, and what it saves on the phone. Its play page loads lazily, so the word lists only download when someone plays |
| `src/games/tack/` | Tack's page and icon |
| `src/games/chess/` | Chess's lobby, game page and board, its own API calls (`api.ts`: a 401 sends you to sign in, since it comes from trying to play) and its hooks (polling, the clock) |
| `src/games/waddle/` | Waddles' pages, board (`slab.ts` draws each square's ice; `view.ts` picks each round's turn and colors), penguin art, levels, what it saves on the phone, and `sync.ts`, which gets solves to the leader birds |
| `src/styles.css` | Tailwind, the shared look, and **this app's colors** |
| `src/api.ts` | Calls to the API; a 401 means "not signed in", never a redirect |
| `src/session.ts` | Keeps a signed-in person's pass fresh while the page is open (it lasts 30 minutes) |
| `worker/index.ts` | The Worker: `/api/chess/*` to `worker/chess.ts`, `/api/birdle/*` to `worker/birdle.ts`, other `/api/*` to `worker/api.ts`, the page for the rest, with security headers |
| `worker/birdle.ts` | Birdle's leader-bird API under `/api/birdle/`: `POST results` (checks the guesses) and `GET boards/<daily:day or wins>` |
| `worker/chess.ts` | Chess's API under `/api/chess/`: the lobby, a game, and start, join, move, resign and cancel |
| `worker/api.ts` | Waddles' leaderboard API under `/api/waddle/` (`?without=super` leaves out super penguin runs) |
| `shared/waddle.ts` | Waddles' rules, solver, puzzle maker, hints, lives and super penguin (no React) |
| `shared/birdle.ts` | Birdle's rules: clues for a guess (doubled letters included), the day's word, sharing (no React, no word lists) |
| `shared/birdle-words.ts` | Birdle's words: `ANSWERS` in daily order, and every word it accepts as a guess |
| `shared/tack.ts` | Tack's rules and the computer player (no React) |
| `shared/chess.ts` | Chess's types and limits, for the page and the Worker |
| `shared/leaderboard.ts` | Waddles' boards: what's a valid round and time, and what counts |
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

**Colors are this app's choice.** Set them in `src/styles.css`:

```css
:root {
  --brand: #9f1d2d;        /* header, main buttons: white text must read on it */
  --brand-accent: #f5b700; /* one bright highlight: dark text must read on it */
}
```

Dark mode works itself out from these. Set `theme-color` in `index.html` to the brand
color too. Use the color tokens (`bg-primary`, `text-muted-foreground`, `bg-highlight`,
`border-border`…), not raw colors, so dark mode keeps working.

**The icon is this app's too.** Replace `icon.svg` with the app's own:

- A square `viewBox` (e.g. `0 0 512 512`) that starts with a full-size `<rect>` in an
  opaque color: phones show see-through parts as black.
- Shapes only, no `<text>` (there are no fonts when it's drawn); turn words into paths.
- Keep the important part in the middle 80%; Android crops icons to circles and squircles.
- Under 64 KB, nothing linked from outside the file.

`npm run build` makes the tab icon, the home-screen icons and the manifest from it, so
people can add the app to their phone's home screen; a bad icon fails the build with
what to fix. Keep `"/icons/"` in `publicPaths` in `app.json`: phones fetch these without
signing in. Don't add a service worker; the app doesn't need one to go on the home
screen, and one that caches pages could show someone else's on a shared phone.

Sherryl B Goat, the family mascot, is optional: `<Sherryl pose="waving" />` from
`@webecke/ui` if the app wants something playful. People's profile pictures come as
`user.picture`; show them with `Avatar`.

## Sign-in and data

- `useUser()` (page) and the `user` that `webeckeApp()` passes (Worker) say who's signed
  in. Never read cookies or the `x-webecke-user` header, and never build a login.
- Each game runs in the browser and keeps its progress in the phone's `localStorage`
  (keys start `games:<game>:v1:`), so anyone can play without signing in. Waddles keeps
  the round in progress in `sessionStorage` instead, so it's gone when the browser
  closes; solves waiting for the leader bird stay in `localStorage` (`unsent:<round>`).
  Each round there keeps the solves the leader bird would: the first with super penguin
  and the first organic, in the order they were played, so a replay before the first
  solve has gone can't take its place. A round's own page sends any earlier waiting
  solve of that round before its own (`sendRound`).
- Waddles' leaderboards live in this app's database (`env.DB`, `webecke-app-games`):
  `waddle_progress` (each person's highest level solved) and `waddle_times` (each person's
  first solve of each round, one with super penguin and one organic: its time, mode,
  lives left (`lives`, empty for Relaxed), whether a hint was used, when the phone says it was played (`played_at`) and when it
  arrived (`solved_at`, which breaks ties); rows from before migration `0004` have no
  `played_at` or `lives`). Rows are keyed by `user.id`, never email, and hold no names:
  the page looks names up with `usePeople()`. Only signed-in people can read or write
  them. Signing in shares the phone's progress with the account (`/api/waddle/progress`).
  Every solve is queued on the phone and sent at once; one that couldn't go (signed out,
  no signal, or a pass that ran out while the phone sat idle) stays queued and goes up
  the next time Waddles' page, a level or a leader bird opens signed in (`sync.ts`).
- **The old names.** Waddles was called Floes, then (for a day) Waddle:
  - The game's pages are at `/waddles…`. Its code, storage, API and tables say `waddle`
    (`src/games/waddle/`, `games:waddle:v1:`, `/api/waddle/`, `waddle_…`); people don't
    see those, so they kept that name.
  - `/floes…` and `/waddle…` pages forward to `/waddles…` (`src/App.tsx`), for old links
    and home-screen shortcuts, and `/api/floes/…` answers like `/api/waddle/…` for pages
    loaded before the first rename.
  - `storage.ts` moves anything saved under `games:floes:v1:` to `games:waddle:v1:` the
    first time a page reads or writes, merging progress if both are there.
  - Migrations `0001` and `0002` still say `floes_`; `0003` renamed the tables.
- Chess's games are in `chess_games` (`migrations/0004`). Players are keyed by
  `user.id`; unlike Waddles, a game keeps each player's first name and goat picture, so
  people who aren't signed in can watch. Writes are one conditional `UPDATE` each (a
  move lands only if the game is still at the move the player saw), as D1 has no
  transactions.
- Change the schema only with a new migration file; never edit one that has shipped.
  The deploy applies new ones before the new code goes live.
- Birdle keeps each day's guesses, result and start time (`day:<date>`), the practice
  round (`practice`), the daily stats (`stats`) and finished days waiting for the leader
  birds (`unsent:<date>`) under `games:birdle:v1:`. A waiting day goes up the next time a
  leader bird shows while you're signed in (`src/games/birdle/sync.ts`); the server only
  takes a day from the day before to the day after.
- Birdle's leader birds are in `birdle_results` (`migrations/0005`): each person's first
  finished result for each day, keyed by `user.id` (no names): won, tries, seconds
  (empty if untimed), when the phone says it was played, and when it arrived
  (`solved_at`, which breaks ties).
- Reordering or removing Birdle's `ANSWERS`, or changing `FIRST_DAY` in
  `shared/birdle.ts`, changes the word for every day. Add new answers at the end only.
- Changing how Waddles makes puzzles (`shared/waddle.ts`) or which size a level gets
  (`src/games/waddle/levels.ts`) changes every board people have already played. Don't,
  unless the owner asks.
- A public form that takes writes from people who aren't signed in needs the spam
  check: list its paths in `humanCheck` in `app.json` and use `useHumanCheck()`
  (see `packages/sdk/README.md`).

## Adding a game

1. Make `src/games/<slug>/` with its pages, and its rules in `shared/<slug>.ts` with
   tests in `tests/`.
2. Add it to `GAMES` in `src/games/index.ts` (name, one-line tagline, a small icon).
3. Add its paths in `Page` in `src/App.tsx`, under `/<slug>`.
4. Check it at 375px and at about 1280px wide, light and dark, before calling it done.

## Don't

- Don't change `wrangler.jsonc` beyond what CI allows (`scripts/check-apps.ts`): no
  routes, domains, other apps' databases, or `WEBECKE_*` settings.
- Don't commit `.dev.vars` or anything secret, or real people's details. Use
  `example.com` addresses in tests.
- Don't change anything outside this folder without the owner's OK.
- Don't deploy. Merging to `main` deploys every app.
