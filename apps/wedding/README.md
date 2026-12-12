# wedding.webecke.dev

Sierra & Dallin's wedding page: the dates, the registry, and a form where guests
send a mailing address (and optionally an email) for their invitation.

It's a **public app** on the webecke.dev platform (`app.json`): the gate sends every
visitor here, signed in or not, and merging to `main` deploys it
([docs/deploying.md](../../docs/deploying.md)). It holds real guests' addresses, so
change it with care.

- **Page:** Vite + React + TypeScript (`src/`), styled to match the printed invitations.
- **API:** the Worker (`worker/index.ts`, logic in `server/`). `dist/` is served as-is;
  `/api/*` and `/admin*` run the Worker.
- **Data:** D1 database `webecke-app-wedding`, one table (`migrations/`). The deploy
  creates it and applies new migrations.
- **Spam:** Cloudflare Turnstile.
- **Admin:** `/admin`, for the **wedding-admins** group and webecke.dev admins. People
  sign in with Google through the platform; add or remove them on the admin page at
  account.webecke.dev/admin. Nobody's email is in the code.
- **Validation:** `shared/validate.ts` runs in the browser *and* on the server.

## Local development

```bash
npm ci                               # once, from the repo root
cd apps/wedding
cp .dev.vars.example .dev.vars       # Turnstile test keys + a fake signed-in admin
npm run db:migrate:local             # creates the local SQLite table
npm run preview                      # builds, then serves page + API on http://localhost:8788
npm test                             # unit tests
```

`npm run dev` gives hot reload for page-only work (the form needs `preview`).
Locally there's no gate: `WEBECKE_DEV_USER` in `.dev.vars` says who you are. Take
`wedding-admins` out of its groups to see what everyone else sees at `/admin`.

## What changes where

| To change | Edit |
| --- | --- |
| Dates, venues, times, map links | `src/config.ts` |
| The Knot link (footer button; hidden while empty) | `THE_KNOT_URL` in `src/config.ts` |
| Calendar times (Google link) | `calendar` on each reception in `src/config.ts` |
| Calendar files (Apple / Outlook) | `public/*.ics` (keep the times in sync) |
| Flowers and stamp drawings | the SVG sprite in `index.html` |

## Setup

- **Turnstile:** a *Managed* widget for `wedding.webecke.dev`. The site key is in
  `wrangler.jsonc`. The secret key is set on the Worker (from any folder, signed in with
  `npx wrangler login`):
  `npx wrangler secret put TURNSTILE_SECRET_KEY --name webecke-app-wedding`.
  Until it's set, the form refuses submissions.
- **Admins:** the `wedding-admins` group on account.webecke.dev/admin.

## Data

- Everyone gives a mailing address; an email is optional ("invite by email too").
  The *Invite by* column reads `mail`, or `both` when they left an email.
- In `/admin`, tick the box once a household is handled (addressed, mailed, emailed).
  Processed households sink to the bottom. The tick belongs to that submission, so a
  household that resends the form shows up unchecked again.
- Schema changes: add a new file to `migrations/`. The deploy applies it before the new
  code goes live.
- Every submission is kept; resending the form is how guests fix typos. `/admin`
  and the CSV show one row per household (newest wins), keyed by street + ZIP.
  `/admin?all=1` shows everything.
- A ZIP that doesn't match the chosen state shows a "double-check?" note to the guest
  and is flagged in the CSV's *ZIP check* column. It never blocks a submission.
- Before printing envelopes, consider one batch address check of the CSV (for
  example Smarty's free trial) and fix any flagged rows by hand.
- Backups: D1 Time Travel can restore any minute from the last 7 days on the free plan.
