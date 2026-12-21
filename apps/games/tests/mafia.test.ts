// Mafia: the roles and setups (shared/mafia/roles.ts), one game's rules
// (shared/mafia/game.ts), the Durable Object's work (worker/mafia/host.ts, with fake
// sockets and real SQLite), and the API (worker/mafia/api.ts).
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { WebeckeUser } from '@webecke/sdk';
import { handleMafia } from '../worker/mafia/api';
import { MafiaHost, RETRY_MS, type Socket } from '../worker/mafia/host';
import { KIND_HEADER, PLAYER_HEADER, readPerson as readSeat } from '../worker/venue/wire';
import {
  CLOSING_MS,
  HUNTER_MS,
  act,
  advance,
  again,
  cancel,
  chat,
  createGame,
  join,
  kick,
  leave,
  nightTargets,
  ready,
  remove,
  reveal,
  setSettings,
  shoot,
  start,
  timeout,
  view,
  vote,
  winnerOf,
  type Change,
  type Ctx,
  type GameData,
  type Seat,
} from '../shared/mafia/game';
import type { Env } from '../worker/env';
import { isCode, normalizeCode, parseClientMessage, type GameView, type MafiaRecord, type ServerMessage } from '../shared/mafia/online';
import { DEFAULT_SETTINGS, MAX_PLAYERS, ROLES, ROLE_IDS, SPECIAL_ROLES, noRoles, parseSettings, setupProblem, suggestRoles, type RoleId, type Settings } from '../shared/mafia/roles';
import { testDb } from './d1';
import { deathLine, newsLine } from '../src/games/mafia/words';

const T = new Date('2026-12-14T20:00:00Z');
const ctx = (now = T, seed = 1): Ctx => {
  let s = seed;
  return { now, rand: () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646 };
};
const C = ctx();
const later = (ms: number): Ctx => ctx(new Date(T.getTime() + ms));
const seat = (name: string): Seat => ({ id: `u-${name.toLowerCase()}`, name, picture: null });
const NAMES = ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Lu'];
const SEATS = NAMES.map(seat);
const ann = SEATS[0]!;

const ok = (c: Change): GameData => {
  if ('error' in c) throw new Error(c.error);
  return c.data;
};
const err = (c: Change) => ('error' in c ? c.error : null);
const settingsWith = (roles: Partial<Settings['roles']>, more: Partial<Settings> = {}): Settings => ({
  ...DEFAULT_SETTINGS,
  ...more,
  roles: { ...noRoles(), ...roles },
});

/** A lobby with `n` players, Ann hosting and playing. */
function lobby(n: number): GameData {
  let d = createGame({ code: 'BCDF', host: ann, ctx: C });
  for (const s of SEATS.slice(1, n)) d = ok(join(d, s, C));
  return d;
}

/**
 * A game at night 1 where the players have exactly these roles, in seat order (Ann, Ben, …).
 * The settings' role counts match, so start() deals the same roles; then they're put in order.
 */
function game(roles: RoleId[], more: Partial<Settings> = {}): GameData {
  const counts: Partial<Settings['roles']> = {};
  for (const r of roles) if (r !== 'villager') counts[r] = (counts[r] ?? 0) + 1;
  let d = ok(setSettings(lobby(roles.length), ann, settingsWith(counts, more), C));
  d = ok(start(d, ann, C));
  d = { ...d, players: d.players.map((p, i) => ({ ...p, role: roles[i]! })) };
  for (const s of SEATS.slice(0, roles.length)) d = ok(ready(d, s, C));
  expect(d.phase).toBe('night');
  return d;
}
const key = (d: GameData, name: string) => d.players.find((p) => p.name === name)!.key;
const who = (name: string) => SEATS.find((s) => s.name === name)!;
const player = (d: GameData, name: string) => d.players.find((p) => p.name === name)!;

/** Everyone alive moves: `moves` names the target per player (null passes); anyone left out passes. */
function night(d: GameData, moves: Record<string, string | null>, c: Ctx = C): GameData {
  for (const p of d.players.filter((q) => q.alive)) {
    if (d.phase !== 'night') break;
    const t = moves[p.name];
    d = ok(act(d, who(p.name), t ? key(d, t) : null, c));
  }
  return d;
}
/** Everyone alive votes as named ('skip', or a name); then the clock runs out. */
function dayVote(d: GameData, votes: Record<string, string>): GameData {
  for (const p of d.players.filter((q) => q.alive)) {
    const v = votes[p.name];
    if (v) d = ok(vote(d, who(p.name), v === 'skip' ? 'skip' : key(d, v), C));
  }
  // The host closes the vote; it closes CLOSING_MS later.
  d = ok(advance(d, ann, C));
  return d.phase === 'day' ? ok(timeout(d, later(CLOSING_MS))!) : d;
}

