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
- `"builders": true` in `app.json` lets builders ask the build bot to change the app
  ([docs/builders.md](../../docs/builders.md)). Only CI reads it; it changes nothing at runtime.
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

**With no signal**, `useUser()` gives the last person signed in on this phone, with
`offline: true`: when `/_webecke/me` fails without an answer, or none comes within 5
seconds. Their `email` is empty (it isn't kept on the phone); id, name, picture, groups
and role are as the gate last said. It asks the gate again when the signal comes back,
and when the app comes back to the front while offline. With nobody remembered, it's an
`error` as before, and so is an answer from the gate that isn't OK. Hide Sign out while
`offline` (it needs the gate). This only changes what the page shows: the gate still
checks every request, so nothing reaches the server as them without a valid sign-in.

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

## Notifications

Apps can send notifications to people who turned them on: on an iPhone or iPad, once
the app is on the Home Screen (iOS 16.4+), and in Chrome, Firefox, Edge and Safari
elsewhere. Add `"notify": true` to `app.json`.

_Live once the push key is set up ([`platform/notify`](../../platform/notify/README.md)).
Until then, in production `usePush()` says `unsupported` and `notify()` throws
`unavailable`. It all works locally (below)._

**In the browser**, a settings screen or a "Turn on notifications" button:

```tsx
import { usePush } from '@webecke/sdk/react';

const push = usePush();
// push.status, for this device:
//   'loading' | 'signed-out' | 'unsupported' | 'install-first' | 'blocked' | 'off' | 'on' | 'unavailable'
// push.devices: where this person has them on, e.g. [{ kind: 'apple', thisDevice: true }]
if (push.status === 'off') return <Button onClick={push.turnOn} disabled={push.busy}>Turn on notifications</Button>;
if (push.status === 'install-first') return <p>Add this app to your Home Screen to get notifications.</p>;
```

- Call `turnOn()` from a tap or click: Safari only asks for permission then. Don't ask on
  first load; offer the button where it makes sense, and say what you'll send.
- `blocked` means the person said no; only the phone's or browser's settings undo that.
- `turnOff()` is for this device; `turnOffEverywhere()` for all their devices for this
  app (they can also do that on account.webecke.dev). `busy` is true while one runs, and
  `error` says what went wrong.
- An app only ever sees the signed-in person's own settings, never anyone else's.
- `logout()` turns notifications off on this device first, on any page (with or without
  `usePush()`), so a shared iPad doesn't keep getting the last person's.
- With no signal, `status` is `unavailable`; it asks again when the signal comes back.

**In the Worker**, send:

```ts
import { notify, NotifyError } from '@webecke/sdk/notify';

const { sent } = await notify(env, {
  to: [personId],              // people's ids (any number), or 'all': everyone who turned them on
  title: 'New recipe',         // required, ≤ 80 characters, one line
  body: 'Mom added Lemon Bars', // optional, ≤ 300 characters
  path: '/recipes/42',         // optional: the page a tap opens, on this app
  tag: 'recipe-42',            // optional: replaces an earlier notification with this tag
});
```

- Only people who turned notifications on for your app, and can still open it, get
  them; the rest are skipped. `sent` counts devices. There's no way to ask who has them on.
- **Lock screens show notifications to whoever holds the phone.** Keep them short and
  leave out anything private; the page they open can show the rest.
- It throws `NotifyError` with a `code`: `bad_request` (the message says what's wrong;
  nothing was sent), `rate_limited`, `unavailable`, or `not_set_up` (no `"notify": true`).
- No push libraries, keys or service workers of your own: the platform holds the key
  and serves the push service worker. It lives next to the offline one (below) without
  getting in its way.

**Locally** there's no gate: the SDK stands in for it. `usePush()` keeps on/off in memory
and never asks the browser, and `notify()` logs what it would send to the Worker's
console. **In tests**, give the Worker a fake binding that records what was sent:

```ts
import { fakeNotify } from '@webecke/sdk/notify';
const env = { ...testEnv, WEBECKE_NOTIFY: fakeNotify() };
// ... then: expect(env.WEBECKE_NOTIFY.messages).toEqual([{ to: ['p1'], title: 'Hi', path: '/' }]);
```

## Durable Objects

For live, shared state: a game in progress, a room of people with WebSockets open. Every
app Durable Object extends `WebeckeObject`, which deletes the object's storage once it
goes unused, because app code can't list its objects to clean them up later. Lasting
records belong in D1.

```ts
// worker/room.ts
import { WebeckeObject } from '@webecke/sdk/durable';
import type { Env } from './env';

export class Room extends WebeckeObject<Env> {
  // static expireAfter = 30;  // days without use (the default); 1–365, or 'never'

  async fetch(request: Request) {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server); // hibernates; never server.accept()
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    for (const other of this.ctx.getWebSockets()) other.send(message);
  }

  async announce(text: string) { /* an RPC method: env.ROOMS.get(id).announce('hi') */ }

  protected async onAlarm() { /* runs at the time given to this.setAlarm(when) */ }
}
```

```ts
// worker/index.ts: export the class from main, and check the person before forwarding.
export { Room } from './room';
export default webeckeApp<Env>({
  app,
  async fetch(request, env, { user }) {
    if (!user) return new Response('Sign in required', { status: 401 });
    const room = env.ROOMS.get(env.ROOMS.idFromName('lobby'));
    return room.fetch(request);
  },
});
```

```jsonc
// wrangler.jsonc
"durable_objects": { "bindings": [{ "name": "ROOMS", "class_name": "Room" }] },
"migrations": [{ "tag": "v1", "new_sqlite_classes": ["Room"] }]
```

- **Expiry.** After `expireAfter` days without use (30 unless you set it; a whole number
  from 1 to 365, or `'never'`), the SDK closes the object's WebSockets and calls
  `ctx.storage.deleteAlarm()` and `ctx.storage.deleteAll()`. Any other value throws when
  the object starts. With `'never'`, your app must delete its objects itself.
- **Use** is a request from outside: `fetch`, an RPC method or getter, a WebSocket
  message, or your alarm going off. Closing a socket isn't use, and neither is anything
  the object does while it starts (constructor, `onStart()`, `blockConcurrencyWhile()`).
  Don't leave work running from `onStart()` (`void this.refresh()`, timers): when it
  calls the object's methods, that counts, and the object never expires.
- **Returned RpcTargets.** If an RPC method returns an `RpcTarget` (or a function), the
  SDK can't see calls on it: have its methods call `markUsed()` on the object, or the
  object can expire while people use it.

  ```ts
  class Session extends RpcTarget {
    constructor(private room: Room) { super(); }
    say(text: string) { this.room.markUsed(); /* … */ }
  }
  ```
- **Alarms.** The SDK owns the object's one alarm. Use `this.setAlarm(when)`,
  `this.deleteAlarm()`, `this.getAlarm()` and `onAlarm()`. Defining `alarm()` throws at
  start, and so do `ctx.storage.setAlarm()` and `deleteAlarm()`. `ctx.storage.deleteAll()`
  is fine. An alarm set later than the expiry never goes off: the object is deleted
  first. If `onAlarm()` throws, it runs again after 2, 4, 8, 16 and 32 seconds, then
  that alarm is dropped and the error logged.
- **After expiry**, an instance still in memory is reset before its next request (that
  request fails once), so nothing it remembered is written back. Its `webSocketClose()`
  doesn't run for the sockets the expiry closed.
- **Changing `expireAfter`** reaches an object the next time it's used or its alarm goes
  off; objects made under `'never'` change only once they're used again.
- **WebSockets:** `ctx.acceptWebSocket()` lets the object hibernate between messages, so
  it isn't billed while idle. `ws.accept()` keeps it running for the whole connection.
- SQLite-backed only (`new_sqlite_classes`). The SDK keeps a few keys starting with
  `__webecke:` in `ctx.storage.kv`, and saves the last-use time at most once an hour.
- CI (`scripts/check-apps.ts`) allows only bindings to your own `WebeckeObject` classes:
  declared in `main` or re-exported there with `export { Name } from './file'`, and
  `main` exports nothing else but its `webeckeApp()` default.

## Working offline

Only for an app the owner wants to open with no signal (Games and Vroom do). Two lines
give it the platform's service worker; an app never writes its own (CI refuses it):

```ts
// vite.config.ts
import { webeckeOffline } from '@webecke/sdk/vite';
export default defineConfig({ plugins: [react(), tailwindcss(), webeckeIcons(), webeckeOffline()] });

// src/main.tsx
import { registerOffline } from '@webecke/sdk/offline';
if (import.meta.env.PROD) registerOffline();
```

The build writes `dist/sw.js` with the build's own files in it. The phone saves those
files, and a new build downloads only the ones that changed (Vite's hashed names under
`assets/`). Pages still come from the network first, so the gate checks the sign-in; the
saved copy answers only with no signal, or after 5 seconds. `/api/` and `/_webecke/` are
never saved. A `public/sw.js` fails the build.

**Who was signed in.** `useKnownUser()` (React) or `knownUser()` gives the last person
the gate said was signed in on this phone (`{ id, name, picture, groups, role }`, no
email), for keying what's saved; `useUser()` gives them as the user while offline. `useUser()` keeps it up to date. Most phones have one person, so it's kept when the gate
says nobody is signed in (a pass that ran out): only `logout()` clears it, and someone
else signing in replaces it.

**Each person's own copy.** `slotKey(base, userId)` is where to keep something of one
person's on the phone (`base@<id>`, or `base` for the guest, so what was there before
is the guest's). `claimGuestSlot(base, userId, merge)` hands the guest's to whoever signs
in next, through your `merge`, which shouldn't set them back.

**Sending later: the outbox.** For things saved offline and sent when there's a signal,
each kept for the person who made it:

```ts
import { createOutbox } from '@webecke/sdk/outbox';

const runs = createOutbox<Run>('runs', { isBody: isRun });
runs.add(run.id, run);   // stamped with knownUser(), or the guest's
const result = await runs.send(async (run, { claimed }) => {
  await post('/api/runs', { ...run, ...(claimed && { claimed: true }) });
});
```

- `send` asks the gate who's signed in (`/_webecke/me`) and sends only their entries,
  oldest first. Nobody signed in, or no signal: nothing goes, and nothing is lost.
- The guest's entries are claimed by the next person to sign in, and `claimed` is true
  for them: tell the server, so it keeps only what can't set that person back.
- `deliver` throws to say it didn't go, with an error's `status`: 401 stops (signed
  out), 408, 429 or 5xx stop to try later, any other 4xx drops that entry for good
  (`onRefused` hears about it), and no status means no signal.
- `add` with the same id replaces one waiting for the same person, or `combine`s them.
  `waitingFor(userId)`, `entries()` and `remove()` read and tidy it. Tabs take turns
  sending (Web Locks).
- Your server saves under the person the gate signed in, never the stamp.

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
  `remoteKeys`, `localKeys`, `generateSigningKey`; and `signRenewal`, `verifyRenewal`
  (account service only) for what the gate renews passes with.
- `@webecke/sdk/access`: `canAccess`, `isPublicPath`, `safeReturnPath`, `isValidSlug`,
  so the gate, account service and apps all apply the same rules.
- `@webecke/sdk/notify`: `checkMessage` and `pushPayload`, so apps and the Notify Worker
  check and build messages the same way, and `pushServiceKind`, the push service hosts
  Account stores and Notify posts to (anything else is refused).
- `@webecke/sdk` (types): `PUSH_BODY_LIMIT`, the largest body the gate and the local
  stand-in take on `/_webecke/push/*`.
- `@webecke/sdk/push-sw`: `PUSH_SW_SOURCE`, the push-only service worker the gate serves
  at `/_webecke/push/sw.js`.

## Token

Ed25519-signed JWT (`alg: "Ed25519"`, `typ: "webecke-user+jwt"`), issued by the account
service, valid for one app (`aud` = slug) and at most 30 minutes. The gate re-checks
passes with the account service once they're a minute old (`sid` names the sign-in), so
apps always get current groups, and renews ones that ran out while the app sat idle. Checked against the
account service's `/.well-known/jwks.json`: cached for an hour, one fetch at a time per
isolate, unknown key ids refetch at most every 30 s, a failed fetch backs off for 5 s, and
if the account service is down the old keys keep working for up to 24 hours.

## Development

```bash
npm test            # vitest; then the Durable Object tests in workerd (vitest.durable.config.ts)
npm run typecheck   # worker files against workers-types, react.ts against the DOM
```
