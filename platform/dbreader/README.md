# db.webecke.dev: the database reader

A Claude connector (a remote MCP server) for webecke.dev developers. Add it in Claude and
your Claude can read the databases of the apps you can open, to help debug them. It can't
change anything. The design is in [`docs/platform-spec.md`](../../docs/platform-spec.md)
("Database reader").

- **Who:** admins, and people in the `dev` group (add them on Account's admin page).
- **What:** the D1 database of each app you can open (your groups' apps, public apps,
  grants). Admins also read Account's own database, except its sign-in tables
  (`session`, `account`, `verification`, `auth_tickets`).
- **Read only, twice over:** the reader reaches D1 only through Cloudflare's API with a
  token that has nothing but "D1 Read", and it refuses any SQL that isn't one read-only
  statement (`src/sql.ts`).

## Connecting Claude

In Claude (claude.ai, Desktop or mobile): Settings → Connectors → Add custom connector,
with the address `https://db.webecke.dev/mcp`. Claude Code:

```bash
claude mcp add --transport http webecke-db https://db.webecke.dev/mcp
```

Then connect. You'll see a consent page here, sign in at account.webecke.dev, and come
back to Claude. The connection lasts as long as that Account sign-in (30 days from your
last visit to Account), and stops within a minute if you sign out there or leave `dev`.

Tools: `list_databases`, `list_tables`, `describe_table`, `query` (one read-only statement,
at most 200 rows back) and `lookup_people` (names for people's ids, never emails).

## Files

- `src/index.ts`: the Worker. The OAuth library (`@cloudflare/workers-oauth-provider`)
  in front, the MCP endpoint at `/mcp`.
- `src/authorize.ts`, `src/pages.ts`: connecting Claude: the consent page, the trip to
  Account (`/authorize?app=db`) and back (`/_webecke/callback`).
- `src/redirects.ts`: tokens only go back to Claude (claude.ai's callback, or localhost
  for Claude Code).
- `src/access.ts`: what someone may read, from Account's `devAccess` RPC, re-asked at
  least once a minute.
- `src/mcp.ts`: the tools. `src/sql.ts`: the read-only check. `src/d1.ts`: the D1 API.
- `public/style.css`: the pages' stylesheet.

## Develop

```bash
npm test          # runs in workerd; Account and the D1 API are faked
npm run typecheck
```

Connecting a real Claude needs the deployed reader (Claude has to reach it, and it signs
in through account.webecke.dev), so local work is the tests.

## Set up (once, by the owner)

The deploy skips the reader until steps 1 and 2 are done. From this folder:

1. **Its OAuth store.** Make the KV namespace and put its id (not a secret) in
   `wrangler.jsonc` in place of `SET-ME-kv-namespace-id`, in a pull request:

   ```bash
   npx wrangler kv namespace create webecke-dbreader-oauth
   ```

2. **Merge**, so the deploy creates the Worker and `db.webecke.dev`.
3. **The read-only token.** In the Cloudflare dashboard, My Profile → API Tokens → Create
   token → Custom: one permission, **Account · D1 · Read**, for this account only. Then:

   ```bash
   npx wrangler secret put D1_READ_TOKEN
   npx wrangler secret put CLOUDFLARE_ACCOUNT_ID
   ```

   Until then, the tools answer that the reader isn't set up.
4. **People.** Add developers to the `dev` group on account.webecke.dev/admin.
