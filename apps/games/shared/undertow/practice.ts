/**
 * Practice: a whole Undertow game on one phone, you and seven computer divers. The real
 * rules (room.ts) run in the page; the computer players send the same messages people
 * do. No React.
 *
 * What the computer players do:
 * - Divers walk to their jobs and do them, fix sabotage, and report any helmet they see.
 *   A diver who sees an ambush says who did it at the meeting and votes for them.
 * - A Mimic does pretend jobs, follows divers about, and ambushes one when nobody else
 *   is looking. Now and then it cuts the lights or cracks the hull.
 * - At meetings they say a little, follow an accusation they hear (yours too: say a
 *   name), and otherwise mostly skip.
 */
import { SPEED, GHOST_SPEED, type FixId } from './map';
import type { MapChoice } from './maps';
import type { ClientMessage, Role } from './online';
import { DEFAULT_SETTINGS } from './online';
import { KILL_RANGE, REPORT_RANGE, VISION, apply, createGame, fixNeeded, mapIn, type Ctx, type Player, type GameData } from './game';

export const PRACTICE_YOU = 'you';
export const PRACTICE_SIZE = 8;
const BOT_NAMES = ['Pearl', 'Finn', 'Skipper', 'Juno', 'Otto', 'Wren', 'Moss'];

/** A practice game in its lobby, ready to start, with you as `role` (or either). */
export function newPractice(role: Role | 'any', ctx: Ctx, map: MapChoice = 'station'): GameData {
  const d = createGame({ code: 'PRAC', host: { id: PRACTICE_YOU, name: 'You', picture: null }, ctx });
  BOT_NAMES.forEach((name, i) => apply(d, `bot${i}`, { t: 'join' }, ctx, { id: `bot${i}`, name, picture: null }));
  const as: Role = role === 'any' ? (ctx.rand() < 0.3 ? 'mimic' : 'diver') : role;
  // As a Mimic you get a computer partner, quicker ambushes, and divers with more to do.
  d.settings = as === 'mimic' ? { ...DEFAULT_SETTINGS, map, mimics: 2, talk: 15, vote: 30, cooldown: 20, tasks: 7 } : { ...DEFAULT_SETTINGS, map, mimics: 1, talk: 15, vote: 30 };
  apply(d, PRACTICE_YOU, { t: 'start' }, ctx);
  const you = d.players.find((p) => p.id === PRACTICE_YOU)!;
  if (you.role !== as) {
    // Swap roles with someone who has the one you asked for.
    const other = d.players.find((p) => p.role === as)!;
    [other.role, you.role] = [you.role, other.role];
  }
  return d;
}

interface Brain {
  path: { x: number; y: number }[];
  /** What it's walking to. */
  goal: { kind: 'task' | 'fix' | 'wander' | 'body' | 'stalk'; id: string } | null;
  /** Busy at a job until then. */
  workUntil: number;
  /** Stands still until then (thinking, or a pretend job). */
  idleUntil: number;
  /** The Mimic it saw ambush someone. */
  saw: string | null;
  /** Where it found a helmet, for the meeting. */
  found: { who: string; room: string } | null;
  voteAt: number;
  sayAt: number[];
  said: number;
  pathAt: number;
  /** Wander once before the next job. */
  roam: boolean;
  stuck: number;
}

export class PracticeBots {
  private brains = new Map<string, Brain>();
  private storyLen = 0;
  private phase = '';

  constructor(private readonly rand: () => number) {}

  private brain(p: Player): Brain {
    let b = this.brains.get(p.id);
    if (!b) {
      b = { path: [], goal: null, workUntil: 0, idleUntil: 0, saw: null, found: null, voteAt: 0, sayAt: [], said: 0, pathAt: 0, roam: false, stuck: 0 };
      this.brains.set(p.id, b);
    }
    return b;
  }

  /** Runs every computer player for `dt` seconds. */
  step(d: GameData, now: number, dt: number): void {
    const ctx: Ctx = { now, rand: this.rand };
    const bots = d.players.filter((p) => p.id !== PRACTICE_YOU && !p.left);
    this.noticeAmbushes(d, bots);
    if (d.phase !== this.phase) {
      this.phase = d.phase;
      if (d.phase === 'meeting') this.startMeeting(d, bots, now);
      if (d.phase === 'play') for (const p of bots) Object.assign(this.brain(p), { path: [], goal: null, workUntil: 0, idleUntil: now + this.rand() * 1500 });
    }
    if (d.phase === 'play') for (const p of bots) this.play(d, p, ctx, dt);
    if (d.phase === 'meeting') for (const p of bots) this.meet(d, p, ctx);
  }

