/**
 * Rounds' rules: a case is a chain of decision cards, each with two choices. A choice
 * moves four meters (stability, time, trust, resources, each 0–100); a meter reaching 0
 * or 100 ends the case. A choice can jump to a branch card with `next`; otherwise play
 * goes to the next card in the list that isn't a branch. No React.
 *
 * Cases are JSON (shared/rounds/cases/), so they can be written without touching code;
 * validateCase checks one, for the built-in cases (a test) and for cases people paste in.
 */

export const METERS = ['stability', 'time', 'trust', 'resources'] as const;
export type Meter = (typeof METERS)[number];
export type Meters = Record<Meter, number>;

export const METER_INFO: Record<Meter, { name: string; full: string; low: string; high: string }> = {
  stability: {
    name: 'Stability',
    full: 'Patient stability',
    low: 'The patient decompensated. A code is called, and the case is over.',
    high: 'Overtreated: you pushed so hard that the treatment itself caused harm.',
  },
  time: {
    name: 'Time',
    full: 'Time',
    low: 'The window closed. The delays cost tissue that will not come back.',
    high: 'Rushed: you moved so fast that safety checks were skipped and something was missed.',
  },
  trust: {
    name: 'Trust',
    full: 'Patient trust',
    low: 'The patient and family lost faith in the team and left against medical advice.',
    high: 'Over-promised: you told them what they wanted to hear instead of the truth.',
  },
  resources: {
    name: 'Resources',
    full: 'Hospital resources',
    low: 'The department is tapped out: no beds, no scanner, no staff for the next patient.',
    high: 'Hoarding: you held back tests and help that the patient actually needed.',
  },
};

export const VERDICTS = {
  best: { label: 'Best call', score: 1 },
  okay: { label: 'Acceptable', score: 0.5 },
  wrong: { label: 'Not indicated', score: 0 },
  dangerous: { label: 'Dangerous', score: 0 },
} as const;
export type Verdict = keyof typeof VERDICTS;

export const DEFAULT_START: Meters = { stability: 50, time: 70, trust: 60, resources: 60 };
/** The share of best calls, on a finished case, that masters its diagnosis. */
export const MASTERY = 0.8;
/** How many patients a shift strings together. */
export const SHIFT_SIZE = 3;

export type Side = 'left' | 'right';

export interface Choice {
  label: string;
  verdict: Verdict;
  effects?: Partial<Meters>;
  /** Shown at the top of the next card. */
  outcome?: string;
  /** The debrief's explanation. */
  why: string;
  /** A card id to jump to, or 'end'. */
  next?: string;
}

export interface CaseCard {
  id: string;
  scene?: string;
  /** A portrait preset, or a key in the case's `cast`. */
  speaker?: string;
  name?: string;
  text: string;
  prompt?: string;
  /** What the card's numbers and terms mean, behind its info button. */
  info?: InfoNote[];
  /** Skipped in the list's order; reached only through a choice's `next`. */
  branch?: boolean;
  left: Choice;
  right: Choice;
}

/** One term on a card (a vital sign, a test, a word) and what it means. */
export interface InfoNote {
  term: string;
  text: string;
}

/** How a portrait looks: a preset's name plus any of its parts (see src/games/rounds/art.tsx). */
export interface CastMember {
  preset?: string;
  skin?: string;
  hair?: string;
  hairStyle?: string;
  capColor?: string;
  top?: string;
  topColor?: string;
  extras?: string[];
  mood?: string;
  bg?: string;
}

export interface RoundsCase {
  id: string;
  /** The presenting complaint: what shows before the diagnosis is revealed. */
  title: string;
  diagnosis: string;
  tier?: number;
  /** Locked until this many diagnoses are mastered, or these ones are. */
  unlock?: { mastered?: number; diagnoses?: string[] };
  patient?: string;
  summary?: string;
  start?: Partial<Meters>;
  cast?: Record<string, CastMember>;
  /** Text for a meter running out, keyed `<meter>_low` or `<meter>_high`. */
  endings?: Record<string, string>;
  /** The last card's text when the case is finished. */
  closing?: string;
  cards: CaseCard[];
  teaching?: string[];
  table?: { caption?: string; columns: string[]; rows: string[][] };
  tieins?: { mcat?: string[]; ems?: string[] };
}

export interface Step {
  cardId: string;
  side: Side;
}

export type Breach = { meter: Meter; side: 'low' | 'high' };
export type Ending = Breach | 'complete';

