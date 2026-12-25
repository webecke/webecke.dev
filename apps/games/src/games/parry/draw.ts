/**
 * Drawing Parry on a canvas (shared/parry.ts has the rules): the arena, its lanes and gates,
 * the attackers, you with your shield, and the sparks and words when something happens.
 * Its page and Quest's Parry Race both draw with it.
 */
import { GOOD_MS, distance, multiplier, type ParryEvent, type ParryState } from '../../../shared/parry';

/** Unit vectors for up, right, down, left (canvas y grows downward). */
const VEC: readonly [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}
interface Label {
  text: string;
  x: number;
  y: number;
  life: number;
  color: string;
  size: number;
}
/** Effects that live only on the page: sparks, words that float up, screen flashes. */
export interface Fx {
  sparks: Spark[];
  labels: Label[];
  flash: { color: string; life: number } | null;
  /** How far the shield has swung out, after a parry. */
  swing: number;
}

export const freshFx = (): Fx => ({ sparks: [], labels: [], flash: null, swing: 0 });

/** What just happened, as sparks, words and flashes, on an arena `size` across. */
export function effects(f: Fx, events: ParryEvent[], size: number) {
  const gate = gateRadius(size);
  for (const e of events) {
    if (e.type === 'boon') continue;
    const [vx, vy] = VEC[e.dir]!;
    const x = size / 2 + vx * gate;
    const y = size / 2 + vy * gate;
    if (e.type === 'parry') {
      f.swing = 1;
      const color = e.perfect ? '#ffd166' : '#e2e8f0';
      for (let i = 0; i < (e.perfect ? 18 : 9); i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 60 + Math.random() * (e.perfect ? 220 : 120);
        f.sparks.push({ x, y, vx: Math.cos(a) * v + vx * 80, vy: Math.sin(a) * v + vy * 80, life: 1, color });
      }
      f.labels.push({ text: e.perfect ? 'PERFECT' : 'GOOD', x, y: y - 18, life: 1, color, size: e.perfect ? 20 : 16 });
      f.labels.push({ text: `+${e.points}`, x, y: y + 6, life: 1, color: '#ffffff', size: 14 });
    } else if (e.type === 'whiff') {
      f.labels.push({ text: 'Whiff!', x, y: y - 10, life: 1, color: '#94a3b8', size: 15 });
    } else if (e.type === 'hurt') {
      f.flash = { color: '229 72 77', life: 1 };
    } else if (e.type === 'blocked') {
      f.flash = { color: '76 201 240', life: 0.8 };
      f.labels.push({ text: 'Blocked', x, y: y - 10, life: 1, color: '#7dd3fc', size: 16 });
    }
  }
}

/** How far the gates sit from the middle. */
const gateRadius = (size: number) => size * 0.17;

