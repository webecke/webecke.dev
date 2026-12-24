# webecke.dev app platform: spec

_Status: Dec 2026. Built: SDK, shared look, Account, gate, admin page, deploy workflow, app template and `new-app`, profiles and people search. Next: a first real family-only app._

## Goal

Make it easy to put small, mostly vibecoded apps on `<app>.webecke.dev`, each one
visible only to the right people, with real webecke.dev accounts.

- Adding an app = a new folder + `git push`. No DNS, auth or dashboard work.
- Apps contain **no auth code**. They just get "who's signed in, if anyone".
- Accounts, groups and who-can-see-what live in **our own database**; everything
  else lives in **git**. The Cloudflare dashboard holds only one-time setup and secrets.
- Private by default: a new app is family-only.
- The same setup can be deployed again for the extended family on `webecke.com`.

Non-goals for v1: per-PR preview deploys, login methods other than Google, a public
app directory, an SLA.

## Pieces

| Piece | Where | What it does | Built how |
| --- | --- | --- | --- |
| **Account** | `account.webecke.dev` | Google login (Better Auth), users, groups, grants, admin page, "your apps" page, token signing | Carefully, with tests |
| **Gate** | every app hostname | Login, access check, hands the app a signed user token | Carefully, with tests |
| **SDK** | `packages/sdk` (`@webecke/sdk`) | `webeckeApp()`, `getUser()`, `useUser()`; checks tokens | Carefully, with tests |
| **Notify** | `platform/notify` (Worker `webecke-notify`, no URL) | Sends apps' notifications: holds the push key, encrypts, posts to push services | Carefully, with tests |
| **Apps** | `apps/<slug>/` → `<slug>.webecke.dev` | Whatever you want | Vibecoded from the template |
| **Database reader** | `db.webecke.dev` (being built) | A Claude connector (MCP) that lets developers read the databases of the apps they can open | Carefully, with tests |

```
browser ──► Gate Worker (a custom domain for each app hostname)
              ├─ group-only app, not signed in  → /authorize on Account → back with a code
              ├─ group-only app, not allowed    → "you don't have access" page
              └─ allowed / public app           → forwards to the app's Worker (service binding)
                                                  with x-webecke-user: <signed JWT> if signed in
                                                      │
                                                 app Worker (no public URL of its own)
```

## Repo layout

```
packages/sdk/            @webecke/sdk
packages/ui/             @webecke/ui: the shared look (components, sizes, fonts, default colors)
platform/account/        account.webecke.dev Worker + D1 migrations
platform/gate/           gate Worker (its wrangler config is partly generated)
platform/notify/         Notify Worker: sends apps' notifications (no URL)
apps/_template/          React + Vite + TS app, already wired to the SDK and the shared look (never deployed)
apps/<slug>/             one folder per app, with its own migrations/
scripts/new-app.ts       npm run new-app <slug>
scripts/gen-registry.ts  app.json files → registry.json + gate config
.github/workflows/       test.yml (pull requests) and deploy.yml (main)
.github/sandbox.sh       the container app code runs in, in CI; build-app.sh builds one app in it
AGENTS.md                instructions for coding agents (CLAUDE.md points to it)
scripts/check-apps.ts    the deploy's checks on every app
scripts/app-notify.ts    the deploy writes apps' Notify binding (apps can't declare it)
scripts/ci-scope.ts      which apps a change touches, if only apps, so CI and the deploy handle just those
scripts/deploy-base.mjs  what's live: the commit a deploy compares itself with
scripts/build-guard.ts   what the build bot's pull requests may change (docs/builders.md)
apps/build/              build.webecke.dev: builders ask a bot for app changes
site/                    the portfolio, moved from the repo root (to be overhauled; not part of the platform)
apps/wedding/            wedding.webecke.dev, a public app (moved in from wedding/)
```

npm workspaces tie `packages/*`, `platform/*` and `apps/*` together; wrangler bundles
the SDK into each Worker at deploy, and Vite bundles `@webecke/ui` into each app's page.
Nothing is published to npm, so a change to either reaches every app on the next deploy.

## Accounts, groups and access

### Accounts
- **Anyone can create an account** by signing in with Google (the email must be verified).
- A new account has no groups, so it can use **public apps only**.
- An admin adds people to groups on the admin page. That's what opens group-only apps.

### People and groups (D1, managed on the admin page)
- **Users:** id, email, name (from Google), `isAdmin`, `avatar` (their goat), and their
  profile: `displayName` (null = use the Google name) and `visibility` (`public`, the
  default, or `private`). Created on first Google login.
- **Groups:** e.g. `family`, `friends`, `other`. Admins create them. Names are lowercase
  letters, digits and dashes, starting with a letter, ≤ 32 chars, and never `public`.
  Only empty groups can be deleted (no members, nobody waiting), never `family` (every
  new app's default) or a group an app's `access` names.
- **Group membership:** which users are in which groups.
- **Grants:** one-off exceptions, "this person can use this app" (optional role `admin`).
- People data never goes in git (the repo may be public).

### Profiles and finding people

- **Name.** Everyone sees the name a person picks on "your apps" (account.webecke.dev), or
  their Google name if they leave it empty: in passes (`user.name`), searches, Account's
  pages and the admin page. Up to 60 characters; no control or invisible formatting
  characters (they could reorder or hide text), though emoji joiners are fine.
- **Who can find you** (`visibility`, the Public / Private button on "your apps"): **public** (the default, for
  existing accounts too): anyone signed in can find you in apps you can both open.
  **Private**: only people who share a group with you.
- **Apps search and look people up** through the gate (`GET /_webecke/people`, below),
  which asks Account (`findPeople` RPC). A search (a name, matched anywhere in it,
  2+ characters; or an exact email address) returns people who:
  - aren't the person searching;
  - can open the app (the same rule as access: admins, the app's groups, grants;
    everyone for a public app);
  - are public, or share a group with the person searching.
  At most 20, by name. A lookup by ids (at most 50) uses the same visibility rule but
  not the "can open the app" one, so apps can still show someone who has since lost
  access, and includes the person asking.
- Each result is `{ id, name, picture }`, never an email. Apps store ids and look names up
  when they show them; an id the lookup leaves out (deleted, or private and outside your
  groups) shows as "Someone".
- Only signed-in people can search, from the app's own pages, while the sign-in behind
  their pass is on and they can open the app. Each person gets 60 searches or lookups a
  minute (a Workers rate limit binding, `PEOPLE_LIMIT`, on Account).
- Finding someone doesn't give them access: sharing with a person in an app doesn't let
  them open it.

### Per-app access (git, in `apps/<slug>/app.json`)

```jsonc
{
  "slug": "recipes",        // subdomain; must match the folder name
  "name": "Recipes",
  "access": ["family"],     // default. Groups allowed in, or "public"
  "publicPaths": ["/about"], // optional: paths anyone can see on a group-only app
  "humanCheck": ["/api/sign"], // optional: writes here need the human check (see Gate)
  "builders": true          // optional: the build bot may change this app (see Builders)
}
```

| `access` | Who gets in | What the gate does |
| --- | --- | --- |
| list of groups (default `["family"]`) | Members of those groups, people with a grant, admins | Blocks everyone else before the app runs |
| `"public"` | Anyone | Always forwards; adds the user token if they're signed in |

- **Public with login vs. public without login is the app's choice.** A public app gets
  `user` (or `null`) and decides what anonymous visitors see. An app that never shows a
  "Sign in" button is effectively login-free.
- A user is allowed into a group-only app if: they're an admin, OR in one of the app's
  groups, OR have a grant for the app.
- Role in the app: `admin` if they're a webecke.dev admin or their grant says `admin`;
  otherwise `member`.
- A group name in `app.json` that doesn't exist matches nobody.
- Reserved slugs: `account`, `www`, `craft`, `api`, `admin`, `db`, `gate`, `mail`.
  The deploy also fails if the hostname already has its own DNS record.

## The user token

One JWT format, signed by **Account** only (Ed25519, JWS `alg: "Ed25519"`). Gate and apps only
check it with the public key from `https://account.webecke.dev/.well-known/jwks.json`.

```jsonc
{
  "iss": "https://account.webecke.dev",
  "aud": "recipes",                 // only valid for this app
  "sub": "usr_123",
  "email": "mom@example.com",
  "name": "Mom",
  "picture": "https://…",
  "groups": ["family"],
  "role": "member",                 // "member" | "admin"
  "sid": "…",                       // the Account sign-in (Better Auth session) it came from
  "iat": 1765000000,
  "exp": 1765001800                 // 30 minutes
}
```

- JWS header `typ: "webecke-user+jwt"`, required on verify, so no other JWT the account
  key might sign can pass as a user token.
- Lives in a host-only cookie on the app's own subdomain (`__Host-webecke`,
  HttpOnly, Secure, SameSite=Lax). Apps never share a cookie.
- The gate checks it on every request and forwards it as `x-webecke-user`.
- **Re-checked every minute.** Once a pass is a minute old (`TOKEN_RECHECK_SECONDS`), the
  gate asks Account over RPC (`renewPass(renewal, app)`) whether that sign-in is still
  on and the person still has access, and swaps in a fresh pass with their current
  groups. So signing out, group changes and removals reach every app within about a
  minute. Account says no → the gate drops the pass (as if signed out). Account can't
  answer → the gate keeps the pass until it expires, so apps ride out a short outage.
- **The renewal** is what the gate shows Account to get the next pass: a second JWT
  (`typ: "webecke-renewal+jwt"`, with only `iss`, `aud`, `sub`, `sid`, `iat` and `exp`) in
  its own host-only cookie, `__Host-webecke-renewal`. It lasts 7 days, and every fresh pass
  comes with a fresh one.
  - It works after the pass has run out. A phone that slept past 30 minutes gets a fresh
    pass on the app's next request, with no page load and no Sign in button.
  - It grants nothing alone: Account checks the sign-in and access every time. Signed out,
    no access, or 7 days unused → the gate drops both cookies. Account can't answer →
    nobody is signed in (503), but the renewal is kept to try again.
  - Apps never see it, unlike the pass. A pass that leaks from an app (say, in a log)
    can't get another, so it's no use after 30 minutes at most. A pass without a renewal
    is dropped at its first re-check.
- The re-check doesn't extend the Account sign-in, which lasts 30 days from its last
  use at account.webecke.dev (any sign-in or `/authorize` there rolls it forward).
  That's why page loads with a pass that ran out still go through `/authorize`.
  After that, the next re-check says no and the person signs in again.

