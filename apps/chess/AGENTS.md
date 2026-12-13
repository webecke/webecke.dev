# Chess (chess.webecke.dev)

Instructions for coding agents working on this app. Claude Code reads them through
`CLAUDE.md`. The repo-wide rules in [/AGENTS.md](../../AGENTS.md) apply too; this file
covers what you need day to day.

This app runs at `https://chess.webecke.dev`, behind the webecke.dev gate. It's public
(`"access": "public"`): anyone can see the lobby and watch games. Starting, joining, moving
and resigning need a webecke.dev sign-in (any Google account; no group needed), so every
move belongs to a real player. The app never builds a login.

## How it works

- **Lobby** (`/`): start a game (white, black or random), join one that's waiting, carry
  on with your own, or watch one being played. Waiting games drop out after a day.
- **Game** (`/g/<id>`): tap a piece, then a square. While the game is on, the page keeps
  a WebSocket to the game's object (`worker/live.ts`), which pushes every change the
  moment it lands. It fetches the game when the socket (re)connects and when the page
  comes back on screen (phones drop sockets when the screen locks), checks the socket
  with a ping, and polls every 30 seconds as a fallback (every 5 while the socket is
  down). The lobby polls every 5 seconds.
- **Live play** (`worker/live.ts`): one Durable Object per game (`env.GAMES`,
  `idFromName(gameId)`), extending `WebeckeObject`, so its storage is deleted 30 days
  after its last use. It holds only the sockets (hibernating:
  `ctx.acceptWebSocket()`) and an alarm; the database stays the record of every game.
  Moves still go through the API: after each change the Worker calls the object's
  `update(game)`, which pushes the game as anyone watching sees it (`you: null`). The
  page keeps its own `you`.
- **Rules live in the Worker.** `worker/api.ts` replays every move with `chess.js`, so
  the page can't cheat; it ends games on checkmate, stalemate, repetition, the
  fifty-move rule, too few pieces, resignation, or running out of time. There are no draw
  offers yet.
- **Clocks** are optional: the starter picks a time per player (and seconds added per
  move) or no clock. No clock runs before white's first move; after that each move stops
  the mover's clock and starts the other's. The database keeps each side's time left as
  of `clock_since`. The game's object sets its alarm (`this.setAlarm()`, never
  `ctx.storage.setAlarm()`) for when the running clock reaches zero, then ends the game
  and pushes it; anyone loading the game or the lobby ends it too (the page counts down
  and asks as soon as a clock hits zero). Out of time is a loss, or a draw if the other
  side has only a king.
- **One write = one conditional `UPDATE`** (D1 has no transactions): a move lands only if
  the game is still at the `ply` the player saw, and only one person can join.
- **Privacy:** the app is public, so it stores and shows only first names and goat
  pictures, never emails, and never sends account ids to the page (`you` says which side
  the asker plays).

## Run it

```bash
npm run dev      # sets up the local database, runs the Worker and Vite; open http://localhost:5173
npm test         # the API against real SQLite, then the game object in workerd (tests/live/)
npm run build    # typecheck + build, as CI does
```

You're signed in locally as the fake user in `.dev.vars` (made from `.dev.vars.example`
on first run). Set it to `anonymous` to see the app signed out.

## Where things go

| Path | What |
| --- | --- |
| `src/` | The page: `Lobby.tsx`, `GamePage.tsx`, `Board.tsx`; `hooks.ts` has the tiny router and polling |
| `src/styles.css` | Tailwind, the shared look, and **this app's colors** |
| `worker/index.ts` | The Worker: `webeckeApp()` hands you `user`; sets security headers |
| `worker/api.ts` | The API under `/api/*`, and `/api/games/<id>/live` (the WebSocket) |
| `worker/live.ts` | `ChessGame`, the Durable Object behind each game's live play |
| `shared/` | Types and limits used by both the page and the Worker |
| `migrations/` | The database schema: `0001_….sql`, then `0002_….sql`, and so on |
| `tests/` | Tests for the Worker (Vitest); `sqlite-d1.mjs` is D1 over Node's SQLite |
| `tests/live/` | The game object in workerd, behind the real Worker (`vitest.live.config.ts`) |
| `app.json` | The app's name and who can open it |
| `icon.svg` | The app's icon: browser tab, phone home screen, and "Your apps" (rules in `apps/_template/AGENTS.md`) |

## Phones first

Most people will open this on a phone. Build every screen for a phone first, then let it
widen. Check it at 375px wide before calling anything done.

- One column on phones. Use `sm:` and up to add columns or put things side by side.
- Things people tap are at least 44px: the shared `Button` and `Input` already are.
- Fields keep 16px text (`text-base`); anything smaller makes iOS zoom in.
- Nothing that only works on hover. No tiny icon buttons without an `aria-label`.
- Wide tables scroll sideways inside `Table`; don't let the page scroll sideways.
- Use the phone's own pickers: `type="date"`, `inputMode`, `NativeSelect`.
- Keep content clear of the notch and home bar: the template's header and page already
  pad with `env(safe-area-inset-*)`.
- Show that something is happening while it saves or loads.

## Look and feel

The shared look (`@webecke/ui`, in `packages/ui`) sets fonts, sizes, corners and spacing
for every app, and updates every app when it changes. Use its components
(`Button`, `Card`, `Input`, `Label`, `Alert`, `Badge`, `Avatar`, `Table`, `Container`…)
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

Sherryl B Goat, the family mascot, is optional: `<Sherryl pose="waving" />` from
`@webecke/ui` if the app wants something playful. People's profile pictures come as
`user.picture`; show them with `Avatar`.

## Sign-in and data

- `useUser()` (page) and the `user` that `webeckeApp()` passes (Worker) say who's signed
  in. Never read cookies or the `x-webecke-user` header, and never build a login.
- This app's database is `env.DB`. Key per-person rows by `user.id`, never email, and
  always filter by it, as `worker/api.ts` does.
- Change the schema only with a new migration file; never edit one that has shipped.
  The deploy applies new ones before the new code goes live.
- When the API answers 401, the person needs to sign in to play (or their sign-in
  ended): `src/api.ts` sends them to sign in and back.
- A public form that takes writes from people who aren't signed in needs the spam
  check: list its paths in `humanCheck` in `app.json` and use `useHumanCheck()`
  (see `packages/sdk/README.md`).

## Don't

- Don't change `wrangler.jsonc` beyond what CI allows (`scripts/check-apps.ts`): no
  routes, domains, other apps' databases, or `WEBECKE_*` settings.
- Don't commit `.dev.vars` or anything secret, or real people's details. Use
  `example.com` addresses in tests.
- Don't change anything outside this folder without the owner's OK.
- Don't deploy. Merging to `main` deploys every app.
