// The game's Durable Object (worker/live.ts) behind the real Worker, in workerd. The
// signed-in person is Sam (WEBECKE_DEV_USER in vitest.live.config.ts), who plays white.
import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { STORAGE_KEYS } from '@webecke/sdk/durable';
import { describe, expect, it } from 'vitest';
import { START_FEN, type Game } from '../../shared/games';
import type { Env } from '../../worker/env';
import type { LiveMessage } from '../../worker/live';

const e = env as unknown as Env;
const worker = (exports as unknown as { default: Fetcher }).default;
const DAY = 24 * 60 * 60 * 1000;

/** An active game, Sam (white) against Alex, with a clock of `minutes` if given. */
async function activeGame(minutes?: number): Promise<string> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const ms = minutes ? minutes * 60_000 : null;
  await e.DB.prepare(
    `insert into games (id, status, creator_id, white_id, white_name, black_id, black_name, moves, fen, ply, created_at, updated_at, clock_minutes, clock_increment, white_ms, black_ms)
     values (?, 'active', 'sam', 'sam', 'Sam', 'alex', 'Alex', '', ?, 0, ?, ?, ?, 0, ?, ?)`,
  )
    .bind(id, START_FEN, now, now, minutes ?? null, ms, ms)
    .run();
  return id;
}

const stubFor = (id: string) => e.GAMES.get(e.GAMES.idFromName(id));

/** Opens the game's live WebSocket through the Worker, and collects what it hears. */
async function watch(id: string) {
  const res = await worker.fetch(`http://localhost/api/games/${id}/live`, { headers: { upgrade: 'websocket' } });
  expect(res.status).toBe(101);
  const ws = res.webSocket!;
  ws.accept();
  const games: Game[] = [];
  const raw: string[] = [];
  const closes: number[] = [];
  ws.addEventListener('message', (m) => {
    raw.push(String(m.data));
    if (m.data !== 'pong') games.push((JSON.parse(String(m.data)) as LiveMessage).game);
  });
  ws.addEventListener('close', (c) => closes.push(c.code));
  return { ws, games, raw, closes };
}

async function move(id: string, uci: string, ply: number) {
  const res = await worker.fetch(`http://localhost/api/games/${id}/move`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ move: uci, ply }),
  });
  expect(res.status).toBe(200);
  return ((await res.json()) as { game: Game }).game;
}