  /** Whoever saw an ambush happen remembers who did it. */
  private noticeAmbushes(d: GameData, bots: Player[]) {
    if (d.story.length < this.storyLen) this.storyLen = 0;
    for (const line of d.story.slice(this.storyLen)) {
      if (line.k !== 'taken') continue;
      const killer = d.players.find((p) => p.key === line.by);
      if (!killer) continue;
      for (const b of bots) {
        if (b === killer || !b.alive || b.role !== 'diver') continue;
        if (mapIn(d).reaches(b, killer, VISION.diver)) this.brain(b).saw = killer.key;
      }
    }
    this.storyLen = d.story.length;
  }

  private send(d: GameData, p: Player, m: ClientMessage, ctx: Ctx) {
    return apply(d, p.id, m, ctx);
  }

  private play(d: GameData, p: Player, ctx: Ctx, dt: number) {
    const b = this.brain(p);
    const now = ctx.now;
    if (p.pipe) return void this.send(d, p, { t: 'pipe', to: null }, ctx);

    // Finishing a job.
    if (p.opened) {
      if (now >= b.workUntil) {
        this.send(d, p, { t: 'done', id: p.opened.id }, ctx);
        // A breather, and now and then a wander, before the next job.
        b.goal = null;
        b.idleUntil = now + 800 + this.rand() * 2000;
        b.roam = this.rand() < 0.4;
      }
      return;
    }
    if (now < b.idleUntil) return;

    // A helmet in sight: go and report it (Mimics walk away instead).
    if (p.alive && p.role === 'diver') {
      const body = d.bodies.find((x) => mapIn(d).reaches(p, x, VISION.diver));
      if (body) {
        if (mapIn(d).reaches(p, body, REPORT_RANGE - 0.3)) {
          b.found = { who: body.key, room: mapIn(d).roomAt(body.x, body.y)?.name ?? 'corridor' };
          this.send(d, p, { t: 'report', key: body.key }, ctx);
          return;
        }
        if (b.goal?.kind !== 'body') this.goTo(d, b, p, { kind: 'body', id: body.key }, body, now);
      }
    }

    if (p.alive && p.role === 'mimic') this.mimicThinks(d, p, b, ctx);
    if (d.phase !== 'play') return;

    // Sabotage needs fixing: the nearest diver goes.
    if (p.alive && d.sabotage && b.goal?.kind !== 'fix' && b.goal?.kind !== 'body') {
      const fixes = mapIn(d).fixes.filter((f) => fixNeeded(d, f.id));
      const mine = fixes.find((f) => this.nearestTo(d, f) === p) ?? (d.sabotage.kind === 'breach' ? fixes[0] : undefined);
      if (mine && (p.role === 'diver' || this.rand() < 0.3)) this.goTo(d, b, p, { kind: 'fix', id: mine.id }, mine, now);
    }
    if (b.goal?.kind === 'fix' && !fixNeeded(d, b.goal.id as FixId)) b.goal = null;

    if (!b.goal) this.pickGoal(d, p, b, now);
    if (b.goal?.kind === 'stalk') {
      const t = d.players.find((x) => x.key === b.goal!.id);
      if (!t || !t.alive) b.goal = null;
      else if (now - b.pathAt > 1000) this.goTo(d, b, p, b.goal, t, now);
    }
    this.walk(d, p, b, ctx, dt);
  }

  private nearestTo(d: GameData, spot: { x: number; y: number }) {
    let best: Player | undefined;
    let bestD = Infinity;
    for (const q of d.players) {
      if (!q.alive || q.left || q.role !== 'diver') continue;
      const dd = Math.hypot(q.x - spot.x, q.y - spot.y);
      if (dd < bestD) [best, bestD] = [q, dd];
    }
    return best;
  }

