/**
 * Con Artists' rules (docs/conartists.md), as plain functions on its saved data, for a
 * Webecke Party room (activity.ts). Players are room seats, known by their seat key.
 *
 * A game is 1 or 2 quarters. In each, everyone draws a piece (an `Ad`) for their own secret prompt at
 * once. Then they go up one at a time: everyone but the artist makes up a prompt for it,
 * everyone but the artist votes for the one they think is real, and the truth comes out.
 *
 * Every function returns a new object when something changed and the same one when
 * nothing did, as the room checks changes by identity. Nothing here mutates its input.
 */
import type { ActivityChange, ActivityCtx, ActivitySeat, Looking, Result } from '../party/activity';
import { isDrawn, type Sketch } from '../sketch';
import { PROMPTS } from './prompts';
import {
  AUDIENCE_GRACE_MS,
  HANDOFF_MS,
  LEAST_OPTIONS,
  MAX_PLAYERS,
  MIN_OPTIONS,
  MIN_PLAYERS,
  PACE_MS,
  PAY,
  REPORT_MS,
  REVEAL_MS,
  gist,
  payRate,
  tidyPitch,
  type AdView,
  type Award,
  type ClientMessage,
  type Face,
  type GameView,
  type Phase,
  type Settings,
} from './online';

export interface Option {
  text: string;
  /** Who made it up: a seat key, or null for the real prompt and the intern's. */
  by: string | null;
  real: boolean;
  /** The host struck it. */
  struck: boolean;
}

export interface Ad {
  quarter: number;
  artist: string;
  prompt: string;
  sketch: Sketch;
  /** The artist sent it (or time ran out). */
  sent: boolean;
  swapped: boolean;
  /** What each writer made up, by seat key. It may be the real prompt, which then goes up once. */
  pitches: Record<string, string>;
  /** The prompts on screen, shuffled when writing closes. */
  options: Option[];
  /** Each voter's pick: a place in `options`. */
  votes: Record<string, number>;
  tallied: boolean;
  /** The host took it down: nobody scores on it. */
  pulled: boolean;
}

export interface ConArtistsData {
  code: string;
  settings: Settings;
  players: (Face & { gone: boolean })[];
  phase: Phase;
  /** From 1. */
  quarter: number;
  /** This quarter's ads: one a player while drawing, then only those with something on them, in the order they're shown. */
  ads: Ad[];
  /** The ad on screen. */
  at: number;
  past: Ad[];
  /** Players whose ad this quarter was never drawn. */
  missed: string[];
  /** Prompts dealt for this game and not used yet. */
  deck: string[];
  deadline: number | null;
  /** Ended early, with too few players left: nobody wins. */
  ended: boolean;
}

// ---------- Helpers ----------

function shuffle<T>(list: readonly T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

const present = (d: ConArtistsData) => d.players.filter((p) => !p.gone);
const now = (ctx: ActivityCtx) => ctx.now.getTime();
const pace = (d: ConArtistsData) => PACE_MS[d.settings.pace];
const setAd = (d: ConArtistsData, ad: Ad, change: Partial<Ad>): ConArtistsData => ({ ...d, ads: d.ads.map((x) => (x === ad ? { ...x, ...change } : x)) });
const canAnswer = (d: ConArtistsData, ad: Ad) => present(d).filter((p) => p.key !== ad.artist);

/** The votes that count: for a prompt that still stands, not the voter's own, and never the artist's. */
export function countedVotes(ad: Ad): [voter: string, option: Option][] {
  return Object.entries(ad.votes).flatMap(([voter, i]) => {
    const o = ad.options[i];
    return o && !o.struck && o.by !== voter && voter !== ad.artist ? [[voter, o] as [string, Option]] : [];
  });
}

/** What each player made on an ad: finding the real prompt, being understood, and fooling people. */
export function earnings(d: ConArtistsData, ad: Ad): Record<string, number> {
  const out: Record<string, number> = {};
  if (!ad.tallied || ad.pulled) return out;
  const rate = payRate(ad.quarter, d.settings.quarters);
  const playing = new Set(d.players.map((p) => p.key));
  const pay = (key: string, n: number) => {
    if (playing.has(key)) out[key] = (out[key] ?? 0) + n * rate;
  };
  for (const [voter, o] of countedVotes(ad)) {
    if (o.real) {
      pay(voter, PAY.found);
      pay(ad.artist, PAY.clear);
    } else if (o.by) pay(o.by, PAY.fooled);
  }
  return out;
}

const allAds = (d: ConArtistsData) => [...d.past, ...d.ads];

export function scores(d: ConArtistsData): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(d.players.map((p) => [p.key, 0]));
  for (const ad of allAds(d)) for (const [k, n] of Object.entries(earnings(d, ad))) out[k] = (out[k] ?? 0) + n;
  return out;
}