describe('roles and setups', () => {
  it('suggests a setup that can start, for every size of game', () => {
    for (let n = 4; n <= MAX_PLAYERS; n++) {
      const roles = suggestRoles(n);
      expect(setupProblem({ ...DEFAULT_SETTINGS, roles }, n), `${n} players`).toBeNull();
      for (const r of SPECIAL_ROLES) expect(roles[r]).toBeLessThanOrEqual(ROLES[r].max);
    }
    expect(suggestRoles(8).godfather).toBe(1);
    expect(suggestRoles(4).godfather).toBe(0);
  });

  it('says why a setup can’t start', () => {
    expect(setupProblem(DEFAULT_SETTINGS, 3)).toMatch(/at least 4/);
    expect(setupProblem(settingsWith({ doctor: 1 }), 6)).toMatch(/at least one Mafia/);
    expect(setupProblem(settingsWith({ mafioso: 3 }), 6)).toMatch(/too many/);
    expect(setupProblem(settingsWith({ mafioso: 2, doctor: 2, detective: 2, jester: 1 }), 6)).toMatch(/7 roles for 6/);
  });

  it('reads settings from the page, refusing anything off', () => {
    expect(parseSettings(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({ ...DEFAULT_SETTINGS, roles: { ...DEFAULT_SETTINGS.roles, godfather: 2 } })).toBeNull();
    expect(parseSettings({ ...DEFAULT_SETTINGS, dayTimer: 61 })).toBeNull();
    expect(parseSettings({ ...DEFAULT_SETTINGS, reveal: 'all' })).toBeNull();
    expect(parseSettings(null)).toBeNull();
    expect(ROLE_IDS).toHaveLength(Object.keys(ROLES).length);
  });

  it('reads join codes and messages', () => {
    expect(normalizeCode(' bc-df ')).toBe('BCDF');
    expect(isCode('BCDF')).toBe(true);
    expect(isCode('BCDA')).toBe(false);
    expect(parseClientMessage(JSON.stringify({ t: 'vote', target: 'skip' }))).toEqual({ t: 'vote', target: 'skip' });
    expect(parseClientMessage(JSON.stringify({ t: 'act', target: null }))).toEqual({ t: 'act', target: null });
    expect(parseClientMessage(JSON.stringify({ t: 'chat', text: '  him,\n  tonight ' }))).toEqual({ t: 'chat', text: 'him, tonight' });
    expect(parseClientMessage(JSON.stringify({ t: 'chat', text: 'x'.repeat(201) }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'act', target: 'NOT A KEY' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'settings', settings: { ...DEFAULT_SETTINGS, bullets: 9 } }))).toBeNull();
    expect(parseClientMessage('nope')).toBeNull();
  });
});

describe('the lobby', () => {
  it('seats the host and anyone signed in who joins', () => {
    const d = lobby(1);
    expect(d.players.map((p) => p.name)).toEqual(['Ann']);
    expect(err(join(d, null, C))).toMatch(/Sign in/);
    const j = ok(join(d, SEATS[1]!, C));
    expect(j.players.map((p) => p.name)).toEqual(['Ann', 'Ben']);
    expect(ok(join(j, SEATS[1]!, C))).toBe(j);
    expect(new Set(j.players.map((p) => p.key)).size).toBe(2);
  });

  it('stops at 20 players', () => {
    let d = createGame({ code: 'BCDF', host: ann, ctx: C });
    for (let i = 1; i < MAX_PLAYERS; i++) d = ok(join(d, seat(`P${i}`), C));
    expect(err(join(d, seat('Late'), C))).toMatch(/full/);
  });

  it('lets the host narrate instead of playing, and back', () => {
    const d = lobby(3);
    const n = ok(setSettings(d, ann, { ...d.settings, hostPlays: false }, C));
    expect(n.players.map((p) => p.name)).toEqual(['Ben', 'Cat']);
    expect(err(join(n, ann, C))).toMatch(/narrating/);
    const back = ok(setSettings(n, ann, { ...n.settings, hostPlays: true }, C));
    expect(back.players.map((p) => p.name)).toEqual(['Ann', 'Ben', 'Cat']);
    expect(err(setSettings(d, SEATS[1]!, d.settings, C))).toMatch(/Only the host/);
  });

  it('lets people leave and the host remove them', () => {
    const d = lobby(3);
    expect(ok(leave(d, SEATS[1]!, C)).players.map((p) => p.name)).toEqual(['Ann', 'Cat']);
    expect(err(leave(d, ann, C))).toMatch(/host/);
    expect(ok(kick(d, ann, key(d, 'Cat'), C)).players.map((p) => p.name)).toEqual(['Ann', 'Ben']);
    expect(err(kick(d, SEATS[1]!, key(d, 'Cat'), C))).toMatch(/Only the host/);
  });

  it('deals the roles the setup asks for, villagers filling the rest', () => {
    const d = ok(setSettings(lobby(8), ann, settingsWith({ mafioso: 1, godfather: 1, doctor: 1, detective: 1 }), C));
    expect(err(start(d, SEATS[1]!, C))).toMatch(/Only the host/);
    const s = ok(start(d, ann, C));
    expect(s.phase).toBe('roles');
    const dealt = s.players.map((p) => p.role).sort();
    expect(dealt).toEqual(['detective', 'doctor', 'godfather', 'mafioso', 'villager', 'villager', 'villager', 'villager']);
    expect(err(start(lobby(3), ann, C))).toMatch(/at least 4/);
  });

  it('falls to night once everyone has read their card, or when the host says', () => {
    const s = ok(start(ok(setSettings(lobby(4), ann, settingsWith({ mafioso: 1 }), C)), ann, C));
    let d = ok(ready(s, ann, C));
    expect(d.phase).toBe('roles');
    for (const p of SEATS.slice(1, 4)) d = ok(ready(d, p, C));
    expect(d.phase).toBe('night');
    expect(d.day).toBe(1);
    expect(d.news).toEqual([{ k: 'dusk', day: 1 }]);
    expect(ok(advance(s, ann, C)).phase).toBe('night');
  });
});

