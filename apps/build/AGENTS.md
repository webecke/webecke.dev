# Build (build.webecke.dev)

Instructions for coding agents working on this app. Claude Code reads them through
`CLAUDE.md`. The repo-wide rules in [/AGENTS.md](../../AGENTS.md) apply too; this file
covers what you need day to day.

This app runs at `https://build.webecke.dev`, behind the webecke.dev gate. Builders,
people in the `builders` group (`app.json`), ask a bot for changes to apps here; the bot
answers, shows screenshots, and ships when they say so. Webecke admins get in too and
can see everyone's requests, write on them and close them, but only the person who asked
can ship. The rules the bot follows are
in [docs/builders.md](../../docs/builders.md); the design is "Builders" in
[docs/platform-spec.md](../../docs/platform-spec.md).

This is platform-adjacent: it decides what the bot sees and when it may merge. Test
every change, including the ways it must fail.

## The two doors

- **`/api/*`, for builders** (`worker/api.ts`): their requests, messages, screenshots
  (the bot's, and the ones people send with a message to show what's wrong), the bot's
  progress notes, Ship it and closing without shipping. A request is visible to the person who asked and to admins (404 to
  anyone else). The person who asked and admins can write in it, and each message records
  who wrote it; only the person who asked can ship, and they or an admin can close it. An
  admin's message wakes the bot but never takes back the asker's Ship it.
- **`/mcp`, for the bot** (`worker/mcp.ts`): an MCP server (JSON-RPC over HTTP, no
  sessions). It's in `publicPaths`, so the gate lets it through without a sign-in; the
  Worker checks the `BOT_TOKEN` bearer token itself and refuses any request with an
  `Origin` header (browsers). It never hands out emails or builders' names; an admin's
  message carries the admin's first name, kept with it when they wrote it (the bot can't
  look names up). That's the one name this app stores.

When the bot has something to do, `worker/notify.ts` POSTs the request's id and link (not
its text) to `BOT_WEBHOOK_URL`.

## Secrets

Set by the owner with `npx wrangler secret put` (never in git or chat):

| Secret | What |
| --- | --- |
| `BOT_TOKEN` | The bot's bearer token for `/mcp`. Without it `/mcp` answers 503 |
| `BOT_WEBHOOK_URL` | Optional, https: where to wake the bot |
| `BOT_WEBHOOK_TOKEN` | Optional: sent as a bearer token with each wake-up |

Locally, put a made-up `BOT_TOKEN` in `.dev.vars` to try `/mcp` on
`http://localhost:8787/mcp`.

## The look

A green-screen terminal: always dark, phosphor green on near-black, the device's
monospace font, faint scanlines, amber for what waits on the builder. The colors are in
`src/styles.css` (they override the shared tokens in both light and dark mode); the
blinking cursor stops for people who reduce motion.

## Run it

```bash
npm run dev      # sets up the local database, runs the Worker and Vite; open http://localhost:5173
npm test         # the Worker's tests
npm run build    # typecheck + build, as CI does
```

You're signed in locally as the fake user in `.dev.vars` (made from `.dev.vars.example`
on first run). Set it to `anonymous` to see the app signed out.

## Where things go

| Path | What |
| --- | --- |
| `src/` | The page: React + Vite. `App.tsx` routes to `pages/`: the list, a new request, one request (`/r/<id>`) |
| `src/components/StatusTrack.tsx` | The tracker on a request: sent, building, review, shipping, live |
| `src/components/Attachments.tsx` | Screenshots a builder is about to send: attach button, paste, drop, previews |
| `src/screenshots.ts` | Shrinks each screenshot to a JPEG under 1 MB in the browser before it's sent |
| `src/styles.css` | Tailwind, the shared look, and **this app's colors** |
| `worker/index.ts` | The Worker: `webeckeApp()` hands you `user`; sets security headers |
| `worker/api.ts` | The builders' API under `/api/*` |
| `worker/mcp.ts` | The bot's MCP server at `/mcp` |
| `worker/store.ts` | The database queries |
| `worker/images.ts` | Checks a screenshot is a real PNG, JPEG or WebP, from either door |
| `worker/notify.ts` | Wakes the bot |
| `shared/build.ts` | Statuses, types and limits used by both the page and the Worker |
| `migrations/` | The database schema: `0001_….sql`, then `0002_….sql`, and so on |
| `tests/` | Tests for the Worker (Vitest) |
| `app.json` | The app's name and who can open it (`builders`) |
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
- Keep the header sticky (`sticky top-0`), full width and opaque, with no
  `backdrop-filter`. Added to an iPhone's home screen, iOS colors the status bar from a
  fixed or sticky bar at the top and blurs the top of the page without one. Something
  else sticky sits below it (`top-20`, not `top-4`).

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
- It's always dark here; check that nothing reads poorly on the green-on-black.

