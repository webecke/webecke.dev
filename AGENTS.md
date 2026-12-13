# Instructions for coding agents

This repo is webecke.dev: a personal site plus a small platform for family apps at
`<app>.webecke.dev`. These are the rules for any coding agent working here (Claude Code
reads this file through `CLAUDE.md`). The design is in
[docs/platform-spec.md](docs/platform-spec.md); read the parts that apply before
changing platform code.

## What's where

| Folder | What it is | How careful |
| --- | --- | --- |
| `apps/<slug>/` | One family app each, served at `<slug>.webecke.dev` | Vibecode freely, within the app rules below |
| `apps/wedding/` | wedding.webecke.dev: guests' mailing addresses | Live with real guest data; change only when asked |
| `packages/sdk/` | `@webecke/sdk`: who's signed in, for apps | **Platform: careful** |
| `platform/account/` | `account.webecke.dev`: Google sign-in, groups, admin page, signs user tokens | **Platform: careful** |
| `platform/gate/` | The Worker in front of every app: sign-in, access checks | **Platform: careful** |
| `scripts/` | App registry, the deploy's app checks | **Platform: careful** |
| `.github/` | Tests and builds on pull requests; deploy on merge to `main`; `CODEOWNERS` | **Platform: careful** |
| `site/` | The portfolio (Create React App, Cloudflare Pages) | Standalone; own `package.json` |
| `docs/` | The spec and the deploy guide | Keep in step with the code |

## Ground rules

- **`main` is production.** Every push to `main` deploys every app, Account and the gate
  ([docs/deploying.md](docs/deploying.md)). Work on a branch and open a pull request;
  never push to `main`.
- **Never deploy or touch production yourself.** Don't run `wrangler deploy`,
  `wrangler secret put`, `wrangler d1 … --remote`, or anything else that changes
  Cloudflare. Read-only commands are fine when they help. If something needs a person
  (a secret, a dashboard setting, a database), say exactly what to run and where.
- **Never handle secrets.** Don't ask for them in chat, print them, or commit them.
  Local values go in an untracked `.dev.vars`; production secrets go in Cloudflare
  (`wrangler secret put`) or GitHub (environment `production`), entered by a person.
- **Don't put people's personal details in git or in requests to outside services.**
  Admin emails are a Cloudflare secret (`ADMIN_EMAILS`) for this reason. Tests and
  examples use `example.com` addresses.
- **Commit and push only when asked.** Don't merge pull requests.
- **When working on an app, stay inside `apps/<slug>/`.** Changing the platform for an
  app's sake needs the owner's OK first.

## Commands

From the repo root (Node 22, npm workspaces):

```bash
npm ci                              # install everything
npm test                            # all tests: SDK, Account, gate, scripts
npm run typecheck                   # all typechecks
npx tsx scripts/check-apps.ts       # the deploy's checks on every app
node scripts/check-workspace.mjs    # package names, lockfile sources, no symlinks or .env files
```

The CI on every pull request runs these same checks, and also builds every app and
packages Account and the gate. Run them before saying something is done, and report
failures as they are.

In one workspace: `npm test -w @webecke/account`, or `cd platform/account && npm run dev`.

## Platform code: SDK, Account, gate, scripts, workflows

This code keeps family data private. Write it carefully:

- **Test every change.** Add tests for new behavior, including the ways it must fail.
  For a security check, also confirm the test fails without the check.
- **Update the spec** (`docs/platform-spec.md`) and the folder's README when behavior
  changes.
- **Keep the gate small and change it rarely.** Every app depends on it.
- **The security model.** These are the rules to know before changing anything:
  - Only Account holds the signing key.
  - Apps have no public URL of their own; the gate is the only way in.
  - Each app reaches only its own storage. CI enforces this, not Cloudflare:
    `scripts/check-apps.ts` is an allow-list. Loosening it needs the owner's OK and a test.
  - Cookies are host-only, except the `.webecke.dev` signed-in hint.
  - Account accepts POSTs only from its own pages.
- **Account's pages** are React rendered to HTML on the server, with shadcn/ui components
  (`platform/account/src/ui/`):
  - No JavaScript goes to browsers. Forms are plain HTML forms.
  - The CSP allows no inline styles or scripts: style with Tailwind classes, never `style=`.
  - `npm run css` rebuilds the stylesheet; `dev` and `deploy` run it for you.
