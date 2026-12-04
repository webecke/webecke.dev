/**
 * Championship weekend picks for webecke.dev/football (temporary, Dec 2026).
 *
 * GET  /api/football/picks  -> everyone's picks; a game's picks stay hidden
 *                              ("picked": true) until that game kicks off.
 * POST /api/football/picks  -> { name, games: { [gameId]: { team, margin } } }
 *
 * No accounts: a person is their name (case-insensitive). Saving under a name
 * that already exists replaces that entry. Games that have kicked off keep
 * whatever was saved before kickoff.
 *
 * Storage: a Workers KV namespace bound to this Pages project as FOOTBALL.
 * Each entry is one key ("pick:<name>") with the entry also kept in the key's
 * metadata, so GET is a single list() call.
 */

// Keep in sync with GAMES in public/football/index.html.
const GAMES: Record<string, { kick: string; teams: string[] }> = {
  b12: { kick: '2026-12-04T20:00:00-05:00', teams: ['utah', 'ttu'] },
  acc: { kick: '2026-12-05T12:00:00-05:00', teams: ['mia', 'wake'] },
  sec: { kick: '2026-12-05T16:00:00-05:00', teams: ['uga', 'tex'] },
  b10: { kick: '2026-12-05T20:00:00-05:00', teams: ['iu', 'ucla'] },
};

const MAX_ENTRIES = 200;

interface Pick { team: string; margin: number }
interface Entry { name: string; games: Record<string, Pick>; updated: number }

// The few KV calls used here (the full type lives in @cloudflare/workers-types).
interface KV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { metadata?: unknown }): Promise<void>;
  list(opts?: { prefix?: string; limit?: number }): Promise<{ keys: { name: string; metadata?: unknown }[] }>;
}
interface Env { FOOTBALL?: KV }
interface Ctx { request: Request; env: Env }

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });

const started = (id: string, now: number) => now >= Date.parse(GAMES[id].kick);
const keyFor = (name: string) => 'pick:' + name.toLowerCase();

function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/\s+/g, ' ').trim();
  return name.length >= 1 && name.length <= 40 ? name : null;
}

function cleanPick(id: string, raw: unknown): Pick | null {
  if (!raw || typeof raw !== 'object') return null;
  const { team, margin } = raw as { team?: unknown; margin?: unknown };
  if (typeof team !== 'string' || !GAMES[id].teams.includes(team)) return null;
  const m = Number(margin);
  if (!Number.isInteger(m) || m < 1 || m > 99) return null;
  return { team, margin: m };
}

async function readAll(kv: KV): Promise<Entry[]> {
  const { keys } = await kv.list({ prefix: 'pick:', limit: 1000 });
  return keys.map(k => k.metadata as Entry).filter(e => e && typeof e.name === 'string');
}

export const onRequestGet = async ({ env }: Ctx) => {
  if (!env.FOOTBALL) return json({ error: 'Storage is not set up yet.' }, 503);
  const now = Date.now();
  const entries = (await readAll(env.FOOTBALL)).map(e => ({
    name: e.name,
    games: Object.fromEntries(
      Object.keys(GAMES)
        .filter(id => e.games?.[id])
        .map(id => [id, started(id, now) ? e.games[id] : { picked: true }]),
    ),
  }));
  return json({ entries });
};

export const onRequestPost = async ({ request, env }: Ctx) => {
  const kv = env.FOOTBALL;
  if (!kv) return json({ error: 'Storage is not set up yet.' }, 503);

  let body: { name?: unknown; games?: Record<string, unknown> };
  try { body = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }

  const name = cleanName(body.name);
  if (!name) return json({ error: 'Add your name (40 characters max).' }, 400);

  const key = keyFor(name);
  const prevRaw = await kv.get(key);
  const prev: Entry | null = prevRaw ? JSON.parse(prevRaw) : null;
  if (!prev && (await kv.list({ prefix: 'pick:', limit: MAX_ENTRIES + 1 })).keys.length >= MAX_ENTRIES) {
    return json({ error: 'The pool is full.' }, 403);
  }

  const now = Date.now();
  const games: Record<string, Pick> = {};
  for (const id of Object.keys(GAMES)) {
    if (started(id, now)) {
      if (prev?.games?.[id]) games[id] = prev.games[id];
      continue;
    }
    const raw = body.games?.[id];
    if (raw == null) continue;
    const pick = cleanPick(id, raw);
    if (!pick) return json({ error: `Check your pick for game "${id}".` }, 400);
    games[id] = pick;
  }

  const entry: Entry = { name, games, updated: now };
  const value = JSON.stringify(entry);
  await kv.put(key, value, { metadata: entry });
  return json({ ok: true, entry });
};
