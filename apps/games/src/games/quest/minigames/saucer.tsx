/**
 * Saucer Attack's screens (shared/quest/minigames/saucer.ts): the TV draws the field from
 * above, tilted a little, and each phone is a stick, with a Drop button for the UFOs.
 *
 * A bomb's ring on the grass is as big as its blast from the moment it's dropped, and fills
 * from the middle as the bomb falls, so where and when are both plain. Each UFO floats over the
 * spot its bombs go to, which has a target on it.
 */
import { LIVE_HZ, type LiveView } from '../../../../shared/quest/kits/live';
import { FIELD_H, FIELD_W, FUSE, goatsToLast, saucerSim, standing, type SaucerHud, type SaucerState } from '../../../../shared/quest/minigames/saucer';
import { liveScreens, type LiveDraw } from '../kits/live';
import { playNote } from '../sound';
import { UFO_FACE, drawBomb, drawField, drawGoat, drawHorns, drawUfo, ellipse } from './saucer-art';
import { nameOf, type MinigameProps } from './types';

type C = CanvasRenderingContext2D;
/** How much the tilt flattens the field, how high a UFO floats and how wide the hedge is, in field units. */
const TILT = 0.76;
const ALTITUDE = 21;
const HEDGE = 5;

const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const colorOf = (p: MinigameProps, seat: string) => p.colors?.[seat] ?? '#64748b';
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