describe('who sees what', () => {
  const d = game(['mafioso', 'godfather', 'doctor', 'villager', 'villager', 'detective']);
  const roles = (v: GameView) => Object.fromEntries(v.players.map((p) => [p.name, p.role]));

  it('shows a villager only their own role', () => {
    const v = view(d, who('Dan').id, new Set(), 0, T.getTime());
    expect(roles(v)).toEqual({ Ann: null, Ben: null, Cat: null, Dan: 'villager', Eve: null, Fay: null });
    expect(v.you?.chat).toBeNull();
    expect(v.you?.mafiaVotes).toBeNull();
    expect(v.story).toBeNull();
    expect(v.secrets).toBeNull();
    // Account ids never reach the page.
    expect(JSON.stringify(v)).not.toContain('u-');
  });

  it('shows the Mafia each other', () => {
    const v = view(d, who('Ann').id, new Set(), 0, T.getTime());
    expect(roles(v)).toMatchObject({ Ann: 'mafioso', Ben: 'godfather', Cat: null });
    expect(v.you?.mafiaVotes).toHaveLength(2);
    expect(v.you?.night?.targets).not.toContain(key(d, 'Ben'));
  });

  it('shows a watcher nothing secret, and a narrating host everything', () => {
    const w = view(d, null, new Set(), 2, T.getTime());
    expect(w.you).toBeNull();
    expect(Object.values(roles(w)).every((r) => r === null)).toBe(true);
    expect(w.secrets).toBeNull();
    expect(w.story).toBeNull();
    expect(w.host).toBe(false);
    expect(w.watching).toBe(2);
    const narrated = { ...d, host: seat('Zed'), settings: { ...d.settings, hostPlays: false } };
    const n = view(narrated, 'u-zed', new Set(), 0, T.getTime());
    expect(n.narrator).toBe(true);
    expect(Object.values(roles(n)).every((r) => r !== null)).toBe(true);
    expect(n.secrets?.moves).toHaveLength(6);
  });

  it('says who’s online and how long the clock has left', () => {
    const v = view(d, null, new Set([who('Cat').id]), 0, T.getTime() + 10_000);
    expect(v.players.filter((p) => p.online).map((p) => p.name)).toEqual(['Cat']);
    expect(v.timeLeft).toBe(50_000);
  });
});

