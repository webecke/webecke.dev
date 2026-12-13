# Tack (tack.webecke.dev): moved to Games

Tack is now part of **Games**, at `https://games.webecke.dev/tack`. Its code,
tests and notes live in [apps/games](../games/AGENTS.md) now; work on Tack there.

This app only keeps old links and home-screen shortcuts working: its Worker
(`worker/index.ts`) answers every request with a permanent redirect, and every path goes to `https://games.webecke.dev/tack`
(`worker/forward.ts`). It has no page, no database and nothing to build.

The repo-wide rules in [/AGENTS.md](../../AGENTS.md) apply. To retire the old address
for good, delete this folder: the gate stops answering for `tack.webecke.dev` on the
next deploy, and its Worker stays in Cloudflare until someone deletes it there.

```bash
npm test         # where each old path goes
npm run typecheck
```