// ---------- The game ----------

export function createGame(input: { code: string; players: ActivitySeat[]; settings: Settings }, ctx: ActivityCtx): ActivityChange<ConArtistsData> {
  const { players, settings } = input;
  if (players.length < MIN_PLAYERS) return { error: `Con Artists needs at least ${MIN_PLAYERS} players.` };
  if (players.length > MAX_PLAYERS) return { error: `Con Artists takes at most ${MAX_PLAYERS} players.` };
  const d: ConArtistsData = {
    code: input.code,
    settings,
    players: players.map((p) => ({ key: p.key, name: p.name, picture: p.picture, gone: false })),
    phase: 'draw',
    quarter: 0,
    ads: [],
    at: 0,
    past: [],
    missed: [],
    deck: shuffle(PROMPTS, ctx.rand),
    deadline: null,
    ended: false,
  };
  return { data: startQuarter(d, ctx) };
}

function startQuarter(d: ConArtistsData, ctx: ActivityCtx): ConArtistsData {
  const quarter = d.quarter + 1;
  const deck = [...d.deck];
  const ads = present(d).map(
    (p): Ad => ({ quarter, artist: p.key, prompt: deck.shift()!, sketch: [], sent: false, swapped: false, pitches: {}, options: [], votes: {}, tallied: false, pulled: false }),
  );
  return { ...d, quarter, past: allAds(d), ads, at: 0, missed: [], deck, phase: 'draw', deadline: now(ctx) + pace(d).draw + HANDOFF_MS };
}

/** Drawing is over: the blank ones drop out, the rest go up in a random order. */
function closeDrawing(d: ConArtistsData, ctx: ActivityCtx): ConArtistsData {
  const drawn = d.ads.filter((a) => isDrawn(a.sketch)).map((a) => ({ ...a, sent: true }));
  const missed = d.ads.filter((a) => !isDrawn(a.sketch)).map((a) => a.artist);
  return showAd({ ...d, ads: shuffle(drawn, ctx.rand), missed }, 0, ctx);
}

/** Puts up an ad, or closes the quarter when there are no more. */
function showAd(d: ConArtistsData, at: number, ctx: ActivityCtx): ConArtistsData {
  if (at < d.ads.length) return { ...d, at, phase: 'pitch', deadline: now(ctx) + pace(d).pitch };
  if (d.quarter >= d.settings.quarters) return { ...d, phase: 'over', deadline: null };
  return { ...d, phase: 'report', deadline: now(ctx) + REPORT_MS };
}

/** Writing is over: the made-up prompts, the real one and (when there are few) the intern's go up, shuffled. Whoever wrote the real one adds nothing to it, so there are fewer to pick from. */
function openVote(d: ConArtistsData, ctx: ActivityCtx): ConArtistsData {
  const ad = d.ads[d.at]!;
  const made = Object.entries(ad.pitches).filter(([, text]) => gist(text) !== gist(ad.prompt));
  const guessed = Object.keys(ad.pitches).length - made.length;
  const least = Math.max(LEAST_OPTIONS, MIN_OPTIONS - guessed);
  const options: Option[] = [
    { text: ad.prompt, by: null, real: true, struck: false },
    ...made.map(([by, text]) => ({ text, by, real: false, struck: false })),
  ];
  const deck = [...d.deck];
  while (options.length < least && deck.length) {
    const text = deck.shift()!;
    if (!options.some((o) => gist(o.text) === gist(text))) options.push({ text, by: null, real: false, struck: false });
  }
  return { ...setAd(d, ad, { options: shuffle(options, ctx.rand) }), deck, phase: 'vote', deadline: now(ctx) + pace(d).vote };
}

