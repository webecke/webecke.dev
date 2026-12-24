# account.webecke.dev

Google sign-in, users, groups, and the user tokens every webecke.dev app trusts.
The design is in [`docs/platform-spec.md`](../../docs/platform-spec.md) ("Login flow", "Account").

- `src/index.ts`: the Worker (website + the `AccountRPC` entrypoint, for the gate and the
  database reader, and `NotifyRPC`, for the Notify Worker only)
- `src/app.ts`: `/authorize`, `/login`, `/logout`, `/`, `/picture`, `POST /profile`, JWKS, and the RPC methods
- `src/auth.ts`: Better Auth config (Google, D1, sign-up hooks)
- `src/data.ts`: users, groups, grants, and one-time tickets in D1
- `src/avatars.ts`: the goats. Each person's is stored in `user.avatar`: random at
  sign-up, switched at `/picture`. Only names on the list are ever shown or signed into
  a pass; a missing or unknown value falls back to the old pick from their id.
- `src/people.ts`: profiles (the name apps show, and who can find you: pop-ups on "your apps" that POST to `/profile`) and
  apps' people search, which the gate asks for over RPC (`findPeople`). Who you can find
  is decided here. Searches are rate limited per person (`PEOPLE_LIMIT` in `wrangler.jsonc`).
- `src/push.ts`: notifications: people's push subscriptions (`push_subscriptions`), turned
  on and off from apps through the gate (`pushOn`, `pushOff`, `pushStatus`), who Notify
  may send to right now (`pushTargets`), and the `/notifications` page, linked from "Your
  apps", where people turn an app's notifications off on all their devices. Only apps with
  `"notify": true`, and only known push service hosts.
- `src/dbreader.ts`: the database reader's side of Account (`db.webecke.dev`, a Claude
  connector for developers): who may use it (admins and the `dev` group), which databases
  they may read, and its RPC methods (`exchangeDevCode`, `devAccess`)
- `src/admin.tsx`, `src/admin-data.ts`: the admin page (`/admin`, admins only)
- `src/pages.tsx`, `src/ui/`: the pages. React with the shared `@webecke/ui` components
  (`packages/ui`, in its default colors), rendered to HTML on the server; no JavaScript
  is sent to browsers. `src/ui/layout.tsx` is the page frame.
- `public/`: the stylesheet (`npm run css` builds `app.css` from `src/ui/styles.css` and
  copies the shared fonts to `public/fonts/`; `dev` and `deploy` run it), Sherryl B Goat in `public/sherryl/` (stills, plus four
  animated poses in `animated/`), everyone's goat avatars in `public/avatars/`
  (listed in `src/avatars.ts`), and the favicon. `npm run icons` renders each app's
  `icon.svg` to `public/app-icons/<slug>.png` for "Your apps" (`dev` and `deploy` run
  it; the files aren't committed). Apps without one show their first letter.
- `migrations/`: D1 schema (Better Auth's tables + ours)

## Develop

```bash
cp .dev.vars.example .dev.vars    # fill in; SIGNING_KEY from `npm run keygen`
npm run db:migrate:local
npm run dev                       # http://localhost:8790
npm test                          # runs in workerd with a fresh D1 per run
```

`npm run dev` passes `--local-upstream localhost:8790`: without it, `wrangler dev` rewrites
the `Origin` header to the custom domain (`account.webecke.dev`), and every form POST
(sign out, admin changes) fails the same-origin check with a 403.

Google sign-in locally needs a Google OAuth client with redirect URI
`http://localhost:8790/api/auth/callback/google`.

## Deploy

Merging to `main` deploys Account (see [docs/deploying.md](../../docs/deploying.md)).
The one-time setup, from this folder:

```bash
npx wrangler d1 create webecke-account     # put the id in wrangler.jsonc (answer "no" to adding it)
npm run db:migrate:remote
openssl rand -base64 48 | npx wrangler secret put BETTER_AUTH_SECRET
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npm run -s keygen | npx wrangler secret put SIGNING_KEY   # -s: npm's own output would corrupt the key
npx wrangler secret put ADMIN_EMAILS        # comma-separated; set before the first sign-in
npm run deploy                              # first deploy; after this, GitHub Actions deploys
```

`ADMIN_EMAILS` is a secret rather than a var so nobody's email ends up in git.
The Google OAuth client needs redirect URI `https://account.webecke.dev/api/auth/callback/google`.

## Rotating the signing key

Apps cache the public keys, so a new key must be published before anything is signed
with it, and the old one must stay published until its tokens expire.

1. `npm run keygen` → the new private key (stdout) and its public key (stderr).
2. Publish the new public key: `OLD_PUBLIC_KEYS='[<new public jwk>]'`, deploy, wait 10 minutes.
3. Swap: `SIGNING_KEY` = new private key, `OLD_PUBLIC_KEYS='[<old public jwk>]'`, deploy.
4. After an hour, remove `OLD_PUBLIC_KEYS`.

## Notes

- `ADMIN_EMAILS` only counts at someone's first sign-in. After that, manage admins,
  groups and grants at `/admin`.
- Only Better Auth's Google callback and error routes are reachable over HTTP.
- Session and OAuth-state cookies are `__Host-account.*` over https.
- Adding a goat: put its 192px WebP in `public/avatars/` and add its name to the end of
  `AVATARS`. People only get it by picking it (or at random when they sign up).
