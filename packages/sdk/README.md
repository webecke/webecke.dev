# @webecke/sdk

Who's signed in, for apps on the webecke.dev platform. Apps never handle logins,
cookies or tokens themselves; they use this. See [the platform spec](../../docs/platform-spec.md).

## In an app's Worker

```ts
import { webeckeApp } from '@webecke/sdk/worker';
import app from '../app.json';

export default webeckeApp({
  app,
  async fetch(request, env, { user }) {
    // user: { id, email, name, picture, groups, role } — or null on a public app/page
    return Response.json({ hello: user?.name ?? 'stranger' });
  },
});
```

- **Group-only apps** (the default, `"access": ["family"]`): requests without a valid
  token get a 401 before your code runs, except paths listed in `publicPaths`.
- **Public apps** (`"access": "public"`): everyone gets in; `user` is null when nobody's
  signed in. Decide in your code what anonymous visitors see.
- Key per-user data by `user.id`, not email.
- Never read the `x-webecke-user` header or cookies yourself; the SDK removes the header
  before your handler sees the request.

## In the browser (React)

```tsx
import { useUser } from '@webecke/sdk/react';

const { user, loading, login, logout } = useUser();
if (loading) return null;
return user
  ? <button onClick={() => logout()}>Sign out {user.name}</button>
  : <button onClick={() => login()}>Sign in</button>;
```

All components share one request to `/_webecke/me`. `login()` / `logout()` go through the
gate and come back to the current page. `logout()` submits a POST form; there's no GET logout.

## Local development

There's no gate locally. Put a fake user in `.dev.vars` (never in wrangler config):

```
WEBECKE_DEV_USER={"name":"Dallin","email":"me@example.com","groups":["family"],"role":"admin"}
```

or just an email (`WEBECKE_DEV_USER=me@example.com`), or `anonymous`. The default role is
`member`; set `"role":"admin"` to test admin features. It only applies to requests for
`localhost` / `127.0.0.1`, and requests from other websites (cross-site `Origin` /
`Sec-Fetch-Site`) are treated as anonymous, so a page you visit can't act as you. In dev mode the SDK also answers `/_webecke/me`,
`/_webecke/login` and `/_webecke/logout`, so `useUser()` works; "Sign out" switches you to
anonymous and "Sign in" switches back. Make sure `/_webecke/*` reaches your Worker
(`run_worker_first` in wrangler config). If the page runs on a separate dev server (e.g.
Vite on :5173), proxy `/api` and `/_webecke` to the Worker rather than calling it directly
across ports: cross-port requests count as another site and are anonymous.

## For the gate and account service

- `@webecke/sdk/token`: `signUserToken` (account service only), `verifyUserToken`,
  `remoteKeys`, `localKeys`, `generateSigningKey`.
- `@webecke/sdk/access`: `canAccess`, `isPublicPath`, `safeReturnPath`, `isValidSlug`,
  so the gate, account service and apps all apply the same rules.

## Token

Ed25519-signed JWT (`alg: "Ed25519"`, `typ: "webecke-user+jwt"`), issued by the account
service, valid for one app (`aud` = slug) and at most 30 minutes. Checked against the
account service's `/.well-known/jwks.json`: cached for an hour, one fetch at a time per
isolate, unknown key ids refetch at most every 30 s, a failed fetch backs off for 5 s, and
if the account service is down the old keys keep working for up to 24 hours.

## Development

```bash
npm test            # vitest
npm run typecheck   # worker files against workers-types, react.ts against the DOM
```
