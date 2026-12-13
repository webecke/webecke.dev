# Couch Log (couchlog.webecke.dev)

Instructions for coding agents working on this app. Claude Code reads them through
`CLAUDE.md`. The repo-wide rules in [/AGENTS.md](../../AGENTS.md) apply too; this file
covers what you need day to day.

This app runs at `https://couchlog.webecke.dev`, behind the webecke.dev gate. It's a
**public** app (`app.json`): anyone can sign in with Google and use it. Signed-out
visitors see a short intro and a Sign in button; every API path needs a sign-in. The
app never builds a login.

## What it is

A TV episode and movie tracker, grown from the first Couch Log (a single claude.ai artifact Dallin
and his fiancée shared). Tap episodes as you watch them, see what's up next, and make a
Watch Plan to finish by a date or at a pace.

- **Couches.** A couch is a room of people watching together. Everyone gets their own
  couch on their first visit and can start more. Anyone on a couch can mark episodes,
  add shows, make plans and pick the current show ("Now watching"). The owner renames
  it, adds people by email, removes people and shows, and deletes it.
- **Adding people.** The owner searches by name or email with the SDK's people search
  (`usePeopleSearch`, in `src/components/AddPerson.tsx`) and taps Add: that person is on
  the couch at once (`POST /api/couches/<id>/members` with their id). Nothing is sent;
  they see it next time they open Couch Log. Someone without a webecke.dev account can
  be added by email instead: when they sign in with it, `/api/me` puts them on the
  couch. Only the owner sees pending emails. Names and goats on the page come from
  `usePeople` (`src/lib/useMembers.ts`); `couch_members.name` is only a fallback.