/** What's wrong with a case, as sentences; empty when it's fine to play. */
export function validateCase(c: unknown): string[] {
  const e: string[] = [];
  if (!isObject(c)) return ['A case must be a JSON object.'];
  for (const k of ['id', 'title', 'diagnosis']) {
    if (typeof c[k] !== 'string' || !(c[k] as string).trim()) e.push(`Missing text field "${k}".`);
  }
  const cards = c.cards;
  if (!Array.isArray(cards) || !cards.length) return [...e, '"cards" must be a non-empty array.'];
  const ids = new Set<string>();
  cards.forEach((k: unknown, i) => {
    const at = `Card ${i + 1}${isObject(k) && typeof k.id === 'string' && k.id ? ` ("${k.id}")` : ''}`;
    if (!isObject(k)) return void e.push(`${at} is not an object.`);
    if (typeof k.id !== 'string' || !k.id) e.push(`${at} needs an "id".`);
    else if (ids.has(k.id)) e.push(`${at}: the id is used twice.`);
    else ids.add(k.id);
    if (typeof k.text !== 'string' || !k.text) e.push(`${at} needs "text".`);
    if (k.info !== undefined) {
      if (!Array.isArray(k.info)) e.push(`${at}: "info" must be a list of {"term", "text"}.`);
      else
        k.info.forEach((n: unknown, j) => {
          if (!isObject(n) || typeof n.term !== 'string' || !n.term.trim() || typeof n.text !== 'string' || !n.text.trim())
            e.push(`${at}, info ${j + 1}: needs a "term" and its "text".`);
        });
    }
    for (const s of ['left', 'right'] as const) {
      const ch = k[s];
      if (!isObject(ch)) {
        e.push(`${at} needs a "${s}" choice.`);
        continue;
      }
      if (typeof ch.label !== 'string' || !ch.label) e.push(`${at}, ${s}: needs a "label".`);
      if (typeof ch.verdict !== 'string' || !Object.hasOwn(VERDICTS, ch.verdict)) e.push(`${at}, ${s}: "verdict" must be one of ${Object.keys(VERDICTS).join(', ')}.`);
      if (typeof ch.why !== 'string' || !ch.why) e.push(`${at}, ${s}: needs "why" (the debrief explanation).`);
      if (ch.effects !== undefined) {
        if (!isObject(ch.effects)) e.push(`${at}, ${s}: "effects" must be an object.`);
        else
          for (const [m, v] of Object.entries(ch.effects)) {
            if (!(METERS as readonly string[]).includes(m)) e.push(`${at}, ${s}: unknown meter "${m}" (use ${METERS.join(', ')}).`);
            else if (typeof v !== 'number' || !Number.isFinite(v)) e.push(`${at}, ${s}: the effect on ${m} must be a number.`);
          }
      }
    }
  });
  for (const k of cards) {
    if (!isObject(k)) continue;
    for (const s of ['left', 'right'] as const) {
      const ch = k[s];
      const n = isObject(ch) ? ch.next : undefined;
      if (n !== undefined && n !== 'end' && (typeof n !== 'string' || !ids.has(n))) e.push(`Card "${String(k.id)}", ${s}: next "${String(n)}" matches no card id.`);
    }
  }
  if (!cards.some((k: unknown) => isObject(k) && !k.branch)) e.push('At least one card must not be a branch card.');
  if (c.unlock !== undefined && !isObject(c.unlock)) e.push('"unlock" must be an object, such as {"mastered": 2}.');
  return e;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function startMeters(c: RoundsCase, carriedResources?: number): Meters {
  const m = { ...DEFAULT_START, ...c.start };
  // A shift carries the hospital's resources from patient to patient, within reason.
  if (carriedResources !== undefined) m.resources = Math.max(25, Math.min(75, carriedResources));
  return m;
}

export const firstCard = (c: RoundsCase): CaseCard => c.cards.find((k) => !k.branch)!;
export const cardById = (c: RoundsCase, id: string): CaseCard | undefined => c.cards.find((k) => k.id === id);

/** The card after a choice, or null when the case is over. */
export function nextCardId(c: RoundsCase, card: CaseCard, choice: Choice): string | null {
  if (choice.next) return choice.next === 'end' ? null : choice.next;
  const i = c.cards.indexOf(card);
  for (let j = i + 1; j < c.cards.length; j++) if (!c.cards[j]!.branch) return c.cards[j]!.id;
  return null;
}

export function applyEffects(m: Meters, eff: Partial<Meters> | undefined): Meters {
  const out = { ...m };
  if (eff) for (const k of METERS) if (eff[k]) out[k] = Math.max(0, Math.min(100, out[k] + eff[k]!));
  return out;
}

export function breached(m: Meters): Breach | null {
  for (const k of METERS) {
    if (m[k] <= 0) return { meter: k, side: 'low' };
    if (m[k] >= 100) return { meter: k, side: 'high' };
  }
  return null;
}

export function endingText(c: RoundsCase, b: Breach): string {
  return c.endings?.[`${b.meter}_${b.side}`] ?? METER_INFO[b.meter][b.side];
}

/** The better of a card's two choices: the one the debrief shows for a card not reached. */
export function bestChoice(card: CaseCard): Choice {
  return VERDICTS[card.left.verdict].score >= VERDICTS[card.right.verdict].score ? card.left : card.right;
}

/** The share of best calls (best 1, acceptable 0.5, the rest 0). */
export function score(c: RoundsCase, history: Step[]): number {
  if (!history.length) return 0;
  return history.reduce((s, h) => s + VERDICTS[cardById(c, h.cardId)![h.side].verdict].score, 0) / history.length;
}

/** One case being played. */
export interface CaseRun {
  caseId: string;
  cardId: string;
  meters: Meters;
  history: Step[];
  /** The last choice's outcome, shown on the next card. */
  outcome: string | null;
  ended: Ending | null;
}

export function startRun(c: RoundsCase, carriedResources?: number): CaseRun {
  return { caseId: c.id, cardId: firstCard(c).id, meters: startMeters(c, carriedResources), history: [], outcome: null, ended: null };
}

/** The run after choosing a side of the current card. */
export function choose(c: RoundsCase, run: CaseRun, side: Side): CaseRun {
  if (run.ended) return run;
  const card = cardById(c, run.cardId)!;
  const ch = card[side];
  const meters = applyEffects(run.meters, ch.effects);
  const history = [...run.history, { cardId: card.id, side }];
  const b = breached(meters);
  const next = b ? null : nextCardId(c, card, ch);
  return { ...run, meters, history, outcome: ch.outcome ?? null, cardId: next ?? run.cardId, ended: b ?? (next ? null : 'complete') };
}

/** What a person has done, kept on the phone. */
export interface Progress {
  cases: Record<string, { attempts: number; completions: number; best: number }>;
  diagnoses: Record<string, { attempts: number; best: number; mastered: boolean }>;
}

export const emptyProgress = (): Progress => ({ cases: {}, diagnoses: {} });

export function masteredCount(p: Progress): number {
  return Object.values(p.diagnoses).filter((d) => d.mastered).length;
}

export function isUnlocked(c: RoundsCase, p: Progress): boolean {
  const u = c.unlock;
  if (!u) return true;
  if (u.mastered !== undefined && masteredCount(p) < u.mastered) return false;
  if (u.diagnoses && !u.diagnoses.every((d) => p.diagnoses[d]?.mastered)) return false;
  return true;
}

export function unlockText(c: RoundsCase): string {
  const u = c.unlock ?? {};
  const parts: string[] = [];
  if (u.mastered !== undefined) parts.push(`master ${u.mastered} diagnos${u.mastered === 1 ? 'is' : 'es'}`);
  if (u.diagnoses?.length) parts.push(`master ${u.diagnoses.join(' and ')}`);
  return parts.length ? `Unlocks when you ${parts.join(', and ')}` : 'Locked';
}

/** Progress after a finished (or ended) case, and whether it newly mastered its diagnosis. */
export function record(p: Progress, c: RoundsCase, run: CaseRun): { progress: Progress; score: number; newlyMastered: boolean } {
  const s = score(c, run.history);
  const complete = run.ended === 'complete';
  const pc = p.cases[c.id] ?? { attempts: 0, completions: 0, best: 0 };
  const pd = p.diagnoses[c.diagnosis] ?? { attempts: 0, best: 0, mastered: false };
  const masters = complete && s >= MASTERY;
  return {
    score: s,
    newlyMastered: masters && !pd.mastered,
    progress: {
      cases: { ...p.cases, [c.id]: { attempts: pc.attempts + 1, completions: pc.completions + (complete ? 1 : 0), best: complete ? Math.max(pc.best, s) : pc.best } },
      diagnoses: { ...p.diagnoses, [c.diagnosis]: { attempts: pd.attempts + 1, best: complete ? Math.max(pd.best, s) : pd.best, mastered: pd.mastered || masters } },
    },
  };
}

/** A shift's cases: unlocked ones, unmastered first, each part shuffled. */
export function pickShift(cases: RoundsCase[], p: Progress, random: () => number): string[] {
  const shuffle = <T,>(a: T[]) => a.map((x) => [random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const open = cases.filter((c) => isUnlocked(c, p));
  const fresh = shuffle(open.filter((c) => !p.diagnoses[c.diagnosis]?.mastered));
  const done = shuffle(open.filter((c) => p.diagnoses[c.diagnosis]?.mastered));
  return [...fresh, ...done].slice(0, SHIFT_SIZE).map((c) => c.id);
}

/** Every way through a case (for tests): each path's choices, meters and ending. */
export function explore(c: RoundsCase, limit = 20000): { history: Step[]; meters: Meters; end: Ending }[] {
  const out: { history: Step[]; meters: Meters; end: Ending }[] = [];
  const go = (run: CaseRun) => {
    for (const side of ['left', 'right'] as const) {
      if (out.length >= limit) return;
      const r = choose(c, run, side);
      if (r.ended) out.push({ history: r.history, meters: r.meters, end: r.ended });
      else if (r.history.length > 80) throw new Error(`${c.id} loops`);
      else go(r);
    }
  };
  go(startRun(c));
  return out;
}