describe('the night', () => {
  it('kills the Mafia’s pick at dawn, and the roles show as the settings say', () => {
    let d = game(['mafioso', 'doctor', 'villager', 'villager', 'villager']);
    d = night(d, { Ann: 'Cat' });
    expect(d.phase).toBe('day');
    expect(player(d, 'Cat').alive).toBe(false);
    expect(d.news).toEqual([
      { k: 'dawn', day: 1 },
      { k: 'died', who: key(d, 'Cat'), how: 'night', role: 'villager', team: 'town' },
    ]);
    const hidden = night(game(['mafioso', 'doctor', 'villager', 'villager', 'villager'], { reveal: 'none' }), { Ann: 'Cat' });
    expect(hidden.news[1]).toMatchObject({ role: null, team: null });
    expect(view(hidden, who('Dan').id, new Set(), 0, 0).players[2]!.role).toBeNull();
  });

  it('lets the Doctor save them, and tells the Doctor and the one saved', () => {
    let d = game(['mafioso', 'doctor', 'villager', 'villager', 'villager']);
    d = night(d, { Ann: 'Cat', Ben: 'Cat' });
    expect(player(d, 'Cat').alive).toBe(true);
    expect(d.news).toEqual([{ k: 'dawn', day: 1 }, { k: 'survived', who: [key(d, 'Cat')] }]);
    expect(d.notes[key(d, 'Ben')]).toEqual([{ day: 1, k: 'saved', target: key(d, 'Cat') }]);
    expect(d.notes[key(d, 'Cat')]).toEqual([{ day: 1, k: 'attacked' }]);
    // Not the same one two nights running, and not themself unless the settings say.
    d = dayVote(d, { Ann: 'skip', Ben: 'skip', Cat: 'skip', Dan: 'skip', Eve: 'skip' });
    expect(d.phase).toBe('night');
    const targets = nightTargets(d, player(d, 'Ben'));
    expect(targets).not.toContain(key(d, 'Cat'));
    expect(targets).not.toContain(key(d, 'Ben'));
    expect(err(act(d, who('Ben'), key(d, 'Cat'), C))).toMatch(/can’t pick/);
  });

  it('names who the Doctor saved, even on a night someone else died', () => {
    const d = night(game(['mafioso', 'doctor', 'vigilante', 'villager', 'villager', 'villager']), { Ann: 'Dan', Ben: 'Dan', Cat: 'Eve' });
    expect(player(d, 'Dan').alive).toBe(true);
    expect(player(d, 'Eve').alive).toBe(false);
    expect(d.news).toEqual([
      { k: 'dawn', day: 1 },
      { k: 'died', who: key(d, 'Eve'), how: 'night', role: 'villager', team: 'town' },
      { k: 'survived', who: [key(d, 'Dan')] },
    ]);
    const name = (k: string) => d.players.find((p) => p.key === k)!.name;
    expect(newsLine(d.news[2]!, d, name)).toBe('Someone came for Dan in the night… but the Doctor saved them.');
    // A game saved before saves named anyone still reads.
    expect(newsLine({ k: 'survived' }, d, name)).toMatch(/somebody saved them/);
  });

  it('puts the name in every place a death line has one', () => {
    for (let i = 0; i < 200; i++) {
      for (const how of ['night', 'vote', 'hunter', 'left'] as const) {
        const line = deathLine({ code: 'BCDF', round: 1, day: i }, 'Dallin', how);
        expect(line).not.toContain('{n}');
        expect(line).toContain('Dallin');
      }
    }
  });

  it('says quiet when nobody was touched', () => {
    const d = night(game(['mafioso', 'doctor', 'villager', 'villager', 'villager']), {});
    expect(d.news).toEqual([{ k: 'dawn', day: 1 }, { k: 'quiet' }]);
  });

  it('tells the Detective what they found, and the Godfather fools them', () => {
    let d = game(['mafioso', 'godfather', 'detective', 'killer', 'villager', 'villager', 'villager', 'villager', 'villager']);
    d = night(d, { Cat: 'Ann' });
    d = dayVote(d, {});
    d = night(d, { Cat: 'Ben' });
    d = dayVote(d, {});
    d = night(d, { Cat: 'Dan' });
    expect(d.notes[key(d, 'Cat')]!.map((n) => (n.k === 'found' ? n.result : n.k))).toEqual(['mafia', 'innocent', 'killer']);
  });

  it('lets the Godfather overrule the Mafia, and breaks other ties at random', () => {
    const d = night(game(['mafioso', 'godfather', 'villager', 'villager', 'villager', 'villager', 'villager']), { Ann: 'Cat', Ben: 'Dan' });
    expect(player(d, 'Dan').alive).toBe(false);
    expect(player(d, 'Cat').alive).toBe(true);
    const two = night(game(['mafioso', 'mafioso', 'villager', 'villager', 'villager', 'villager', 'villager']), { Ann: 'Cat', Ben: 'Dan' });
    expect([player(two, 'Cat').alive, player(two, 'Dan').alive].filter((a) => !a)).toHaveLength(1);
  });

  it('lets the Bartender stop a move, Mafia votes included', () => {
    const d = night(game(['mafioso', 'bartender', 'villager', 'villager', 'villager']), { Ann: 'Cat', Ben: 'Ann' });
    expect(player(d, 'Cat').alive).toBe(true);
    // The town hears a drink was poured, not who drank it.
    expect(d.news).toEqual([{ k: 'dawn', day: 1 }, { k: 'quiet' }, { k: 'drink', n: 1 }]);
    expect(newsLine(d.news[2]!, d, () => 'Someone')).toBe('The Bartender poured someone a drink last night.');
    expect(d.notes[key(d, 'Ann')]).toEqual([{ day: 1, k: 'blocked' }]);
    const doc = night(game(['mafioso', 'bartender', 'doctor', 'villager', 'villager', 'villager']), { Ann: 'Dan', Cat: 'Dan', Ben: 'Cat' });
    expect(player(doc, 'Dan').alive).toBe(false);
  });

  it('gives the Vigilante only so many bullets', () => {
    let d = game(['mafioso', 'vigilante', 'villager', 'villager', 'villager', 'villager', 'villager']);
    expect(nightTargets(d, player(d, 'Ben'))).toHaveLength(6);
    d = night(d, { Ben: 'Ann' });
    expect(d.phase).toBe('over');
    expect(d.winner?.side).toBe('town');
    let e = game(['mafioso', 'vigilante', 'villager', 'villager', 'villager', 'villager', 'villager']);
    e = dayVote(night(e, { Ben: 'Cat' }), {});
    expect(view(e, who('Ben').id, new Set(), 0, 0).you?.night?.action).toBe('hunch');
    expect(view(e, who('Ben').id, new Set(), 0, 0).you?.bullets).toBe(0);
  });

  it('can hold off the killing on the first night', () => {
    const d = game(['mafioso', 'killer', 'villager', 'villager', 'villager', 'villager'], { firstNightKill: false });
    expect(view(d, who('Ann').id, new Set(), 0, 0).you?.night?.action).toBe('hunch');
    const after = night(d, { Ann: 'Cat', Ben: 'Dan' });
    expect(after.players.every((p) => p.alive)).toBe(true);
  });

  it('ends at the clock with whatever moves are in', () => {
    let d = game(['mafioso', 'doctor', 'villager', 'villager', 'villager']);
    d = ok(act(d, who('Ann'), key(d, 'Dan'), C));
    expect(timeout(d, later(59_000))).toBeNull();
    const t = ok(timeout(d, later(60_000))!);
    expect(t.phase).toBe('day');
    expect(player(t, 'Dan').alive).toBe(false);
  });

  it('keeps the dead and the day from acting', () => {
    const d = night(game(['mafioso', 'doctor', 'villager', 'villager', 'villager']), { Ann: 'Cat' });
    expect(err(act(d, who('Ann'), key(d, 'Dan'), C))).toMatch(/isn’t night/);
    expect(err(vote(d, who('Cat'), key(d, 'Dan'), C))).toMatch(/dead/);
  });

  it('lets only the Mafia whisper', () => {
    const d = game(['mafioso', 'godfather', 'villager', 'villager', 'villager', 'villager']);
    const c = ok(chat(d, who('Ann'), 'the loud one', C));
    expect(c.chat).toEqual([{ from: key(d, 'Ann'), text: 'the loud one', at: T.toISOString() }]);
    expect(view(c, who('Ben').id, new Set(), 0, 0).you?.chat).toHaveLength(1);
    expect(err(chat(d, who('Cat'), 'hi', C))).toMatch(/Only the Mafia/);
  });
});