## Login flow

1. Visit a group-only app, `recipes.webecke.dev`, with no valid token.
2. Gate sets a short `state` cookie (holding the random state and the path to return to)
   and redirects to `account.webecke.dev/authorize?app=recipes&state=…`. The return
   path never travels through Account.
3. Account: no session → Google login (Better Auth; creates the account if it's new)
   → back to `/authorize`.
4. Account checks access for `recipes`. Allowed → creates a one-time code
   (60 s, single use, tied to `recipes`) and redirects to
   `recipes.webecke.dev/_webecke/callback?code=…&state=…`.
   Not allowed → "you don't have access" page (later: a "request access" button).
5. Gate checks `state`, exchanges the code for a token by calling Account over a
   **service binding RPC method** (not a public URL), sets the cookie, redirects to `return`.

**Public apps:**
- Not signed in at all → the gate forwards straight away, no redirects. Search engines and
  link previews see the page normally.
- Signed in at Account but not on this app yet → one quick silent trip through
  `/authorize?prompt=none` on the first visit, so they arrive signed in. The gate knows to
  try this from a hint cookie Account sets on `.webecke.dev` at login
  (`webecke_signed_in=1`, no secrets in it, cleared at logout).
- "Sign in" in the app runs the normal flow.

**Logout:** clears this app's cookie and the hint cookie, and ends the Account session.
Other apps notice at their next re-check (within about a minute), since the sign-in
behind their passes has ended. Logout is **POST only**
(the SDK's `logout()` submits a form) and the gate refuses cross-site requests
(`Origin` must match the host; `Sec-Fetch-Site` must be `same-origin` or absent),
so other sites can't sign people out.
To end the Account session too, the gate asks Account (RPC `createLogoutTicket`) for a
single-use, 60 s ticket and redirects to `account.webecke.dev/logout?ticket=…`; Account
ends the session and sends the browser back to the app. A plain `GET /logout` without a
valid ticket only shows a "Sign out?" button (POST, same-origin only), and so does a ticket
link arriving from another site (`Sec-Fetch-Site: cross-site`), so a minted ticket can't
be used to sign someone out.

**Same-origin checks** (gate and Account): browsers send `Origin: null` on a form POST
from a page with `Referrer-Policy: no-referrer`, so treat `Origin: null` like a missing
Origin and decide by `Sec-Fetch-Site: same-origin`. Our pages use `same-origin`.

**Return paths:** every `return=` goes through the SDK's `safeReturnPath`, which only
allows same-site paths (checked after URL normalization).

Decision: Better Auth handles Google login, users and sessions. The authorize/code
exchange between Account and Gate is our own small code, because the gate is the only
client. Better Auth's OAuth Provider plugin is the fallback if that turns out to be more work.

## Gate

- **Hostnames:** the gate's `wrangler.jsonc` is generated (`platform/gate/scripts/gen-config.ts`)
  from `wrangler.base.jsonc` + the registry, with one custom domain per app
  (`recipes.webecke.dev`, …). Deploying the gate creates each app's DNS record and
  certificate. No wildcard DNS or wildcard route, so existing subdomains (`craft`, …)
  are never touched. Any other host → 404.
- **Apps:** one service binding per app, `SVC_<SLUG>` → Worker `webecke-app-<slug>`
  (`board-games` → `SVC_BOARD_GAMES`). App Workers have no routes, `workers.dev` or preview
  URLs; the gate is the only way in. Apps deploy before the gate (a binding to a missing
  Worker fails the deploy); an app missing at runtime gets a 502 page.
- **Token check:** the `__Host-webecke` cookie (plain `webecke` over http in local dev)
  must be a valid token with `aud` = this app. A bad or expired one is cleared. The gate
  trusts `aud` for access (Account checked it when issuing) and re-checks with Account
  once the pass is a minute old (see "The user token"). Keys come from Account's JWKS over the `ACCOUNT_WEB` service binding.
  If the keys can't be loaded at all, group-only apps show a 503 page instead of
  clearing cookies.
- **No valid token, but a renewal** (see "The user token"): the gate renews the pass first,
  unless the request is from another site or is a page load about to go through Account
  anyway (below). If that fails, it carries on as follows.
- **No valid token:**
  - group-only app, page load (`Sec-Fetch-Mode: navigate`, or `Accept: text/html`) →
    redirect to Account to sign in; anything else (`fetch()`, images) → `401
    {"error":"login_required"}`;
  - `publicPaths` and public apps → forwarded with no user;
  - public app, page load, Account hint cookie present, no `__Host-webecke-silent`
    cookie → one silent `prompt=none` check (the silent cookie, 1 hour, stops loops).
- **Its own paths** (never forwarded; anything else under `/_webecke` is 404):
  - `GET /_webecke/login?return=…` → sign in (or straight back if already signed in)
  - `GET /_webecke/callback?code|error&state` → checks `state` against the
    `__Host-webecke-state` cookie (random state + return path, 10 min), swaps the code
    over RPC, sets the token and renewal cookies (`Max-Age` = their lifetimes), returns
  - `POST /_webecke/logout?return=…` (same-origin only) → clears the token and renewal, gets a logout
    ticket from Account, 303 to Account's `/logout?ticket=…`
  - `GET /_webecke/me` → `{ user: WebeckeUser | null }` (no-store)
  - `GET /_webecke/human-check` → `{ siteKey }`, the Turnstile widget's public key
  - `GET /_webecke/people?q=…` (search) or `?ids=a,b` (lookup) → `{ people: WebeckePerson[] }`
    (no-store), from Account's `findPeople` with the pass's sign-in, person and app (see
    "Profiles and finding people"). Signed out, or a request from another site → 401;
    both or neither of `q` and `ids` → 400; Account's answer: signed out → 401, too many
    → 429 (`retry-after: 60`), bad request → 400; Account unreachable or keys down → 503.
- **Who counts as signed in:** only same-origin requests and top-level GET page loads
  carry the user to the app. Every `*.webecke.dev` site is "same-site" to every other,
  so SameSite cookies don't stop a sibling (say, an XSS in another app) from POSTing or
  opening a WebSocket with your cookie; those requests reach the app anonymously (and a
  group-only app refuses them). Without fetch metadata, a write or WebSocket with a
  foreign `Origin` is treated the same way.
- **Schemes:** cookie names and `Secure` follow the app's configured origin. Plain http
  for an https app → 308 to https (GET) or 404.
- **Token cookie copies:** if a browser sends more than one, the first that verifies wins,
  and only a lone bad copy is cleared.
- **Forwarding:** strips every incoming `x-webecke-*` header and the gate's cookies
  (`webecke*`, `webecke_signed_in`, with or without `__Host-`), adds `x-webecke-user: <token>`
  when signed in, and passes redirects through unfollowed.
- **Responses:** app `Set-Cookie`s with a `Domain` attribute or a gate cookie name are
  dropped (no cookie tossing onto other `*.webecke.dev` sites), WebSocket upgrades
  included. Responses to signed-in requests, and all group-only responses, are made
  private (`public`/`s-maxage` become `private`; nothing set → `private, no-cache`;
  `Vary: Cookie`), so a shared family computer doesn't show the last person's pages.
  Logout sends `Clear-Site-Data: "cache"`. If Account can't be reached at logout, the
  app's cookie is still cleared and a page says the webecke.dev session is still on.
- **Human check** (Cloudflare Turnstile, for public forms): a write (any method but
  GET, HEAD, OPTIONS) to a path on the app's `humanCheck` list needs the browser's
  Turnstile answer in `x-webecke-human`, unless the person skips it (below). Paths match like
  `publicPaths`, but doubt means checked: case is ignored, and paths with `%2f`, `%5c`
  or `%25` are always checked.
  - The gate asks Cloudflare's siteverify (secret `TURNSTILE_SECRET_KEY`, visitor IP,
    5-second timeout). The answer must be genuine and from this app's own host, since
    one widget (hostname `webecke.dev`) covers every app.
  - No or bad answer, or one from another app → `403 {"error":"human_check_failed"}`.
    No secret, Cloudflare erroring, or a timeout → `503
    {"error":"human_check_unavailable"}`. Either way the app never sees the request.
  - Who skips it: signed-in people in at least one group, and the app's admins (role
    `admin`: webecke.dev admins and admin grants), going by the pass after its re-check
    (`skipsHumanCheck` in `@webecke/sdk/access`). Only admins give out groups and admin
    roles. Anyone can sign up with a Google account, so being signed in alone
    isn't enough: a new account, or one with only a member grant, is checked like
    anyone else. (Writes from other sites are anonymous, so they're checked.)
  - Rate limit: before asking Cloudflare, the gate counts these writes, at most 10 a
    minute per app and person (anonymous: per IP), with a Workers rate limit binding
    (`HUMAN_LIMIT` in `wrangler.base.jsonc`; counted per Cloudflare location, so
    roughly). Over it → `429 {"error":"rate_limited"}` with `Retry-After: 60`. If the
    limit can't be checked, the human check still runs. People who skip the check
    aren't counted.
  - The answer header is stripped with the other `x-webecke-*` headers, so apps never
    see an answer or a key.
- **Silent checks never show an error page:** any failure carries on anonymously and
  sets the silent cookie.
- **Outages:** keys unavailable, or Account can't renew a pass that ran out → group-only apps and `/_webecke/me` answer 503 (the
  SDK in apps does the same instead of a 401); public apps carry on anonymously.

## Account (`account.webecke.dev`)

- `/api/auth/*`: Better Auth (Google). Open sign-up (verified Google emails only).
  Google's access/refresh/ID tokens are not stored. Emails in `ADMIN_EMAILS` become
  admins and join `family` on first sign-in (only then: removing an email later doesn't
  demote anyone; that's the admin page's job). Memberships an admin added by email before
  someone's first sign-in (`pending_memberships`) are applied at their next sign-in.
  Only `/api/auth/callback/google` and `/api/auth/error` are reachable over HTTP; every
  other Better Auth route (update-user, link-social, passwords, …) is 404.
  Account linking is off: a different Google account with the same email can't take over
  an existing user.
- **Cookies:** Account's session and OAuth-state cookies are `__Host-account.*` (Secure,
  Path=/, no Domain), so no other `*.webecke.dev` site can plant one (cookie tossing →
  login CSRF). Checking a session can roll it forward; the refreshed cookie is sent back.