function reveal(d: ConArtistsData, ctx: ActivityCtx): ConArtistsData {
  return { ...setAd(d, d.ads[d.at]!, { tallied: true }), phase: 'reveal', deadline: now(ctx) + REVEAL_MS };
}

/** Moves on once everyone this phase waits for is done. */
function settle(d: ConArtistsData, ctx: ActivityCtx): ConArtistsData {
  if (d.phase === 'draw') return d.ads.every((a) => a.sent || d.players.find((p) => p.key === a.artist)!.gone) ? closeDrawing(d, ctx) : d;
  const ad = d.ads[d.at];
  if (!ad) return d;
  const waiting = canAnswer(d, ad);
  if (d.phase === 'pitch') return waiting.every((p) => ad.pitches[p.key] !== undefined) ? openVote(d, ctx) : d;
  if (d.phase === 'vote') {
    const voted = new Set(countedVotes(ad).map(([v]) => v));
    if (!waiting.length || !waiting.every((p) => voted.has(p.key))) return d;
    const soon = now(ctx) + AUDIENCE_GRACE_MS;
    return d.deadline !== null && d.deadline <= soon ? d : { ...d, deadline: soon };
  }
  return d;
}

/** A phone's pad as it is now, while its player still draws. */
export function draft(d: ConArtistsData, seat: string, sketch: Sketch): ConArtistsData {
  const ad = d.phase === 'draw' ? d.ads.find((a) => a.artist === seat && !a.sent) : undefined;
  return ad ? setAd(d, ad, { sketch }) : d;
}

