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
| `apps/_template/` | What `npm run new-app` copies; never deployed | **Platform: careful**: every new app starts here |
| `packages/sdk/` | `@webecke/sdk`: who's signed in, for apps | **Platform: careful** |
| `packages/ui/` | `@webecke/ui`: the shared look (components, sizes, fonts, default colors) | **Platform: careful**: every app and Account use it |
| `platform/account/` | `account.webecke.dev`: Google sign-in, groups, admin page, signs user tokens | **Platform: careful** |
| `platform/gate/` | The Worker in front of every app: sign-in, access checks | **Platform: careful** |
| `scripts/` | App registry, the deploy's app checks, `new-app` | **Platform: careful** |
| `.github/` | Tests and builds on pull requests; deploy on merge to `main`; `CODEOWNERS` | **Platform: careful** |
| `site/` | The portfolio (Create React App, Cloudflare Pages) | Standalone; own `package.json` |
| `docs/` | The spec, the deploy guide, and the build bot's rules (`builders.md`) | Keep in step with the code |

## Ground rules

- **`main` is production.** Every push to `main` deploys the apps that changed (all of them
  if anything outside the apps changed), and Account and the gate when they could differ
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
- **Commit and push only when asked.**
- **Merging deploys to production, so it has its own rule:**
  - **An app's pull request** you may merge yourself (squash) when all of these hold:
    every changed file is inside one `apps/<slug>/` folder (not `apps/_template/`),
    the **test** and **build** checks are green, and the owner asked for the work.
  - **The root `package-lock.json` counts as part of that app** when
    `npx tsx scripts/lockfile-diff.ts --app <slug>` passes on the pull request's
    branch. It passes when the lockfile only gains, changes or loses that app's own
    entries, so nothing new gets downloaded: a new app does this, and so does an app
    that uses a version the lockfile already has. Run it after the last commit.
  - **Anything else waits for the owner** to say to merge that pull request: the SDK,
    UI, Account, the gate, scripts, the template, `.github/`, `docs/`, `site/`,
    `AGENTS.md`, and any other change to the root `package-lock.json` (so an app that
    adds a new dependency waits). This is the same split as `.github/CODEOWNERS`,
    except that CODEOWNERS can't look inside the lockfile. An OK for one pull request
    doesn't cover another, or new commits pushed after it.
  - **After merging, watch the deploy** (`gh run watch` on the **Deploy** run for
    `main`) and say how it went. If it fails, say so and what failed; don't push fixes
    to `main`.
  - GitHub doesn't enforce this split while agents use the owner's account; you do.
  - **The build bot** (a GitHub App that makes builders' requests from
    build.webecke.dev) follows [docs/builders.md](docs/builders.md) instead: it merges
    its own pull request once the builder says Ship it and the checks pass. CI's build
    guard (`scripts/build-guard.ts`) holds it to one app open to builders, or a new one.
- **When working on an app, stay inside `apps/<slug>/`.** Changing the platform for an
  app's sake needs the owner's OK first.

## Commands

From the repo root (Node 22, npm workspaces):

```bash
npm ci                              # install everything
npm test                            # all tests: SDK, UI, Account, gate, scripts, apps
npm run typecheck                   # all typechecks
npm run new-app <slug>              # start a new app from apps/_template
npx tsx scripts/check-apps.ts       # the deploy's checks on every app
node scripts/check-workspace.mjs    # package names, lockfile sources, no symlinks or .env files
npx tsx scripts/lockfile-diff.ts --app <slug>   # is the lockfile change only this app's own entries?
npx tsx scripts/build-guard.ts --base origin/main --author <name>[bot]   # would the build bot's change pass?
```

The CI on every pull request runs these same checks, and also builds every app and the
template, and packages Account and the gate. A pull request that only changes apps
(`scripts/ci-scope.ts`) gets those apps' typechecks, tests and builds, the checks on every app,
and Account and the gate packaged; the rest is skipped. Deploys do the same with what changed
since the last successful one. Run them before saying something is done, and
report failures as they are.

In one workspace: `npm test -w @webecke/account`, or `cd platform/account && npm run dev`.

## Platform code: SDK, UI, Account, gate, scripts, template, workflows

This code keeps family data private. Write it carefully:

- **Test every change.** Add tests for new behavior, including the ways it must fail.
  For a security check, also confirm the test fails without the check.
- **Update the spec** (`docs/platform-spec.md`) and the folder's README when behavior
  changes.
- **Keep the gate small and change it rarely.** Every app depends on it.
- **Apps are live, many with real family data.** If a platform change needs edits inside
  `apps/`, keep them to the minimum, list every app touched in the pull request, and ask
  the owner before changing an app that holds people's data.
