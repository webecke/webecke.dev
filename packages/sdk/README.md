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

## Finding people

For "share with" pickers and showing who did what. Each person is an id, a name and a
goat (`WebeckePerson`), never an email.

```tsx
import { usePeople, usePeopleSearch } from '@webecke/sdk/react';

// A picker: searches by name (2+ letters) or an exact email, as you type.
const { people, loading, error } = usePeopleSearch(text);

// Names and goats for ids you stored. Missing ids can't be shown: say "Someone".
const { people: byId } = usePeople(note.sharedWith);
byId[id]?.name ?? 'Someone';
```

`findPeople(query)` and `getPeople(ids)` are the same without React.

- **Store ids, not names.** People change their names and goats on account.webecke.dev; look
  them up when you show them.
- **Who comes back:** never the person searching; only people who can open your app; and
  people who set themselves to private only if they share a group
  with the person searching. At most 20 per search.
- Only signed-in people can search (anonymous visitors get a `PeopleError` with code
  `login_required`), and each person can search about once a second (`rate_limited`).
- It runs in the browser only: the gate answers `/_webecke/people` and asks
  account.webecke.dev. Your Worker never sees anyone else's account.
- Finding someone doesn't let them in: a person you share with still needs access to the
  app (`access` in `app.json`, or a grant).

## Stopping spam on a public form

The gate can check that someone is a person (Cloudflare Turnstile) before a form reaches
your app. List the paths in `app.json`:

```json
{ "slug": "guestbook", "access": "public", "humanCheck": ["/api/sign"] }
```

Then use the check in the form, and send its headers with the request:

```tsx
import { isHumanCheckFailed, useHumanCheck } from '@webecke/sdk/react';

const human = useHumanCheck();
// in the form: <div ref={human.ref} />   (usually empty; a checkbox appears only if Cloudflare is unsure)

const res = await fetch('/api/sign', {
  method: 'POST',
  headers: { ...(await human.headers()), 'content-type': 'application/json' },
  body: JSON.stringify(entry),
});
if (res.status === 403 && isHumanCheckFailed(await res.clone().json())) {
  // "We couldn't confirm you're a person. Please try again."
}
```

- Writes (POST, PUT, PATCH, DELETE) to those paths need it; reads don't. Signed-in
  people in a group, and the app's admins, skip it. Anyone else needs it, including
  someone signed in with a new account (anyone can sign up), so always render the
  widget and send `headers()`; the gate ignores the answer from people who skip it.
- Someone who needs the check gets at most 10 writes a minute per app; after that the
  gate answers `429 {"error":"rate_limited","message":"…"}`.
- Each answer works once; `headers()` starts a fresh check for the next submission.
- Your app needs no keys and never sees an answer. If your pages set a CSP, allow
  `https://challenges.cloudflare.com` in `script-src` and `frame-src`.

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

People search works locally too, over a few example people (`DEV_PEOPLE`), or your own
list in `.dev.vars`:

```
WEBECKE_DEV_PEOPLE=[{"name":"Grandma Jo","email":"jo@example.com"},{"id":"p2","name":"Uncle Bo"}]
```

The human check works locally too: the widget uses Cloudflare's always-pass test key,
and a write to a `humanCheck` path without `human.headers()` gets the same 403 as from
the gate. To see it, use `WEBECKE_DEV_USER=anonymous`, or a user with no groups
(`{"email":"new@example.com","groups":[]}`), since the default dev user is in `family`
and skips it.

## For the gate and account service

- `@webecke/sdk/token`: `signUserToken` (account service only), `verifyUserToken`,
  `remoteKeys`, `localKeys`, `generateSigningKey`.
- `@webecke/sdk/access`: `canAccess`, `isPublicPath`, `safeReturnPath`, `isValidSlug`,
  so the gate, account service and apps all apply the same rules.

## Token

Ed25519-signed JWT (`alg: "Ed25519"`, `typ: "webecke-user+jwt"`), issued by the account
service, valid for one app (`aud` = slug) and at most 30 minutes. The gate re-checks
passes with the account service once they're a minute old (`sid` names the sign-in), so
apps always get current groups. Checked against the
account service's `/.well-known/jwks.json`: cached for an hour, one fetch at a time per
isolate, unknown key ids refetch at most every 30 s, a failed fetch backs off for 5 s, and
if the account service is down the old keys keep working for up to 24 hours.

## Development

```bash
npm test            # vitest
npm run typecheck   # worker files against workers-types, react.ts against the DOM
```