- Tokens carry `name` (≤ 100 chars: the name from their profile, else their Google name) and `picture`: the person's webecke.dev goat
  (`https://account.webecke.dev/avatars/<goat>.webp`), one of 20 personality goats
  (`src/avatars.ts`), stored in `user.avatar`. Sign-up picks one at random; people switch
  at `/picture`. Accounts from before goats were stored kept the one they had, picked
  from their user id (`legacyAvatar`; migration `0003_user_avatar.sql` stored it). Only
  names on the list are shown or put in a pass: a missing or unknown stored value falls
  back to that old pick. Google profile photos aren't shown or passed on.
- `NODE_ENV=production` (a var) turns on Better Auth's production behavior; client IPs
  come from `cf-connecting-ip`.
- `/authorize?app&state[&prompt=none]`: as above. `state` must be 16–128 URL-safe chars.
- `/login?return=…`, `/logout` (see Login flow).
- `/.well-known/jwks.json`: public signing key(s), with `kid` so keys can be rotated.
  **Rotation:** publish the new key in the JWKS at least 10 minutes before signing with
  it (verifiers cache keys and refetch an unknown `kid` at most every 30 s), and keep
  the old key published until tokens signed with it have expired (30 minutes).
- `/`: "your apps", the apps this person can open (public apps + their groups' apps),
  under their goat (which links to `/picture`).
- `/picture` (signed in): every goat, with theirs picked; a plain form (radio buttons, no
  JavaScript) that POSTs back to `/picture`, accepted only from Account's own pages
  (same-origin check) and only with a name on the list (anything else is a 400), then
  goes back to "your apps", which says it's saved. The header's goat links here. Apps get the new picture at the next pass re-check (within
  about a minute).
- **Profile settings on "your apps"**, not a page of their own: a small pencil next to
  "Hi, …!" opens a dialog for the name apps show (empty = their Google name, shown as the
  placeholder), and a small globe or lock on the email's line opens one for who can find
  them. Both are the shared `Dialog`, opened by the browser with no JavaScript
  (`dialogCommand`); Escape, Close, Cancel or a tap outside closes them. The icons are
  muted but keep a 44px tap area. Each dialog holds a plain form with only its own setting, POSTed to
  `/profile` (POST only), accepted only from Account's own pages, then back to "your
  apps", which says what was saved. Apps get a new name at the next pass re-check;
  searches see changes straight away.
- `/admin` (admins only; checked against D1 on every request): a people × groups table,
  pending memberships ("add someone by email": straight in if they have an account,
  otherwise at first sign-in), groups (create; delete if no app uses them), and the
  apps with their access and grants. `/admin/people/<id>`: set groups (only the groups the
  page showed change, so a membership added meanwhile is kept), add/remove grants (role
  `member` or `admin`), make/remove admin, delete the account (with a confirm box; removes
  sessions, groups and grants; they can sign up again with no groups, unless their email
  is in `ADMIN_EMAILS`, which makes them an admin again: the page warns about that).
  Admins can't remove their own admin status or delete themselves, and the write itself
  checks that the acting admin is still one and that an admin is left, so two admins
  removing each other at the same moment can't leave none.
  Plain HTML forms, no JavaScript; changes are POSTs accepted only from Account's own
  pages (same-origin check, so sibling `*.webecke.dev` sites can't post them).
  Changes reach apps at people's next pass re-check (within about a minute).
- **Pages:** React with the shared `@webecke/ui` components, rendered to HTML on the
  server; no JavaScript goes to browsers, and forms are plain HTML forms. They use the
  shared look's default colors (navy, cyan accent; near-black dark mode). Sherryl B Goat (the family mascot) appears on
  the pages: four poses are animated WebP, with a still for `prefers-reduced-motion`
  (no JavaScript). Everyone's avatar is their goat. "Your apps" shows each app's icon
  (see "App icons"), or the first letter of its name for an app without one. The
  stylesheet, pictures and favicon are Workers static assets (`public/`; `npm run css`
  copies the shared fonts to `public/fonts/`, and `npm run icons` renders the app icons
  to `public/app-icons/<slug>.png`); the CSP allows only those (`style-src 'self'`, `img-src 'self'`,
  `font-src 'self'`, no inline styles or scripts).
- RPC entrypoint `AccountRPC` (service binding only): `exchangeCode(code, app)`,
  `renewPass(renewal, app)`, `createLogoutTicket(app, returnPath)`,
  `findPeople(sessionId, userId, app, { query } | { ids })` → `{ ok: true, people }` or
  `{ ok: false, error: 'signed_out' | 'bad_request' | 'rate_limited' }` (`src/people.ts`). Login
  codes remember the sign-in they came from (`auth_tickets.sessionId`), so passes carry it.
  For the database reader (see "Database reader"): `exchangeDevCode(code)` and
  `devAccess(sessionId, userId)` (`src/dbreader.ts`). Types in `platform/account/src/rpc-types.ts`.
- Reads `platform/registry.json` (generated by `scripts/gen-registry.ts`, bundled at
  deploy) to know each app's `access` settings.
- D1: Better Auth's tables (`user` with `isAdmin`, `avatar`, `displayName` and `visibility`, `session`, `account`, `verification`)
  + `groups` (seeded `family`, `friends`), `user_groups`, `pending_memberships`,
  `grants`, `auth_tickets` (login codes and logout tickets, stored as SHA-256 hashes).
- Secrets: `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
  `SIGNING_KEY` (private Ed25519 JWK from `npm run -s keygen`), `ADMIN_EMAILS` (a secret,
  not a var, so nobody's email is in git); optional `OLD_PUBLIC_KEYS` during a rotation. Needs `nodejs_compat` (Better Auth uses `AsyncLocalStorage`).

## Database reader (`db.webecke.dev`)

_Status: Account's side is built (below). The reader Worker is next._

A Claude connector (a remote MCP server) for debugging: developers add it in Claude
(claude.ai, Desktop, mobile or Claude Code) and their Claude can read the databases of
the apps they can open. Read only, and never Account's sign-in tables.

- **Who:** admins, and people in the `dev` group (created by a migration; admins add
  people on the admin page). A grant can't make someone a developer.
- **What they read:** the D1 databases of the apps they can open, by the usual access
  rule (their groups' apps, public apps, grants). Admins read every app's database and
  Account's own, except its sign-in tables (`session`, `account`, `verification`,
  `auth_tickets`).
- **Names:** people's ids look up to names the same way an app's lookup by id does
  (`findPeople` with `{ ids }`), never emails.
- **Sign-in:** the reader is its own OAuth server for Claude (Cloudflare's
  `workers-oauth-provider`). To find out who is connecting it sends them through
  `account.webecke.dev/authorize?app=db`, like an app's gate: Account checks they may use
  the reader (admin or `dev`; otherwise the no-access page) and redirects to
  `https://db.webecke.dev/_webecke/callback` with a one-time code. The reader swaps it
  over RPC with `exchangeDevCode(code)` for `{ userId, sessionId, name, isAdmin, apps,
  accountDb }`. An app's code doesn't work there, and the reader's code doesn't work at
  `exchangeCode`: there is never a user token for `db`.
- **Re-checked:** the connection is tied to that Account sign-in. The reader asks
  `devAccess(sessionId, userId)` before its calls (caching the answer for at most a
  minute); null once the sign-in has ended or expired, or they're no longer an admin or
  in `dev`, and the connection stops working. Group changes reach it the same way.
- `db` is a reserved slug, and Account never treats a registry entry with a reserved
  slug as an app.

## SDK (`@webecke/sdk`)

```ts
interface WebeckeUser {
  id: string; email: string; name: string; picture: string | null;
  groups: string[]; role: 'member' | 'admin';
}
```

**Server: `@webecke/sdk/worker`**
- `webeckeApp({ app, fetch(request, env, { user }) })`: the app's Worker entry, given
  the app's `app.json`. Checks the token (signature, `iss`, `exp`, `aud` = this app's
  slug), then calls the handler with `user` (or `null`). On a group-only app, a
  missing/bad token returns 401 before app code runs (except `publicPaths`).
- `getUser(request, env, app)`: the same check, for code that needs it outside the wrapper.
- Built on `jose`. Caches the JWKS per isolate; an unknown `kid` refetches at most every 30 s.
- `@webecke/sdk/token` and `@webecke/sdk/access` hold the signing/verifying code and the
  access rules (`canAccess`, `isPublicPath`, `safeReturnPath`, slug rules) that the gate
  and Account reuse, so all three agree.

**Durable Objects: `@webecke/sdk/durable`**
- `WebeckeObject<Env>`: the base class for every app Durable Object (CI refuses others).
  It extends `DurableObject` from `cloudflare:workers`, so `fetch`, RPC methods and the
  WebSocket handlers work as usual. SQLite-backed only (`new_sqlite_classes`).
- **Expiry.** An object's storage is deleted after it goes unused for `static
  expireAfter` days: 30 by default, any whole number from 1 to 365, or `'never'`.
  Anything else throws when the object starts. App code can't list a class's objects, so
  without this, objects nobody uses would stay forever. `'never'` means the app cleans
  up its objects itself.
- **Use** is a request from outside: `fetch`, an RPC method or getter, a WebSocket
  message (`webSocketMessage`, also written as a class field), or the app's alarm going
  off. The base class wraps the class's methods and getters once to see these; only the
  outermost call counts, so the object calling itself costs next to nothing. Not use:
  the object starting (its constructor, `onStart()` and any `blockConcurrencyWhile()`,
  when no request can arrive), `webSocketClose`/`webSocketError`, WebSocket
  auto-responses, and the SDK's own alarm waking the object, so an unused object can't
  keep itself alive. The SDK can't see calls on an `RpcTarget` (or function) that an RPC
  method returns: its methods call `this.markUsed()` on the object. Work started from
  `onStart()` and left running (`void this.refresh()`, timers) counts as use when it
  calls the object's methods, and would keep it alive; don't.
- **Cheap.** The last-use time lives in `ctx.storage.kv` and is written only when the
  saved one is over an hour old, so a busy object doesn't write on every message; the
  SDK keeps its times in memory too, so a use costs no storage reads. There are no
  timers, so objects still hibernate.
- **One alarm, owned by the SDK.** It stays at whichever comes first: the app's next
  alarm or the expiry. Apps use `this.setAlarm(when)`, `this.deleteAlarm()`,
  `this.getAlarm()` and `onAlarm()`. Defining `alarm()` (as a method or a class field)
  throws at start; `ctx.storage.setAlarm()` and `deleteAlarm()` throw.
  `ctx.storage.deleteAll()` works and counts as use, so what's written after it expires
  too. The expiry alarm isn't moved on every save: when it goes off and the object was
  used since, it re-arms. An app alarm later than the expiry never goes off, since the
  expiry deletes the object first. An app alarm that keeps setting the next one keeps
  the object alive, since it counts as use.
- **A failing `onAlarm()`** runs again after 2, 4, 8, 16 and 32 seconds; after 6
  failures that alarm is dropped (logged with `console.error`) and the expiry stays set.
  The SDK handles the retries rather than the runtime, which gives up on an alarm
  after 6 failures and would leave the object with none.
- **Nothing is kept for good.** Whenever an object holds anything (a key or a SQL table),
  it has an alarm: the SDK checks when the object starts (which also restores an alarm
  lost some other way), after each `blockConcurrencyWhile()` and after WebSockets close.
  An object with nothing stored has none.
- **On expiry** the SDK closes any open WebSockets (1001; the app's `webSocketClose`
  doesn't run for these), then deletes the alarm and all storage. If that instance gets
  another request, it's reset first (the request fails once; the next starts fresh), so
  nothing it held in memory is written back.
- **Changing `expireAfter`** reaches each object the next time it runs: when it's used,
  or when its current alarm goes off. An object made under `'never'` has no alarm, so
  it changes only once it's used again.
- The SDK's keys in `ctx.storage.kv` start with `__webecke:`.
- WebSockets use the hibernation API: `ctx.acceptWebSocket(ws)`, never `ws.accept()`,
  which keeps the object running (and billed) for the whole connection.

**Browser: `@webecke/sdk/react`**
- `useUser()` → `{ user, loading, offline, login(), logout() }`, backed by `/_webecke/me`.
  With no signal (the request fails without an answer, or none comes in 5 seconds), `user`
  is the last person signed in here (`knownUser()`, without their email) and `offline` is
  true; it asks again when the signal comes back. Only the page sees this: the gate still
  checks every request.
- `usePeopleSearch(text)` → `{ people, loading, error }`: searches as you type (waits
  250 ms for a pause; skips text too short to search). `usePeople(ids)` →
  `{ people: { [id]: person }, loading, error }`. `findPeople(query)` and
  `getPeople(ids)` (batches of 50) are the same without React; refusals are `PeopleError`
  (`status`, `code`). Types: `WebeckePerson` in `@webecke/sdk`.
- `useHumanCheck()` → `{ ref, headers(), reset(), unavailable }`: renders Turnstile in
  the `ref` div with the key from `/_webecke/human-check`; `headers()` hands over one
  answer as `x-webecke-human` and starts a fresh check. It shows for everyone and
  doesn't look at who's signed in: the gate decides who skips the check and ignores
  the answer from them. `isHumanCheckFailed(body)` spots the gate's 403.

**Local dev**
- No gate locally. With `WEBECKE_DEV_USER` set in `.dev.vars` (a JSON user, an email, or
  `anonymous`), the SDK uses that fake user, and only when the request host is
  `localhost` / `127.0.0.1`. It also answers `/_webecke/me`, `/login` and `/logout`
  locally, so `useUser()` works without a gate.
- It answers `/_webecke/people` too, over a few example people (`DEV_PEOPLE`) or the
  JSON list in `WEBECKE_DEV_PEOPLE`, with the gate's rules for who's asking.
- It stands in for the human check too: `/_webecke/human-check` gives Cloudflare's
  always-pass test key, and a write to a `humanCheck` path without an answer, from
  anyone the gate wouldn't skip, gets the gate's 403. (Any answer is accepted; test answers can't be verified.)

## Apps

- Template (`apps/_template`, copied by `npm run new-app <slug>`): React + Vite +
  TypeScript, a Worker with static assets, family-only, its own D1 database with an
  example table, the shared look, its own icon (`icon.svg`, ready for phones' home
  screens), tests, and an `AGENTS.md` for agents working in the app. `npm run dev` sets up the local database and runs the Worker and Vite together.
  Folders starting with `_` aren't apps, so it's never deployed; CI builds it and
  checks it against the app rules so it can't rot. Vanilla JS is fine for tiny apps;
  the platform doesn't care about the frontend.
- **Phones first, good on desktop too.** Most people use these apps on a phone: every
  screen is designed at 375px wide first, with 44px tap targets, 16px field text,
  nothing hover-only, and room for the notch. Headers are sticky, full width and opaque:
  iOS colors a home-screen app's status bar from a fixed or sticky bar at the top, and
  blurs the top of the page without one. On a laptop it uses the room on purpose
  (readable text width, more columns for lists and dashboards) and works with a mouse
  and keyboard. Every screen is checked at 375px and about 1280px (`AGENTS.md` has the
  list).
- Worker name `webecke-app-<slug>`. **No** routes, no custom domain,
  `workers_dev = false`, `preview_urls = false`. Reachable only through the gate.
- `AGENTS.md` rules (root and per app): always use `webeckeApp` / `useUser`; never read
  `x-webecke-user` or cookies directly; never add routes or domains to an app's wrangler
  config; never bind another app's database.

### Look

- `@webecke/ui` (`packages/ui`) is the shared look: shadcn/ui components on Tailwind v4,
  Space Grotesk headings and Inter text (served by each site itself, no font CDN), and
  fixed sizes: 16px text, 44px controls, 10px corners on controls and 16px on cards,
  4px spacing steps.
- Modals use its `Dialog` (the browser's own `<dialog>`): a bottom sheet on phones, a
  centered card from `sm` up. Apps open it from React (`showModal()`); Account's pages,
  which send no JavaScript, give it an `id` and open it with HTML invoker commands
  (`dialogCommand(id, 'show-modal')`, `command` / `commandfor`).
- **Each app picks its colors** with two CSS variables, `--brand` (header, main
  buttons; white text on it) and `--brand-accent` (one bright highlight; dark text on
  it). Every other color, dark mode included, is worked out from them with
  `color-mix()`. The defaults are webecke.dev's navy and cyan, which Account uses.
- Sherryl B Goat is optional in apps; Account uses him on its pages.

### App icons and the home screen

- An app's icon is one file, `apps/<slug>/icon.svg`: a square that fills itself with an
  opaque background (an iPhone shows see-through parts as black), made of shapes only
  (no `<text>`: there are no fonts when it's drawn), with its important part in the
  middle 80% (Android crops icons to its own shapes). Under 64 KB, no scripts, event
  attributes, `<foreignObject>`, entities, or links to anything outside the file
  (`href` and `url()` only to `#…`). `checkIcon()` in `@webecke/ui/icons` holds these
  rules; check-apps, the Vite plugin and Account's renderer all use it.
- It's drawn to PNG with resvg (WebAssembly, `@resvg/resvg-wasm`), so the deploy needs
  no native code or install scripts. **Only PNGs are served:** an SVG opened on its own
  can run script, and on account.webecke.dev that would be Account's origin.
- In the app, the Vite plugin `webeckeIcons()` (`@webecke/ui/vite`) makes
  `/icons/icon-32.png` (browser tab), `icon-180.png` (iPhone home screen),
  `icon-192.png` and `icon-512.png` (Android) and `manifest.webmanifest` (name from
  `app.json`, colors from `index.html`'s `theme-color`, `display: standalone`,
  `start_url` `/`), and links them all from `index.html`, replacing any older icon
  links. Each link, and each icon in the manifest, ends in `?v=` and a hash of that
  file: browsers keep a tab icon by its URL, so a changed icon needs a new one. `vite build` writes them to `dist/icons/`; `vite` serves them in dev. A bad icon
  fails the build.
- `/icons/` is on the template's `publicPaths`: browsers fetch the manifest, and phones
  the icons, without cookies, so a group-only app would turn them away. They're the
  same for everyone.
- Adding the app to a phone's home screen needs only these: the manifest and the
  apple-touch-icon. Safari and Chrome don't need a service worker to add or install
  the app, so most apps have none.
- **Working offline.** An app the owner wants to open with no signal gets the SDK's
  offline service worker, never one of its own (an app with notifications also gets the
  SDK's push-only one; see "Notifications") (`scripts/check-apps.ts` refuses `serviceWorker`
  and `importScripts` in an app's code and a `sw.js` in `public/`, since a hand-written
  one could cache someone's private pages or answers on a shared phone):
  - `webeckeOffline()` from `@webecke/sdk/vite` (a build-only Vite plugin) writes
    `dist/sw.js` from `packages/sdk/src/offline/sw.js`, filled in with the build's file
    list and a version hashed from their names and contents. `registerOffline()` from
    `@webecke/sdk/offline` registers it in the page (builds only).
  - It saves only the build's own files. Files under `assets/` whose names carry a hash
    are copied from the version before when they're unchanged, so an update downloads
    only what's new. The version before is kept (an open page may load its lazy files
    from it); older ones are deleted. A failed install deletes its half-made copy.
  - Pages come from the network first, so the gate checks the sign-in as always; the
    saved `/` answers only when the network fails or takes over 5 seconds.
  - It never answers for `/api/` or `/_webecke/`, anything but GET, or another origin,
    and saves only a plain 200 from this origin, fetched with `redirect: 'manual'` (so a
    sign-in redirect is never saved).
  - The page remembers the last person signed in here (`knownUser()`, from the gate's
    `/_webecke/me`, in `localStorage`: id, name, picture, groups and role, no email) to
    stamp what it saves, and `useUser()` gives them as the user while offline.
    Most phones have one person, so it's kept when the gate says nobody's signed in (a
    pass that ran out) or can't be reached: only signing out (`logout()`) clears it, and
    someone else signing in replaces it.
  - **What waits to be sent** goes in the SDK's outbox (`@webecke/sdk/outbox`), each
    entry stamped with that person's id (or none: the guest's). It's sent only once the
    gate says that same person is signed in. The next person to sign in claims the
    guest's entries, and they go marked so the app's server can decide what to keep (it
    should keep nothing that sets them back). The server always saves under the person
    the gate signed in, never the stamp.
  - What an app keeps on the phone for each person goes under `<key>@<user id>`
    (`slotKey()`), the guest's under `<key>`; `claimGuestSlot()` hands the guest's to
    the next person who signs in, merged.
  - Games and Vroom work offline.
