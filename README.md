# webecke.dev
#### _my personal online home and portfolio_

This is my personal website. I'm building it mostly for fun, but also for front end development practice, and to have a place to put my coding projects and my hobbies. Feel free to poke around but don't judge it too hard.

### Repo layout

| Folder | What it is | Deployed by |
| --- | --- | --- |
| `site/` | The portfolio at webecke.dev (Create React App), plus Pages Functions in `site/functions/` | Cloudflare Pages, root directory `site` |
| `wedding/` | wedding.webecke.dev | Its own Cloudflare Worker (see `wedding/README.md`) |
| `docs/` | Design docs, starting with the [app platform spec](docs/platform-spec.md) | — |
| `packages/`, `platform/`, `apps/`, `scripts/` | The `<app>.webecke.dev` platform: Account, the gate, the SDK, and the apps | GitHub Actions on every push to `main` ([docs/deploying.md](docs/deploying.md)) |

`site/` and `wedding/` are standalone projects with their own `package.json` and lockfile;
they are not part of the root npm workspace.

Working with a coding agent? It reads [AGENTS.md](AGENTS.md) (Claude Code reads it through `CLAUDE.md`).

### Site Deployment
The portfolio deploys through Cloudflare Pages. Pushing to `main` builds and deploys it automatically (root directory `site`, build command `npm run build`, output `build`). Other branches are deployed at preview addresses.
