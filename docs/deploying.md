# Deploying the platform

Every push to `main` deploys the platform: the apps under `apps/` that changed, and Account
(`account.webecke.dev`), Notify (apps' notifications) and the gate when they could be different. Merging a pull request is the deploy; nobody
runs `npm run deploy` by hand any more.

The portfolio (`site/`, Cloudflare Pages) deploys on its own, as before, and isn't part
of this. The wedding site is an app here (`apps/wedding/`).

## How it works

`.github/workflows/deploy.yml`, one run at a time. First it works out what's live
(`scripts/deploy-base.mjs`), so it only handles the apps that changed since. Then:

1. **Test and build** (`.github/workflows/test.yml`, the same checks every pull
   request gets). If anything fails, nothing deploys.
   None of these jobs has Cloudflare access. App code (tests, Vite, builds) runs only
   inside a throwaway container with no network (`.github/sandbox.sh`), and no
   package's install scripts run at all.
   - **test:** the app checks, typechecks and all tests.
   - **Build `<slug>`:** one job per app being deployed, each on its own runner from a clean checkout,
     so one app's build can't touch another's. It builds and bundles the app, checks
     the build changed no file in git, and uploads the bundle and `dist/` as that
     app's own artifact, `app-builds-<slug>`.
   - **platform:** builds the app template and packages Account, the gate and Notify,
     without deploying them.
   - **build:** passes only if every one of those apps and **platform** built. Pull
     requests only; a deploy needs all the jobs above to pass anyway.

   A change that only touches apps checks and builds just those apps, on pull requests
   and deploys alike (`scripts/ci-scope.ts`; "Deploy" in
   [platform-spec.md](platform-spec.md)).
2. **Deploy.** Holds the Cloudflare token, and only the steps that talk to Cloudflare
   get it. Nothing from the apps runs here:
   - Before installing anything, `scripts/check-workspace.mjs` checks package names and
     the lockfile, so no app can pose as a tool like `wrangler` or a library like
     `react`. It also rejects symlinks and committed `.env` files.
   - It installs with `--ignore-scripts` and calls its tools by exact path.
   - It checks the apps again.
   - It creates any app database that doesn't exist yet, and writes each app's database
     id into its config, looked up by the app's own database name
     (`scripts/app-databases.ts`). Apps never give an id, so none can point at another
     app's data.
   - It gives each app with `"notify": true` its binding to Notify, naming that app
     (`scripts/app-notify.ts`). Apps can't declare bindings to other Workers themselves.
   - It uploads each app's ready-made bundle, taken only from that app's own artifact,
     without rebuilding it.

   Then, in order (all but step 4 only when the platform deploys):
   1. Account's database migrations;
   2. Account;
   3. Notify, which needs Account;
   4. each app that changed: its database migrations, then the app (apps with
      notifications need Notify);
   5. the gate. It goes last because it can only route to apps that already exist.

GitHub's actions are pinned to exact commits, so a changed tag can't change what runs
next to the token.

**What gets deployed.** The apps that changed since the last successful deploy, and Account,
Notify and the gate if one of those changes was to an app's `app.json` or `icon.svg`, the only app
files they're built from. Changes from a run that was replaced while waiting, or whose
tests failed, go out with the next one. Everything is deployed when:

- anything outside the apps' own folders changed (the SDK, UI, scripts, workflows, docs,
  shared packages in the lockfile), or an app was removed;
- the last deploy failed partway, so a failed run is still fixed by the next one;
- someone re-ran an old deploy, or this run is itself a re-run of all jobs;
- you use **Run workflow**.

The **base** job's log says what it compared with, and the **Scope** step in **test** says
which apps it picked and why.

## One-time setup

### 1. A Cloudflare API token

Cloudflare dashboard → **My Profile → API Tokens → Create Token → Create Custom Token**.
Give it exactly these permissions:

| Type | Permission | Level | Why |
| --- | --- | --- | --- |
| Account | Workers Scripts | Edit | Deploy the apps, Account, Notify and the gate |
| Account | D1 | Edit | List databases and run migrations |
| Account | Account Settings | Read | Wrangler reads the account's details |
| Zone | Workers Routes | Edit | Attach `account.webecke.dev` and each `<slug>.webecke.dev` to its Worker |
| Zone | DNS | Edit | Create those hostnames' DNS records |
| Zone | Zone | Read | Wrangler looks the zone up by name |
| User | User Details | Read | Wrangler checks who the token belongs to |
| User | Memberships | Read | The same |

Then:

1. **Account Resources:** Include → your account.
2. **Zone Resources:** Include → Specific zone → `webecke.dev`.
3. Optionally, set an expiry date and a reminder to renew it.
4. Create it, and copy the token. Cloudflare shows it once.

Leave everything else off: KV, R2, Pages, Tail, Builds, Containers and so on. The portfolio
deploys through Cloudflare's own Git integration, not this token. The
first app that uses an R2 bucket needs **Account → Workers R2 Storage → Edit** added.

You also need your **Account ID**: on the dashboard's Workers & Pages overview, or in
the URL after you sign in (`dash.cloudflare.com/<account id>/…`).

### 2. A GitHub environment for the secrets

GitHub → the repo → **Settings → Environments → New environment**:

1. Name it `production`.
2. Under **Deployment branches and tags**, choose **Selected branches and tags**, and
   add `main`. This stops a workflow on any other branch from reading the token.
3. Under **Environment secrets**, add:
   - `CLOUDFLARE_API_TOKEN`: the token from step 1;
   - `CLOUDFLARE_ACCOUNT_ID`: the account ID.

The secrets go straight into GitHub, never into git or a chat.

### 3. Protect `main`

Without this, a direct push to `main` deploys without any checks.
**Settings → Rules → Rulesets → New ruleset → New branch ruleset**:

- **Name:** `main`. **Enforcement status:** Active.
- **Target branches:** Add target → **Include default branch**.
- **Restrict deletions** and **Block force pushes**.
- **Require a pull request before merging**, with **0** required approvals. GitHub
  doesn't let you approve your own pull request.
- **Require status checks to pass**: add **test** and **build**. They appear in the list
  once they've run on a pull request. (**build** waits for every **Build `<slug>`**
  job and **platform**, so it covers them all; new apps need no change here.)

Then everything reaches `main`, and so production, through a pull request whose tests
pass and whose apps, Account and gate all build.

### Collaborators

Give collaborators the **Write** role, never Admin or Maintain. With Write they can open
pull requests and push branches, but can't change settings, rulesets or environments.
`.github/CODEOWNERS` makes you the owner of everything except `apps/`. To require your
approval for anything they change outside their apps, edit the `main` ruleset:

- Under **Require a pull request before merging**, turn on **Require review from Code
  Owners**, **Dismiss stale pull request approvals when new commits are pushed** and
  **Require approval of the most recent reviewable push**.
- Under **Bypass list**, add **Repository admin**, set to **For pull requests only**.
  Your own pull requests can't get an approval from you, so you merge them with the
  bypass box on the merge button. Tick it only once the checks are green.

CODEOWNERS can't look inside a file, so a collaborator's new app still asks for your
approval: it changes `package-lock.json`. To see whether that change is only the app's
own entries, run `npx tsx scripts/lockfile-diff.ts --app <slug>` on their branch.

The Cloudflare secrets stay safe from collaborators' branches because they live only in
the `production` environment, which only `main` can use. Keep it that way: never add
them as repository secrets.

### The build bot (build.webecke.dev)

Builders ask for changes at build.webecke.dev and a bot makes them
([builders.md](builders.md)). The bot merges its own pull requests once the checks pass,
so set it up with as little power as it needs:

1. **The GitHub App** the bot uses: installed on this repository only, with
   **Contents**, **Pull requests** and **Issues** set to Read and write, and
   **Administration** and **Workflows** off. Check a test pull request's author ends in
   `[bot]`: one that shows as you means the app acts as you, with your rights, and the
   build guard doesn't apply.
