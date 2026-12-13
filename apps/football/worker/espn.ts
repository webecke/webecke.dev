/**
 * Scores from ESPN's public scoreboard (site.api.espn.com). It's unofficial and has no
 * key; if it changes or goes away, an admin enters scores by hand on the admin page.
 *
 * Only the few fields used here are read, and everything is checked, since it's
 * someone else's JSON.
 */
import type { League, Team } from '../shared/types';

const BASE = 'https://site.api.espn.com/apis/site/v2/sports/football';
const PATH: Record<League, string> = { ncaa: 'college-football', nfl: 'nfl' };

export interface EspnSide {
  team: Team | null; // null while it's "TBD"
  score: number | null;
  homeAway: 'home' | 'away';
}

export interface EspnGame {
  espnId: string;
  league: League;
  date: string; // ISO
  title: string; // 'Pop-Tarts Bowl', or 'Oklahoma State at Clemson'
  state: 'pre' | 'in' | 'post';
  completed: boolean;
  clock: string | null;
  away: EspnSide;
  home: EspnSide;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

export function logoUrls(league: League, espnId: string, abbr: string): { logo: string; logoDark: string } {
  if (league === 'ncaa') {
    return { logo: `https://a.espncdn.com/i/teamlogos/ncaa/500/${espnId}.png`, logoDark: `https://a.espncdn.com/i/teamlogos/ncaa/500-dark/${espnId}.png` };
  }
  const a = abbr.toLowerCase().replace(/[^a-z]/g, '');
  return { logo: `https://a.espncdn.com/i/teamlogos/nfl/500/${a}.png`, logoDark: `https://a.espncdn.com/i/teamlogos/nfl/500-dark/${a}.png` };
}

/** ESPN's FBS conference ids (from its standings), by the short names people use. */
export const CONFERENCES: Record<string, string> = {
  '1': 'ACC',
  '4': 'Big 12',
  '5': 'Big Ten',
  '8': 'SEC',
  '9': 'Pac-12',
  '12': 'CUSA',
  '15': 'MAC',
  '17': 'Mountain West',
  '18': 'Independent',
  '37': 'Sun Belt',
  '151': 'American',
};

export const teamId = (league: League, espnId: string) => `${league}-${espnId}`;

/** A competitor's overall record ("10-2"): the scoreboard calls the list `records`, a game summary `record`. */
function parseRecord(competitor: Record<string, unknown>): string {
  const list = Array.isArray(competitor.records) ? competitor.records : Array.isArray(competitor.record) ? competitor.record : [];
  const total = list.map(obj).find((r) => r.type === 'total');
  const summary = str(total?.summary);
  return summary && /^\d{1,2}-\d{1,2}(-\d{1,2})?$/.test(summary) ? summary : '';
}

/** A college team's conference: `conferenceId` on the scoreboard, `groups.id` in a game summary. */
function parseConference(t: Record<string, unknown>, league: League): string {
  if (league !== 'ncaa') return '';
  const id = str(t.conferenceId) ?? str(obj(t.groups).id) ?? (typeof t.conferenceId === 'number' ? String(t.conferenceId) : null);
  return (id && CONFERENCES[id]) || '';
}

function parseTeam(competitor: Record<string, unknown>, league: League): Team | null {
  const t = obj(competitor.team);
  const espnId = str(t.id);
  if (!espnId || !/^\d{1,8}$/.test(espnId)) return null; // TBD sides have ids like "-2"
  const abbr = str(t.abbreviation) ?? '';
  const color = str(t.color);
  return {
    id: teamId(league, espnId),
    league,
    espnId,
    name: (str(t.location) ?? str(t.displayName) ?? abbr).slice(0, 40),
    nickname: (str(t.name) ?? '').slice(0, 40),
    abbr: abbr.slice(0, 8),
    color: color && /^[0-9a-fA-F]{6}$/.test(color) ? color.toLowerCase() : '555555',
    ...logoUrls(league, espnId, abbr),
    record: parseRecord(competitor),
    conference: parseConference(t, league),
  };
}

function parseSide(raw: unknown, league: League, pre: boolean): EspnSide | null {
  const c = obj(raw);
  const homeAway = c.homeAway === 'home' ? 'home' : c.homeAway === 'away' ? 'away' : null;
  if (!homeAway) return null;
  const n = Number(str(c.score) ?? (typeof c.score === 'number' ? c.score : NaN));
  return { homeAway, team: parseTeam(c, league), score: pre || !Number.isFinite(n) ? null : Math.max(0, Math.round(n)) };
}

/** A game's name from ESPN's headline, e.g. "Valero Alamo Bowl" or "Quarterfinal at the Vrbo Fiesta Bowl". */
export function titleFrom(headline: string | null, fallback: string): string {
  if (!headline) return fallback;
  return headline
    .replace(/^College Football Playoff /, '')
    .replace(/ Presented by .*$/, '')
    .slice(0, 60);
}

/** One competition (a game) from either the scoreboard or a game summary. */
function parseCompetition(id: unknown, comp: unknown, statusRaw: unknown, fallbackName: unknown, league: League): EspnGame | null {
  const espnId = str(id);
  const c = obj(comp);
  const date = str(c.date);
  if (!espnId || !/^\d{1,12}$/.test(espnId) || !date || Number.isNaN(Date.parse(date))) return null;
  const type = obj(obj(statusRaw ?? c.status).type);
  const state = type.state === 'in' ? 'in' : type.state === 'post' ? 'post' : 'pre';
  const sides = (Array.isArray(c.competitors) ? c.competitors : []).map((x) => parseSide(x, league, state === 'pre'));
  const home = sides.find((s) => s?.homeAway === 'home');
  const away = sides.find((s) => s?.homeAway === 'away');
  if (!home || !away) return null;
  const notes = Array.isArray(c.notes) ? c.notes : [];
  const headline = str(obj(notes[0]).headline);
  const fallback = str(fallbackName) ?? `${away.team?.name ?? 'TBD'} at ${home.team?.name ?? 'TBD'}`;
  return {
    espnId,
    league,
    date: new Date(date).toISOString(),
    title: titleFrom(headline, fallback),
    state,
    completed: type.completed === true,
    clock: state === 'in' ? ((str(type.shortDetail) ?? str(type.detail))?.slice(0, 30) ?? null) : null,
    away,
    home,
  };
}

export function parseScoreboard(json: unknown, league: League): EspnGame[] {
  const events = obj(json).events;
  if (!Array.isArray(events)) return [];
  return events.flatMap((e) => {
    const ev = obj(e);
    const comp = Array.isArray(ev.competitions) ? ev.competitions[0] : null;
    const g = parseCompetition(ev.id, comp, ev.status, ev.name, league);
    return g ? [g] : [];
  });
}

export function parseSummary(json: unknown, league: League): EspnGame | null {
  const header = obj(obj(json).header);
  const comp = Array.isArray(header.competitions) ? header.competitions[0] : null;
  return parseCompetition(header.id, comp, obj(comp).status, null, league);
}

export type Fetch = (url: string) => Promise<Response>;

async function getJson(fetcher: Fetch, url: string): Promise<unknown> {
  const res = await fetcher(url);
  if (!res.ok) throw new Error(`ESPN answered ${res.status} for ${url}`);
  return res.json();
}

/** Games on one day (YYYYMMDD, US time), or ESPN's current week with no date. */
export async function fetchScoreboard(fetcher: Fetch, league: League, day?: string): Promise<EspnGame[]> {
  const q = new URLSearchParams({ limit: '300' });
  if (league === 'ncaa') q.set('groups', '80'); // FBS
  if (day) q.set('dates', day);
  return parseScoreboard(await getJson(fetcher, `${BASE}/${PATH[league]}/scoreboard?${q}`), league);
}

export async function fetchGame(fetcher: Fetch, league: League, espnId: string): Promise<EspnGame | null> {
  return parseSummary(await getJson(fetcher, `${BASE}/${PATH[league]}/summary?event=${encodeURIComponent(espnId)}`), league);
}

/** A date as ESPN's YYYYMMDD in US Eastern time (where every game here is dated). */
export function espnDay(iso: string): string {
  const d = new Date(Date.parse(iso) - 5 * 3600_000);
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}