- **The security model.** These are the rules to know before changing anything:
  - Only Account holds the signing key.
  - Apps have no public URL of their own; the gate is the only way in.
  - Each app reaches only its own storage. CI enforces this, not Cloudflare:
    `scripts/check-apps.ts` is an allow-list. Loosening it needs the owner's OK and a test.
  - Cookies are host-only, except the `.webecke.dev` signed-in hint.
  - Account accepts POSTs only from its own pages.
- **Account's pages** are React rendered to HTML on the server, with the shared components
  from `@webecke/ui` (`platform/account/src/ui/` has the page frame):
  - No JavaScript goes to browsers. Forms are plain HTML forms.
  - The CSP allows no inline styles or scripts: style with Tailwind classes, never `style=`.
  - `npm run css` rebuilds the stylesheet and copies the shared fonts to `public/fonts/`;
    `npm run icons` renders apps' icons to `public/app-icons/`. `dev` and `deploy` run
    both for you.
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

**Start a new app with `npm run new-app <slug>`** (add `-- --name "Family Recipes"` for
its display name). It copies `apps/_template/`: a family-only React app with its own
database, the shared look, local dev that works on the first run, tests, and an
`AGENTS.md` for working inside it. Read that file when working on an app.

The rules every app follows. CI enforces most of them, and the deploy refuses an app that
breaks one:

- **Sign-in comes from the SDK only.**
  - Server: export the Worker through `webeckeApp()` from `@webecke/sdk/worker`.
  - Browser: use `useUser()` from `@webecke/sdk/react`.
  - Never read the `x-webecke-user` header or cookies, and never build a login.
  - See [packages/sdk/README.md](packages/sdk/README.md).
- **Finding other people** (share-with pickers, "added by"): `usePeopleSearch()` and
  `usePeople()` from `@webecke/sdk/react`. Store people's ids, never their names or
  emails, and look names up when you show them. Never keep your own list of users.
- **Spam on public forms:** list the form's paths in `humanCheck` in `app.json` and use
  `useHumanCheck()`; the gate checks with Cloudflare Turnstile. Never add Turnstile keys
  or your own check to an app.
- **Notifications come from the SDK only:** `"notify": true` in `app.json`, `usePush()`
  from `@webecke/sdk/react` for the on/off button and settings screen, and `notify()` from
  `@webecke/sdk/notify` to send (see the SDK README). Never add push libraries, push keys
  or a service worker of the app's own. People turn them on themselves, from a tap; an
  app can only reach people who did. Lock screens show notifications to whoever holds the
  phone, so keep them short and leave out anything private.
- **Builders:** `"builders": true` in `app.json` lets the build bot change the app
  (`docs/builders.md`). Only the owner turns it on.
- **Who can open it:** `access` in `apps/<slug>/app.json`. Leave out the field for
  family-only, give a list of groups, or set `"public"`. One-off people get grants on
  the admin page, not code.
- **Icon:** `apps/<slug>/icon.svg`, a square that fills itself with an opaque
  background, shapes only (no `<text>`), under 64 KB, linking to nothing outside itself.
  It becomes the browser-tab icon, the home-screen icon on phones, and the app's icon
  on Account's "Your apps". The template's `webeckeIcons()` in `vite.config.ts` does
  this, and `app.json` keeps `"/icons/"` in `publicPaths` so phones can fetch them.
  Don't add a service worker unless the owner asks for offline use, and then only the
  SDK's (`webeckeOffline()` and `registerOffline()`; see the SDK README); CI refuses an
  app's own.
- **`package.json`.** It must be named `@webecke-app/<slug>`, with no `bin` and no
  `browser` field. A `build` script writes `dist/`.
- **No `paths` or `baseUrl` in a tsconfig**, and `extends` only to tsconfig files inside
  the app (they could swap the SDK for another file when the app is bundled).
- **No symlinks or committed `.env`/`.dev.vars` files or `node_modules`.**
- **CI builds and tests apps with no internet**, in a throwaway container, and a build
  may only write `dist/` and other files git ignores. Mock network calls in tests.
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
- **Durable Objects**, for live shared state (lasting records stay in D1):
  - Every class extends `WebeckeObject` from `@webecke/sdk/durable` and is exported by
    `main` (declared there, or `export { Name } from './file'`). Bindings have only
    `name` and `class_name`; migrations use only `new_sqlite_classes`,
    `renamed_classes` and `deleted_classes`.
  - An object's storage is deleted after 30 days without use. `static expireAfter`
    takes 1–365 days or `'never'`; `'never'` means the app deletes its objects itself.
  - `main` exports its Worker as `export default webeckeApp(…)` (or
    `{ ...app, scheduled }` for crons, with `const app = webeckeApp(…)`) and, by name,
    only its Durable Object classes.
  - The SDK owns the alarm: use `this.setAlarm()` / `onAlarm()`; `ctx.storage.setAlarm()`
    and `deleteAlarm()` throw. An `RpcTarget` an RPC method returns calls
    `markUsed()` on the object in each method, or the object can expire while in use.
  - WebSockets: `this.ctx.acceptWebSocket(ws)` (hibernation), never `ws.accept()`,
    which bills for the whole connection. Check the person in the Worker before
    forwarding the upgrade, and reconnect from the page when it becomes visible again.