2. **The `main` ruleset**: turn on **Require review from Code Owners** (see
   Collaborators), and keep the app off the **Bypass list**. Then the bot's changes
   outside `apps/` (including to the checks themselves) and new apps (they change the
   lockfile) wait for you.
3. **A `builders` group** on Account's admin page, with the people who may build.
4. **Secrets** for `webecke-app-build`, after its first deploy, from `apps/build`:
   - `npx wrangler secret put BOT_TOKEN`: a long random token. The bot sends it as
     `Authorization: Bearer …` to `https://build.webecke.dev/mcp`;
   - optional, to wake the bot instead of it polling: `BOT_WEBHOOK_URL` (https) and
     `BOT_WEBHOOK_TOKEN`, sent as a bearer token with each wake-up.
5. **The bot**: give it the MCP server URL and token, and point it at
   `docs/builders.md`.

To let builders change another app, add `"builders": true` to its `app.json` yourself.

### Notifications' push key

Apps' notifications need a push key, made once. The first deploy with Notify creates the
Worker; then, from `platform/notify`, signed in to Cloudflare (`npx wrangler login`):

```bash
npm run -s keygen | npx wrangler secret put PUSH_PRIVATE_KEY
```

The private key goes straight into Cloudflare and never shows. The terminal prints
`PUSH_PUBLIC_KEY: B…`: put that in `platform/gate/wrangler.base.jsonc` (`PUSH_PUBLIC_KEY`)
in a pull request; it's public by design. Until both are set, apps can't turn
notifications on. Don't make a new key later unless this one leaks: a new key ends every
subscription, and everyone has to turn notifications on again.

### 4. Check it

Run it by hand on the **Actions** tab: **Deploy → Run workflow** on `main`. It should go
green, with Account, Notify, the apps and the gate deployed in that order.

## Everyday use

| You want to | Do this |
| --- | --- |
| Deploy a change | Merge its pull request into `main`. Agents merge app-only pull requests themselves once the checks pass, including a lockfile change that is only that app's own entries (`scripts/lockfile-diff.ts`); anything else outside `apps/` waits for your OK ([AGENTS.md](../AGENTS.md)). The build bot merges its own pull requests once the builder says Ship it and the checks pass ([builders.md](builders.md)) |
| Redeploy everything (after a failed run, or a Cloudflare hiccup) | Actions → **Deploy** → **Run workflow** |
| See what happened | Actions → **Deploy** → the run; each app has its own collapsible section |
| Give an app a database | Add a `d1_databases` entry named `webecke-app-<slug>` with no id, and migrations in `apps/<slug>/migrations/`. The next deploy creates it |
| Remove an app | Delete its folder. The gate stops routing to it on the next deploy. Its Worker and database stay in Cloudflare until you delete them in the dashboard |

Secrets still go in by hand (`npx wrangler secret put …` from the Worker's folder). A
deploy keeps a Worker's existing secrets.

## When a deploy fails

- **"Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID…"**: the secrets aren't in the
  `production` environment (step 2), or the run isn't on `main`.
- **Authentication or permission errors from wrangler**: the token is missing a
  permission from step 1. The error names the API that refused it.
- **"the build changed files in git"** (a **Build `<slug>`** job): the app's build
  writes into its own source, or anywhere else in the repo. Builds may only write
  `dist/` and other files git ignores.
- **Notify fails to deploy, naming `NotifyRPC`**: Account didn't deploy first, or doesn't
  export `NotifyRPC`. Account deploys right before it, so check that step.
- **A build or test that needs the internet**: there is none in CI. Mock it in tests;
  don't fetch anything while building.
- **`✗ apps/<slug>: …`**: an app broke one of the platform's rules
  (`scripts/check-apps.ts`). The message says which rule and what to change. Pull requests
  get the same check, so this normally shows up before merging.
- **"expected one D1 database named …"**: creating an app's database failed, or two
  databases have that name. Check **Storage & Databases → D1** in the Cloudflare
  dashboard. Each app has one database, named `webecke-app-<slug>`.
- **A custom domain error from the gate**: the hostname already has its own DNS record
  (another site on that subdomain). Pick a different slug, or remove the old record.