  private mimicThinks(d: GameData, p: Player, b: Brain, ctx: Ctx) {
    const now = ctx.now;
    if (now >= p.killAt) {
      const others = d.players.filter((q) => q.alive && !q.left && q !== p && !q.pipe);
      const prey = others.filter((q) => q.role === 'diver' && mapIn(d).reaches(p, q, KILL_RANGE));
      for (const t of prey) {
        const watched = others.some((q) => q !== t && q.role === 'diver' && mapIn(d).reaches(q, p, VISION.diver));
        if (watched) continue;
        if (!('error' in this.send(d, p, { t: 'kill', key: t.key }, ctx))) {
          // Walk away from it as if nothing happened.
          const far = mapIn(d).rooms[Math.floor(this.rand() * mapIn(d).rooms.length)]!;
          this.goTo(d, b, p, { kind: 'wander', id: far.id }, { x: far.x + far.w / 2, y: far.y + far.h / 2 }, now);
          return;
        }
      }
    }
    if (!d.sabotage && now >= d.sabotageAt && this.rand() < 0.004) {
      this.send(d, p, { t: 'sabotage', kind: this.rand() < 0.35 ? 'breach' : 'lights' }, ctx);
    }
  }

  private pickGoal(d: GameData, p: Player, b: Brain, now: number) {
    if (p.role === 'mimic' && p.alive) {
      // Follow a lone diver about, or pretend to work.
      if (now >= p.killAt - 3000 && this.rand() < 0.6) {
        const divers = d.players.filter((q) => q.alive && !q.left && q.role === 'diver');
        const t = divers[Math.floor(this.rand() * divers.length)];
        if (t) return this.goTo(d, b, p, { kind: 'stalk', id: t.key }, t, now);
      }
      const s = mapIn(d).stations[Math.floor(this.rand() * mapIn(d).stations.length)]!;
      return this.goTo(d, b, p, { kind: 'wander', id: s.id }, { x: s.x, y: s.y + 0.6 }, now);
    }
    if (p.role === 'mimic') return; // A Mimic's ghost floats about doing nothing.
    const todo = p.tasks.filter((t) => !t.done);
    if (todo.length && !(b.roam && p.alive)) {
      // The nearest job first.
      const spots = todo.map((t) => mapIn(d).spot(t.id)!).sort((a, c) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(c.x - p.x, c.y - p.y));
      const s = spots[0]!;
      return this.goTo(d, b, p, { kind: 'task', id: s.id }, s, now);
    }
    if (!p.alive) return;
    b.roam = false;
    const r = mapIn(d).rooms[Math.floor(this.rand() * mapIn(d).rooms.length)]!;
    let to = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    for (let i = 0; i < 10; i++) {
      const c = { x: r.x + 1 + this.rand() * (r.w - 2), y: r.y + 1 + this.rand() * (r.h - 2) };
      if (!mapIn(d).hits(c.x, c.y)) {
        to = c;
        break;
      }
    }
    this.goTo(d, b, p, { kind: 'wander', id: r.id }, to, now);
  }

  private goTo(d: GameData, b: Brain, p: Player, goal: NonNullable<Brain['goal']>, to: { x: number; y: number }, now: number) {
    b.goal = goal;
    b.pathAt = now;
    b.path = p.alive ? mapIn(d).findPath(p, to) : [{ x: to.x, y: to.y }];
  }

  private walk(d: GameData, p: Player, b: Brain, ctx: Ctx, dt: number) {
    const g = b.goal;
    if (!g) return;
    const spot = g.kind === 'task' || g.kind === 'fix' ? mapIn(d).spot(g.id) : undefined;
    if (spot && Math.hypot(spot.x - p.x, spot.y - p.y) < 1.2) {
      if (!('error' in this.send(d, p, { t: 'open', id: spot.id }, ctx))) b.workUntil = ctx.now + 2500 + this.rand() * 3500;
      else b.goal = null;
      return;
    }
    const next = b.path[0];
    if (!next) {
      if (g.kind === 'wander') b.idleUntil = ctx.now + 1000 + this.rand() * 3000;
      if (g.kind !== 'stalk') b.goal = null;
      return;
    }
    let budget = (p.alive ? SPEED : GHOST_SPEED) * dt * 0.95;
    let { x, y } = p;
    while (budget > 0 && b.path.length) {
      const n = b.path[0]!;
      const dd = Math.hypot(n.x - x, n.y - y);
      if (dd <= budget) {
        const s = mapIn(d).slide(x, y, n.x - x, n.y - y, !p.alive);
        x = s.x;
        y = s.y;
        budget -= dd;
        b.path.shift();
      } else {
        const s = mapIn(d).slide(x, y, ((n.x - x) / dd) * budget, ((n.y - y) / dd) * budget, !p.alive);
        x = s.x;
        y = s.y;
        budget = 0;
      }
    }
    // Stuck against something: give up on this goal and pick another.
    if (Math.hypot(x - p.x, y - p.y) < 0.01) {
      if (++b.stuck > 8) {
        b.goal = null;
        b.path = [];
        b.stuck = 0;
      }
    } else b.stuck = 0;
    this.send(d, p, { t: 'm', x, y }, ctx);
  }

