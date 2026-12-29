# Lantern (lantern.webecke.dev)

Instructions for coding agents working on this app. Claude Code reads them through
`CLAUDE.md`. The repo-wide rules in [/AGENTS.md](../../AGENTS.md) apply too; this file
covers what you need day to day.

This app runs at `https://lantern.webecke.dev`, behind the webecke.dev gate. The gate signs
people in with Google and lets in only the groups in `app.json` (family, by default),
so the app never builds a login.

## What it is

Big themes, short weeks: a place to point yourself in a direction and pick one thing to
work on each week. **The rule behind everything: the app never says you're behind.**

- No streaks, percentages, overdue items, red badges or backlog. Counts only go up
  ("6 weeks touched this theme"), and weeks away aren't shown as gaps.
- A **theme** is for a year, a quarter or a month. Every level is optional, with one open
  theme per period. They nest by the calendar, so there's no parent to pick.
- The front page leads with the **year's theme** (or the longest one in play), then the
  shorter themes and this week's focuses, with a way to all the themes.
- A **week** (Monday to Sunday) exists only if the person opened it. It has one main focus
  with a when and where, and up to two extras. Nothing carries over by itself.
- The nearer in time, the more concrete. The main focus can have **steps** (optional): a
  thing to do, once or up to 7 times that week. Each tap records the day; steps are never
  assigned to days. How many were planned shows only during that week, as circles; the
  check-in and past weeks show only what was done. A step done counts as touching the theme.
- A week finds its themes by date (`themesOfWeek` in `shared/calendar.ts`); nothing is
  tagged or stored, except a focus marked as outside the theme.
- The **check-in** closes a week: a win, how each focus went, themes whose period is
  over, then the week after. It's saved all at once. It can close this week or last week;
  older ones are left alone.
- **Anchors** are a few short passages (scriptures, quotes) to read out loud each day. One
  with a single passage is read every day; one with several takes turns, a passage per day
  of reading (`shared/anchors.ts`), so a day away skips nothing. Finishing the reading
  records the day in `anchor_reads`; they can always read again. The page shows only
  whether they've read **today**, never the count, the history or a missed day.
- One **weekly reminder**, off until someone turns it on (`worker/reminders.ts`). It's the
  only notification, and it never says anything personal.
- Everything is **private to each person**. Nothing is shared, not even with family.

**The look is cozy**: dusk colors, paper patches with stitching, Averia Serif Libre for
headings and for words people wrote themselves. The scene (a cabin under the mountains) at the top of every page
(`src/components/Scene.tsx`) follows the season and dark mode, and each week that moved a
theme along is a light in it. Never draw where a light is missing.

Dates are the person's own: the page sends its date as `x-today`, and the Worker refuses
one more than a day from UTC.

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
| `src/` | The page: React + Vite. `App.tsx` is the example to replace |
| `src/styles.css` | Tailwind, the shared look, and **this app's colors** |
| `worker/index.ts` | The Worker: `webeckeApp()` hands you `user`; sets security headers |
| `worker/api.ts` | The API under `/api/*` |
| `shared/` | Types and limits used by both the page and the Worker |
| `migrations/` | The database schema: `0001_….sql`, then `0002_….sql`, and so on |
| `tests/` | Tests for the Worker (Vitest) |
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
- To send notifications, add `"notify": true` to `app.json`, give people a button or
  settings screen with `usePush()` from `@webecke/sdk/react` (they turn them on with a
  tap; on iPhone only once the app is on the Home Screen), and send with `notify()` from
  `@webecke/sdk/notify` in the Worker. No push libraries, keys or service workers of
  your own. Lock screens show them to whoever holds the phone: keep them short and
  leave out anything private. Tests use `fakeNotify()` (see `packages/sdk/README.md`).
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