export function applyMessage(d: ConArtistsData, from: { seat: string; host: boolean }, msg: ClientMessage, ctx: ActivityCtx): ActivityChange<ConArtistsData> {
  if (d.phase === 'over') return { error: 'This game is over.' };
  const me = d.players.find((p) => p.key === from.seat && !p.gone);
  const ad = d.phase === 'draw' ? undefined : d.ads[d.at];
  switch (msg.t) {
    case 'draw':
    case 'swap': {
      if (d.phase !== 'draw') return { error: 'Drawing is over for tonight.' };
      const mine = me && d.ads.find((a) => a.artist === me.key);
      if (!mine) return { error: 'You’re not playing this game. You can vote on the pieces.' };
      if (mine.sent) return { error: 'You’ve sent your piece already.' };
      if (msg.t === 'draw') return { data: settle(setAd(d, mine, { sketch: msg.sketch, sent: true }), ctx) };
      if (mine.swapped) return { error: 'You can only drop one patron a night.' };
      const [prompt, ...deck] = d.deck;
      if (!prompt) return { error: 'There are no more patrons.' };
      return { data: { ...setAd(d, mine, { prompt, swapped: true, sketch: [] }), deck } };
    }
    case 'pitch': {
      if (d.phase !== 'pitch' || !ad) return { error: 'Time’s up for making up prompts.' };
      if (!me) return { error: 'You’re not playing this game. You can vote on the pieces.' };
      if (ad.artist === me.key) return { error: 'This is your piece. Keep a straight face.' };
      if (ad.pitches[me.key] !== undefined) return { error: 'You’ve sent that one already.' };
      const text = tidyPitch(msg.text);
      if (!gist(text)) return { error: 'Write something first.' };
      // The real one is taken like any other, and nothing says so: openVote leaves it out.
      if (gist(text) !== gist(ad.prompt) && Object.values(ad.pitches).some((t) => gist(t) === gist(text))) return { error: 'Too close to one that’s already in. Try another!' };
      return { data: settle(setAd(d, ad, { pitches: { ...ad.pitches, [me.key]: text } }), ctx) };
    }
    case 'vote': {
      if (d.phase !== 'vote' || !ad) return { error: 'There’s nothing to vote on right now.' };
      if (ad.artist === from.seat) return { error: 'This is your piece. Everyone else votes on it.' };
      const o = ad.options[msg.i];
      if (!o) return { error: 'There’s no such prompt.' };
      if (o.by === from.seat) return { error: 'You made that one up. Pick another.' };
      if (o.struck) return { error: 'The host struck that one.' };
      if (ad.votes[from.seat] === msg.i) return { data: d };
      return { data: settle(setAd(d, ad, { votes: { ...ad.votes, [from.seat]: msg.i } }), ctx) };
    }
    case 'strike': {
      if (!from.host) return { error: 'Only the host can strike a prompt.' };
      if (d.phase !== 'vote' || !ad) return { error: 'There’s no prompt on screen to strike.' };
      const o = ad.options[msg.i];
      if (!o) return { error: 'There’s no such prompt.' };
      // The real one can be struck too: refusing would give it away.
      if (o.struck === msg.on) return { data: d };
      const n = setAd(d, ad, { options: ad.options.map((x) => (x === o ? { ...x, struck: msg.on } : x)) });
      // Anyone who voted for it gets a moment to vote again.
      return { data: { ...n, deadline: Math.max(d.deadline ?? 0, now(ctx) + 8000) } };
    }
    case 'pull': {
      if (!from.host) return { error: 'Only the host can take a piece down.' };
      if (!ad || (d.phase !== 'pitch' && d.phase !== 'vote' && d.phase !== 'reveal')) return { error: 'There’s no piece on screen.' };
      return { data: showAd(setAd(d, ad, { pulled: true }), d.at + 1, ctx) };
    }
    case 'next': {
      if (!from.host) return { error: 'Only the host can move things on.' };
      if (d.phase === 'reveal') return { data: showAd(d, d.at + 1, ctx) };
      if (d.phase === 'report') return { data: startQuarter(d, ctx) };
      return { error: 'That waits for the timer.' };
    }
  }
}

/** The clock ran out: whatever phase it is moves on. */
export function timeout(d: ConArtistsData, ctx: ActivityCtx): ActivityChange<ConArtistsData> | null {
  if (d.deadline === null || now(ctx) < d.deadline) return null;
  switch (d.phase) {
    case 'draw':
      return { data: closeDrawing(d, ctx) };
    case 'pitch':
      return { data: openVote(d, ctx) };
    case 'vote':
      return { data: reveal(d, ctx) };
    case 'reveal':
      return { data: showAd(d, d.at + 1, ctx) };
    case 'report':
      return { data: startQuarter(d, ctx) };
    case 'over':
      return null;
  }
}

/** A player leaves: what they'd drawn still runs, nobody waits for them, and too few left ends it. */
export function leave(d: ConArtistsData, key: string, ctx: ActivityCtx): ActivityChange<ConArtistsData> {
  const p = d.players.find((x) => x.key === key);
  if (!p || p.gone || d.phase === 'over') return { data: d };
  const n: ConArtistsData = { ...d, players: d.players.map((x) => (x === p ? { ...x, gone: true } : x)) };
  if (present(n).length < MIN_PLAYERS) return { data: { ...n, phase: 'over', deadline: null, ended: true } };
  return { data: settle(n, ctx) };
}

export function result(d: ConArtistsData): Result | null {
  if (d.phase !== 'over') return null;
  if (d.ended) return { winners: [] };
  const s = scores(d);
  const here = present(d);
  const top = Math.max(0, ...here.map((p) => s[p.key] ?? 0));
  return { winners: top > 0 ? here.filter((p) => s[p.key] === top).map((p) => p.key) : [] };
}