describe('the day', () => {
  const town = () => night(game(['mafioso', 'villager', 'villager', 'villager', 'villager', 'jester', 'villager']), {});

  it('votes someone out with a majority', () => {
    const d = dayVote(town(), { Ben: 'Ann', Cat: 'Ann', Dan: 'Ann', Eve: 'Ann', Ann: 'Ben' });
    expect(player(d, 'Ann').alive).toBe(false);
    expect(d.phase).toBe('over');
    expect(d.winner).toEqual({ side: 'town', keys: d.players.filter((p) => p.role === 'villager').map((p) => p.key) });
  });

  it('spares everyone without a majority, on a tie, or when the town skips', () => {
    const short = dayVote(town(), { Ben: 'Ann', Cat: 'Ann', Dan: 'Ann' });
    expect(short.news).toEqual([{ k: 'spared', why: 'short' }, { k: 'dusk', day: 2 }]);
    const skip = dayVote(town(), { Ben: 'skip', Cat: 'skip', Dan: 'skip', Eve: 'Ann' });
    expect(skip.news[0]).toEqual({ k: 'spared', why: 'skip' });
    const plural = night(game(['mafioso', 'villager', 'villager', 'villager', 'villager', 'jester', 'villager'], { vote: 'plurality' }), {});
    expect(player(dayVote(plural, { Ben: 'Ann', Cat: 'Ann', Dan: 'Gus' }), 'Ann').alive).toBe(false);
    expect(dayVote(plural, { Ben: 'Ann', Cat: 'Gus' }).news[0]).toEqual({ k: 'spared', why: 'tie' });
  });

  it('closes the vote a few seconds after the last one is in', () => {
    let d = town();
    for (const p of SEATS.slice(0, 6)) d = ok(vote(d, p, key(d, p.name === 'Ben' ? 'Cat' : 'Ben'), C));
    expect(d.closing).toBe(false);
    d = ok(vote(d, who('Gus'), 'skip', C));
    expect(d.closing).toBe(true);
    expect(d.deadline).toBe(T.getTime() + CLOSING_MS);
    expect(timeout(d, later(CLOSING_MS - 1))).toBeNull();
    expect(player(ok(timeout(d, later(CLOSING_MS))!), 'Ben').alive).toBe(false);
    expect(err(vote(d, who('Ben'), key(d, 'Ben'), C))).toMatch(/yourself/);
  });

  it('closes the vote 10 seconds after the host says to, not at once', () => {
    let d = town();
    d = ok(vote(d, who('Ben'), key(d, 'Ann'), C));
    expect(err(advance(d, who('Ben'), C))).toMatch(/Only the host/);
    d = ok(advance(d, ann, C));
    expect(d.phase).toBe('day');
    expect(d.closing).toBe(true);
    expect(d.deadline).toBe(T.getTime() + CLOSING_MS);
    // Pressing again doesn't hurry it, and votes still count till it closes.
    expect(ok(advance(d, ann, later(1000))).deadline).toBe(T.getTime() + CLOSING_MS);
    for (const n of ['Cat', 'Dan', 'Eve']) d = ok(vote(d, who(n), key(d, 'Ann'), later(2000)));
    expect(timeout(d, later(CLOSING_MS - 1))).toBeNull();
    expect(player(ok(timeout(d, later(CLOSING_MS))!), 'Ann').alive).toBe(false);
  });

  it('lets the Mayor reveal themself to double their vote', () => {
    let d = night(game(['mafioso', 'mayor', 'villager', 'villager', 'villager', 'villager', 'villager']), {});
    expect(err(reveal(d, who('Cat'), C))).toMatch(/Only the Mayor/);
    d = ok(reveal(d, who('Ben'), C));
    expect(d.news.at(-1)).toEqual({ k: 'mayor', who: key(d, 'Ben') });
    expect(view(d, who('Cat').id, new Set(), 0, 0).players[1]!.role).toBe('mayor');
    // 2 + 1 + 1 = 4 of 8: not a majority; one more is.
    expect(player(dayVote(d, { Ben: 'Ann', Cat: 'Ann', Dan: 'Ann' }), 'Ann').alive).toBe(true);
    expect(player(dayVote(d, { Ben: 'Ann', Cat: 'Ann', Dan: 'Ann', Eve: 'Ann' }), 'Ann').alive).toBe(false);
  });

  it('gives the Jester the win when the town votes them out', () => {
    const d = dayVote(town(), { Ann: 'Fay', Ben: 'Fay', Cat: 'Fay', Dan: 'Fay', Eve: 'Fay' });
    expect(d.phase).toBe('over');
    expect(d.winner).toEqual({ side: 'jester', keys: [key(d, 'Fay')] });
    expect(d.unreported.find((r) => r.userId === 'u-fay')).toMatchObject({ role: 'jester', team: 'neutral', won: true, survived: false });
    expect(d.unreported.find((r) => r.userId === 'u-ann')).toMatchObject({ won: false, survived: true });
  });
});