- An iPhone home-screen app keeps its own cookies, apart from Safari's, so people sign
  in once more inside it (to account.webecke.dev and back).
- On Account, "Your apps" shows each app's icon at 40px from `/app-icons/<slug>.png`
  (128px PNGs, rendered by `scripts/app-icons.ts` in Account's `dev` and `deploy` and
  in the deploy workflow; not committed). `registry.json` marks apps that have one
  (`"icon": true`). Apps without `icon.svg` keep the letter tile and the shared goat
  favicon. An app with hand-made tab and home-screen icons can leave out the plugin and
  keep its own; its `icon.svg` then only gives it its tile on "Your apps" (the wedding
  site does this, for its painted rose).

### Storage

- **Each app gets its own D1 database** (`webecke-app-<slug>`), bound as `DB`. No
  shared database and no shared schema. An app's Worker is only bound to its own
  database, so it can't read another app's data even by accident.
- The app names its database in `wrangler.jsonc` but never gives its id. The deploy
  creates any database that doesn't exist yet and writes the id in, looked up by that
  exact name (`scripts/app-databases.ts`), so an app can't point at another app's data.
- Schema lives in `apps/<slug>/migrations/*.sql`; the deploy applies new migrations
  before deploying the app.
- KV / R2 follow the same pattern (`webecke-app-<slug>`) when an app needs them.
- **Durable Objects** are for live, shared state (a game in progress, a room of open
  WebSockets). An app binds only its own classes, each a `WebeckeObject` from
  `@webecke/sdk/durable` (see "SDK"), so objects delete themselves once unused. Lasting
  records belong in D1. They have no URL: an app's Worker reaches them through its
  binding, after `webeckeApp()` has checked who's asking. The deploy applies the
  `migrations` in `wrangler.jsonc` with each deploy.
