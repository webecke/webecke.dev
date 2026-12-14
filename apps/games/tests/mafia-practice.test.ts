// Practice games: you against computer townsfolk, the real rules running on the phone.
import { describe, expect, it } from 'vitest';
import { PRACTICE_SIZE, PRACTICE_YOU, botMove, practiceSettings, startPractice } from '../shared/mafia/practice';
import { applyMessage, nightTargets, timeout, view, type Ctx, type RoomData } from '../shared/mafia/room';
import { ROLES, ROLE_IDS, setupProblem, type RoleId } from '../shared/mafia/roles';

/** A seeded source of randomness, so every run plays the same games. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const at = (ms: number, rand: () => number): Ctx => ({ now: new Date(ms), rand });
const me = (d: RoomData) => d.players.find((p) => p.id === PRACTICE_YOU.id)!;

/** Your move, picked at random from what the rules allow, or null if you have nothing to do. */
function yourMove(d: RoomData, ctx: Ctx) {
  const p = me(d);
  if (d.phase === 'roles' && !p.ready) return applyMessage(d, PRACTICE_YOU, { t: 'ready' }, ctx);
  if (!p.alive) return null;
  if (d.phase === 'night' && !(p.key in d.acts)) {
    const targets = nightTargets(d, p);
    return applyMessage(d, PRACTICE_YOU, { t: 'act', target: targets.length ? targets[Math.floor(ctx.rand() * targets.length)]! : null }, ctx);
  }
  if (d.phase === 'day' && !(p.key in d.votes)) {
    const others = d.players.filter((q) => q.alive && q !== p);
    return applyMessage(d, PRACTICE_YOU, { t: 'vote', target: others[Math.floor(ctx.rand() * others.length)]!.key }, ctx);
  }
  if (d.phase === 'hunter' && d.hunter?.key === p.key) return applyMessage(d, PRACTICE_YOU, { t: 'shoot', target: null }, ctx);
  return null;
}

/** Plays a practice game to the end as the page would: the computer, you, then the clock. */
function playOut(role: RoleId, seed: number) {
  const rand = seeded(seed);
  let now = 1_000_000;
  let d = startPractice(role, at(now, rand));
  for (let steps = 0; steps < 2000 && d.phase !== 'over'; steps++) {
    now += 1000;
    const ctx = at(now, rand);
    const change = botMove(d, ctx) ?? yourMove(d, ctx) ?? timeout(d, at(d.deadline ?? now, rand));
    if (!change) throw new Error(`Stuck in ${d.phase} on day ${d.day}`);
    if ('error' in change) throw new Error(change.error);
    d = change.data;
  }
  return d;
}

describe('practice setup', () => {
  it.each(ROLE_IDS)('deals you the %s in a town the rules accept', (role) => {
    expect(setupProblem(practiceSettings(role), PRACTICE_SIZE)).toBeNull();
    for (let seed = 1; seed <= 5; seed++) {
      const d = startPractice(role, at(0, seeded(seed)));
      expect(d.phase).toBe('roles');
      expect(d.players).toHaveLength(PRACTICE_SIZE);
      expect(me(d).role).toBe(role);
      // The deck is the same: the swap only moved cards around.
      const counts = (r: RoleId) => d.players.filter((p) => p.role === r).length;
      const s = practiceSettings(role);
      for (const r of ROLE_IDS) if (r !== 'villager') expect(counts(r)).toBe(s.roles[r]);
    }
  });

  it('keeps the Mafia the same size when you pick the Godfather or a Mafioso', () => {
    const base = practiceSettings('villager').roles;
    for (const role of ['godfather', 'mafioso'] as const) {
      const r = practiceSettings(role).roles;
      expect(r.godfather + r.mafioso).toBe(base.godfather + base.mafioso);
      expect(r[role]).toBeGreaterThan(0);
    }
  });

  it('uses no clocks and names the computer players', () => {
    const d = startPractice('doctor', at(0, seeded(3)));
    expect(d.settings.dayTimer).toBe(0);
    expect(d.settings.nightTimer).toBe(0);
    expect(new Set(d.players.map((p) => p.name)).size).toBe(PRACTICE_SIZE);
    expect(d.players.filter((p) => p.id.startsWith('bot:'))).toHaveLength(PRACTICE_SIZE - 1);
  });
});

describe('the computer players', () => {
  it('read their cards, then wait for you', () => {
    const rand = seeded(9);
    let d = startPractice('villager', at(0, rand));
    for (let c = botMove(d, at(0, rand)); c; c = botMove(d, at(0, rand))) d = (c as { data: RoomData }).data;
    expect(d.phase).toBe('roles');
    expect(d.players.filter((p) => !p.ready).map((p) => p.id)).toEqual([PRACTICE_YOU.id]);
  });

  it('agree on one victim as the Mafia, whisper it, and never vote for their own', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rand = seeded(seed);
      let d = startPractice('mafioso', at(0, rand));
      d = (applyMessage(d, PRACTICE_YOU, { t: 'ready' }, at(0, rand)) as { data: RoomData }).data;
      for (let c = botMove(d, at(0, rand)); c && d.phase === 'roles'; c = botMove(d, at(0, rand))) d = (c as { data: RoomData }).data;
      expect(d.phase).toBe('night');
      for (let c = botMove(d, at(0, rand)); c; c = botMove(d, at(0, rand))) d = (c as { data: RoomData }).data;
      const family = d.players.filter((p) => p.id !== PRACTICE_YOU.id && ROLES[p.role!].team === 'mafia');
      const picks = new Set(family.map((p) => d.acts[p.key]));
      expect(picks.size).toBe(1);
      expect(d.chat).toHaveLength(1);
      expect(d.chat[0]!.from).toBe(family[0]!.key);
    }
  });

  it('play every role to the end of the game', () => {
    const winners = new Set<string>();
    for (const role of ROLE_IDS)
      for (let seed = 1; seed <= 8; seed++) {
        const d = playOut(role, seed * 101 + role.length);
        expect(d.phase).toBe('over');
        winners.add(d.winner!.side);
      }
    expect(winners.has('town')).toBe(true);
    expect(winners.has('mafia')).toBe(true);
  });
});

describe('what you see in practice', () => {
  it('is only your own card while you play, like a real game', () => {
    const d = startPractice('detective', at(0, seeded(4)));
    const g = view(d, PRACTICE_YOU.id, new Set(d.players.map((p) => p.id)), 0, 0);
    expect(g.you?.role).toBe('detective');
    expect(g.players.filter((p) => p.role).map((p) => p.key)).toEqual([me(d).key]);
    expect(g.host).toBe(true);
  });
});