- **Local dev:**
  - Put a fake user in `.dev.vars` as `WEBECKE_DEV_USER`; see the SDK README.
  - Never put `WEBECKE_*` settings in wrangler config.

## Phones first, good on desktop too

Most people open these apps on a phone, so design there first. But some open them on a
laptop, and a phone layout stretched across a wide screen isn't good enough. Everything,
apps and Account alike, must work really well on both.

**On a phone:**

- Design for a 375px-wide screen first, then widen with `sm:` and up.
- Tap targets are at least 44px; field text is at least 16px, or iOS zooms in. The
  shared components already are.
- No sideways scrolling of the page; wide tables scroll inside their own box.
- Use the phone's own controls: `type="date"`, `inputMode`, native `<select>`.
- Keep content clear of the notch and home bar (`viewport-fit=cover` and
  `env(safe-area-inset-*)`, as the template does).
- Keep the header sticky, full width and opaque, as the template's is. On an iPhone's
  home screen, iOS colors the status bar from a fixed or sticky bar at the top of the
  page, and blurs the top of the page when there isn't one.

**On a desktop:**

- Use the room on purpose. Text and forms stay readable width (`Container`, 672px);
  lists, boards and dashboards use `<Container wide>` (1024px) and add columns or put
  things side by side with `md:` and `lg:`. No single column of cards floating in a sea
  of empty space, and no text lines running the full width of the screen.
- Everything works with a mouse and a keyboard: Tab reaches every control in a sensible
  order with a visible focus ring, Enter submits forms, Escape closes dialogs. The
  shared components already do this; keep it when building your own.
- Hover can add polish (a highlight, a tooltip) but never be the only way to reach
  something. A swipe or long-press needs a button that does the same thing.
- Buttons and fields don't stretch to full width on a wide screen unless they sit in a
  narrow column or card.

**Everywhere:**

- Nothing that only works on hover; icon-only buttons get an `aria-label`.
- Show progress while something loads or saves.
- Check every screen at 375px and at about 1280px wide, in light and dark mode, before
  calling it done.

## Look and feel

The shared look is `@webecke/ui` ([packages/ui](packages/ui/README.md)). It sets the
fonts (Space Grotesk headings, Inter text), sizes, corners, spacing and components for
every app and for Account. Changing it changes every app on the next deploy.

- **Colors are each app's own.** An app sets `--brand` and `--brand-accent` in its
  `src/styles.css`; everything else, dark mode included, follows. Without them it gets
  webecke.dev's navy and cyan, which Account uses.
- **Components.** shadcn/ui on Tailwind v4, sized for phones. Use the color tokens
  (`bg-primary`, `text-muted-foreground`…), not raw colors, so dark mode keeps working.
- **Sherryl B Goat, the family mascot, is optional in apps**: a playful touch for apps
  that want one (`<Sherryl pose="…" />` from `@webecke/ui`). Apps can be about anything,
  from football to church, so none needs him. Account uses him on its pages:

  | Page | Sherryl |
  | --- | --- |
  | Sign in | waving |
  | Not found | debugging |
  | No access | thinking |
  | Waiting on something | waiting, with an hourglass |
  | Errors | error |
  | Empty states | sleeping |

  - Stills: `platform/account/public/sherryl/` (320px WebP); apps load them from
    `account.webecke.dev`.
  - Four of the poses are also animated, in `sherryl/animated/`. The `Sherryl`
    component shows the still to people who reduce motion.
  - "Your apps" shows the person's own goat instead (see below).
  - Account's favicon and home-screen icon are the coder goat profile picture (apps
    use their own `icon.svg`).
  - Keep him friendly and in character; don't redraw him or generate new pictures of
    him.
- **Everyone's profile picture is a personality goat** (wizard, gardener, astronaut,
  and 17 more), in `platform/account/public/avatars/`.
  - Each person's goat is stored on their account: random at sign-up, and they can
    switch it at `account.webecke.dev/picture` (`src/avatars.ts`). The name apps show
    is theirs to pick too, with the small pencil next to their name on "Your apps".
  - Apps get it as `user.picture` and show it with `Avatar`; Google photos aren't used.

## Writing

Docs and user-facing text are plain and short: say what happens, for whom, and what to
do. Keep READMEs and the spec true to the code in the same pull request that changes it.
