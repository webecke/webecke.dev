# Deploying the platform

Every push to `main` deploys the platform: every app under `apps/`, Account
(`account.webecke.dev`) and the gate. Merging a pull request is the deploy; nobody
runs `npm run deploy` by hand any more.

The portfolio (`site/`, Cloudflare Pages) and the wedding site (its own Workers Builds)
deploy on their own, as before, and aren't part of this.

## How it works

`.github/workflows/deploy.yml`, one run at a time:

1. **Test.** The same checks every pull request gets (`.github/workflows/test.yml`):
   the app checks, typechecks and all tests. If anything fails, nothing deploys.
2. **Build apps.** Installs everything, then builds and bundles each app. This job has
   no Cloudflare access, because this is where app code runs (install scripts, Vite,
   bundling). Only the finished bundles and `dist/` folders go on to the next job.
3. **Deploy.** Holds the Cloudflare token, so nothing from the apps runs here:
   - Before installing anything, `scripts/check-workspace.mjs` checks package names and
     the lockfile, so no app can pose as a tool like `wrangler` or a library like
     `react`. It also rejects symlinks and committed `.env` files.
   - It installs with `--ignore-scripts` and calls its tools by exact path.
   - It checks the apps again, this time also checking each app's database id against
     Cloudflare.
   - It uploads each app's ready-made bundle, without rebuilding it.

   Then, in order:
   1. Account's database migrations;
   2. each app: its database migrations, then the app;
   3. Account;
   4. the gate. It goes last because it can only route to apps that already exist.

Everything is deployed every time, even what didn't change: an unchanged Worker just
gets an identical new version. That way a failed run is fixed by the next one.

## One-time setup

### 1. A Cloudflare API token

Cloudflare dashboard → **My Profile → API Tokens → Create Token → Create Custom Token**.
Give it exactly these permissions:

| Type | Permission | Level | Why |
| --- | --- | --- | --- |
| Account | Workers Scripts | Edit | Deploy the apps, Account and the gate |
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
and the wedding site deploy through Cloudflare's own Git integration, not this token. The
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

### 3. Protect `main` (recommended)

**Settings → Branches → Add branch ruleset** for `main`:

- require a pull request before merging, with 0 required approvals (GitHub doesn't let
  you approve your own pull request);
- require the **test** status check to pass;
- block force pushes.

Then everything reaches `main`, and so production, through a pull request with passing
tests.

### 4. Check it

Run it by hand on the **Actions** tab: **Deploy → Run workflow** on `main`. It should go
green, with Account and the gate each deployed in the last two steps.

## Everyday use

| You want to | Do this |
| --- | --- |
| Deploy a change | Merge its pull request into `main` |
| Redeploy everything (after a failed run, or a Cloudflare hiccup) | Actions → **Deploy** → **Run workflow** |
| See what happened | Actions → **Deploy** → the run; each app has its own collapsible section |
| Remove an app | Delete its folder. The gate stops routing to it on the next deploy. Its Worker and database stay in Cloudflare until you delete them in the dashboard |

Secrets still go in by hand (`npx wrangler secret put …` from the Worker's folder). A
deploy keeps a Worker's existing secrets.

## When a deploy fails

- **"Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID…"**: the secrets aren't in the
  `production` environment (step 2), or the run isn't on `main`.
- **Authentication or permission errors from wrangler**: the token is missing a
  permission from step 1. The error names the API that refused it.
- **`✗ apps/<slug>: …`**: an app broke one of the platform's rules
  (`scripts/check-apps.ts`). The message says which rule and what to change. Pull requests
  get the same check, so this normally shows up before merging.
- **"D1 database id … belongs to …" / "doesn't exist in Cloudflare"**: the app's
  `wrangler.jsonc` has the wrong `database_id`. Each app has its own database, named
  `webecke-app-<slug>`.
- **A custom domain error from the gate**: the hostname already has its own DNS record
  (another site on that subdomain). Pick a different slug, or remove the old record.
