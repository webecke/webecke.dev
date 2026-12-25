/**
 * Drawing Tiles on a canvas (shared/tiles.ts has the rules): the keys, the hit fades, the
 * wrong-tap flashes and ripples, the shake. Its page and Quest's Tiles Race both draw with it.
 */
import { LANES, VISIBLE_ROWS, level, rowBottom, speed, type TilesState } from '../../../shared/tiles';

interface Flash {
  lane: number;
  row: number;
  life: number;
  color: string;
}
interface Ripple {
  x: number;
  y: number;
  life: number;
}
export interface Fx {
  flashes: Flash[];
  ripples: Ripple[];
  /** When each hit tile turned, for its fade. */
  hitAt: Map<number, number>;
  shake: number;
  heal: number;
}
export const freshFx = (): Fx => ({ flashes: [], ripples: [], hitAt: new Map(), shake: 0, heal: 0 });

const INK = '#1d1a2b';
const IVORY = '#fbf8f1';

export function draw(el: HTMLCanvasElement | null, s: TilesState, fx: Fx, ms: number, now: number) {
  if (!el) return;
  const w = el.clientWidth;
  const h = el.clientHeight;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
  }
  const c = el.getContext('2d');
  if (!c) return;
  const dt = ms / 1000;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const shake = fx.shake > 0 ? Math.sin(now / 18) * 6 * fx.shake : 0;
  fx.shake = Math.max(0, fx.shake - dt * 3);
  c.save();
  c.translate(shake, 0);

  const laneW = w / LANES;
  const rowH = h / VISIBLE_ROWS;
  // Row i's top edge on screen, from where its bottom edge is.
  const top = (i: number) => h - (rowBottom(s, i) + 1) * rowH;

  c.fillStyle = IVORY;
  c.fillRect(-10, 0, w + 20, h);
  // Faint row lines that scroll with the keys, and the lanes between them.
  c.strokeStyle = 'rgb(29 26 43 / 0.08)';
  c.lineWidth = 1;
  for (let i = Math.floor(s.y) - 1; i < s.y + VISIBLE_ROWS + 1; i++) {
    const y = top(i);
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
  }
  c.strokeStyle = 'rgb(29 26 43 / 0.18)';
  for (let l = 1; l < LANES; l++) {
    c.beginPath();
    c.moveTo(l * laneW, 0);
    c.lineTo(l * laneW, h);
    c.stroke();
  }

  // The tiles on screen.
  const from = Math.max(0, Math.floor(s.y) - 1);
  for (let i = from; i < s.rows.length; i++) {
    const y = top(i);
    if (y > h) continue;
    if (y + rowH < 0) break;
    const row = s.rows[i]!;
    const x = row.lane * laneW;
    const pad = 2;
    if (row.done === 'hit') {
      const age = (now - (fx.hitAt.get(i) ?? 0)) / 1000;
      c.fillStyle = `rgb(29 26 43 / ${Math.max(0.12, 0.9 - age * 4)})`;
      roundRect(c, x + pad, y + pad, laneW - pad * 2, rowH - pad * 2, 8);
      c.fill();
      continue;
    }
    if (row.done === 'missed') {
      c.fillStyle = '#e5484d';
      roundRect(c, x + pad, y + pad, laneW - pad * 2, rowH - pad * 2, 8);
      c.fill();
      continue;
    }
    const g = c.createLinearGradient(0, y, 0, y + rowH);
    g.addColorStop(0, '#2c2842');
    g.addColorStop(1, INK);
    c.fillStyle = g;
    roundRect(c, x + pad, y + pad, laneW - pad * 2, rowH - pad * 2, 8);
    c.fill();
    c.fillStyle = 'rgb(255 255 255 / 0.08)';
    roundRect(c, x + pad + 6, y + pad + 6, laneW - pad * 2 - 12, 10, 5);
    c.fill();
    if (s.phase === 'ready' && i === s.next) {
      c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `800 ${Math.round(laneW * 0.24)}px Inter, sans-serif`;
      c.fillText('Start', x + laneW / 2, y + rowH / 2);
    }
  }

  // A wrong tap lights up where it landed.
  for (const f of fx.flashes) {
    c.fillStyle = `rgb(${f.color} / ${0.75 * f.life})`;
    c.fillRect(f.lane * laneW, top(f.row), laneW, rowH);
    f.life -= dt * 2;
  }
  fx.flashes = fx.flashes.filter((f) => f.life > 0);
  for (const r of fx.ripples) {
    c.strokeStyle = `rgb(255 183 3 / ${r.life})`;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(r.x, r.y, (1 - r.life) * laneW * 0.6 + 6, 0, Math.PI * 2);
    c.stroke();
    r.life -= dt * 3.5;
  }
  fx.ripples = fx.ripples.filter((r) => r.life > 0);

  // The score, big and faint at the top, with the level under it.
  if (s.phase !== 'ready') {
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.font = `800 ${Math.round(w * 0.14)}px Inter, sans-serif`;
    c.lineWidth = 6;
    c.strokeStyle = 'rgb(251 248 241 / 0.9)';
    c.strokeText(String(s.score), w / 2, h * 0.12);
    c.fillStyle = '#e5484d';
    c.fillText(String(s.score), w / 2, h * 0.12);
    c.font = `700 ${Math.round(w * 0.045)}px Inter, sans-serif`;
    c.fillStyle = 'rgb(29 26 43 / 0.6)';
    c.fillText(`Level ${level(s.tiles + 1)} · ${speed(s.tiles).toFixed(1)} rows/s`, w / 2, h * 0.12 + w * 0.06);
  }
  if (fx.heal > 0) {
    c.globalAlpha = Math.min(1, fx.heal * 2);
    c.textAlign = 'center';
    c.font = `800 ${Math.round(w * 0.07)}px Inter, sans-serif`;
    c.fillStyle = '#e5484d';
    c.fillText('+1 ♥', w / 2, h * 0.3 - (1 - fx.heal) * 30);
    c.globalAlpha = 1;
    fx.heal = Math.max(0, fx.heal - dt * 0.8);
  }
  c.restore();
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