- Per-user rows are keyed by `user.id` (stable, unlike email).
- No storage SDK: the per-app binding already gives the isolation, and plain D1 is what
  models write best. The template includes an example table and query.
- Data that several apps need (e.g. the member list) comes from Account through the
  SDK, never from another app's database.

**Adding an app:**
1. `npm run new-app recipes`
2. Vibecode it.
3. Push to `main`.
4. If it's not for the default groups, edit `access` in `app.json`; for one-off people,
   add grants on the admin page.

## Notifications

_Status: built: the SDK (`@webecke/sdk/notify`, `usePush()`, the service worker, the local
stand-in), the gate's `/_webecke/push/*`, Account's subscriptions and Notifications page,
and the Notify Worker. Nothing sends until the push key is set up ("One-time setup" in
[deploying.md](deploying.md)); until then `/_webecke/push/key` is 404 and `usePush()`
says `unsupported`._

Apps can send notifications to people's phones and computers: web push to a
**Home Screen web app** on iPhone and iPad (iOS/iPadOS 16.4+), and to the browser on
Android and desktops. No texts or email in this version; the app-facing API doesn't name a
channel, so either can be added later without changing apps.

**Decided:**
- **Per app.** Each app is its own site, so the browser keeps its own permission
  and subscription for each one, and its notifications show under that app's name and icon.
  Turning on notifications for Recipes on one phone does nothing for Chores, or for
  Recipes on another device.
- **Opted in only.** An app can notify only people who turned notifications on for that
  app, on that device, and who can still open the app. There is no way to notify
  everyone who can open an app.
- **People see their own settings, never anyone else's.** An app can show the signed-in
  person whether they have notifications on for it, and on which devices, so it can have
  a settings screen. It can't ask about anyone else: whether Grandma turned them on is
  hers to know.
- **Managed in both places.** People turn notifications on inside the app (the browser
  only asks from the app's own site, after a tap). They can turn them off there, or for
  all their devices on Account's Notifications page.
- **Builders' apps may have them.** `"notify"` isn't one of the `app.json` settings the
  build guard locks, so the build bot can turn notifications on for an app open to
  builders, or a new one. People still have to turn them on themselves.
- **The database reader sees `push_subscriptions`** like Account's other tables (admins
  only); only the sign-in tables stay hidden.

### Pieces

```
app page ──usePush()──► gate /_webecke/push/* ──AccountRPC──► Account (subscriptions in D1)
                                                                  ▲
app Worker ──notify()──► Notify Worker ──NotifyRPC (who to send to)┘
                              └──► push services (Apple, Google, Mozilla, Microsoft)
```

| Piece | What it does for notifications |
| --- | --- |
| **SDK** | `usePush()` in the browser, `notify()` on the server, the push-only service worker |
| **Gate** | `/_webecke/push/*`: adds who's signed in and which app, passes on to Account |
| **Account** | Stores subscriptions; decides who may get what; the Notifications page |
| **Notify** (`platform/notify`, Worker `webecke-notify`, new) | Holds the push signing key; encrypts and sends |

Why a separate Worker: apps need a binding to whatever sends, and that should not be
Account, which holds the user-token signing key. Notify holds only the push key, has no
database, and reaches Account through a narrow RPC entrypoint of its own. Account never
calls Notify. Notify binds Account's `NotifyRPC` and apps bind Notify, so the deploy
goes Account → Notify → apps.

### Turning it on: `app.json`

```jsonc
{ "slug": "recipes", "notify": true }
```

- Without `"notify": true`, the gate answers 404 on `/_webecke/push/*` for that app,
  Account keeps no subscriptions for it, and the deploy gives it no Notify binding.