describe('the Hunter, and the end', () => {
  it('lets a Hunter who dies at night take someone with them before the day', () => {
    let d = game(['mafioso', 'hunter', 'villager', 'villager', 'villager', 'villager']);
    d = night(d, { Ann: 'Ben' });
    expect(d.phase).toBe('hunter');
    expect(d.deadline).toBe(T.getTime() + HUNTER_MS);
    expect(view(d, who('Ben').id, new Set(), 0, 0).you?.aim).toHaveLength(5);
    expect(err(shoot(d, who('Cat'), key(d, 'Ann'), C))).toMatch(/isn’t your shot/);
    const shot = ok(shoot(d, who('Ben'), key(d, 'Ann'), C));
    expect(shot.phase).toBe('over');
    expect(shot.winner?.side).toBe('town');
  });

  it('lets a Hunter voted out shoot, then night falls; or holds fire when time runs out', () => {
    let d = night(game(['mafioso', 'hunter', 'villager', 'villager', 'villager', 'villager', 'villager']), {});
    d = dayVote(d, { Ann: 'Ben', Cat: 'Ben', Dan: 'Ben', Eve: 'Ben' });
    expect(d.phase).toBe('hunter');
    // The vote closed CLOSING_MS after the host closed it; the Hunter's clock started then.
    const held = ok(timeout(d, later(CLOSING_MS + HUNTER_MS))!);
    expect(held.phase).toBe('night');
    expect(held.news.map((n) => n.k)).toEqual(['died', 'held', 'dusk']);
    const shot = ok(shoot(d, who('Ben'), key(d, 'Cat'), C));
    expect(shot.phase).toBe('night');
    expect(player(shot, 'Cat').died).toEqual({ day: 1, how: 'hunter' });
  });

  it('gives the Mafia the win once it’s as big as the rest', () => {
    const d = night(game(['mafioso', 'villager', 'villager', 'villager']), { Ann: 'Ben' });
    const out = dayVote(d, { Ann: 'Cat', Dan: 'Cat' });
    expect(out.phase).toBe('over');
    expect(out.winner).toEqual({ side: 'mafia', keys: [key(out, 'Ann')] });
  });

  it('gives the Serial Killer the win when one other is left', () => {
    const d = game(['mafioso', 'killer', 'villager', 'villager', 'villager', 'villager', 'villager']);
    const dead = (names: string[]) => ({ ...d, players: d.players.map((p) => (names.includes(p.name) ? { ...p, alive: false } : p)) });
    expect(winnerOf(dead(['Ann', 'Cat', 'Dan', 'Eve', 'Fay']))).toEqual({ side: 'killer', keys: [key(d, 'Ben')] });
    expect(winnerOf(dead(['Cat', 'Dan', 'Eve', 'Fay']))).toBeNull();
    expect(winnerOf(dead(['Ann', 'Ben']))?.side).toBe('town');
    expect(winnerOf(dead(d.players.map((p) => p.name)))).toEqual({ side: 'nobody', keys: [] });
  });

  it('lets someone leave mid-game, or the host remove them, and goes on without them', () => {
    let d = game(['mafioso', 'doctor', 'villager', 'villager', 'villager', 'villager']);
    d = ok(act(d, who('Ann'), key(d, 'Cat'), C));
    d = ok(leave(d, who('Cat'), C));
    expect(player(d, 'Cat').died).toEqual({ day: 1, how: 'left' });
    expect(err(remove(d, who('Ben'), key(d, 'Dan'), C))).toMatch(/Only the host/);
    d = ok(remove(d, ann, key(d, 'Dan'), C));
    // Everyone left moves, and the Mafia's pick (who already left) isn't killed twice.
    d = night(d, {});
    expect(d.phase).toBe('day');
    expect(d.story.filter((l) => l.k === 'died')).toHaveLength(2);
    // Removing the last Mafia member ends it.
    expect(ok(remove(d, ann, key(d, 'Ann'), C)).winner?.side).toBe('town');
  });

  it('plays again with the same crew, or ends early with nothing recorded', () => {
    const over = dayVote(night(game(['mafioso', 'villager', 'villager', 'villager', 'villager']), {}), { Ben: 'Ann', Cat: 'Ann', Dan: 'Ann', Eve: 'Ann' });
    expect(over.phase).toBe('over');
    expect(over.story.length).toBeGreaterThan(0);
    expect(view(over, who('Ben').id, new Set(), 0, 0).players.every((p) => p.role !== null)).toBe(true);
    const next = ok(again(over, ann, C));
    expect(next.phase).toBe('lobby');
    expect(next.round).toBe(2);
    expect(next.players.every((p) => p.alive && p.role === null)).toBe(true);
    expect(next.unreported).toHaveLength(5);
    const ended = ok(cancel(game(['mafioso', 'villager', 'villager', 'villager']), ann, C));
    expect(ended.phase).toBe('cancelled');
    expect(ended.unreported).toEqual([]);
  });
});

// ---------- The Durable Object's work ----------

function fakeSocket(user: Seat | null) {
  const got: ServerMessage[] = [];
  const s: Socket = { user, send: (m) => got.push(JSON.parse(m) as ServerMessage) };
  const last = () => {
    const states = got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state');
    return states.at(-1)?.game;
  };
  return { s, got, last };
}

