/**
 * Drawing Spell Slinger on a canvas (shared/slinger.ts has the rules): the night field, the
 * creatures and their runes, you with your staff, the rune being drawn, and the bolts,
 * sparks and words when something happens. Its page and Quest's Slinger Race both draw with it.
 */
import { FIELD_H, FIELD_W, MAGE, REACH, RUNE_NAMES, canCast, type Point, type Rune, type SlingerEvent, type SlingerState } from '../../../shared/slinger';

export const RUNE_COLORS: Record<Rune, string> = { line: '#ff7a45', circle: '#4cc9f0', vee: '#ffd166' };

interface Bolt {
  x: number;
  y: number;
  color: string;
  life: number;
}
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
export interface Fx {
  bolts: Bolt[];
  sparks: Spark[];
  labels: Label[];
  flash: { color: string; life: number } | null;
  /** The color of the staff's orb: the last rune cast. */
  orb: string;
  /** The stroke being drawn, in field units. */
  trail: Point[];
  stars: { x: number; y: number; r: number }[];
}

export const freshFx = (): Fx => ({
  bolts: [],
  sparks: [],
  labels: [],
  flash: null,
  orb: '#c4b5fd',
  trail: [],
  stars: Array.from({ length: 50 }, () => ({ x: Math.random() * FIELD_W, y: Math.random() * FIELD_H * 0.8, r: Math.random() * 1.6 + 0.4 })),
});

/** What just happened, as bolts, sparks, words and flashes. */
export function effects(f: Fx, events: SlingerEvent[]) {
  for (const e of events) {
    if (e.type === 'cast') f.orb = e.rune === 'nova' ? '#f0abfc' : RUNE_COLORS[e.rune];
    if (e.type === 'cast' && e.hits > 1) f.labels.push({ text: `×${e.hits}`, x: MAGE.x, y: MAGE.y - 120, life: 1, color: '#ffffff', size: 34 });
    if (e.type === 'strip') {
      const color = RUNE_COLORS[e.rune];
      f.bolts.push({ x: e.x, y: e.y, color, life: 1 });
      for (let i = 0; i < (e.killed ? 22 : 8); i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 60 + Math.random() * (e.killed ? 260 : 140);
        f.sparks.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color: e.killed && i % 2 ? '#ffffff' : color });
      }
      f.labels.push({ text: `+${e.points}`, x: e.x, y: e.y - 40, life: 1, color: '#ffffff', size: e.killed ? 26 : 20 });
    }
    if (e.type === 'misfire') f.labels.push({ text: `${RUNE_NAMES[e.rune]} missed!`, x: MAGE.x, y: MAGE.y - 110, life: 1.2, color: '#94a3b8', size: 26 });
    if (e.type === 'hurt') f.flash = { color: '229 72 77', life: 1 };
    if (e.type === 'blocked') {
      f.flash = { color: '76 201 240', life: 0.8 };
      f.labels.push({ text: 'Warded', x: MAGE.x, y: MAGE.y - 110, life: 1, color: '#7dd3fc', size: 26 });
    }
    if (e.type === 'cleared') f.labels.push({ text: `Wave ${e.wave} cleared!`, x: FIELD_W / 2, y: FIELD_H * 0.4, life: 1.5, color: '#ffd166', size: 40 });
  }
}

/** A rune's shape on the canvas, centered on (x, y), `r` from middle to edge. */
function runePath(c: CanvasRenderingContext2D, rune: Rune, x: number, y: number, r: number) {
  c.beginPath();
  if (rune === 'line') {
    c.moveTo(x - r, y);
    c.lineTo(x + r, y);
  } else if (rune === 'circle') c.arc(x, y, r * 0.8, 0, Math.PI * 2);
  else {
    c.moveTo(x - r * 0.8, y - r * 0.7);
    c.lineTo(x, y + r * 0.7);
    c.lineTo(x + r * 0.8, y - r * 0.7);
  }
}

