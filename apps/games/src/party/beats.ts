/**
 * When each thing happens in a game's finale on the TV (Finale.tsx), and how long phones
 * wait before they say who won (PartyPages.tsx). No React, so the tests can check it.
 */

/** The places that get a step on the podium. */
export const PODIUM = 3;

/** What just came up, for a game's sounds: a name on the list, a step of the podium, the drumroll, the winner. */
export type Beat = 'place' | 'step' | 'drum' | 'win';

export interface FinaleBeats {
  /** When each row of the list comes in, in seconds, in the order given: 4th place down, after the winner. */
  rest: number[];
  /** When each step of the podium comes up, by place. Only places somebody has. */
  steps: Partial<Record<number, number>>;
  /** When the drumroll starts, or null without one. */
  drum: number | null;
  /** When the winner comes up, or null when nobody won. */
  win: number | null;
  /** When the podium moves aside for the list, or null when it stays in the middle (or there's none). */
  slide: number | null;
  /** When the awards come in. */
  awards: number;
}

const LEAD = 1;
const STEP = 1.5;
const DRUM = 1.6;
/** How long the winner has before the podium moves, and how long it takes (`.finale-slide` in styles.css). */
const MOMENT = 2;
const SLIDE = 0.8;

/** Everyone's place, from their scores: ties share one, and the next place is skipped (1, 1, 3). */
export function placesOf(scores: readonly number[]): number[] {
  return scores.map((s) => 1 + scores.filter((t) => t > s).length);
}

/**
 * `places` is everyone's. `crowned` is false when nobody won: no podium, just the list.
 * `quick` skips the drumroll, for a game whose winner everyone just watched win.
 */
export function finaleBeats(places: readonly number[], { crowned = true, quick = false }: { crowned?: boolean; quick?: boolean } = {}): FinaleBeats {
  const listed = places.filter((p) => !crowned || p > PODIUM);
  const lead = quick ? 0.6 : LEAD;
  // The list takes 3 seconds at most, however many there are.
  const gap = Math.min(quick ? 0.15 : 0.4, 3 / Math.max(1, listed.length));
  const list = (from: number) => listed.map((_, i) => from + i * gap);
  if (!crowned) return { rest: list(lead), steps: {}, drum: null, win: null, slide: null, awards: lead + listed.length * gap + 0.5 };
  let t = lead;
  const steps: FinaleBeats['steps'] = {};
  for (let p = PODIUM; p > 1; p--) {
    if (!places.includes(p)) continue;
    steps[p] = t;
    t += quick ? 0.5 : STEP;
  }
  const drum = quick ? null : t;
  const win = quick ? t : t + DRUM;
  steps[1] = win;
  // Nobody below the podium shows until the winner's had a moment: who's left would give it away.
  const moment = win + (quick ? 1.2 : MOMENT);
  if (!listed.length) return { rest: [], steps, drum, win, slide: null, awards: moment };
  const after = moment + SLIDE;
  return { rest: list(after), steps, drum, win, slide: moment, awards: after + listed.length * gap + 0.5 };
}

/** How long phones wait to say who won while a TV shows it, in ms: until the winner's up and has had a moment. */
export function finaleHoldMs(places: readonly number[], crowned: boolean): number {
  const { win } = finaleBeats(places, { crowned });
  return win === null ? 0 : Math.round((win + MOMENT + SLIDE) * 1000);
}