function hostWith(db: D1Database, now = { t: T.getTime() }) {
  let data: GameData | null = null;
  const sockets: Socket[] = [];
  const alarm = { at: null as number | null };
  let seed = 7;
  const host = new MafiaHost({
    load: () => (data ? structuredClone(data) : null),
    save: (d) => (data = structuredClone(d)),
    sockets: () => sockets,
    db,
    alarmAt: (when) => (alarm.at = when),
    now: () => new Date(now.t),
    rand: () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646,
  });
  return { host, sockets, alarm, now, data: () => data };
}

describe('the game’s Durable Object', () => {
  it('runs a game over sockets and records it', async () => {
    const { db, raw } = testDb();
    const h = hostWith(db);
    expect(await h.host.create({ code: 'BCDF', host: ann })).toBe(true);
    expect(await h.host.create({ code: 'BCDF', host: ann })).toBe(false);
    expect(raw.prepare('select code, phase, players from mafia_games').all()).toEqual([{ code: 'BCDF', phase: 'lobby', players: 1 }]);

    const socks = SEATS.slice(0, 5).map((p) => fakeSocket(p));
    const tv = fakeSocket(null);
    for (const x of [...socks, tv]) {
      h.sockets.push(x.s);
      h.host.welcome(x.s);
    }
    for (const x of socks.slice(1)) await h.host.message(x.s, JSON.stringify({ t: 'join' }));
    expect(tv.last()?.players).toHaveLength(5);
    expect(tv.last()?.watching).toBe(1);
    expect(tv.last()?.players.every((p) => p.online)).toBe(true);

    await h.host.message(socks[1]!.s, JSON.stringify({ t: 'start' }));
    expect(socks[1]!.got.at(-2)).toEqual({ t: 'error', message: 'Only the host can start the game.' });
    await h.host.message(socks[0]!.s, JSON.stringify({ t: 'settings', settings: settingsWith({ mafioso: 1 }) }));
    await h.host.message(socks[0]!.s, JSON.stringify({ t: 'start' }));
    expect(socks[0]!.last()?.phase).toBe('roles');
    // Each player sees their own role and nobody else's.
    for (const x of socks) expect(x.last()!.players.filter((p) => p.role !== null)).toHaveLength(1);
    for (const x of socks) await h.host.message(x.s, JSON.stringify({ t: 'ready' }));
    expect(tv.last()?.phase).toBe('night');
    expect(h.alarm.at).toBe(T.getTime() + 60_000);

    // The night runs out.
    h.now.t += 60_000;
    await h.host.tick();
    expect(tv.last()?.phase).toBe('day');
    expect(h.alarm.at).toBeNull();

    // Vote out the Mafioso.
    const views = socks.map((x) => x.last()!);
    const mafiaKey = views.find((v) => v.you?.role === 'mafioso')!.you!.key;
    for (const [i, x] of socks.entries()) {
      const target = views[i]!.you!.key === mafiaKey ? views[i]!.players.find((p) => p.key !== mafiaKey)!.key : mafiaKey;
      await h.host.message(x.s, JSON.stringify({ t: 'vote', target }));
    }
    expect(tv.last()?.closing).toBe(true);
    h.now.t += CLOSING_MS;
    await h.host.tick();
    expect(tv.last()?.phase).toBe('over');
    expect(tv.last()?.winner?.side).toBe('town');
    expect(raw.prepare('select count(*) as n, sum(won) as won from mafia_records').get()).toEqual({ n: 5, won: 4 });
    expect(h.data()!.unreported).toEqual([]);
    expect(raw.prepare('select phase from mafia_games').get()).toEqual({ phase: 'over' });
  });

  it('keeps the records and tries again when the database fails', async () => {
    const { db } = testDb();
    const h = hostWith(db);
    await h.host.create({ code: 'BCDF', host: ann });
    const batch = vi.spyOn(db, 'batch').mockRejectedValue(new Error('D1 down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const x = fakeSocket(SEATS[1]!);
    h.sockets.push(x.s);
    await h.host.message(x.s, JSON.stringify({ t: 'join' }));
    expect(h.data()!.retryAt).toBe(T.getTime() + RETRY_MS);
    expect(h.alarm.at).toBe(T.getTime() + RETRY_MS);
    batch.mockRestore();
    h.now.t += RETRY_MS;
    await h.host.tick();
    expect(h.data()!.retryAt).toBeNull();
    expect(h.alarm.at).toBeNull();
  });

  it('says a game is gone, and refuses messages that make no sense', async () => {
    const h = hostWith(testDb().db);
    const x = fakeSocket(null);
    h.host.welcome(x.s);
    expect(x.got).toEqual([{ t: 'gone' }]);
    await h.host.create({ code: 'BCDF', host: ann });
    await h.host.message(x.s, 'nonsense');
    expect(x.got.at(-1)).toEqual({ t: 'error', message: 'That message didn’t make sense.' });
  });

  it('lets a code nobody has used for days start a new game', async () => {
    const h = hostWith(testDb().db);
    await h.host.create({ code: 'BCDF', host: ann });
    h.now.t += 3 * 24 * 60 * 60 * 1000;
    expect(await h.host.create({ code: 'BCDF', host: SEATS[1]! })).toBe(true);
    expect(h.data()!.host.name).toBe('Ben');
  });

  it('reads the person the Worker passes along', () => {
    expect(readSeat(JSON.stringify(ann))).toEqual(ann);
    expect(readSeat('{')).toBeNull();
    expect(readSeat(null)).toBeNull();
  });
});

// ---------- The API ----------

const user = (name: string): WebeckeUser => ({ id: `u-${name.toLowerCase()}`, email: `${name.toLowerCase()}@example.com`, name: `${name} Example`, picture: null, groups: [], role: 'member' });

function apiEnv() {
  const { db, raw } = testDb();
  const hosts = new Map<string, ReturnType<typeof hostWith>>();
  const sockets: { code: string; header: string | null }[] = [];
  const env = {
    DB: db,
    VENUES: {
      idFromName: (name: string) => name,
      get: (code: string) => {
        if (!hosts.has(code)) hosts.set(code, hostWith(db));
        const h = hosts.get(code)!;
        return {
          create: (kind: string, input: { code: string; host: Seat }) => (expect(kind).toBe('mafia'), h.host.create(input)),
          fetch: async (_url: string, init: { headers: Headers }) => {
            expect(init.headers.get(KIND_HEADER)).toBe('mafia');
            sockets.push({ code, header: init.headers.get(PLAYER_HEADER) });
            return new Response('socket');
          },
        };
      },
    },
  } as unknown as Env;
  return { env, raw, sockets };
}

const call = (env: Env, path: string, u: WebeckeUser | null, init: RequestInit = {}) => handleMafia(new Request(`https://games.example.com${path}`, init), env, u);

describe('Mafia’s API', () => {
  it('starts a game for someone signed in and finds it by code', async () => {
    const { env } = apiEnv();
    expect((await call(env, '/api/mafia/games', null, { method: 'POST' })).status).toBe(401);
    const res = await call(env, '/api/mafia/games', user('Ann'), { method: 'POST' });
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(isCode(code)).toBe(true);
    expect(await (await call(env, `/api/mafia/games/${code}`, null)).json()).toEqual({ code, phase: 'lobby', players: 1 });
    expect((await call(env, '/api/mafia/games/ZZZZ', null)).status).toBe(404);
    expect((await call(env, '/api/mafia/games/abcd', null)).status).toBe(404);
  });

  it('opens WebSockets only to real games, passing along only who’s signed in', async () => {
    const { env, sockets } = apiEnv();
    const { code } = (await (await call(env, '/api/mafia/games', user('Ann'), { method: 'POST' })).json()) as { code: string };
    const upgrade = { headers: { upgrade: 'websocket', [PLAYER_HEADER]: '{"id":"u-evil","name":"Evil"}' } };
    expect((await call(env, `/api/mafia/games/ZZZZ/socket`, null, upgrade)).status).toBe(404);
    expect((await call(env, `/api/mafia/games/${code}/socket`, null)).status).toBe(426);
    await call(env, `/api/mafia/games/${code}/socket`, null, upgrade);
    await call(env, `/api/mafia/games/${code}/socket`, user('Ben'), upgrade);
    expect(sockets).toEqual([
      { code, header: null },
      { code, header: JSON.stringify({ id: 'u-ben', name: 'Ben', picture: null }) },
    ]);
  });

  it('opens a TV’s WebSocket as a watcher, even when someone is signed in', async () => {
    const { env, sockets } = apiEnv();
    const { code } = (await (await call(env, '/api/mafia/games', user('Ann'), { method: 'POST' })).json()) as { code: string };
    const upgrade = { headers: { upgrade: 'websocket' } };
    await call(env, `/api/mafia/games/${code}/socket?tv=1`, user('Ann'), upgrade);
    await call(env, `/api/mafia/games/${code}/socket?tv`, user('Ben'), upgrade);
    expect(sockets).toEqual([
      { code, header: null },
      { code, header: null },
    ]);
  });

  it('limits how many games one person hosts', async () => {
    // The limit counts games from the last 2 days by the real clock, and the test's games
    // are written at T: run it at T, or it fails once T is 2 days in the past.
    vi.useFakeTimers({ toFake: ['Date'], now: T });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { env } = apiEnv();
    for (let i = 0; i < 5; i++) expect((await call(env, '/api/mafia/games', user('Ann'), { method: 'POST' })).status).toBe(201);
    const res = await call(env, '/api/mafia/games', user('Ann'), { method: 'POST' });
    expect(res.status).toBe(429);
    expect((await call(env, '/api/mafia/games', user('Ben'), { method: 'POST' })).status).toBe(201);
  });

  it('adds up your record by side and role', async () => {
    const { env, raw } = apiEnv();
    const add = raw.prepare('insert into mafia_records (game, user_id, role, team, won, survived, finished_at) values (?, ?, ?, ?, ?, ?, ?)');
    add.run('A:1:1', 'u-ann', 'mafioso', 'mafia', 1, 1, 'x');
    add.run('A:1:2', 'u-ann', 'doctor', 'town', 0, 0, 'x');
    add.run('A:1:3', 'u-ann', 'doctor', 'town', 1, 1, 'x');
    add.run('A:1:3', 'u-ben', 'jester', 'neutral', 1, 0, 'x');
    expect((await call(env, '/api/mafia/records', null)).status).toBe(401);
    const r = (await (await call(env, '/api/mafia/records', user('Ann'))).json()) as MafiaRecord;
    expect(r).toEqual({
      played: 3,
      won: 2,
      survived: 2,
      bySide: { town: { played: 2, won: 1 }, mafia: { played: 1, won: 1 }, neutral: { played: 0, won: 0 } },
      byRole: [
        { role: 'doctor', played: 2, won: 1 },
        { role: 'mafioso', played: 1, won: 1 },
      ],
    });
  });
});
