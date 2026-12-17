/**
 * Drawing Pulse's ring on a canvas, once a frame: the dark disc, the eight pads, the
 * notes flying out to them, and the bursts when you hit one. It only reads the run; the
 * page decides what happens. Sizes are fractions of the canvas, so it looks the same on a
 * phone and a laptop.
 */
import { LANES, type ChartNote } from '../../../shared/pulse/chart';
import type { Judgement, Run } from '../../../shared/pulse/play';
import { laneAngle } from './pads';

export { laneAt, laneAngle } from './pads';

export const JUDGEMENT_COLORS: Record<Judgement, string> = { perfect: '#ffe27a', great: '#ff7ac8', good: '#6fd3ff', miss: '#8a8aa0' };
export const JUDGEMENT_WORDS: Record<Judgement, string> = { perfect: 'PERFECT', great: 'GREAT', good: 'GOOD', miss: 'MISS' };

/** Where things sit, as fractions of the canvas's side. */
export const RING = 0.4;
const SPAWN = 0.12;
const PAD = 0.075;
const NOTE = 0.052;

export interface Effect {
  lane: number;
  judgement: Judgement;
  /** Seconds early (negative) or late, for FAST/SLOW; null for a miss. */
  offset: number | null;
  /** performance.now() when it happened. */
  at: number;
  pair: boolean;
}

export interface Scene {
  run: Run;
  /** The song's time now, in seconds. */
  t: number;
  /** Seconds a note takes from the middle to the ring. */
  approach: number;
  /** Pads held down right now. */
  pressed: boolean[];
  /** When each pad was last pressed (performance.now()), for its flash. */
  pressedAt: number[];
  effects: Effect[];
  now: number;
  /** Seconds per beat, for the ring's pulse. */
  beat: number;
  /** 0 to 1: how far through the song. */
  progress: number;
  color: string;
  glow: string;
  /** Show the keys on the pads (someone's used a keyboard). */
  keys: string[] | null;
  /** Count down before the song starts (3, 2, 1), or null. */
  countdown: number | null;
}

const fx = (now: number, at: number, ms: number) => Math.max(0, Math.min(1, (now - at) / ms));

function withAlpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
}