- **Known traps:**
  - `wrangler dev` for Account needs `--local-upstream localhost:8790` (the `dev` script
    has it). Otherwise wrangler rewrites `Origin`, and every admin form gets a 403.
  - Vitest configs set JSX explicitly (`esbuild.jsx`). Workers load React's production
    build, which has no `jsxDEV`.
  - D1 has no transactions. Anything that must be atomic is one statement or a
    `batch()`.
  - `platform/gate/wrangler.jsonc` and `platform/registry.json` are generated. Edit
    `wrangler.base.jsonc` and `apps/*/app.json` instead.

## Apps

The app template and `npm run new-app` aren't built yet (step 6 of the spec's build
order). Until then, follow these rules. CI enforces most of them, and the deploy refuses
an app that breaks one.

- **Sign-in comes from the SDK only.**
  - Server: export the Worker through `webeckeApp()` from `@webecke/sdk/worker`.
  - Browser: use `useUser()` from `@webecke/sdk/react`.
  - Never read the `x-webecke-user` header or cookies, and never build a login.
  - See [packages/sdk/README.md](packages/sdk/README.md).
- **Spam on public forms:** list the form's paths in `humanCheck` in `app.json` and use
  `useHumanCheck()`; the gate checks with Cloudflare Turnstile. Never add Turnstile keys
  or your own check to an app.
- **Who can open it:** `access` in `apps/<slug>/app.json`. Leave out the field for
  family-only, give a list of groups, or set `"public"`. One-off people get grants on
  the admin page, not code.
- **`package.json`.** It must be named `@webecke-app/<slug>`, with no `bin`. A
  `build` script writes `dist/`.
- **No symlinks or committed `.env`/`.dev.vars` files.**
- **`wrangler.jsonc` only.** These keys must be set:

  | Key | Value |
  | --- | --- |
  | `name` | `webecke-app-<slug>` |
  | `workers_dev` | `false` |
  | `preview_urls` | `false` |
  | `assets.directory` | `./dist` |

  It must have no `routes` or custom domains, `env` blocks, service bindings or other
  Workers' resources. A group-only app also sets `assets.run_worker_first: true`.
  `scripts/check-apps.ts` has the full allow-list.
- **Storage.**
  - Each app gets at most one D1 database, `webecke-app-<slug>`, bound as `DB`.
    Its schema lives in `apps/<slug>/migrations/*.sql`.
  - List it in `wrangler.jsonc` with `binding`, `database_name` and `migrations_dir`, and
    no `database_id`. The deploy creates the database and fills in its id. Locally,
    `wrangler d1 migrations apply webecke-app-<slug> --local` sets it up.
  - Key per-user rows by `user.id`, not email.
  - Never bind another app's database.
- **Local dev:**
  - Put a fake user in `.dev.vars` as `WEBECKE_DEV_USER`; see the SDK README.
  - Never put `WEBECKE_*` settings in wrangler config.

## Look and feel

Apps can look however they like. For the shared webecke.dev look, as on
`account.webecke.dev`:

- **Colors.** Forest green leads, navy is the accent. Dark mode is near-black with a
  hint of green. The tokens are in `platform/account/src/ui/styles.css`.
- **Components.** shadcn/ui on Tailwind v4.
- **Sherryl B Goat, the family mascot.** He appears on pages.

  | Page | Sherryl |
  | --- | --- |
  | Sign in | waving |
  | Not found | debugging |
  | No access | thinking |
  | Waiting on something | waiting, with an hourglass |
  | Errors | error |
  | Empty states | sleeping |

  - Stills: `platform/account/public/sherryl/` (320px WebP).
  - Four of the poses are also animated, in `sherryl/animated/`. The `Sherryl`
    component shows the still to people who reduce motion.
  - "Your apps" shows the person's own goat instead (see below).
  - The favicon and home-screen icon are the coder goat profile picture.
  - Keep him friendly and in character; don't redraw him or generate new pictures of
    him.
- **Everyone's profile picture is a personality goat** (wizard, gardener, astronaut,
  and 17 more), in `platform/account/public/avatars/`.
  - Each person's goat is stored on their account: random at sign-up, and they can
    switch it at `account.webecke.dev/picture` (`src/avatars.ts`).
  - Apps get it as `user.picture`; Google photos aren't used.

## Writing

Docs and user-facing text are plain and short: say what happens, for whom, and what to
do. Keep READMEs and the spec true to the code in the same pull request that changes it.
