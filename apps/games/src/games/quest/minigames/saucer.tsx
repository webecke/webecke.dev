/**
 * Saucer Attack's screens (shared/quest/minigames/saucer.ts): the TV draws it from the side,
 * UFOs in the sky and goats along the ground, and each phone is a stick and a button, to drop
 * a bomb or to jump.
 *
 * A bomb's mark goes right across the strip of ground, back to front, as wide as its blast: so
 * it's only ever left or right to get out of it, whichever row a goat is in. It fills from the
 * middle as the bomb falls, so when is as plain as where.
 */
import { LIVE_HZ, type LiveView } from '../../../../shared/quest/kits/live';
import { CLEAR, FIELD_W, FLY_HIGH, bombAt, goatsToLast, landing, saucerSim, standing, type SaucerHud, type SaucerState } from '../../../../shared/quest/minigames/saucer';
import { liveScreens, type LiveDraw } from '../kits/live';
import { playNote } from '../sound';
import { UFO_FACE, drawBale, drawBomb, drawGoat, drawHorns, drawLand, drawUfo, ellipse } from './saucer-art';
import { nameOf, type MinigameProps } from './types';

type C = CanvasRenderingContext2D;
/** How tall the strip of ground is, back to front, and the room over the highest UFO for its dome, in units. */
const STRIP = 19;
const DOME = 10;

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

// The land is drawn once for each size.
let land: { key: string; canvas: HTMLCanvasElement } | null = null;
function landOf(w: number, h: number, ground: number): HTMLCanvasElement {
  const key = `${Math.round(w)}x${Math.round(h)}x${Math.round(ground)}`;
  if (land?.key !== key) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * 2);
    canvas.height = Math.ceil(h * 2);
    const c = canvas.getContext('2d')!;
    c.scale(2, 2);
    drawLand(c, w, h, ground);
    land = { key, canvas };
  }
  return land.canvas;
}