- The deploy adds the binding to the app's `wrangler.jsonc` before deploying it, the
  way it fills in database ids:

  ```jsonc
  "services": [{ "binding": "WEBECKE_NOTIFY", "service": "webecke-notify",
                 "entrypoint": "AppNotify", "props": { "app": "recipes" } }]
  ```

  Notify reads the app from `ctx.props`. Cloudflare lets only someone who may deploy the
  receiving Worker set props
  ([docs](https://developers.cloudflare.com/workers/runtime-apis/context/#props)); here
  every Worker is in one account that only the deploy touches. Apps can't declare
  `services` (the app checks refuse them), and the deploy writes this binding after the
  checks (`scripts/app-notify.ts`, which also refuses a config that already has
  `services`), so an app can't claim to be another app. As with storage, **CI and the
  deploy enforce this, not Cloudflare**.

### In the app: `usePush()` (`@webecke/sdk/react`)

```ts
const { status, devices, busy, error, turnOn, turnOff, turnOffEverywhere } = usePush();
// status (this device): 'loading' | 'signed-out' | 'unsupported' | 'install-first'
//   | 'blocked' | 'off' | 'on' | 'unavailable'
// devices: this person's devices with notifications on for this app, this one included
//   [{ kind: 'apple' | 'chrome' | 'firefox' | 'edge' | 'other', thisDevice: boolean }]
// busy: an action is running; error: what went wrong with the last one
```

- `signed-out`: only signed-in people can have notifications.
- `unsupported`: this browser can't get push (old iOS, in-app browsers), or the app
  doesn't send notifications (the gate's key path is 404).
- `install-first`: iPhone or iPad Safari, not opened from the Home Screen. Push only
  works there once the site is added to the Home Screen; the app shows how.
- `blocked`: the person said no to the browser's prompt; only the phone's or browser's
  settings can undo that.
- `unavailable`: the gate or Account couldn't answer; it asks again when the page comes back.
- `turnOn()` must run from a tap or click (Safari refuses the permission prompt
  otherwise). It asks for permission, subscribes, and sends the subscription to the gate.
  `turnOff()` unsubscribes and tells the gate. `turnOffEverywhere()` turns them off on
  all the person's devices for this app, like Account's Notifications page does.
- **For a settings screen:** `status` says whether this device gets notifications and,
  if not, why; `devices` says where else they're on (say, "On for your iPhone and
  Chrome"). `devices` is filled in even when this device can't get push, so a laptop
  without it can still show "On for your iPhone". Signed out, it's empty.
- How it subscribes:
  - Where the page itself offers push (`window.pushManager`, Safari 18.4+), the
    subscription is made there, with no service worker (Declarative Web Push).
  - Elsewhere (Chrome, Firefox, Edge, older Safari) the SDK registers its push-only
    service worker (below) and subscribes through it.
  - Either way the subscription uses the platform's public push key, from
    `GET /_webecke/push/key`.
- On load, when signed in, the SDK asks the gate for the person's status
  (`/_webecke/push/status`), with this browser's subscription if it has one. If Account
  doesn't know that subscription (turned off on Account, or the device now belongs to
  someone else), the status is `off` and the SDK drops the browser's copy. It asks again
  after `turnOn()`, `turnOff()` and `turnOffEverywhere()`, when the page becomes
  visible again, and when the signal comes back, so a change on Account or another
  device shows up. With no signal it says `unavailable` (the person `useUser()` gives
  offline can't change notifications until the gate answers).
- **Signing out turns notifications off on that device.** The SDK's `logout()` first
  asks the browser for this app's subscription and, if there is one, tells the gate
  (`off`) and unsubscribes (best effort, up to 2 seconds), so a shared iPad stops
  getting the last person's notifications. It works on every page of every app, whether
  or not the page used `usePush()`, and sends nothing when notifications are off. Account
  also moves a subscription to whoever turned it on last (below).
- The template doesn't ask on first load. Apps offer a "Turn on notifications" button
  where it makes sense, saying what they'll send.

**The service worker.** Served by the gate at `/_webecke/push/sw.js` (the same file for
every app, from the SDK; apps can't change it), registered with scope `/_webecke/push/`.
No page lives under that path, so it never controls the app's pages. It has only
`push` and `notificationclick` handlers, and no `fetch` handler, so it caches nothing.
It shows the same JSON message that Safari shows by itself, and on a tap opens the
message's page only if it's on the app's own site.
- **Next to the offline worker.** An app that works offline also has the SDK's offline
  worker (`/sw.js`, scope `/`; see "Working offline"). The two don't overlap: the
  offline one never answers for `/_webecke/` and has no `push` handler, and this one
  has no `fetch` handler. Because the offline worker's scope covers every URL, the
  browser hands it back when asked for `/_webecke/push/`'s registration and ours isn't
  installed; the SDK checks the scope and ignores it. Both are the SDK's, so apps still
  never write a service worker (CI refuses one, and app code never names
  `serviceWorker`: `usePush()` does that inside the SDK).

### Sending: `notify()` (`@webecke/sdk/notify`)

```ts
import { notify } from '@webecke/sdk/notify';

const { sent } = await notify(env, {
  to: [personId, …] | 'all', // people's ids, or everyone who turned it on for this app
  title: 'New recipe',       // required, ≤ 80 characters
  body: 'Mom added Lemon Bars', // optional, ≤ 300 characters
  path: '/recipes/42',       // optional, default '/'; a path on this app
  tag: 'recipe-42',          // optional; replaces an earlier notification with this tag
});
```

- Works from request handlers and crons alike. `sent` is the number of devices it went
  to. It doesn't say who has notifications on, and there's no server-side way to ask:
  people see their own with `usePush()` (above).
- `to` takes up to 50 ids per send; `notify()` splits longer lists and drops repeats. An
  empty list sends nothing (the message is still checked). Ids of people who
  haven't turned it on, or can no longer open the app, are skipped silently.
- Text is checked like profile names: no control or invisible formatting characters (the
  body may have line breaks), trimmed, lengths in characters. `path` goes through
  `safeReturnPath` and can't be under `/_webecke/`; `tag` is up to 64 letters, digits and
  `._:-`. `checkMessage()` holds these rules; Notify runs it again on receipt. Anything invalid → `NotifyError` (`bad_request`)
  and nothing is sent.
- **Lock screens show notifications to whoever holds the phone.** Apps keep them short
  and leave out anything private; the page they open shows the rest.
- Errors: `NotifyError` with `code` `bad_request`, `rate_limited`, `unavailable`
  (Account or Notify down, or a nonsense answer) or `not_set_up` (no binding: the app has
  no `"notify": true`). A list split into batches stops at the first failure; earlier
  batches were sent. Every batch is checked before any is sent. No retries: if a notification matters, the app keeps the
  thing it's about, and the person sees it when they next open the app.

### Gate: `/_webecke/push/*`

Its own paths, never forwarded. 404 when the app doesn't have `"notify": true`.

- `GET /_webecke/push/key` → `{ key }`, the public push key (`PUSH_PUBLIC_KEY`, a var
  in `wrangler.base.jsonc`, like the Turnstile site key). Anyone may fetch it. While the
  var is empty: 404 `{ error: "not_set_up" }`.
- `GET /_webecke/push/sw.js` → the service worker (`no-cache`). Anyone may fetch it.
- `POST /_webecke/push/on` `{ endpoint, keys: { p256dh, auth } }` → 204
- `POST /_webecke/push/off` `{ endpoint }` → 204; `{ all: true }` → 204, every device of
  this person for this app
- `POST /_webecke/push/status` `{ endpoint? }` → `{ on: boolean, devices: [{ kind,
  thisDevice }] }`. `on` is whether `endpoint` is this person's subscription for this
  app (false without one). Devices are never identified beyond their kind, and endpoints
  never come back.

The three POSTs follow the rules of `/_webecke/people`: signed in (else 401), same-origin
only (403 otherwise: `Sec-Fetch-Site: same-origin`, or with no fetch metadata an `Origin`
of the app itself), a JSON object body ≤ 4 KB (`PUSH_BODY_LIMIT`; else 400). Account
unreachable → 503. Like every `/_webecke/*` path but login, a pass that ran out is
renewed first. The gate passes the pass's sign-in, person and
app to Account (`pushOn`, `pushOff`, `pushStatus` on `AccountRPC`), which checks that the
sign-in is still on, as `findPeople` does. The person always comes from the pass, never
from the request, so the only status an app's page can get is the signed-in person's own.
Account answers `status` and `off` only for subscriptions to this app; another app's
don't count or show.

### Account

- **D1 table `push_subscriptions`:** id, `userId`, `app`, `endpoint` (unique), `p256dh`,
  `auth`, `createdAt` (migration `0006`). These are people's data, so they live with the
  rest of it; `userId` references `user` with `on delete cascade`, so deleting an account
  deletes its subscriptions.
- **`pushOn`** checks the subscription before saving:
  - `endpoint` is `https://` on a known push service only (`pushServiceKind()` in
    `@webecke/sdk/notify`): `web.push.apple.com`, `fcm.googleapis.com`,
    `updates.push.services.mozilla.com`, or `<one label>.notify.windows.com` (Edge on
    Windows uses Microsoft's regional hosts, such as `sg2p.notify.windows.com`). No port,
    no user info, at most 2048 characters. Notify sends a POST to whatever is stored, so
    any other host is refused (no using Notify to reach arbitrary URLs), and Account and
    Notify both check it again when sending.
  - `p256dh` is a P-256 public key (65 bytes) and `auth` is 16 bytes.
  - The same endpoint turned on again by someone else moves to them (one device, one
    person), but only within the same app: an endpoint already stored for another app is
    refused.
  - At most 20 subscriptions per person per app; the oldest goes.
- **Who gets a notification** is decided at send time, never cached: the person has a
  subscription for the app, and can open the app right now (the access rule: admins, the
  app's groups, grants; everyone for a public app). Someone removed from a group stops
  getting notifications within one send, and gets them again if they're added back.
  Their subscriptions are kept meanwhile.
- **RPC entrypoint `NotifyRPC`** (only Notify binds it):
  `pushTargets(app, to)` → the subscriptions to send to (`to` is up to 50 ids or `'all'`;
  `null` for an app without `"notify": true`), and `dropSubscriptions(app, ids)` for
  devices the push service says are gone, only ever that app's.
- **`/notifications`** (signed in), linked from "Your apps": each app the person has
  notifications on for, with its icon, the kinds of device (Apple, Chrome, Firefox,
  Edge, from the endpoint's host) and a **Turn off** button that removes all their
  devices for that app. A plain form, POST, same-origin only, no JavaScript, like
  `/picture`. Turning on only happens inside an app, so the page says so. Empty: Sherryl
  sleeping. The page shows only apps in the registry with `"notify": true`. Subscriptions
  for other apps are ignored everywhere.

### Notify (`platform/notify`)

- Worker `webecke-notify`: no routes, `workers_dev` and `preview_urls` false, no D1.
  Entrypoint `AppNotify` for apps; its default `fetch` answers 404.
- Bindings: `ACCOUNT` → `webecke-account`, entrypoint `NotifyRPC`, and two Workers rate
  limit bindings, `APP_LIMIT` and `PERSON_LIMIT`.
- Secret `PUSH_PRIVATE_KEY`: a P-256 private JWK (`npm run -s keygen` in
  `platform/notify`). Its public half is the gate's `PUSH_PUBLIC_KEY` var. **Changing the
  key ends every subscription** (each one is tied to the key it was made with), so it's
  changed only if it leaks, and everyone turns notifications on again.
- `send`: checks the message, asks Account for targets, then for each device
  encrypts the message (RFC 8291, `aes128gcm`) and POSTs it with a VAPID header (RFC
  8292: an ES256 JWT, `aud` the push service's origin, `exp` 12 hours, `sub`
  `https://webecke.dev`, never an email). Written with WebCrypto in a small module of its
  own (`src/webpush.ts`); its tests pin a message that the `http_ece` reference library
  (by one of RFC 8291's authors) decrypts. At most 6 requests at a time, never following
  redirects. Headers: `TTL` 86400 (a phone that's off for a day still gets it; Microsoft's
  service may not keep it that long), `Urgency: normal`.
- The message is the Declarative Web Push JSON (`pushPayload()` in
  `@webecke/sdk/notify`), which Safari shows by itself and the service worker
  (`PUSH_SW_SOURCE` in `@webecke/sdk/push-sw`, which the gate serves) shows everywhere else:

  ```json
  { "web_push": 8030,
    "notification": { "title": "New recipe", "body": "Mom added Lemon Bars",
                      "navigate": "https://recipes.webecke.dev/recipes/42",
                      "tag": "recipe-42" } }
  ```

  The push services can't read it (it's encrypted for the device); Apple, Google,
  Mozilla and Microsoft see only which device and when.
- Push service answers: 201 → sent; 404 or 410 → the device is gone, so
  `dropSubscriptions`; anything else → logged and counted as not sent.
- Limits (per Cloudflare location, so roughly): `APP_LIMIT`, 30 `notify()` calls a
  minute per app, and `PERSON_LIMIT`, 10 notifications a minute per app and person. Over
  the first → `rate_limited`; people over the second are skipped for that call.

### Local dev and tests

- No gate or Notify locally. The SDK's stand-in answers `/_webecke/push/*` (key `null`,
  which tells `usePush()` it's local), keeps on/off in memory (`devices` holds one
  `other` device while on) and never asks the browser. `notify()` with no `WEBECKE_NOTIFY` binding and `WEBECKE_DEV_USER` set logs
  what it would send to the Worker's console and returns `{ sent: 0 }`.
- With no binding and no dev user, `notify()` throws `not_set_up`: the app forgot
  `"notify": true`.
- The stand-in is 404 for an app without `"notify": true`, like the gate.
- Tests: `fakeNotify()` from `@webecke/sdk/notify` is a binding that records what was sent
  (`env.WEBECKE_NOTIFY = fakeNotify()`), so tests run without the network.

### Cost

The push services are free. Each `notify()` call is a few Worker requests and one D1
read; nothing to watch at family scale.

### To check on real devices

Checked while building: `ctx.props` (above), and Edge's push hosts. Left for the first
app that turns notifications on, on a real iPhone and a desktop browser:

1. Declarative Web Push: whether Safari shows the message by itself when a service
   worker is also registered (it shouldn't be, given the subscribing rules above), and
   whether iOS replaces notifications that share a `tag` (one report says iOS 18.4
   doesn't).
2. That Safari on iOS lets `subscribe()` run without a tap once permission is granted
   (for re-subscribing after a key change); if not, the app shows `off`.

## Deploy (GitHub Actions)

`.github/workflows/deploy.yml`, on every push to `main` and by hand ("Run workflow").
One run at a time. Setup and troubleshooting: [deploying.md](deploying.md).

1. **Test and build:** `.github/workflows/test.yml`, the same checks pull requests get.
   No job here has Cloudflare access, and each installs with `npm ci --ignore-scripts`,
   so no package's install script runs anywhere.
   - `test`: the app checks, then typechecks and the SDK, UI, Account, gate, scripts
     and app tests, in the sandbox (below).
   - `plan`: the app checks, and their plan: one entry per app to build.
   - `app`: one job per app (a matrix over the plan), each on its own runner from a
     clean checkout, so no app's build can touch another's. Each runs the app checks,
     then `.github/build-app.sh`: the app's `npm run build` (minus a leading `npm run
     typecheck &&`, which `test` already covers) and `wrangler deploy
     --dry-run --outdir` (the bundle) in the sandbox; then, outside it, every file in
     git must be unchanged in the sandbox's copy (so the bundle was made from what the
     checks passed), and the bundle and `dist/` must be plain files and folders. Only
     those are uploaded, as the artifact `app-builds-<slug>`.
   - `platform`: builds the app template in the sandbox (never deployed, but every new
     app starts from it), and packages Account, the gate and Notify as the deploy does,
     without deploying. It runs alongside the others.
   - `build`: the required check. Passes only if `plan`, every `app` job and `platform`
     did. Pull requests only: the deploy needs every job here to pass anyway.

   **The build guard** (`scripts/build-guard.ts`), in `plan`, so it feeds `build`. For a
   pull request whose author ends in `[bot]` (except dependabot and renovate), it fails
   unless the change is one app (`ci-scope.ts`), that app is new or has `"builders": true`
   on the base, and the change leaves who can open it and people's data alone. See
   "Builders" under Apps.

   **Changes that only touch apps** (`scripts/ci-scope.ts`). When every changed file is
   inside `apps/<slug>/` folders (not `_template`), apart from lockfile changes that are
   only those apps' own entries (`lockfile-diff.ts`), CI checks only those apps: `test`
   typechecks and tests just them, side by side (`.github/typecheck-and-test.sh`), and
   the matrix builds just them. `platform` skips the
   template. Everything else still runs: the app checks on every app, and packaging
   Account, the gate and Notify (Account and the gate read every app's `app.json`). Anything else, an app that was
   removed included, checks everything. A pull request compares GitHub's merge commit with
   its first parent (the base branch's tip), so it sees exactly what merging would change;
   a deploy compares with what's live (next paragraph). Renames count on both sides; when
   in doubt it checks everything. It isn't a security boundary: a pull request that edits
   it or the workflows changes files outside `apps/`, so it gets a full run and waits for
   the owner.

   **What a deploy compares with** (`scripts/deploy-base.mjs`, in deploy.yml's `base`
   job, before anything else). The commit of the latest deployment GitHub recorded for the
   `production` environment, not the previous commit: a run that was replaced while
   waiting, or whose tests failed, never deployed, so its changes go out with the next
   one. Everything is checked and deployed when that deployment didn't succeed (some apps
   may be newer than others), when it went back to an older commit than the one before it
   (someone re-ran an old deploy), when its commit isn't in this one's history, for "Run
   workflow" and re-runs of all jobs, and when GitHub can't say. Deploys run one at a time,
   so the answer can't go stale. The job has `deployments: read` and no secrets.

   **The sandbox** (`.github/sandbox.sh`) is where all app code runs: tests, builds,
   Vite configs. It's a throwaway container (Ubuntu, pinned by digest and pulled from
   Google's mirror of Docker Hub, with retries, since Docker Hub often refuses pulls
   from GitHub's shared runners) given a copy of the checkout without `.git`, the
   job's Node read-only and the runner's CA certificates, and nothing else: no
   network, no capabilities, no docker socket, running as the job's user. Everything
   it started ends with it. So app code can't
   read a job's tokens (actions get `ACTIONS_RUNTIME_TOKEN`, which can upload and
   delete any artifact in the run, so it could swap another app's bundle), can't leave
   a process running into later steps, and can't change the checkout those steps use.
   The job only reads files from the copy afterwards, never runs anything from it.
2. **Deploy (GitHub environment `production`, which holds the secrets; `main` only).**
   Only the steps that call Cloudflare get the secrets. Actions are pinned to commits.
   - `scripts/check-workspace.mjs` runs before anything is installed. It's plain node
     with no dependencies, and checks:
     - workspace names: platform packages by path, apps `@webecke-app/<folder>`, and
       apps can't have `bin`;
     - lockfile sources: registry tarballs under their own names, no aliases, links
       only to those workspaces;
     - lockfile v3 only; no `npm-shrinkwrap.json`; only a root `.npmrc`, holding only
       allowed settings (a `registry=` line would send npm elsewhere);
     - no tracked symlinks, `.env`/`.dev.vars` files or `.wrangler/` state.

     npm would satisfy a dependency with a same-named workspace, so without these checks
     an app could stand in for `wrangler` or `react`.
   - Then `npm ci --ignore-scripts`, with tools called by path (`node
     node_modules/wrangler/bin/wrangler.js`), never through `npx` or `.bin`.
   - The app checks again, on every app. Then the deploy's plan keeps only the apps `test`
     built, and every one of those must be in it.
   - Each app's build comes only from its own artifact: all `app-builds-*` artifacts
     are downloaded, each into a folder of its own name, and the deploy reads only
     `app-builds-<slug>/` for the apps in its own plan. One that's missing, or holds
     anything but plain files and folders, stops the deploy.
   - App databases: any `webecke-app-<slug>` that `wrangler d1 list` doesn't have is
     created (`wrangler d1 create`), then each app's id is written into its
     `wrangler.jsonc`, found by exact name (`scripts/app-databases.ts`).
   - App notifications: each app in the plan with `"notify": true` gets its one
     `WEBECKE_NOTIFY` binding written into its `wrangler.jsonc`, with its own slug in
     `props` (`scripts/app-notify.ts`; see Notifications).
   - Then Account's migrations → Account (after building its registry, stylesheet, fonts
     and app icons) → Notify (it binds Account's `NotifyRPC`) → each app in the plan (its
     D1 migrations, then the bundle from its own artifact with `--no-bundle`, and only its
     own `dist/`; wrangler uploads any Durable Object `migrations` from its
     `wrangler.jsonc` that aren't applied yet; apps with notifications bind Notify) → gate
     (apps must exist before the gate binds them).

Apps deploy when they changed since the last successful deploy. Account, Notify and the gate
deploy when one of those changes was to an app's `app.json` or `icon.svg`, the only app files they
are built from (`ci-scope.ts --platform`). Everything deploys after a failed deploy, so the live site still matches
`main` after a failed run.

**App checks** (`scripts/check-apps.ts`). These are an allow-list: a wrangler key that
isn't allowed fails, so new kinds of bindings can't slip through.
- `app.json` is valid (slug = folder, not reserved, valid `access`, `notify` true or false).
- `wrangler.jsonc` only (no `wrangler.toml`/`.json`). Allowed keys: `name`, `main`,
  compatibility settings, `workers_dev`, `preview_urls`, `assets`, `vars`,
  `d1_databases`, `r2_buckets`, `triggers.crons`, `durable_objects`, `migrations`,
  `observability`, `limits`, `minify`. (`upload_source_maps` is out: the deploy would read whatever file the
  bundle's source-map comment names.) So no routes or custom domains, `env` blocks,
  `services`, `exports`, `tail_consumers`, dispatch namespaces, `account_id` or custom
  `build` commands.
- `name` is `webecke-app-<slug>`, so one app can't deploy over another, Account or the gate.
- `workers_dev: false` and `preview_urls: false`, set explicitly (wrangler defaults
  `workers_dev` to true).
- No `WEBECKE_*` vars (those are local-dev settings like `WEBECKE_DEV_USER`).
- `main` is inside the app, and its default export is `webeckeApp(…)` with `webeckeApp`
  imported from `@webecke/sdk/worker`, or an object that spreads a top-level
  `const app = webeckeApp(…)` first and adds other handlers (`scheduled` for crons) but
  no `fetch`, no other spreads and no computed keys, so nothing replaces the signed-in
  `fetch`. Besides that it exports only its Durable Object
  classes (types are fine; no `export *`). Cloudflare keeps a class's objects for as
  long as `main` exports a class of that name, even if the migrations were edited, so
  this keeps every exported class checked.
- The source is parsed with TypeScript (`scripts/app-source.ts`), not matched as text,
  so comments, strings and inner scopes can't pass for code.
- Nothing can swap the SDK for another file when the app is bundled: no
  `compilerOptions.paths` or `baseUrl` in any `tsconfig*.json`/`jsconfig*.json` in the
  app, `extends` only to tsconfig files inside it, no `"browser"` field in its
  `package.json`, and no committed `node_modules` (`scripts/check-workspace.mjs`).
- `assets.directory` is `./dist`; group-only apps set `assets.run_worker_first: true`.
- One D1 database, named `webecke-app-<slug>`, with migrations inside the app, and no
  `database_id`: the deploy fills it in by name (wrangler binds by id, so an id in the
  app's config could point anywhere).
- R2 buckets are named `webecke-app-<slug>`.
- Durable Objects reach only the app's own classes:
  - `durable_objects` holds only `bindings`, each with only `name` and `class_name`. No
    `script_name` or `environment`, which bind another Worker's objects.
  - `migrations` entries hold only `tag`, `new_sqlite_classes`, `renamed_classes` and
    `deleted_classes`. No `transferred_classes` (its `from_script` takes another
    Worker's objects and their data) and no `new_classes` (key-value-backed objects).
  - The check applies each migration's parts in wrangler's order (deletes, renames, then
    new classes) and refuses a rename onto a class that exists.
  - Every class the migrations leave in place, bound or not (the Worker can reach its own
    classes through `ctx.exports`), is exported by `main`, declared there or re-exported
    with `export { Name } from './file'` from a file inside the app, and is a top-level
    class that extends `WebeckeObject` imported from `@webecke/sdk/durable`. The
    re-export must name exactly one file, as the bundler would pick it (`./room` with
    both `room.ts` and `room.tsx`, or a folder, is refused). Every bound class is one of
    them.
  - These rules catch mistakes, not an app set on getting around them (it could set
    `expireAfter = 'never'`): what keeps apps apart is the binding and migration rules
    above.
- No committed `.dev.vars` or `.env` files, and no symlinks anywhere in the app.
- `main` and `migrations_dir` are outside `dist/` (the build replaces it); an app with
  `assets` has a `build` script.
- No `__proto__`/`constructor`/`prototype` keys and no duplicate keys, which could hide
  settings from the check.
- An `icon.svg`, if there is one, passes `checkIcon()` (see "App icons").

**Removing an app:** delete its folder; the next deploy drops its hostname from the gate.
Its Worker and database stay in Cloudflare until deleted by hand.

GitHub secrets (in the `production` environment, limited to `main`):
`CLOUDFLARE_API_TOKEN` (Workers, D1, and DNS edit for custom domains) and
`CLOUDFLARE_ACCOUNT_ID`. The portfolio (Pages) keeps its own deploy.

## Plan and limits

- **Workers Paid ($5/month) is expected.** The free plan allows 10 D1 databases per
  account; wedding + Account use 2, leaving room for only ~8 apps. Workers Paid allows
  50,000 and raises the request limits.
- Each page view runs the gate and usually the app: fine for family use. Check the
  numbers again before webecke.com.
- **Durable Objects** (checked 2026-12-13) are included in Workers Paid up to 1 million
  requests and 400,000 GB-s of running time a month; their SQLite storage is billed like
  D1. A WebSocket connection is one request, incoming messages count 20 to a request,
  and outgoing messages are free. Hibernating objects aren't billed while idle, which is
  why apps use `ctx.acceptWebSocket()` and never `accept()`. Alarms count as requests;
  the SDK sets one per object per expiry period.

## One-time setup (by hand)

0. Move the portfolio from the repo root to `site/` and update its Pages root directory.
1. Google Cloud: OAuth client, redirect URI
   `https://account.webecke.dev/api/auth/callback/google`.
2. Cloudflare: upgrade to Workers Paid; D1 database for Account; Account Worker on
   `account.webecke.dev`.
3. Account secrets: Google client id/secret, Better Auth secret, Ed25519 signing key.
   Gate secret: `TURNSTILE_SECRET_KEY`, from a Turnstile widget whose hostname is
   `webecke.dev` (it covers every subdomain). Its site key is in `wrangler.base.jsonc`.
4. Cloudflare API token and the `production` GitHub environment for the deploy
   workflow ([deploying.md](deploying.md)).
5. First admin: seed your own account as admin and in `family`.

### Builders (`build.webecke.dev`)

People in the `builders` group (and admins) ask for app changes at `build.webecke.dev`,
and a bot writes them. The app is an ordinary app (`apps/build`); the bot works in
GitHub as a GitHub App and in the app through its MCP server.

- **The app.** Each request is a conversation in the app's D1: the builder's messages,
  the bot's replies and screenshots (PNG, JPEG or WebP, ≤ 1 MB each, stored as blobs),
  and screenshots the builder sends with a message to show what's wrong (up to 4 a
  message and 20 a request; the page redraws each as a JPEG under 1 MB, dropping the
  file's metadata, and the Worker checks the bytes; the bot looks at them with
  `get_screenshot` and keeps what's in them out of the repo),
  the bot's branch and pull request, and a status (queued, working, question, review,
  shipping, live, declined, cancelled). While the bot works it posts short progress
  notes ("Running the tests"), which don't hand the turn back, and the request page shows
  a tracker of where the request is on its way to live. Builders see their own; webecke admins can see
  everyone's, and can write on anyone's (each message records who wrote it, and the page
  marks an admin's) and close it, but not ship it. Builders can make as many requests as
  they like; the only limit is the bot's own usage.
- **Closing without shipping.** The builder who asked, or an admin, can close a request
  that isn't finished (status `cancelled`, shown as CLOSED, with who closed it). The bot
  closes its pull request unmerged and deletes the branch; a request with no branch or
  pull request isn't handed to it. A closed request can't be reopened. If the bot had
  already merged a shipping request before it was closed, it may still mark it live.
- **Ship it.** Only the builder can approve, and only a request in review with a pull
  request. A later message from them, the bot going back to work, or a different pull
  request takes the approval back; an admin's message doesn't. The bot can't mark a
  request live without one.
- **The bot's door** is `/mcp` (in `publicPaths`, so the gate lets it through without a
  sign-in). It answers only requests with the `BOT_TOKEN` secret (compared in constant
  time) and no `Origin` header, so a page in a browser can't use it. It never sees
  emails or builders' names; an admin's message comes with the admin's first name.
- **Waking the bot.** When something needs it, the Worker POSTs
  `{ event, request_id, url }` to `BOT_WEBHOOK_URL` (https only, optional
  `BOT_WEBHOOK_TOKEN`), never what the builder wrote. Without it the bot polls.
- **What the bot may change** is in [builders.md](builders.md): one app with
  `"builders": true`, or a new app, and never access settings, shipped migrations,
  destructive SQL or Durable Object deletions. The build guard enforces it in CI, and the
  bot may merge only when `test` and `build` pass. Code-owner review must be on, so a
  bot's change outside `apps/` (the guard included) or to the lockfile waits for the
  owner; the GitHub App gets no Administration or Workflows permission and isn't on the
  ruleset's bypass list.

## Security rules

- Gate, Account and SDK are written carefully, reviewed and tested, never loosely vibecoded.
- App code never runs where the Cloudflare token is: apps are built and bundled in jobs
  without it; the deploy job checks package names and the lockfile before installing,
  installs with `--ignore-scripts`, and only uploads the bundles.
- App code runs only in the sandbox (`.github/sandbox.sh`), and each app is built in its
  own job, from a clean checkout. So one app can't change another's code or bundle,
  read a job's token to replace another app's artifact, or change its own files after
  the checks pass. The deploy takes each app's bundle only from that app's own
  artifact. Install scripts never run in CI (`--ignore-scripts`), so a change to one
  app's `package.json` can't run code in another app's job.
- The checks themselves are code in `scripts/`, `package.json` and the workflows, so
  admin review must cover those as well as `platform/` and `packages/` (and
  `package-lock.json` and `.npmrc`, though `check-workspace.mjs` checks them).
- The one exception: an agent may merge an app's pull request that also changes the
  lockfile, when `scripts/lockfile-diff.ts --app <slug>` passes. It compares the lockfile
  at the merge base with the branch's and allows only that app's own entries:
  `apps/<slug>` (named `@webecke-app/<slug>`, nothing to download), the
  `node_modules/@webecke-app/<slug>` link to exactly `apps/<slug>`, and packages under
  `apps/<slug>/node_modules/` whose tarball (URL and hash) the lockfile already has.
  Anything else, such as a new or changed shared package, the template, another app or
  the lockfile's own fields, waits for the owner. Nothing new can be downloaded that way.
- Only Account has the private key. Apps can check tokens but not create them.
- Host-only cookies per app. The only `.webecke.dev` cookie is the signed-in hint, which
  carries no secret.
- Apps have no public URL; the SDK check is the backstop if one gets one by mistake.
  That backstop covers the app's code, but **not its static files** under default asset
  routing (they're served before the Worker runs), so the "no public URL" CI checks are
  essential, and group-only apps' templates set `assets.run_worker_first: true`.
- Apps never get other people's emails or a list of users: only the people search and
  lookup, through the gate, which follow each person's profile setting and are rate
  limited. App Workers can't call them (no binding to Account).
- Notify is the only other Worker an app can call, through one entrypoint (`AppNotify`),
  and only an app with `"notify": true`. It knows the app from the binding's `props`,
  which the deploy writes after the checks (apps can't declare `services`), never from
  the message. It can reach only people who turned notifications on for that app and can
  open it now, and only on allow-listed push service hosts, so it can't be used to reach
  other URLs. Its key signs only push requests; it holds no user data.
- Signing out, group changes and removals reach apps within about a minute (the gate's
  pass re-check). If Account is down, passes keep working until they expire (≤ 30
  minutes), so in an outage those changes wait for Account.
- Each app can only reach its own storage. This is enforced by **CI, not by Cloudflare**:
  every database lives in one Cloudflare account, and an app's wrangler config could name
  any of them. The CI check (an app may only bind resources named `webecke-app-<slug>`)
  is what stops that, and apps never get Cloudflare API tokens.
- Durable Objects have no URL; bindings and migrations are the only way to them, so CI
  allows only bindings to the app's own classes (no `script_name`/`environment`) and no
  `transferred_classes`. Each class is a `WebeckeObject`, so unused objects delete
  themselves: app code can't list objects to clean them up. (That part guards against
  mistakes; the binding rules are the boundary.) WebSocket upgrades go
  through the gate like any request, so only the app's own pages can open one as the
  signed-in person.
- Protect `main` (pull requests only). Once other people push code (webecke.com), changes
  to `.github/`, `platform/` and `packages/` need review from an admin, since editing the
  workflow could turn the CI check off. Hard isolation without relying on CI would mean
  separate Cloudflare accounts or Workers for Platforms; not needed for family use.
- The gate is a single point of failure: keep it small and change it rarely.
- The build bot merges its own pull requests, so the build guard is a security check for
  it: it must keep failing a bot's change to any app without `"builders": true`, to
  access settings, or to people's data. Its tests check each rule.

## webecke.com

Same repo template with the domain in config. Separate Cloudflare account, D1 database,
Google client and signing key. Whoever runs it manages people from its own admin page.

## Build order

1. ✅ Move the portfolio to `site/`; set up npm workspaces.
2. ✅ SDK: token format, checking, `WebeckeUser`, tests (`packages/sdk`).
3. ✅ Account: Better Auth + Google + D1 schema, `/authorize`, code exchange, JWKS (`platform/account`).
4. ✅ Gate: registry lookup, login/callback/logout/me, forwarding, public-app hint check (`platform/gate`).
5. ✅ Admin + "your apps" pages (`platform/account/src/admin.ts`).
6. ✅ Template (with D1 + migrations), `new-app`, app-specific agent instructions, and
   the shared look (`packages/ui`).
7. ✅ Deploy workflow + app checks (`.github/workflows/deploy.yml`, `scripts/check-apps.ts`).
8. One-time setup, then a first real app end to end.
9. Notifications: ✅ SDK; then Account, Notify and the gate (see "Notifications").

## To check during the build

These are technical details to confirm, not decisions:

1. ✅ **Better Auth on D1.** Better Auth 1.7 takes the D1 binding directly
   (`database: env.DB`; its built-in Kysely adapter has a D1 dialect). It needs
   `nodejs_compat` for `AsyncLocalStorage`. D1 has no interactive transactions, so
   anything that must be atomic uses one statement or `batch()`.
2. ✅ **Static files through the gate.** They work: calling an app over a service
   binding serves its Workers static assets, and with default routing the app's Worker
   code doesn't run for them (checked under `wrangler dev`). With
   `assets.run_worker_first: true` the Worker (and the SDK check) runs first for every
   request. Group-only apps use that (see Security rules).
3. **Custom domains vs. existing DNS.** Confirm deploying the gate refuses (rather than
   overwrites) a hostname that already has a DNS record, like `craft`.

## Decided

- Portfolio moves to `site/` and isn't part of the platform.
- Existing subdomains (`craft`, …) keep their own DNS; the gate claims only
  app hostnames, one at a time.
- Token lifetime: 30 minutes, re-checked with Account every minute.
- Anyone can sign up; group membership is what unlocks group-only apps.
- One D1 database per app; no shared schema.
- Workers Paid when the app count needs it.
