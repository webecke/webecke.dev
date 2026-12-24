# Vroom (vroom.webecke.dev)

Instructions for coding agents working on this app. Claude Code reads them through
`CLAUDE.md`. The repo-wide rules in [/AGENTS.md](../../AGENTS.md) apply too; this file
covers what you need day to day.

This app runs at `https://vroom.webecke.dev`, behind the webecke.dev gate. The gate signs
people in with Google and lets in only the groups in `app.json` (family, by default),
so the app never builds a login.

Vroom tracks cars: fill-ups (odometer, gallons, cost, time, gas station), and maintenance
(oil changes, new tires, rotations, anything else), with warnings when oil, a rotation or
tires are coming due. A car's owner shares it with people, found with the SDK's people
search. Fill-ups can be imported from a spreadsheet. Fill-ups and maintenance **save with
no signal** and send later; see "Offline" below.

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
| `src/` | The page: React + Vite. `App.tsx` picks the screen; `lib/useVroom.ts` holds the state |
| `src/styles.css` | Tailwind, the shared look, and **this app's colors** |
| `worker/index.ts` | The Worker: `webeckeApp()` hands you `user`; sets security headers |
| `worker/api.ts` | The API under `/api/*` |
| `shared/` | Types, limits and checks (`validate.ts`), the outbox (`outbox.ts`), mileage and station matching (`stats.ts`), maintenance reminders (`reminders.ts`), reading a spreadsheet to import (`importCsv.ts`), and one of station locations (`importLocations.ts`) |
| `migrations/` | The database schema: `0001_….sql`, then `0002_….sql`, and so on |
| `tests/` | Vitest: the API on real SQLite, each migration on rows from the ones before, the outbox, the numbers, reminders and importing (the service worker's tests are the SDK's) |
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
signing in.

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

## Reminders

Oil changes, tire rotations and new tires are due by miles or by time, whichever comes
first, counted from the last one logged (`shared/reminders.ts`). New tires also start the
rotation count over.

- Defaults: oil 7,500 mi or 12 months; rotation 6,000 mi or 6 months; tires 50,000 mi
  or 6 years. Anyone on a car can change its intervals (`car_reminders`; no row means
  the defaults, a null means "don't count this").
- "Soon" is within 15% of the interval, but no earlier than 1,000 miles or 30 days ahead.
  Soon and overdue show at the top of the car and as badges on the home screen.
- Miles count from the last one's odometer to the car's highest reading. If the last one
  has no odometer, only time counts.
- They're worked out on the phone from the car's data, waiting entries included, so they
  work offline and clear as soon as you log the maintenance.

## Gas stations

- **Who sees one:** whoever named it, the people on cars with a fill-up there, and people
  in any of the namer's groups (`station_groups`). The Worker only knows the signed-in
  person's groups, so it brings their stations' groups up to date each time they open
  Vroom. Only the station is shared: fill-ups, which say who went where, stay with the car.
- **Location:** a station named at the pump gets the phone's location. One imported from a
  spreadsheet has none until someone picks it at the pump with "I'm at this station"
  ticked, or imports its location (below). Once set, a location never moves.
- **MPG** is the miles since the last fill-up over the gallons added. A fill-up marked
  "I missed logging a fill-up before this one" (`missed_before`) has none, so a gap
  doesn't skew the average.

## Importing

The car page's "Import fill-ups from a spreadsheet" takes a CSV, or rows pasted from a
spreadsheet. The phone reads it (`shared/importCsv.ts`); nothing is sent until Import.

- Columns are found by name: Date, Odometer, Gallons, Cost (or Total, Paid, Amount),
  and Station if there is one. Everything else is left out.
- Rows it can't import are listed with the reason. One between two fill-ups it can
  means a fill-up is missing, so the next one is marked missed.
- Station names that differ only in capitals, spaces or word order are one station. The
  person can rename a station, fold one name into another, or use a station they have.
- Each fill-up's id comes from the car, date and odometer, so importing the same file
  again updates it. On a second import, names default to the stations their rows got
  last time. A row at an odometer the car already has (logged by hand) is left out.
- `POST /api/cars/:id/import` saves it all in one batch, or none of it. Up to 2000 rows.
  It needs a connection.

**Import station locations** sits next to it on the car page while any station the person
can see has no location. It takes a CSV of where stations are (`shared/importLocations.ts`):

- Columns: Station, and either Latitude and Longitude or Location (a full Google Maps
  link, or "40.29, -111.69"). In a link, the place's pin (`!3d…!4d…`) wins over a
  `q=`/`query=` search, which wins over the middle of the map (`@lat,lng`). Short share
  links (`maps.app.goo.gl`) don't say where until opened, so those rows are left out with
  how to fix them.
- Names match the stations the person can see the same way the fill-up import does
  (`stationKey`). Only stations with no location take one; ones that have one are listed
  and left as they are.
- `POST /api/stations/locations` checks every station is one the person can see, then
  places them in one statement. Up to 300 at once. It needs a connection.

## Offline

The owner asked for Vroom to work at the pump with no signal. How it does, and the rules
that keep it safe on a shared phone:

- **The service worker is the SDK's** (`webeckeOffline()` in `vite.config.ts`,
  `registerOffline()` in `src/main.tsx`; see `packages/sdk/README.md`). It keeps only this
  build's own files: the page, scripts, styles, fonts and icons, and a new build downloads
  only the files that changed. Pages come from the network first, so the gate still
  checks the sign-in; the saved copy answers only when the network fails or takes over 5
  seconds. It never touches `/api/` or `/_webecke/`, never answers anything but GETs
  for this site, and never keeps a redirect or an error; the SDK's tests hold it to that.
  It's only registered in a build, not in `npm run dev`. Don't write one of Vroom's own.
- **Fill-ups and maintenance always save to the outbox first** (`shared/outbox.ts`, in
  `localStorage`), then send. Each entry is **stamped with the user id** of whoever saved
  it, and is only sent while the gate says that same person is signed in. Someone else's
  entries wait on the phone, unseen, for them. The server never trusts the stamp: it saves
  under the person the gate signed in.
- Entries are sent with `PUT` to an id made on the phone, so sending one twice saves it
  once. A 401 keeps everything and asks the person to sign in; a refusal (say, the car
  was unshared) marks that entry for them to fix or throw away.
- The outbox sends when the page opens, when the phone comes back online or the app back
  to the front, after each save, and every 30 seconds while something waits. iPhones
  don't support Background Sync, so nothing sends while the app is closed.
- The last data from the server is kept for the person it belongs to, so the app opens
  offline. Signing out, or someone else signing in, drops it (not the outbox).
- Everything else (cars, sharing, reminder intervals, deleting, importing) needs a connection.
- Gas stations: the phone's location (GPS works offline) picks a station within 150 m
  of one the person can see. A new one is named once, with an id made on the phone; an
  imported one learns its location when it's sent.

## Don't

- Don't change `wrangler.jsonc` beyond what CI allows (`scripts/check-apps.ts`): no
  routes, domains, other apps' databases, or `WEBECKE_*` settings.
- Don't commit `.dev.vars` or anything secret, or real people's details. Use
  `example.com` addresses in tests.
- Don't change anything outside this folder without the owner's OK.
- Don't deploy. Merging to `main` deploys every app.
