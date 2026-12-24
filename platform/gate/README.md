# webecke-gate

The Worker in front of every `<app>.webecke.dev`: signs people in through
account.webecke.dev, blocks people without access, and forwards to each app's Worker
over a service binding with the user token attached. Once a pass is a minute old it asks
account.webecke.dev whether the sign-in is still on, and swaps in a fresh pass (or drops it).
A second cookie that apps never see, the renewal, is what gets the fresh pass, for up to 7
days after the last one, so a phone that slept doesn't need to sign in again. It also
answers apps' people searches (`/_webecke/people`) and, for apps with `"notify": true`,
turning notifications on and off (`/_webecke/push/*`), by asking account.webecke.dev. Design: [`docs/platform-spec.md`](../../docs/platform-spec.md) ("Gate").

- `src/gate.ts`: all the request handling (testable, no bindings)
- `src/index.ts`: wires in the account service, its public keys, and the app bindings
- `src/cookies.ts`: the gate's cookies, and which app cookies are allowed through
- `src/human.ts`: the human check, asking Cloudflare Turnstile whether a form's answer is genuine
- `src/push.ts`: `/_webecke/push/*`: the public push key, the push service worker, and
  on/off/status for the signed-in person (same-origin POSTs only, JSON ≤ 4 KB)
- `scripts/gen-config.ts`: writes `wrangler.jsonc` (one custom domain + `SVC_<SLUG>` binding per app)

`wrangler.jsonc` is generated: edit `wrangler.base.jsonc` instead.

Secret: `TURNSTILE_SECRET_KEY`, the Turnstile widget's secret key, for apps' `humanCheck`
paths (`npx wrangler secret put TURNSTILE_SECRET_KEY --name webecke-gate`). Without it,
those writes get a 503. People in a group and the app's admins skip the check; everyone
else, signed in or not, needs it, at most 10 writes a minute per app and person or IP
(the `HUMAN_LIMIT` rate limit binding in `wrangler.base.jsonc`).

Var: `PUSH_PUBLIC_KEY` in `wrangler.base.jsonc`, the public half of Notify's push key
(see [`platform/notify`](../notify/README.md)). While it's empty, `/_webecke/push/key`
answers 404 and apps can't turn notifications on.

```bash
npm test          # regenerates the registry + config, runs in workerd
npm run dev       # local: put ACCOUNT_ORIGIN / APP_URL_TEMPLATE overrides in .dev.vars
npm run deploy    # by hand only in an emergency: merging to main deploys it, after Account and every app
```

Local dev values (`.dev.vars`):

```
ACCOUNT_ORIGIN=http://localhost:8790
APP_URL_TEMPLATE=http://{slug}.localhost:8788
```