## Look and feel

The shared look (`@webecke/ui`, in `packages/ui`) sets fonts, sizes, corners and spacing
for every app, and updates every app when it changes. Use its components
(`Button`, `Card`, `Input`, `Label`, `Alert`, `Badge`, `Avatar`, `Table`, `Container`,
`Dialog` for modals…)
and Tailwind classes. Need one it doesn't have? Copy it from https://ui.shadcn.com into
`src/components/`, in the same style.

**Colors** are the terminal's, in `src/styles.css`. Keep `theme-color` in `index.html`
the header's color. Use the color tokens (`bg-primary`, `text-muted-foreground`,
`border-border`…), not raw colors, and the `amber` class for what waits on the builder.

**The icon** is the terminal prompt in `icon.svg`. If you change it, keep to these:

- A square `viewBox` (e.g. `0 0 512 512`) that starts with a full-size `<rect>` in an
  opaque color: phones show see-through parts as black.
- Shapes only, no `<text>` (there are no fonts when it's drawn); turn words into paths.
- Keep the important part in the middle 80%; Android crops icons to circles and squircles.
- Under 64 KB, nothing linked from outside the file.

`npm run build` makes the tab icon, the home-screen icons and the manifest from it, so
people can add the app to their phone's home screen; a bad icon fails the build with
what to fix. Keep `"/icons/"` in `publicPaths` in `app.json`: phones fetch these without
signing in. Don't add a service worker; the app doesn't need one to go on the home
screen. If the owner asks for the app to work offline, use the SDK's (`webeckeOffline()`
and `registerOffline()`, in `packages/sdk/README.md`); CI refuses one of the app's own.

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
- When the API answers 401, the person's sign-in ended: `src/api.ts` sends them to
  sign in again.
- To find other people (to share something with, or to show who added what), use
  `usePeopleSearch()` and `usePeople()` from `@webecke/sdk/react`. Store their `id`s,
  never names or emails, and look names up when you show them; someone the lookup
  leaves out shows as "Someone". Locally you get a few example people (see
  `packages/sdk/README.md`).
- A public form that takes writes from people who aren't signed in needs the spam
  check: list its paths in `humanCheck` in `app.json` and use `useHumanCheck()`
  (see `packages/sdk/README.md`).
- For live, shared state (a game in progress, people watching the same page), use a
  Durable Object: a class that extends `WebeckeObject` from `@webecke/sdk/durable`,
  exported from `worker/index.ts`, listed under `durable_objects` and
  `new_sqlite_classes` in `wrangler.jsonc`. Its storage is deleted after 30 days
  without use (`static expireAfter`: 1–365 days, or `'never'` if the app deletes its
  objects itself), so keep lasting records in D1. Check the person in the Worker, then
  forward to the object. Schedule alarms with `this.setAlarm()` and `onAlarm()`, never
  `ctx.storage.setAlarm()`. `worker/index.ts` exports only the Worker (the default) and
  its Durable Object classes. Accept WebSockets with `this.ctx.acceptWebSocket(ws)`, never
  `ws.accept()`, so the object can sleep between messages. Phones drop sockets when the
  screen locks: reconnect when the page becomes visible again. See
  `packages/sdk/README.md`.

## Don't

- Don't change `wrangler.jsonc` beyond what CI allows (`scripts/check-apps.ts`): no
  routes, domains, other apps' databases, or `WEBECKE_*` settings.
- Don't commit `.dev.vars` or anything secret, or real people's details. Use
  `example.com` addresses in tests.
- Don't change anything outside this folder without the owner's OK.
- Don't deploy. Merging to `main` deploys every app.
