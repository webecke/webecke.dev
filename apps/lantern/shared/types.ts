/** What the page and the Worker both know about: the data, and its limits. */

/** Longest first. */
export const LEVELS = ['year', 'quarter', 'month'] as const;
export type Level = (typeof LEVELS)[number];

export interface Theme {
  id: string;
  level: Level;
  /** '2027', '2027-Q1' or '2027-01'. */
  period: string;
  name: string;
  why: string;
  /** How they'll know it's working. */
  signs: string[];
  startedOn: string;
  endsOn: string;
  closedOn: string | null;
  learned: string;
  createdAt: string;
}

export interface Week {
  /** The Monday. */
  start: string;
  win: string;
  note: string;
  checkedInAt: string | null;
}

export type Outcome = 'yes' | 'some' | 'no';
export type Decision = 'keep' | 'change' | 'drop';

/** Something concrete to do for a focus, once or a few times that week. */
export interface Step {
  id: string;
  body: string;
  /** How many times they planned. */
  times: number;
  /** The date of each time they did it, oldest first. */
  done: string[];
}

export interface Focus {
  id: string;
  weekStart: string;
  /** 0 is the main one; 1 and 2 are extras. */
  position: number;
  body: string;
  /** When and where. */
  plan: string;
  offTheme: boolean;
  touched: boolean;
  steps: Step[];
  /** Weeks in a row it was kept after "not this week". */
  passes: number;
  outcome: Outcome | null;
  decision: Decision | null;
}

export interface Reminder {
  /** 0 is Sunday. */
  day: number;
  hour: number;
}

export interface Passage {
  text: string;
  /** Where it's from: 'Psalm 46:10', a person, or nothing. */
  source: string;
}

/** Something short to read out loud each day. */
export interface Anchor {
  id: string;
  /** One is read every day; several take turns. Never empty. */
  passages: Passage[];
  /** Put away for now. */
  aside: boolean;
}

export interface AnchorReads {
  /** How many days they've been read. Picks whose turn it is; not shown. */
  days: number;
  /** The latest of those days. */
  last: string | null;
}

/** Everything of one person's. Every change answers with it, so the page never drifts. */
export interface Journal {
  themes: Theme[];
  weeks: Week[];
  focuses: Focus[];
  reminder: Reminder | null;
  /** In reading order. */
  anchors: Anchor[];
  anchorReads: AnchorReads;
}

// ---------- What the page sends ----------

export interface StepInput {
  /** When editing a week: the step being kept, with what's done on it. */
  id?: string;
  body: string;
  times: number;
}

export interface FocusInput {
  /** When editing a week: the focus being kept. */
  id?: string;
  /** At a check-in: the focus this carries on from. */
  from?: string;
  body: string;
  plan?: string;
  offTheme?: boolean;
  steps?: StepInput[];
}

export interface ThemeInput {
  level: Level;
  period: string;
  name: string;
  why?: string;
  signs?: string[];
}

export interface WrapInput {
  id: string;
  learned?: string;
  /** Carry it into the next period, start a new one there, or go without. */
  then: 'continue' | 'new' | 'none';
  /** The new one's name. */
  name?: string;
}

export interface CheckInInput {
  win?: string;
  note?: string;
  outcomes: { id: string; outcome: Outcome; decision: Decision }[];
  wraps: WrapInput[];
  /** The week after's focuses, main one first; empty to decide later. */
  next: FocusInput[];
}

export const MAX = { name: 60, why: 400, signs: 3, sign: 140, learned: 600, focuses: 3, body: 140, plan: 140, steps: 5, step: 80, times: 7, win: 600, note: 2000, anchors: 7, passages: 12, passage: 1000, source: 100 } as const;