export function drawScene(g: CanvasRenderingContext2D, size: number, s: Scene) {
  const c = size / 2;
  const R = RING * size;
  const R0 = SPAWN * size;
  g.clearRect(0, 0, size, size);

  // The disc: dark in light mode and dark mode alike, like an arcade cabinet.
  const bg = g.createRadialGradient(c, c, R0 * 0.5, c, c, size * 0.5);
  bg.addColorStop(0, '#1b1530');
  bg.addColorStop(0.75, '#0e0b1c');
  bg.addColorStop(1, '#07060f');
  g.fillStyle = bg;
  g.beginPath();
  g.arc(c, c, size * 0.495, 0, Math.PI * 2);
  g.fill();

  // The beat: the ring breathes on every beat.
  const beatPhase = s.t > 0 ? (s.t / s.beat) % 1 : 0;
  const pulse = s.t > 0 ? Math.pow(1 - beatPhase, 3) : 0;

  // Spokes, from the middle to each pad.
  g.lineWidth = Math.max(1, size * 0.003);
  for (let l = 0; l < LANES; l++) {
    const a = laneAngle(l);
    g.strokeStyle = s.pressed[l] ? withAlpha(s.glow, 0.45) : 'rgba(255,255,255,0.07)';
    g.beginPath();
    g.moveTo(c + Math.cos(a) * R0, c + Math.sin(a) * R0);
    g.lineTo(c + Math.cos(a) * R, c + Math.sin(a) * R);
    g.stroke();
  }

  // The ring itself, and how far through the song you are around the outside.
  g.strokeStyle = withAlpha(s.color, 0.35 + 0.35 * pulse);
  g.lineWidth = size * (0.006 + 0.004 * pulse);
  g.beginPath();
  g.arc(c, c, R, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.08)';
  g.lineWidth = size * 0.008;
  g.beginPath();
  g.arc(c, c, size * 0.478, 0, Math.PI * 2);
  g.stroke();
  if (s.progress > 0) {
    g.strokeStyle = withAlpha(s.glow, 0.85);
    g.lineCap = 'round';
    g.beginPath();
    g.arc(c, c, size * 0.478, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, s.progress));
    g.stroke();
    g.lineCap = 'butt';
  }

  // The middle, where notes come from.
  g.fillStyle = withAlpha(s.color, 0.12 + 0.12 * pulse);
  g.beginPath();
  g.arc(c, c, R0 * (1 + 0.08 * pulse), 0, Math.PI * 2);
  g.fill();

  // Pads.
  const padR = PAD * size;
  for (let l = 0; l < LANES; l++) {
    const a = laneAngle(l);
    const x = c + Math.cos(a) * R;
    const y = c + Math.sin(a) * R;
    const flash = 1 - fx(s.now, s.pressedAt[l] ?? -1e9, 220);
    const on = s.pressed[l] || flash > 0;
    if (on) {
      const glow = g.createRadialGradient(x, y, padR * 0.3, x, y, padR * 1.9);
      glow.addColorStop(0, withAlpha(s.glow, 0.55 * Math.max(flash, s.pressed[l] ? 0.7 : 0)));
      glow.addColorStop(1, withAlpha(s.glow, 0));
      g.fillStyle = glow;
      g.beginPath();
      g.arc(x, y, padR * 1.9, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = on ? withAlpha(s.color, 0.55) : 'rgba(255,255,255,0.06)';
    g.strokeStyle = on ? '#ffffff' : withAlpha(s.color, 0.8);
    g.lineWidth = size * 0.006;
    g.beginPath();
    g.arc(x, y, padR, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    if (s.keys) {
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.font = `600 ${Math.round(size * 0.032)}px Inter, system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(s.keys[l] ?? '', x, y);
    }
  }

  // Notes. Each is drawn where it is on its way out: from the middle (just appeared) to
  // the ring (now). Holds are a capsule from their start to their end.
  const at = (time: number) => {
    const p = 1 - (time - s.t) / s.approach;
    return R0 + (R - R0) * p;
  };
  const sizeAt = (r: number) => NOTE * size * (0.35 + 0.65 * Math.max(0, Math.min(1, (r - R0) / (R - R0))));
  const { run } = s;
  const notes = run.chart.notes;
  const holding = new Map<number, ChartNote>();
  for (const h of run.holding.values()) holding.set(h.note.id, h.note);
  const pairs = new Map<number, ChartNote[]>();
  const shown: ChartNote[] = [];
  for (let i = Math.max(0, run.cursor - 8); i < notes.length; i++) {
    const n = notes[i]!;
    if (n.time - s.approach > s.t) break;
    const decided = run.done.get(n.id);
    if (decided && decided.judgement !== 'miss') continue;
    // A miss fades out; after a pause the song goes back a little, and it stays gone.
    if (decided && (s.t - decided.at > 0.25 || s.t < decided.at)) continue;
    if (n.end + 0.3 < s.t && !holding.has(n.id)) continue;
    shown.push(n);
    if (n.pair && !decided) {
      const k = Math.round(n.time * 1000);
      pairs.set(k, [...(pairs.get(k) ?? []), n]);
    }
  }

  // A pair: a gold arc joining its two notes, so you know to hit both.
  for (const ps of pairs.values()) {
    if (ps.length < 2) continue;
    const r = Math.min(R, at(ps[0]!.time));
    if (r < R0) continue;
    const a0 = laneAngle(ps[0]!.lane);
    const a1 = laneAngle(ps[1]!.lane);
    let d = a1 - a0;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    g.strokeStyle = 'rgba(255,214,102,0.45)';
    g.lineWidth = size * 0.006;
    g.beginPath();
    g.arc(c, c, r, a0, a0 + d, d < 0);
    g.stroke();
  }

  for (const n of shown) {
    const a = laneAngle(n.lane);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const missed = run.done.get(n.id)?.judgement === 'miss';
    const held = holding.has(n.id);
    let rHead = held ? R : at(n.time);
    if (rHead < R0) continue;
    const fade = missed ? Math.max(0, 1 - (s.t - (run.done.get(n.id)!.at ?? s.t)) / 0.25) : 1;
    rHead = Math.min(rHead, size * 0.5);
    const base = n.pair ? '#ffd166' : s.color;
    const w = sizeAt(Math.min(rHead, R));
    if (n.kind === 'hold') {
      const rTail = Math.max(R0, Math.min(R, at(n.end)));
      const tailW = sizeAt(rTail);
      g.strokeStyle = withAlpha(missed ? '#8a8aa0' : base, (held ? 0.9 : 0.6) * fade);
      g.lineCap = 'round';
      g.lineWidth = Math.min(w, tailW) * 1.3;
      g.beginPath();
      g.moveTo(c + cos * rTail, c + sin * rTail);
      g.lineTo(c + cos * Math.min(rHead, R), c + sin * Math.min(rHead, R));
      g.stroke();
      g.lineCap = 'butt';
      g.strokeStyle = withAlpha('#ffffff', 0.5 * fade);
      g.lineWidth = Math.max(1, size * 0.003);
      g.beginPath();
      g.arc(c + cos * rTail, c + sin * rTail, tailW * 0.5, 0, Math.PI * 2);
      g.stroke();
    }
    const x = c + cos * rHead;
    const y = c + sin * rHead;
    g.fillStyle = withAlpha(missed ? '#8a8aa0' : base, fade);
    g.strokeStyle = withAlpha('#ffffff', 0.9 * fade);
    g.lineWidth = Math.max(1.5, size * 0.005);
    g.beginPath();
    if (n.kind === 'hold') {
      // A hold's head is a diamond, so it reads as different from a tap.
      g.moveTo(x + cos * w, y + sin * w);
      g.lineTo(x - sin * w, y + cos * w);
      g.lineTo(x - cos * w, y - sin * w);
      g.lineTo(x + sin * w, y - cos * w);
      g.closePath();
    } else {
      g.arc(x, y, w, 0, Math.PI * 2);
    }
    g.fill();
    g.stroke();
  }

  // Bursts where notes were hit, and the word for how well.
  const last = s.effects[s.effects.length - 1];
  for (const e of s.effects) {
    const age = fx(s.now, e.at, 420);
    if (age >= 1 || e.judgement === 'miss') continue;
    const a = laneAngle(e.lane);
    const x = c + Math.cos(a) * R;
    const y = c + Math.sin(a) * R;
    const col = JUDGEMENT_COLORS[e.judgement];
    g.strokeStyle = withAlpha(col, 1 - age);
    g.lineWidth = size * 0.01 * (1 - age);
    g.beginPath();
    g.arc(x, y, padR * (1 + age * 1.2), 0, Math.PI * 2);
    g.stroke();
    // Sparks flying out from the ring.
    g.fillStyle = withAlpha(col, 1 - age);
    const sparks = e.judgement === 'perfect' ? 8 : 5;
    for (let k = 0; k < sparks; k++) {
      const sa = a + ((k - (sparks - 1) / 2) * 0.35) + (e.pair ? 0.1 : 0);
      const dist = padR * (0.8 + age * 2.2);
      g.beginPath();
      g.arc(x + Math.cos(sa) * dist, y + Math.sin(sa) * dist, size * 0.006 * (1 - age), 0, Math.PI * 2);
      g.fill();
    }
  }
  for (const e of s.effects) {
    const age = fx(s.now, e.at, 520);
    if (age >= 1) continue;
    const a = laneAngle(e.lane);
    const r = R - padR * 1.7 - age * size * 0.02;
    const x = c + Math.cos(a) * r;
    const y = c + Math.sin(a) * r;
    g.globalAlpha = 1 - age * age;
    g.fillStyle = JUDGEMENT_COLORS[e.judgement];
    g.font = `800 ${Math.round(size * 0.034)}px "Space Grotesk", Inter, system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(JUDGEMENT_WORDS[e.judgement], x, y);
    if (e === last && e.offset !== null && e.judgement !== 'perfect') {
      g.font = `600 ${Math.round(size * 0.022)}px Inter, system-ui, sans-serif`;
      g.fillStyle = e.offset < 0 ? '#6fd3ff' : '#ff9a6b';
      g.fillText(e.offset < 0 ? 'FAST' : 'SLOW', x, y + size * 0.03);
    }
    g.globalAlpha = 1;
  }

  // The middle: the combo, or the countdown.
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (s.countdown !== null) {
    g.fillStyle = '#ffffff';
    g.font = `800 ${Math.round(size * 0.1)}px "Space Grotesk", Inter, system-ui, sans-serif`;
    g.fillText(String(s.countdown), c, c);
  } else if (run.combo >= 3) {
    g.fillStyle = '#ffffff';
    g.font = `800 ${Math.round(size * (0.06 + 0.008 * pulse))}px "Space Grotesk", Inter, system-ui, sans-serif`;
    g.fillText(String(run.combo), c, c - size * 0.012);
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.font = `600 ${Math.round(size * 0.02)}px Inter, system-ui, sans-serif`;
    g.fillText('COMBO', c, c + size * 0.035);
  }
}