- **Finding couches through groups.** The owner picks who can find a couch (in the
  people panel, `src/components/Sharing.tsx`): **Invite**, the default for every couch
  (people in a webecke.dev group with the owner see it and ask to join; the owner taps
  Let in or says no), **Open** (they see it and join in one tap) or **Private** (only
  people on it). Migration 0010 moved every couch to invite; the Worker makes new ones
  with `'invite'` (the column's own default is still `'private'`). Couches you could
  join (`GET /api/discover`, `src/lib/useFoundCouches.ts`) show in two places
  (`src/components/FindCouches.tsx`):
  - **"Couches in your groups"**, a row of cards on the home and on an empty couch's
    screen, whenever there are any.
  - **The sofa button** in the couch bar, which opens the full list. Its yellow count is
    couches you haven't seen in that list yet, remembered on this device
    (`couchlog.seenCouches` in `localStorage`).

  The code is `worker/sharing.ts`:
  - The Worker learns someone's groups only from their own requests, so `/api/me` saves
    each person's groups in `person_groups`. A couch shows up when the owner's saved
    groups share one with the finder's groups on this request. If the owner leaves a
    group, their couches drop out of it the next time they open Couch Log.
  - `POST /api/couches/<id>/join` joins (open) or asks (invite, a `couch_requests` row);
    `DELETE` takes the request back. Anyone who can't find the couch gets the same 404
    as for a couch that doesn't exist. The owner answers with `POST` (yes) or `DELETE`
    (no) on `/api/couches/<id>/requests/<userId>`, and only the owner sees requests.
  - Going private drops every request. Adding someone another way clears theirs.
  - The people button in the couch bar shows a red count of people asking to join any
    of your couches.
- **The catalog** (`shows`) is shared by everyone, so a show is typed in once and anyone
  can pull it in, episode titles and all. Search first; duplicates (same name, unless the
  years differ) are refused with a pointer to the existing show. Only the person who
  added a show, or an admin, can change it. Gilmore Girls and Gravity Falls are loaded by
  migrations.
- **Shows from TVmaze.** If the catalog doesn't have a show, "Look it up online" searches
  TVmaze, and one tap puts the show in the catalog, episode titles and all, and on the
  couch. In the show editor, "Fill from TVmaze" fills in titles (only titles when the
  seasons line up; otherwise TVmaze's seasons, with a warning). The Worker makes the calls
  (`worker/tvmaze.ts`) and sends TVmaze only the show's name or TVmaze id. Specials are
  left out. A show added this way keeps its `tvmaze_id`, so it's only added once.
  TVmaze's data is CC BY-SA: keep the "from TVmaze" link wherever its results show.
- **Posters.** Shows from TVmaze (and the two loaded by migrations) keep the path of
  their TVmaze poster in `shows.poster`. The Worker serves it at `/api/posters/<path>`,
  fetching it from TVmaze once and caching it, so people's phones never contact TVmaze.
  That route only takes paths shaped like TVmaze's posters. `Poster` shows it in the
  catalog list, TVmaze's results and the show's card, or a letter tile without one.
  In search results (the catalog, TVmaze and TMDB), tapping a poster opens it bigger
  (`PosterZoom`), with its details, a link to its TVmaze or TMDB page and the Add
  button, to check it's the right one. The big one is `/api/posters/large/<path>`
  (TVmaze's full-size image) or `/api/movie-posters/large/<file>` (TMDB's 500 wide).
- **Movies.** A couch has movies as well as shows, each with its own poster on the
  shelf. The shelf's Add tile (or, on an empty couch, the Add screen) has a TV show /
  Movie switch. Movies have their own shared catalog (`movies`), searched first like
  shows. Each time a couch watches one is a `movie_watches` row with its day, so
  rewatches count. "Watched" marks today in one tap; tapping a movie changes the day,
  logs a rewatch or takes one back (on the movie's page, `src/components/MovieView.tsx`). Anyone on the couch can do that; only the owner
  removes a movie from it. The code is `worker/movies.ts`.
- **Movies from TMDB.** "Look it up online" searches TMDB (`worker/tmdb.ts`), and one
  tap adds the movie, with its year, runtime and poster, keeping its `tmdb_id`. It needs
  the Worker secret `TMDB_TOKEN` (a TMDB API Read Access Token, entered by a person with
  `npx wrangler secret put TMDB_TOKEN`; locally, in `.dev.vars`). Without it, the API
  answers 503 and people type movies in. TMDB's posters are served at
  `/api/movie-posters/<file>` like TVmaze's, without the token. TMDB's terms ask for its
  logo and notice: they're in `Credits` at the bottom of the page, with a "Movie info from
  TMDB" link next to its results. Keep both.
- **Progress** is one `watched` row per episode per couch, so two people tapping at once
  never undo each other. Plans and colors live on `couch_shows`.
- **Show colors.** Each show on a couch has a color: one of the 11 in `PALETTE`, or any
  `#RRGGBB` from the phone's color wheel (`src/components/ColorPicker.tsx`; it saves when
  the wheel closes). The rules are `shared/color.ts` (tested): text on the color is white
  or dark, whichever reads, and the show's color used as text (`text-show-ink`) is
  nudged darker or lighter until it reads on the card, so a pale or dark pick works in
  light and dark mode.
- **Sync.** The open couch reloads every 15 seconds while the page is visible and when
  you come back to it. Taps show at once and save in the background.
- **The layout** (`src/App.tsx`), the same in every theme:
  - **The header** stays pinned to the top with a solid color (`.cl-header` in
    `styles.css`). iPhones blur page content that scrolls under the clock and battery;
    a pinned header means nothing does. Don't make it scroll away.
  - **Poster shelf** (`src/components/PosterShelf.tsx`) across the top: each show
    being watched (percentage, progress bar, what's next; the current one first) and
    every movie (to watch first, then watched, latest first), in one scrolling row.
  - **Home** under the shelf until a poster is tapped (`src/components/CouchHome.tsx`;
    "← Home" goes back), with three tabs. **Stats**: episodes, movies and hours this
    week, month, year or all time, the streak of days in a row, and a 12-week chart.
    Hours use TVmaze's episode length (`shows.runtime`, filled in a few shows at a time
    by `GET /history`), else 30 minutes an episode and 110 a movie, marked "about".
    **Diary**: what was watched each day, one line per show per day ("S1 E8–E10") and
    one per movie viewing, with who marked it and the stars. **Watchlist**: shows put
    on it (`couch_shows.queued`; Start, or marking an episode, moves one to the shelf)
    and every unwatched movie. The math is `src/lib/insights.ts` (tested).
  - **Star ratings**, each person's own, out of 5 in half stars (stored 1–10):
    - **Episodes** (`.cl-star-ep`, the theme's `--cl-ep` color;
      `src/components/EpisodeRatings.tsx`): after marking one episode, a card at the
      bottom asks for its stars; the diary's star button rates that day's episodes
      later. Only watched episodes can be rated; unmarking one drops its ratings.
      `episode_ratings`, `PUT /api/couches/<id>/episode-ratings`.
    - **Shows** (gold, `.cl-star`; `RatingCard`) only once the couch has watched every
      episode (the API refuses earlier, 409). Until then a show's page shows its
      episodes' average, everyone's and each person's. Movies can be rated any time.
      `ratings`, `PUT /api/couches/<id>/ratings`.
    - The diary shows each line's average: that day's episodes, or the movie. The math
      is `src/lib/ratings.ts` (tested). All ratings go with the show, movie, person or
      couch.
- **Themes.** Settings (the gear in the header) picks the look: Retro TV (everyone's
  default), Classic (the plum couch), Slick, Movie Night (always dark) or Cozy. Themes
  change only the look, never the layout. The choice is kept in this device's
  `localStorage` only, never on the server. A theme is `data-theme` on <html>; its
  rules are in `src/themes.css` (colors for light and dark, fonts, and its own touches
  on `.cl-header`, `.cl-card`, buttons, the shelf, tiles, the toast and the shelf's
  "Now" badge, `.cl-badge`). A theme's `.cl-tile` rule outranks the shared
  `.cl-tile.w`, so its `.cl-tile.w` must set the watched fill again. The list is
  `src/lib/theme.ts`; `public/theme-boot.js` applies the saved one before the first
  paint and must list the same themes (a test checks). A saved theme that no longer
  exists (Fantasy and Anime were removed) falls back to Retro TV. Classic is plain
  `styles.css`: never put Classic rules in `themes.css`. Give new cards the `cl-card`
  class.
- **Moving from the first Couch Log.** "Bring over a backup" (under Add a show) takes
  the old artifact's `shows` data and puts each show on the open couch with its progress
  and plan (`POST /api/couches/<id>/import`).

The Watch Plan rules are in `shared/progress.ts` (weeks run Sunday to Saturday; only
ended weeks count as behind) and tested in `tests/progress.test.ts`. Keep them as they
are unless Dallin asks: they were agreed with him.

## Run it

```bash
npm run dev      # sets up the local database, runs the Worker and Vite; open http://localhost:5173
npm test         # the API (against real SQLite), Watch Plan and theme tests
npm run build    # typecheck + build, as CI does
```

You're signed in locally as the fake user in `.dev.vars` (made from `.dev.vars.example`
on first run). Set it to `anonymous` to see the app signed out.

## Where things go

| Path | What |
| --- | --- |
| `src/App.tsx` | The page: signed-out intro, couch bar, poster shelf, and which view is open (home, a show, a movie, adding) |
| `src/lib/useCouchLog.ts` | Loading, polling and saving the open couch |
| `src/components/` | Show view, Watch Plan, add-a-show search, show editor, people panel |
| `src/styles.css` | Tailwind, the shared look, and **this app's colors** (the Classic theme) |
| `src/themes.css`, `src/lib/theme.ts`, `src/lib/useTheme.ts`, `public/theme-boot.js` | The other themes picked in Settings (`src/components/Settings.tsx`) |
| `worker/index.ts` | The Worker: `webeckeApp()` hands you `user`; sets security headers |
| `worker/api.ts` | The API under `/api/*`: couches, people, the catalog, progress, import |
| `worker/sharing.ts` | Finding couches through groups: who can find a couch, joining, asking to join and the owner's answers |
| `worker/tvmaze.ts` | Calls to TVmaze's API (cached for an hour) and its posters (cached for a year) |
| `worker/history.ts` | The home's history (every episode marked, with who and when) and star ratings for shows, movies and episodes |
| `src/lib/insights.ts`, `src/lib/ratings.ts` | The home's diary and stats, worked out in the browser from that history, and the ratings averages |
| `worker/movies.ts`, `worker/tmdb.ts` | Movies: the catalog, couches' movies and viewings, and calls to TMDB |
| `shared/` | Types, limits, input checks, the progress/Watch Plan math, turning TVmaze's answers into shows (`tvmaze.ts`) and TMDB's into movies (`tmdb.ts`), used by both sides |
| `migrations/` | The database schema: `0001_….sql`, then `0002_….sql`, and so on |
| `tests/` | API tests against real SQLite with the migrations applied (`tests/d1.ts`), the plan math, TVmaze and TMDB (with saved answers in `tests/fixtures/`; tests never call either) |
| `app.json` | The app's name and who can open it |
| `icon.svg` | The app's icon: browser tab, phone home screen, and "Your apps" (rules in `apps/_template/AGENTS.md`) |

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