/** Draws the arena: lanes and gates, the attackers, you, and the effects. */
export function draw(el: HTMLCanvasElement | null, s: ParryState, fx: Fx, ms: number) {
  if (!el) return;
  const size = el.clientWidth;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (el.width !== Math.round(size * dpr)) {
    el.width = Math.round(size * dpr);
    el.height = Math.round(size * dpr);
  }
  const c = el.getContext('2d');
  if (!c) return;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const mid = size / 2;
  const gate = gateRadius(size);
  const edge = size * 0.5;
  const dt = ms / 1000;

  // The floor.
  const bg = c.createRadialGradient(mid, mid, 0, mid, mid, size * 0.72);
  bg.addColorStop(0, '#1b2a3f');
  bg.addColorStop(1, '#070d16');
  c.fillStyle = bg;
  c.fillRect(0, 0, size, size);
  c.strokeStyle = 'rgb(255 255 255 / 0.05)';
  c.lineWidth = 1;
  for (let r = gate; r < size; r += size * 0.09) {
    c.beginPath();
    c.arc(mid, mid, r, 0, Math.PI * 2);
    c.stroke();
  }

  // The lanes, lit when something's coming, and a gate across each.
  for (let d = 0; d < 4; d++) {
    const [vx, vy] = VEC[d]!;
    const busy = s.strikes.some((x) => x.dir === d);
    const lane = c.createLinearGradient(mid + vx * gate, mid + vy * gate, mid + vx * edge, mid + vy * edge);
    lane.addColorStop(0, busy ? 'rgb(255 183 3 / 0.22)' : 'rgb(255 255 255 / 0.06)');
    lane.addColorStop(1, 'rgb(255 255 255 / 0)');
    c.fillStyle = lane;
    const w = size * 0.075;
    c.fillRect(vx === 0 ? mid - w : vx > 0 ? mid + gate : 0, vy === 0 ? mid - w : vy > 0 ? mid + gate : 0, vx === 0 ? w * 2 : edge - gate, vy === 0 ? w * 2 : edge - gate);
    // Arrows near the edge show where to tap.
    c.save();
    c.translate(mid + vx * (edge - size * 0.06), mid + vy * (edge - size * 0.06));
    c.rotate(Math.atan2(vy, vx));
    c.fillStyle = 'rgb(255 255 255 / 0.12)';
    c.beginPath();
    c.moveTo(8, 0);
    c.lineTo(-6, -9);
    c.lineTo(-6, 9);
    c.closePath();
    c.fill();
    c.restore();
    // The gate: brighter as the next attacker in this lane nears it.
    const next = s.strikes.filter((x) => x.dir === d).sort((a, b) => a.hitAt - b.hitAt)[0];
    const close = next ? Math.max(0, 1 - Math.abs(next.hitAt - s.t) / (GOOD_MS * 3)) : 0;
    c.strokeStyle = `rgb(255 ${Math.round(255 - 72 * close)} ${Math.round(255 - 252 * close)} / ${0.35 + 0.65 * close})`;
    c.lineWidth = 3 + 3 * close;
    c.lineCap = 'round';
    c.beginPath();
    const gx = mid + vx * gate;
    const gy = mid + vy * gate;
    c.moveTo(gx - vy * size * 0.06, gy - vx * size * 0.06);
    c.lineTo(gx + vy * size * 0.06, gy + vx * size * 0.06);
    c.stroke();
  }

  // The attackers, nearest last so they're on top.
  for (const x of [...s.strikes].sort((a, b) => b.hitAt - a.hitAt)) {
    const [vx, vy] = VEC[x.dir]!;
    const r = gate + distance(x, s.t) * (edge - gate) + (x.kind === 'brute' ? size * 0.03 : size * 0.02);
    const px = mid + vx * r;
    const py = mid + vy * r;
    c.save();
    c.translate(px, py);
    c.rotate(Math.atan2(-vy, -vx));
    const u = size / 100;
    if (x.kind === 'dart') {
      c.fillStyle = '#facc15';
      c.beginPath();
      c.moveTo(3.5 * u, 0);
      c.lineTo(-3 * u, -2.2 * u);
      c.lineTo(-1.8 * u, 0);
      c.lineTo(-3 * u, 2.2 * u);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgb(250 204 21 / 0.4)';
      c.lineWidth = 1.2 * u;
      c.beginPath();
      c.moveTo(-3 * u, 0);
      c.lineTo(-9 * u, 0);
      c.stroke();
    } else if (x.kind === 'brute') {
      c.fillStyle = '#7c3aed';
      roundRect(c, -4.5 * u, -4.5 * u, 9 * u, 9 * u, 2 * u);
      c.fill();
      c.fillStyle = '#c4b5fd';
      c.beginPath();
      c.moveTo(6.5 * u, 0);
      c.lineTo(4 * u, -2.5 * u);
      c.lineTo(4 * u, 2.5 * u);
      c.closePath();
      c.fill();
      for (let i = 0; i < x.hp; i++) {
        c.fillStyle = '#fde68a';
        c.beginPath();
        c.arc(-1.5 * u, (i - (x.hp - 1) / 2) * 3 * u, 1 * u, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      c.fillStyle = '#e5484d';
      c.beginPath();
      c.moveTo(4.5 * u, 0);
      c.lineTo(-2.5 * u, -3.5 * u);
      c.lineTo(-1 * u, 0);
      c.lineTo(-2.5 * u, 3.5 * u);
      c.closePath();
      c.fill();
      c.fillStyle = '#ff9a9e';
      c.beginPath();
      c.arc(-0.6 * u, 0, 1.2 * u, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  // You, with your shield toward the way you last parried.
  const staggered = s.t < s.staggeredUntil;
  const u = size / 100;
  c.fillStyle = 'rgb(0 0 0 / 0.35)';
  c.beginPath();
  c.ellipse(mid, mid + 6 * u, 7 * u, 2.5 * u, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = staggered ? '#94a3b8' : '#ffb703';
  c.beginPath();
  c.arc(mid, mid, 6.5 * u, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgb(255 255 255 / 0.4)';
  c.beginPath();
  c.arc(mid - 2 * u, mid - 2 * u, 2 * u, 0, Math.PI * 2);
  c.fill();
  const [fx0, fy0] = VEC[s.facing]!;
  const reach = 8.5 * u + 2.5 * u * fx.swing;
  c.save();
  c.translate(mid + fx0 * reach, mid + fy0 * reach);
  c.rotate(Math.atan2(fy0, fx0));
  c.fillStyle = s.guard > 0 ? '#38bdf8' : '#e2e8f0';
  roundRect(c, -1.5 * u, -6 * u, 3 * u, 12 * u, 1.5 * u);
  c.fill();
  c.restore();
  fx.swing = Math.max(0, fx.swing - dt * 6);
  if (staggered) {
    c.fillStyle = '#fde68a';
    const a = s.t / 120;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(mid + Math.cos(a + (i * Math.PI * 2) / 3) * 8 * u, mid - 9 * u + Math.sin(a + (i * Math.PI * 2) / 3) * 2 * u, 1.1 * u, 0, Math.PI * 2);
      c.fill();
    }
  }

  // The combo, across the top.
  if (s.combo >= 2) {
    c.textAlign = 'center';
    c.fillStyle = 'rgb(255 255 255 / 0.85)';
    c.font = `700 ${Math.round(size * 0.045)}px Inter, sans-serif`;
    c.fillText(`${s.combo} in a row${multiplier(s.combo) > 1 ? `  ×${multiplier(s.combo)}` : ''}`, mid, size * 0.08);
  }

  // Sparks and words.
  for (const p of fx.sparks) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - dt * 3;
    p.vy *= 1 - dt * 3;
    p.life -= dt * 2.2;
    c.globalAlpha = Math.max(0, p.life);
    c.fillStyle = p.color;
    c.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  fx.sparks = fx.sparks.filter((p) => p.life > 0);
  c.textAlign = 'center';
  for (const l of fx.labels) {
    l.y -= 30 * dt;
    l.life -= dt * 1.4;
    c.globalAlpha = Math.max(0, Math.min(1, l.life * 2));
    c.font = `800 ${l.size}px Inter, sans-serif`;
    c.lineWidth = 4;
    c.strokeStyle = 'rgb(5 16 26 / 0.8)';
    c.strokeText(l.text, l.x, l.y);
    c.fillStyle = l.color;
    c.fillText(l.text, l.x, l.y);
  }
  fx.labels = fx.labels.filter((l) => l.life > 0);
  c.globalAlpha = 1;
  if (fx.flash) {
    const g = c.createRadialGradient(mid, mid, size * 0.25, mid, mid, size * 0.75);
    g.addColorStop(0, `rgb(${fx.flash.color} / 0)`);
    g.addColorStop(1, `rgb(${fx.flash.color} / ${0.55 * fx.flash.life})`);
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    fx.flash.life -= dt * 2.5;
    if (fx.flash.life <= 0) fx.flash = null;
  }
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
