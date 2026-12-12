# webecke-gate

The Worker in front of every `<app>.webecke.dev`: signs people in through
account.webecke.dev, blocks people without access, and forwards to each app's Worker
over a service binding with the user token attached. Design: [`docs/platform-spec.md`](../../docs/platform-spec.md) ("Gate").

- `src/gate.ts`: all the request handling (testable, no bindings)
- `src/index.ts`: wires in the account service, its public keys, and the app bindings
- `src/cookies.ts`: the gate's cookies, and which app cookies are allowed through
- `scripts/gen-config.ts`: writes `wrangler.jsonc` (one custom domain + `SVC_<SLUG>` binding per app)

`wrangler.jsonc` is generated: edit `wrangler.base.jsonc` instead.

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
