# webecke-notify

Sends apps' notifications. An app with `"notify": true` in `app.json` gets a
`WEBECKE_NOTIFY` binding to this Worker's `AppNotify` entrypoint (the deploy writes it,
with the app's slug in `props`), and calls it through `notify()` from
`@webecke/sdk/notify`. Notify asks account.webecke.dev who to send to (`NotifyRPC`),
encrypts the message for each device, and posts it to that device's push service (Apple,
Google, Mozilla or Microsoft). It has no URL and no database. Design:
[`docs/platform-spec.md`](../../docs/platform-spec.md) ("Notifications").

- `src/index.ts`: the Worker: `AppNotify.send(message)`, which reads the app from
  `ctx.props`, never from the message. Its default `fetch` answers 404.
- `src/send.ts`: sending: checks the message again, the rate limits, who to send to,
  6 requests at a time, and drops devices the push service says are gone (404/410).
- `src/webpush.ts`: Web Push with WebCrypto: message encryption (RFC 8291, `aes128gcm`)
  and the VAPID header (RFC 8292). The tests pin a message that the `http_ece`
  reference library decrypts.
- `scripts/keygen.ts`: makes the push key.

Rate limits (`wrangler.jsonc`, per Cloudflare location): `APP_LIMIT`, 30 `notify()`
calls a minute per app; `PERSON_LIMIT`, 10 notifications a minute per app and person
(over that, the person is skipped for that call).

## The push key

Secret `PUSH_PRIVATE_KEY`, a P-256 private JWK. Its public half is the gate's
`PUSH_PUBLIC_KEY` var, which browsers subscribe with. Until both are set, nothing sends:
`/_webecke/push/key` answers 404 and `usePush()` says `unsupported`.

Set it up once, from this folder, signed in to Cloudflare (`npx wrangler login`):

```bash
npm run -s keygen | npx wrangler secret put PUSH_PRIVATE_KEY
```

The private key goes straight into Cloudflare. The public key is printed on the terminal
(`PUSH_PUBLIC_KEY: B…`): put it in `platform/gate/wrangler.base.jsonc` as
`PUSH_PUBLIC_KEY` in a pull request. It's public by design.

**Changing the key ends every subscription** (each is tied to the key it was made with),
so change it only if it leaks; then everyone turns notifications on again.

```bash
npm test          # Node, no network
npm run typecheck
npm run deploy    # by hand only in an emergency: merging to main deploys it, after Account
```