/** The clearest artist and the best liar of the game. */
function awards(d: ConArtistsData): Award[] {
  const clear = new Map<string, number>();
  const spin = new Map<string, number>();
  for (const ad of allAds(d)) {
    if (!ad.tallied || ad.pulled) continue;
    for (const [, o] of countedVotes(ad)) {
      const [map, who] = o.real ? [clear, ad.artist] : [spin, o.by];
      if (who) map.set(who, (map.get(who) ?? 0) + 1);
    }
  }
  const best = (id: Award['id'], map: Map<string, number>): Award[] => {
    const top = [...map].filter(([k]) => present(d).some((p) => p.key === k)).sort((a, b) => b[1] - a[1])[0];
    return top ? [{ id, who: face(d, top[0]), n: top[1] }] : [];
  };
  return [...best('spin', spin), ...best('clear', clear)];
}

// ---------- What each page sees ----------

function face(d: ConArtistsData, key: string): Face {
  const p = d.players.find((x) => x.key === key)!;
  return { key: p.key, name: p.name, picture: p.picture };
}

function adView(d: ConArtistsData, ad: Ad, seat: string | null): AdView {
  const shown = d.phase === 'reveal';
  const voting = d.phase === 'vote';
  const counted = countedVotes(ad);
  const yours = seat === ad.artist;
  const mine = seat ? ad.votes[seat] : undefined;
  return {
    n: d.at + 1,
    of: d.ads.length,
    artist: face(d, ad.artist),
    sketch: ad.sketch,
    yours,
    yourPitch: (seat && ad.pitches[seat]) || null,
    options:
      voting || shown
        ? ad.options.map((o, i) => ({
            i,
            text: o.text,
            struck: o.struck,
            mine: !!seat && o.by === seat,
            ...(shown && { real: o.real, by: o.by ? face(d, o.by) : null, voters: counted.filter(([, x]) => x === o).map(([v]) => v) }),
          }))
        : null,
    voted: counted.length,
    canVote: voting && !!seat && !yours,
    yourVote: mine !== undefined && !ad.options[mine]?.struck ? mine : null,
    earned: shown ? earnings(d, ad) : null,
  };
}

export function view(d: ConArtistsData, looking: Looking): GameView {
  const seat = looking.seat;
  const me = seat ? d.players.find((p) => p.key === seat) : undefined;
  const playing = !!me && !me.gone;
  const s = scores(d);
  const ad = d.phase === 'pitch' || d.phase === 'vote' || d.phase === 'reveal' ? d.ads[d.at] : undefined;
  const mine = d.phase === 'draw' && playing ? d.ads.find((a) => a.artist === seat) : undefined;
  const isDone = (key: string) => (d.phase === 'draw' ? !!d.ads.find((a) => a.artist === key)?.sent : d.phase === 'pitch' ? ad?.pitches[key] !== undefined : false);
  const handoff = d.phase === 'draw' ? HANDOFF_MS : 0;
  return {
    phase: d.phase,
    quarter: d.quarter,
    quarters: d.settings.quarters,
    settings: d.settings,
    players: d.players.map((p) => ({ ...face(d, p.key), score: s[p.key] ?? 0, gone: p.gone, done: isDone(p.key) })),
    playing,
    audience: !!seat && !me,
    host: !!seat && looking.host.key === seat,
    mine: mine ? { prompt: mine.prompt, sketch: mine.sketch, sent: mine.sent, canSwap: !mine.sent && !mine.swapped } : null,
    ad: ad ? adView(d, ad, seat) : null,
    missed: d.missed,
    wall:
      d.phase === 'over'
        ? allAds(d)
            .filter((a) => a.tallied && !a.pulled)
            .map((a) => ({ quarter: a.quarter, artist: face(d, a.artist), prompt: a.prompt, sketch: a.sketch, found: countedVotes(a).filter(([, o]) => o.real).length }))
        : null,
    awards: d.phase === 'over' && !d.ended ? awards(d) : [],
    timeLeft: d.deadline === null ? null : Math.max(0, d.deadline - handoff - looking.now),
    ended: d.ended,
  };
}