export function draw(el: HTMLCanvasElement | null, s: SlingerState, fx: Fx, ms: number) {
  if (!el) return;
  const cssW = el.clientWidth;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (el.width !== Math.round(cssW * dpr)) {
    el.width = Math.round(cssW * dpr);
    el.height = Math.round(el.clientHeight * dpr);
  }
  const c = el.getContext('2d');
  if (!c) return;
  const k = el.width / FIELD_W;
  c.setTransform(k, 0, 0, k, 0, 0);
  const dt = ms / 1000;
  const t = performance.now() / 1000;

  // Night sky over a dark field.
  const sky = c.createLinearGradient(0, 0, 0, FIELD_H);
  sky.addColorStop(0, '#120b2e');
  sky.addColorStop(0.65, '#1a1240');
  sky.addColorStop(1, '#0b1a2b');
  c.fillStyle = sky;
  c.fillRect(0, 0, FIELD_W, FIELD_H);
  for (const st of fx.stars) {
    c.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.5 + st.x);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(st.x, st.y, st.r, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;

  // The circle of warding around you: cross it and they hit you.
  c.strokeStyle = 'rgb(196 181 253 / 0.25)';
  c.setLineDash([10, 12]);
  c.lineWidth = 3;
  c.beginPath();
  c.arc(MAGE.x, MAGE.y, REACH + 20, Math.PI, Math.PI * 2);
  c.stroke();
  c.setLineDash([]);
  const glow = c.createRadialGradient(MAGE.x, MAGE.y, 0, MAGE.x, MAGE.y, 180);
  glow.addColorStop(0, 'rgb(167 139 250 / 0.25)');
  glow.addColorStop(1, 'rgb(167 139 250 / 0)');
  c.fillStyle = glow;
  c.fillRect(MAGE.x - 180, MAGE.y - 180, 360, 360);

  // Creatures, furthest first.
  for (const cr of [...s.creatures].sort((a, b) => a.y - b.y)) {
    const bob = Math.sin(t * 6 + cr.id) * 3;
    c.fillStyle = 'rgb(0 0 0 / 0.35)';
    c.beginPath();
    c.ellipse(cr.x, cr.y + 26, 22, 6, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#3b2a5c';
    c.beginPath();
    c.arc(cr.x, cr.y + bob, 24, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#4c3a75';
    c.beginPath();
    c.moveTo(cr.x - 20, cr.y - 12 + bob);
    c.lineTo(cr.x - 14, cr.y - 34 + bob);
    c.lineTo(cr.x - 6, cr.y - 18 + bob);
    c.moveTo(cr.x + 20, cr.y - 12 + bob);
    c.lineTo(cr.x + 14, cr.y - 34 + bob);
    c.lineTo(cr.x + 6, cr.y - 18 + bob);
    c.fill();
    c.fillStyle = '#fde047';
    c.beginPath();
    c.arc(cr.x - 8, cr.y + 2 + bob, 4.5, 0, Math.PI * 2);
    c.arc(cr.x + 8, cr.y + 2 + bob, 4.5, 0, Math.PI * 2);
    c.fill();
    // Its runes: the front one big, the rest in a row behind it.
    cr.runes.forEach((rune, i) => {
      const front = i === 0;
      const size = front ? 22 : 13;
      const x = front ? cr.x : cr.x + 30 + (i - 1) * 24;
      const y = front ? cr.y - 50 + bob : cr.y - 44 + bob;
      c.fillStyle = front ? 'rgb(10 6 24 / 0.85)' : 'rgb(10 6 24 / 0.6)';
      c.beginPath();
      c.arc(x, y, size + 6, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = RUNE_COLORS[rune];
      c.lineWidth = front ? 5 : 3.5;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      if (front) {
        c.shadowColor = RUNE_COLORS[rune];
        c.shadowBlur = 12;
      }
      runePath(c, rune, x, y, size * 0.75);
      c.stroke();
      c.shadowBlur = 0;
    });
  }

  // You: robe, hat, and a staff whose orb glows with your last spell.
  const dazed = s.phase === 'play' && !canCast(s);
  const { x: mx, y: my } = MAGE;
  c.fillStyle = 'rgb(0 0 0 / 0.4)';
  c.beginPath();
  c.ellipse(mx, my + 50, 40, 10, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = dazed ? '#64748b' : '#6d28d9';
  c.beginPath();
  c.moveTo(mx - 36, my + 50);
  c.lineTo(mx, my - 20);
  c.lineTo(mx + 36, my + 50);
  c.closePath();
  c.fill();
  c.fillStyle = '#f2d1b3';
  c.beginPath();
  c.arc(mx, my - 22, 15, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = dazed ? '#475569' : '#4c1d95';
  c.beginPath();
  c.moveTo(mx - 26, my - 28);
  c.lineTo(mx + 6, my - 82);
  c.lineTo(mx + 26, my - 28);
  c.closePath();
  c.fill();
  c.strokeStyle = '#8b5a2b';
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(mx + 42, my + 48);
  c.lineTo(mx + 42, my - 50);
  c.stroke();
  c.shadowColor = fx.orb;
  c.shadowBlur = 24;
  c.fillStyle = fx.orb;
  c.beginPath();
  c.arc(mx + 42, my - 58, 11, 0, Math.PI * 2);
  c.fill();
  c.shadowBlur = 0;
  if (dazed) {
    c.fillStyle = '#fde68a';
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + (i * Math.PI * 2) / 3;
      c.beginPath();
      c.arc(mx + Math.cos(a) * 26, my - 92 + Math.sin(a) * 6, 4, 0, Math.PI * 2);
      c.fill();
    }
  }

  // Bolts from the orb to whatever they hit.
  for (const b of fx.bolts) {
    c.globalAlpha = Math.max(0, b.life);
    c.strokeStyle = b.color;
    c.shadowColor = b.color;
    c.shadowBlur = 16;
    c.lineWidth = 5 * b.life + 1;
    c.beginPath();
    c.moveTo(mx + 42, my - 58);
    const mxp = (mx + 42 + b.x) / 2 + Math.sin(b.life * 20) * 18;
    c.quadraticCurveTo(mxp, (my - 58 + b.y) / 2, b.x, b.y);
    c.stroke();
    b.life -= dt * 4;
  }
  c.shadowBlur = 0;
  fx.bolts = fx.bolts.filter((b) => b.life > 0);

  for (const p of fx.sparks) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - dt * 2.5;
    p.vy *= 1 - dt * 2.5;
    p.life -= dt * 1.8;
    c.globalAlpha = Math.max(0, p.life);
    c.fillStyle = p.color;
    c.fillRect(p.x - 3, p.y - 3, 6, 6);
  }
  fx.sparks = fx.sparks.filter((p) => p.life > 0);

  // The rune being drawn.
  if (fx.trail.length > 1) {
    c.globalAlpha = 1;
    c.strokeStyle = '#f5f3ff';
    c.shadowColor = '#c4b5fd';
    c.shadowBlur = 18;
    c.lineWidth = 8;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(fx.trail[0]!.x, fx.trail[0]!.y);
    for (const p of fx.trail) c.lineTo(p.x, p.y);
    c.stroke();
    c.shadowBlur = 0;
  }

  c.textAlign = 'center';
  for (const l of fx.labels) {
    l.y -= 50 * dt;
    l.life -= dt * 1.2;
    c.globalAlpha = Math.max(0, Math.min(1, l.life * 2));
    c.font = `800 ${l.size}px Inter, sans-serif`;
    c.lineWidth = 6;
    c.strokeStyle = 'rgb(10 6 24 / 0.85)';
    c.strokeText(l.text, l.x, l.y);
    c.fillStyle = l.color;
    c.fillText(l.text, l.x, l.y);
  }
  fx.labels = fx.labels.filter((l) => l.life > 0);
  c.globalAlpha = 1;

  if (fx.flash) {
    const g = c.createRadialGradient(FIELD_W / 2, FIELD_H / 2, FIELD_W * 0.3, FIELD_W / 2, FIELD_H / 2, FIELD_H * 0.65);
    g.addColorStop(0, `rgb(${fx.flash.color} / 0)`);
    g.addColorStop(1, `rgb(${fx.flash.color} / ${0.55 * fx.flash.life})`);
    c.fillStyle = g;
    c.fillRect(0, 0, FIELD_W, FIELD_H);
    fx.flash.life -= dt * 2.5;
    if (fx.flash.life <= 0) fx.flash = null;
  }
}
