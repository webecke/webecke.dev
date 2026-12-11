# account.webecke.dev

Google sign-in, users, groups, and the user tokens every webecke.dev app trusts.
The design is in [`docs/platform-spec.md`](../../docs/platform-spec.md) ("Login flow", "Account").

- `src/index.ts`: the Worker (website + the gate-only `AccountRPC` entrypoint)
- `src/app.ts`: `/authorize`, `/login`, `/logout`, `/`, JWKS, and the RPC methods
- `src/auth.ts`: Better Auth config (Google, D1, sign-up hooks)
- `src/data.ts`: groups, grants, and one-time tickets in D1
- `src/admin.ts`, `src/admin-data.ts`: the admin page (`/admin`, admins only)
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

## Deploy (one-time setup)

```bash
npx wrangler d1 create webecke-account     # put the id in wrangler.jsonc
npm run db:migrate:remote
npx wrangler secret put BETTER_AUTH_SECRET  # long random string
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npm run keygen | npx wrangler secret put SIGNING_KEY
npm run deploy
```

Set `ADMIN_EMAILS` in `wrangler.jsonc` (or as a secret) before the first sign-in.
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