describe('live play', () => {
  it('pushes each move to everyone watching as it lands', async () => {
    const id = await activeGame();
    const a = await watch(id);
    const b = await watch(id);
    await move(id, 'e2e4', 0);
    await expect.poll(() => [a.games.length, b.games.length]).toEqual([1, 1]);
    expect(a.games[0]).toMatchObject({ id, ply: 1, moves: ['e2e4'], turn: 'b', you: null, yours: false });
    expect(b.games[0]).toEqual(a.games[0]);
    expect(await stubFor(id).watchers()).toBe(2);
    a.ws.close();
    b.ws.close();
  });

  it('still pushes after the object hibernates between moves', async () => {
    const id = await activeGame();
    const a = await watch(id);
    await move(id, 'e2e4', 0);
    await expect.poll(() => a.games.length).toBe(1);
    await evictDurableObject(stubFor(id), { webSockets: 'hibernate' });
    await e.DB.prepare(`update games set moves = 'e2e4 e7e5', ply = 2, fen = ? where id = ?`)
      .bind('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', id)
      .run();
    await move(id, 'g1f3', 2);
    await expect.poll(() => a.games.map((g) => g.ply)).toEqual([1, 3]);
    a.ws.close();
  });

  it('answers the page’s ping', async () => {
    const id = await activeGame();
    const a = await watch(id);
    a.ws.send('ping');
    await expect.poll(() => a.raw).toEqual(['pong']);
    a.ws.close();
  });

  it('ignores an update that arrives after a newer one', async () => {
    const id = await activeGame();
    const a = await watch(id);
    const newer = await move(id, 'e2e4', 0);
    await expect.poll(() => a.games.length).toBe(1);
    await stubFor(id).update({ ...newer, ply: 0, moves: [], you: null, yours: false });
    await stubFor(id).update({ ...newer, you: null, yours: false });
    // A ping after the stale updates: once it's back, anything they sent is in too.
    a.ws.send('ping');
    await expect.poll(() => a.raw.at(-1)).toBe('pong');
    expect(a.games.map((g) => g.ply)).toEqual([1]);
    a.ws.close();
  });

  it('ends the game when the running clock reaches zero, and tells everyone', async () => {
    const id = await activeGame(1);
    const a = await watch(id);
    await move(id, 'e2e4', 0); // black's clock starts
    await expect.poll(() => a.games.length).toBe(1);
    const stub = stubFor(id);
    const at = await runInDurableObject(stub, (_i, s) => s.storage.kv.get<number>(STORAGE_KEYS.appAlarm));
    expect(at).toBeGreaterThan(Date.now() + 59_000);

    // A minute later: black's time is gone, and the alarm is due.
    await e.DB.prepare('update games set clock_since = ? where id = ?').bind(new Date(Date.now() - 61_000).toISOString(), id).run();
    await runInDurableObject(stub, (_i, s) => s.storage.kv.put(STORAGE_KEYS.appAlarm, Date.now() - 1));
    expect(await runDurableObjectAlarm(stub)).toBe(true);

    await expect.poll(() => a.games.length).toBe(2);
    expect(a.games[1]).toMatchObject({ status: 'finished', result: '1-0', reason: 'time' });
    const row = await e.DB.prepare('select status, reason from games where id = ?').bind(id).first();
    expect(row).toEqual({ status: 'finished', reason: 'time' });
    expect(await runInDurableObject(stub, (_i, s) => s.storage.kv.get(STORAGE_KEYS.appAlarm))).toBeUndefined();
    a.ws.close();
  });

  it('stops watching the clock once the game is over', async () => {
    const id = await activeGame(5);
    await move(id, 'e2e4', 0);
    const stub = stubFor(id);
    expect(await runInDurableObject(stub, (_i, s) => s.storage.kv.get(STORAGE_KEYS.appAlarm))).toBeTypeOf('number');
    const res = await worker.fetch(`http://localhost/api/games/${id}/resign`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    expect(res.status).toBe(200);
    await expect.poll(() => runInDurableObject(stub, (_i, s) => s.storage.kv.get(STORAGE_KEYS.appAlarm))).toBeUndefined();
  });

  it('deletes its storage 30 days after its last use; the game stays in the database', async () => {
    const id = await activeGame();
    const a = await watch(id);
    await move(id, 'e2e4', 0);
    await expect.poll(() => a.games.length).toBe(1);
    const stub = stubFor(id);
    const keys = () => runInDurableObject(stub, (_i, s) => [...s.storage.kv.list()].map(([k]) => k).sort());
    expect(await keys()).toEqual(['__webecke:alarm', '__webecke:lastUse', 'gameId', 'pushed']);

    // Make the last use 31 days ago, then let the expiry alarm go off.
    await runInDurableObject(stub, (_i, s) => s.storage.kv.put(STORAGE_KEYS.lastUse, Date.now() - 31 * DAY));
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await keys()).toEqual([]);
    expect(await runInDurableObject(stub, (_i, s) => s.storage.getAlarm())).toBeNull();
    await expect.poll(() => a.closes).toEqual([1001]);
    expect(await e.DB.prepare('select ply from games where id = ?').bind(id).first()).toEqual({ ply: 1 });
  });

  it('isn’t deleted while it’s in use', async () => {
    const id = await activeGame();
    await move(id, 'e2e4', 0);
    const stub = stubFor(id);
    await runInDurableObject(stub, (_i, s) => s.storage.kv.put(STORAGE_KEYS.lastUse, Date.now() - 29 * DAY));
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await runInDurableObject(stub, (_i, s) => s.storage.kv.get('gameId'))).toBe(id);
  });
});