// People's pictures, fetched once each.
const pictures = new Map<string, HTMLImageElement>();
function pictureOf(src: string | null | undefined): HTMLImageElement | null {
  if (!src) return null;
  let img = pictures.get(src);
  if (!img) {
    img = new Image();
    img.src = src;
    pictures.set(src, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

/** Someone's face centered on 0,0: their picture (or first letter) in a ring of their color. */
function face(c: C, p: MinigameProps, seat: string, r: number) {
  ellipse(c, 0, 0, r * 1.16, r * 1.16, '#1f2430');
  ellipse(c, 0, 0, r * 1.06, r * 1.06, colorOf(p, seat));
  c.save();
  c.beginPath();
  c.arc(0, 0, r * 0.84, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = '#f4efe4';
  c.fillRect(-r, -r, r * 2, r * 2);
  const img = pictureOf(p.people[seat]?.picture);
  if (img) c.drawImage(img, -r * 0.84, -r * 0.84, r * 1.68, r * 1.68);
  else {
    c.fillStyle = '#1f2430';
    c.font = `700 ${r}px "Space Grotesk", sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText([...nameOf(p, seat)][0]?.toUpperCase() ?? '?', 0, r * 0.06);
  }
  c.restore();
}

/** A name on a dark tag centered at x, its top at y, with `more` after it. */
function tag(c: C, text: string, x: number, y: number, size: number, more = '') {
  c.font = `700 ${size}px "Space Grotesk", sans-serif`;
  const name = ([...text].length > 11 ? `${[...text].slice(0, 10).join('')}…` : text) + more;
  const w = c.measureText(name).width + size * 0.8;
  c.fillStyle = 'rgb(16 20 34 / 0.78)';
  c.beginPath();
  c.roundRect(x - w / 2, y, w, size * 1.3, size * 0.65);
  c.fill();
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(name, x, y + size * 0.7);
}

// The field is drawn once for each size.
let field: { key: string; canvas: HTMLCanvasElement } | null = null;
function fieldOf(w: number, h: number, m: number): HTMLCanvasElement {
  const key = `${w}x${h}`;
  if (field?.key !== key) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * 2);
    canvas.height = Math.ceil(h * 2);
    const c = canvas.getContext('2d')!;
    c.scale(2, 2);
    drawField(c, w, h, m);
    field = { key, canvas };
  }
  return field.canvas;
}

function draw(s: SaucerState, { ctx: c, w, h, time, rem, p }: LiveDraw) {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0f1230');
  sky.addColorStop(1, '#27275a');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) ellipse(c, ((i * 0.618034) % 1) * w, ((i * 0.754878) % 1) * h, 0.07 * rem + (i % 3) * 0.04 * rem, 0.07 * rem + (i % 3) * 0.04 * rem, 'rgb(255 255 255 / 0.55)');

  // The top is for the score and the clock, and UFOs over the far edge.
  const top = 5 * rem;
  const pad = 0.75 * rem;
  const u = Math.min((w - 2 * pad) / (FIELD_W + 2 * HEDGE), (h - top - pad) / (FIELD_H * TILT + 2 * HEDGE));
  const left = (w - FIELD_W * u) / 2;
  const above = top + (h - top - pad - FIELD_H * TILT * u) / 2;
  const X = (x: number) => left + x * u;
  const Y = (y: number) => above + y * TILT * u;
  const m = HEDGE * u;
  const [fw, fh] = [FIELD_W * u + 2 * m, FIELD_H * TILT * u + 2 * m];
  c.drawImage(fieldOf(Math.round(fw), Math.round(fh), m), X(0) - m, Y(0) - m, fw, fh);

  const ago = (at: number) => (s.at - at) / LIVE_HZ;
  // Scorch marks, fading.
  for (const b of s.blasts) ellipse(c, X(b.x), Y(b.y), b.r * 0.45 * u, b.r * 0.45 * TILT * u, `rgb(40 34 24 / ${0.3 * Math.max(0, 1 - ago(b.at) / 4)})`);

  // Where each UFO's next bomb goes: its shadow, a target, and its reload going round.
  const ufos = s.ufos.filter((f) => !f.gone);
  for (const f of ufos) {
    const [x, y] = [X(f.x), Y(f.y)];
    const color = colorOf(p, f.seat);
    ellipse(c, x, y, 6 * u, 6 * TILT * u, 'rgb(10 12 30 / 0.35)');
    ellipse(c, x, y, 4.2 * u, 4.2 * TILT * u, null, 'rgb(255 255 255 / 0.3)', 0.9 * u);
    c.beginPath();
    c.ellipse(x, y, 4.2 * u, 4.2 * TILT * u, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - (f.reload ? f.wait / f.reload : 0)));
    c.strokeStyle = f.wait > 0 ? '#ffffff' : '#fff3a8';
    c.lineWidth = 0.9 * u;
    c.stroke();
    ellipse(c, x, y, 1.1 * u, 1.1 * TILT * u, color, '#fff', 0.4 * u);
  }

  // Bombs' rings.
  for (const b of s.bombs) {
    const near = 1 - b.fuse / FUSE;
    const [x, y, r] = [X(b.x), Y(b.y), b.r * u];
    ellipse(c, x, y, r, r * TILT, 'rgb(255 90 50 / 0.2)');
    ellipse(c, x, y, r * near, r * near * TILT, 'rgb(255 70 40 / 0.45)');
    ellipse(c, x, y, r, r * TILT, null, 'rgb(25 10 20 / 0.6)', 1.1 * u);
    c.setLineDash([2.4 * u, 1.4 * u]);
    ellipse(c, x, y, r, r * TILT, null, '#ffe14d', 0.7 * u);
    c.setLineDash([]);
  }

  // Blasts: a flash as big as the ring, then puffs. Under the goats, so whoever got clear stays in view.
  for (const b of s.blasts) {
    const t = ago(b.at);
    if (t > 0.6) continue;
    const [x, y, r] = [X(b.x), Y(b.y), b.r * u];
    const fade = 1 - t / 0.6;
    ellipse(c, x, y, r, r * TILT, `rgb(255 170 60 / ${0.75 * fade})`, `rgb(255 255 255 / ${fade})`, 0.8 * u);
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9 + b.x;
      const out = r * (0.35 + (reduceMotion ? 0.3 : t));
      ellipse(c, x + Math.cos(a) * out, y + Math.sin(a) * out * TILT - (reduceMotion ? 0 : t * 12 * u), r * 0.26 * fade, r * 0.26 * fade, i % 2 ? `rgb(255 236 170 / ${fade})` : `rgb(255 120 60 / ${fade})`);
    }
  }

  const up = [...standing(s)].sort((a, b) => a.y - b.y);
  const small = up.length + s.out.length > 12;
  for (const g of up) {
    const [x, y] = [X(g.x), Y(g.y)];
    const speed = Math.hypot(g.vx, g.vy);
    const step = speed > 3 ? time * 16 : 0;
    const bob = speed > 3 && !reduceMotion ? Math.abs(Math.sin(step)) * 0.7 * u : 0;
    ellipse(c, x, y, 4.3 * u, 1.7 * u, 'rgb(10 20 20 / 0.4)');
    c.save();
    c.translate(x, y - bob);
    c.scale(g.face, 1);
    drawGoat(c, u, colorOf(p, g.seat), step);
    c.restore();
    c.save();
    c.translate(x + g.face * 2.7 * u, y - bob - 6.6 * u);
    drawHorns(c, 3 * u);
    face(c, p, g.seat, 3 * u);
    c.restore();
  }
  // Names over every goat, so none is behind a neighbor.
  for (const g of up) tag(c, nameOf(p, g.seat), X(g.x), Y(g.y) + 0.8 * u, (small ? 0.95 : 1.15) * rem);

  // Goats just bombed, over the hedge and away.
  for (const f of s.flung) {
    const t = ago(f.at);
    if (t > 1.6) continue;
    const x = X(f.x) + (reduceMotion ? 0 : f.dx * t * 34 * u);
    const y = Y(f.y) - 6 * u - (reduceMotion ? 0 : (t * 58 - t * t * 38) * u);
    c.save();
    c.globalAlpha = Math.max(0, Math.min(1, (1.6 - t) * 2.5));
    c.translate(x, y);
    if (!reduceMotion) c.rotate(f.dx * t * 7);
    drawHorns(c, 3.6 * u);
    face(c, p, f.seat, 3.6 * u);
    c.restore();
    c.globalAlpha = 1;
    tag(c, nameOf(p, f.seat), X(f.x), Y(f.y) + u, 1.3 * rem, ' is out!');
  }

  // UFOs and falling bombs, over everything.
  for (const b of s.bombs) {
    const t = 1 - b.fuse / FUSE;
    c.save();
    c.translate(X(b.x), Y(b.y) - ALTITUDE * u * (1 - t * t));
    drawBomb(c, 2.3 * u, b.fuse < 0.4);
    c.restore();
  }
  for (const f of [...ufos].sort((a, b) => a.y - b.y)) {
    const x = X(f.x);
    // Near the far edge it floats lower, so it's never off the top.
    const y = Math.max(8.5 * u, Y(f.y) - ALTITUDE * u) + (reduceMotion ? 0 : Math.sin(time * 2.4 + f.x) * 0.4 * u);
    c.beginPath();
    c.moveTo(x - 3 * u, y + 4 * u);
    c.lineTo(X(f.x - 4.2), Y(f.y));
    c.lineTo(X(f.x + 4.2), Y(f.y));
    c.lineTo(x + 3 * u, y + 4 * u);
    c.fillStyle = 'rgb(255 243 168 / 0.14)';
    c.fill();
    c.save();
    c.translate(x, y);
    if (!reduceMotion) c.rotate((f.vx / 46) * 0.16);
    drawUfo(c, u, colorOf(p, f.seat), reduceMotion ? 0 : time);
    c.translate(0, UFO_FACE.y * u);
    face(c, p, f.seat, UFO_FACE.r * u);
    c.restore();
    tag(c, nameOf(p, f.seat), x, y + 5 * u, 1.2 * rem);
  }
}

/** Goats still standing, and how many of them the goats need. */
const count = (v: LiveView<SaucerHud>) => ({ up: v.b.filter((k) => !v.hud.out.includes(k)).length, need: goatsToLast(v.b.length) });

function Standing({ v }: { v: LiveView<SaucerHud> }) {
  const { up, need } = count(v);
  return (
    <div className="absolute top-4 left-4 flex items-baseline gap-4 rounded-full bg-black/55 px-6 py-1 text-white">
      <span className="font-heading text-4xl font-bold tabular-nums">
        {up} of {v.b.length} standing
      </span>
      <span className="text-2xl font-semibold text-white/85">{need === 1 ? '1 must last' : `${need} must last`}</span>
    </div>
  );
}

const Top = ({ title, line }: { title: string; line: string }) => (
  <div>
    <p className="font-heading text-xl leading-tight font-bold">{title}</p>
    <p className="text-muted-foreground">{line}</p>
  </div>
);

export default liveScreens<SaucerState, SaucerHud>({
  sim: saucerSim,
  draw,
  after(s) {
    if (s.did.drops) playNote(720, 0.12, { gain: 0.07 });
    if (s.did.blasts) playNote(s.did.hits ? 70 : 95, 0.35, { gain: s.did.hits ? 0.3 : 0.18 });
    if (s.did.hits) [520, 390, 260].forEach((f, i) => playNote(f, 0.16, { gain: 0.12, inMs: 60 + i * 110 }));
  },
  Over: ({ v }) => (v.phase === 'play' ? <Standing v={v} /> : null),
  pad(v, p) {
    const { up, need } = count(v);
    const color = v.a.includes(p.you ?? '') ? '#6d28d9' : '#15803d';
    const left = `${many(up, 'goat')} standing`;
    if (v.a.includes(p.you ?? ''))
      return { button: 'Drop!', top: <Top title={v.a.length > 1 ? 'You’re flying a UFO' : 'You’re the UFO'} line={`${left}. Get it under ${need} to win.`} />, hint: 'Drag to fly', color };
    return { top: <Top title="You’re a goat" line={`${left}. ${need === 1 ? 'One' : need} must last the minute.`} />, hint: 'Drag to run. Stay out of the rings!', color };
  },
  Out(v, p) {
    if (!p.you || !v.hud.out.includes(p.you)) return null;
    const { up, need } = count(v);
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-center" role="status">
        <p className="font-heading text-3xl font-bold">You’re out!</p>
        <p className="text-muted-foreground text-lg">
          {many(up, 'goat')} still standing. Your side wins if {need === 1 ? 'one lasts' : `${need} last`}, so cheer them on.
        </p>
      </div>
    );
  },
  wins: { a: (v) => (v.a.length > 1 ? 'The UFOs win!' : 'The UFO wins!'), b: () => 'The goats win!' },
});