function draw(s: SaucerState, { ctx: c, w, h, time, rem, p }: LiveDraw) {
  // The top is for the score and the clock: UFOs stay under it.
  const top = 4.4 * rem;
  const u = Math.min(w / (FIELD_W + 12), (h - top) / (FLY_HIGH + DOME + STRIP));
  const left = (w - FIELD_W * u) / 2;
  const back = h - STRIP * u;
  const X = (x: number) => left + x * u;
  c.drawImage(landOf(w, h, back), 0, 0, w, h);

  const ago = (at: number) => (s.at - at) / LIVE_HZ;
  // Feet of each row, the front one with room for names under it.
  const [far, close] = [back + 2.6 * u, h - 2.1 * rem];
  const rowY = (row: number) => (s.rows > 1 ? far + ((close - far) * row) / (s.rows - 1) : close);
  const band = (x: number, r: number, fill: string) => {
    c.fillStyle = fill;
    c.fillRect(X(x - r), back, 2 * r * u, h - back);
  };

  // Scorched ground, fading.
  for (const b of s.blasts) band(b.x, b.r * 0.7, `rgb(40 30 20 / ${0.28 * Math.max(0, 1 - ago(b.at) / 4)})`);

  // Bombs' marks.
  for (const b of s.bombs) {
    const near = 1 - b.fuse / b.fall;
    band(b.x, b.r, 'rgb(255 80 50 / 0.3)');
    band(b.x, b.r * near, 'rgb(255 60 40 / 0.5)');
    for (const [line, width] of [['rgb(25 10 20 / 0.6)', 1.1], ['#ffe14d', 0.65]] as const) {
      c.strokeStyle = line;
      c.lineWidth = width * u;
      c.strokeRect(X(b.x - b.r), back, 2 * b.r * u, h - back + 2 * u);
    }
  }

  // Where each UFO's next bomb would land, with its reload going round.
  const ufos = s.ufos.filter((f) => !f.gone);
  const mid = (far + close) / 2;
  const size = ufos.length > 4 ? 0.8 : ufos.length > 2 ? 0.95 : 1.15;
  const flyY = (f: { x: number; y: number }) => back - f.y * u + (reduceMotion ? 0 : Math.sin(time * 2.4 + f.x) * 0.4 * u);
  for (const f of ufos) {
    const [x, y, to] = [X(f.x), flyY(f), X(landing(f))];
    c.beginPath();
    c.moveTo(x - 3 * u, y + 3 * u);
    c.lineTo(to - 4 * u, mid);
    c.lineTo(to + 4 * u, mid);
    c.lineTo(x + 3 * u, y + 3 * u);
    c.fillStyle = 'rgb(255 243 168 / 0.12)';
    c.fill();
    ellipse(c, to, mid, 4.2 * u, 1.9 * u, 'rgb(10 12 30 / 0.35)', 'rgb(255 255 255 / 0.35)', 0.8 * u);
    c.beginPath();
    c.ellipse(to, mid, 4.2 * u, 1.9 * u, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - (f.reload ? f.wait / f.reload : 0)));
    c.strokeStyle = f.wait > 0 ? '#ffffff' : '#fff3a8';
    c.lineWidth = 0.8 * u;
    c.stroke();
    ellipse(c, to, mid, 1.3 * u, 0.7 * u, colorOf(p, f.seat), '#fff', 0.3 * u);
  }

  // Blasts: a low wave as wide as the mark, no higher than a jump clears, then puffs. Behind the goats, so whoever got clear stays in view.
  for (const b of s.blasts) {
    const t = ago(b.at);
    if (t > 0.6) continue;
    const fade = 1 - t / 0.6;
    const r = b.r * u;
    band(b.x, b.r, `rgb(255 190 80 / ${0.6 * fade})`);
    c.beginPath();
    c.ellipse(X(b.x), mid, r, CLEAR * u, 0, Math.PI, 0);
    c.fillStyle = `rgb(255 170 60 / ${0.8 * fade})`;
    c.fill();
    c.strokeStyle = `rgb(255 255 255 / ${fade})`;
    c.lineWidth = 0.8 * u;
    c.stroke();
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i * Math.PI) / 8;
      const out = r * (0.45 + (reduceMotion ? 0.3 : t));
      ellipse(c, X(b.x) + Math.cos(a) * out, mid + (Math.sin(a) * out * CLEAR * u) / r, r * 0.2 * fade, r * 0.2 * fade, i % 2 ? `rgb(255 236 170 / ${fade})` : `rgb(255 120 60 / ${fade})`);
    }
  }

  // The ends of the ground.
  for (const [x, side] of [[X(0), -1], [X(FIELD_W), 1]] as const) drawBale(c, x + side * 3 * u, close + 0.6 * u, 5.6 * u);

  const up = [...standing(s)].sort((a, b) => a.row - b.row || a.x - b.x);
  const herd = up.length + s.out.length;
  const k = (herd <= 5 ? 1.65 : herd <= 9 ? 1.4 : herd <= 13 ? 1.2 : 1) * u;
  for (const g of up) {
    const [x, y] = [X(g.x), rowY(g.row)];
    const running = Math.abs(g.vx) > 3;
    // In the air its legs are flung out.
    const step = reduceMotion ? 0 : g.y > 0 ? Math.PI / 2 : running ? time * 16 : 0;
    const feet = y - g.y * u - (running && g.y <= 0 && !reduceMotion ? Math.abs(Math.sin(step)) * 0.6 * k : 0);
    // Just landed: it squats till it can jump again.
    const squat = g.y <= 0 && g.winded > 0 ? 0.8 : 1;
    const shade = 1 - Math.min(0.5, g.y / 20);
    ellipse(c, x, y, 4.3 * k * shade, 1.1 * k * shade, 'rgb(10 20 20 / 0.45)');
    c.save();
    c.translate(x, feet);
    c.scale(g.face, squat);
    drawGoat(c, k, colorOf(p, g.seat), step);
    c.restore();
    c.save();
    c.translate(x + g.face * 2.7 * k, feet - 6.6 * k * squat);
    drawHorns(c, 3 * k);
    face(c, p, g.seat, 3 * k);
    c.restore();
  }
  // Names over every goat, so none is behind a neighbor.
  for (const g of up) tag(c, nameOf(p, g.seat), X(g.x), rowY(g.row) + 0.35 * rem, (herd > 12 ? 0.95 : 1.15) * rem);

  // Goats just bombed, up and away.
  for (const f of s.flung) {
    const t = ago(f.at);
    if (t > 1.6) continue;
    const x = X(f.x) + (reduceMotion ? 0 : f.dx * t * 34 * u);
    const y = rowY(f.row) - (f.y + 7) * u - (reduceMotion ? 0 : (t * 78 - t * t * 52) * u);
    c.save();
    c.globalAlpha = Math.max(0, Math.min(1, (1.6 - t) * 2.5));
    c.translate(x, y);
    if (!reduceMotion) c.rotate(f.dx * t * 7);
    drawHorns(c, 3.4 * k);
    face(c, p, f.seat, 3.4 * k);
    c.restore();
    tag(c, nameOf(p, f.seat), X(f.x), rowY(f.row) + 0.35 * rem, (herd > 12 ? 1.05 : 1.3) * rem, ' is out!');
    c.globalAlpha = 1;
  }

  // Falling bombs and UFOs, over everything.
  for (const b of s.bombs) {
    const { x, y } = bombAt(b);
    c.save();
    c.translate(X(x), back + (mid - back) * (1 - y / b.from.y) - y * u);
    drawBomb(c, 2.7 * u, b.fuse < 0.4);
    c.restore();
  }
  for (const f of [...ufos].sort((a, b) => b.y - a.y)) {
    const [x, y] = [X(f.x), flyY(f)];
    c.save();
    c.translate(x, y);
    if (!reduceMotion) c.rotate((f.vx / 52) * 0.2);
    drawUfo(c, size * u, colorOf(p, f.seat), reduceMotion ? 0 : time);
    c.translate(0, UFO_FACE.y * size * u);
    face(c, p, f.seat, UFO_FACE.r * size * u);
    c.restore();
    tag(c, nameOf(p, f.seat), x, y + 5.4 * size * u, 1.2 * rem);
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
    if (s.did.jumps) playNote(430, 0.06, { gain: 0.03 });
    if (s.did.blasts) playNote(s.did.hits ? 70 : 95, 0.35, { gain: s.did.hits ? 0.3 : 0.18 });
    if (s.did.hits) [520, 390, 260].forEach((f, i) => playNote(f, 0.16, { gain: 0.12, inMs: 60 + i * 110 }));
  },
  Over: ({ v }) => (v.phase === 'play' ? <Standing v={v} /> : null),
  pad(v, p) {
    const { up, need } = count(v);
    const color = v.a.includes(p.you ?? '') ? '#6d28d9' : '#15803d';
    const left = `${many(up, 'goat')} standing`;
    if (v.a.includes(p.you ?? ''))
      return { button: 'Drop!', top: <Top title={v.a.length > 1 ? 'You’re flying a UFO' : 'You’re the UFO'} line={`${left}. ${need === 1 ? 'Bomb them all' : `Get it under ${need}`} to win.`} />, hint: 'Drag to fly', color };
    return { button: 'Jump!', top: <Top title="You’re a goat" line={`${left}. ${need === 1 ? 'One' : need} must last till time runs out.`} />, hint: 'Run out of the red, or jump the blast!', color };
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