  private startMeeting(d: GameData, bots: Player[], now: number) {
    const mt = d.meeting!;
    const talk = d.settings.talk * 1000;
    for (const p of bots) {
      const b = this.brain(p);
      b.voteAt = now + talk + 2000 + this.rand() * d.settings.vote * 600;
      b.said = 0;
      const lines = p.alive ? (b.saw ? 2 : this.rand() < 0.6 ? 1 : 0) : 0;
      b.sayAt = Array.from({ length: lines }, (_, i) => now + 1200 + i * 3000 + this.rand() * Math.max(2000, talk * 0.6));
      if (p.key !== mt.by) b.found = null;
    }
  }

  private meet(d: GameData, p: Player, ctx: Ctx) {
    const mt = d.meeting;
    if (!mt) return;
    const b = this.brain(p);
    const name = (key: string | null) => d.players.find((q) => q.key === key)?.name ?? 'someone';
    if (b.said < b.sayAt.length && ctx.now >= b.sayAt[b.said]!) {
      b.said++;
      let text: string;
      if (b.said === 1 && b.found) text = `I found ${name(b.found.who)}’s helmet in the ${b.found.room}.`;
      else if (b.saw) text = b.said === 1 ? `It was ${name(b.saw)}! I saw it.` : `Vote ${name(b.saw)}, I’m sure.`;
      else {
        const room = mapIn(d).rooms[Math.floor(this.rand() * mapIn(d).rooms.length)]!.name.toLowerCase();
        const lines = [`I was doing jobs in the ${room}.`, 'Where was everyone?', 'Skip unless someone saw something.', 'I didn’t see anything.', `Who was near the ${room}?`];
        if (p.role === 'mimic') lines.push(`I saw ${name(this.randomOther(d, p, true)?.key ?? null)} near the pipes…`);
        text = lines[Math.floor(this.rand() * lines.length)]!;
      }
      apply(d, p.id, { t: 'chat', text }, ctx);
    }
    if (mt.stage === 'vote' && p.alive && !p.vote && ctx.now >= b.voteAt) {
      apply(d, p.id, { t: 'vote', target: this.pickVote(d, p, b) }, ctx);
    }
  }

  /** Someone else still down here (`divers`: not a fellow Mimic). */
  private randomOther(d: GameData, p: Player, divers = false) {
    const others = d.players.filter((q) => q.alive && !q.left && q !== p && !(divers && q.role === 'mimic'));
    return others[Math.floor(this.rand() * others.length)];
  }

  private pickVote(d: GameData, p: Player, b: Brain): string {
    const alive = (key: string) => d.players.some((q) => q.key === key && q.alive && !q.left);
    if (p.role === 'diver' && b.saw && alive(b.saw)) return b.saw;
    // Someone named in the chat (an accusation), most-named first.
    const counts = new Map<string, number>();
    for (const line of d.meeting!.chat) {
      if (line.ghost || line.from === p.key) continue;
      for (const q of d.players) {
        if (q === p || !q.alive || q.left) continue;
        if (new RegExp(`\\b${q.name}\\b`, q.id === PRACTICE_YOU ? '' : 'i').test(line.text)) counts.set(q.key, (counts.get(q.key) ?? 0) + 1);
      }
    }
    const named = [...counts].sort((a, c) => c[1] - a[1])[0]?.[0];
    if (p.role === 'mimic') {
      const t = named && d.players.find((q) => q.key === named)?.role === 'diver' ? named : null;
      return t ?? (this.rand() < 0.5 ? 'skip' : (this.randomOther(d, p, true)?.key ?? 'skip'));
    }
    if (named && this.rand() < 0.7) return named;
    return this.rand() < 0.75 ? 'skip' : (this.randomOther(d, p)?.key ?? 'skip');
  }
}
