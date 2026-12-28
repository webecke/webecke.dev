/**
 * Big Billy's screens (shared/quest/minigames/billy.ts): the TV draws the mountaintop from a
 * little above, and each phone is a stick and a Charge button.
 *
 * The ring under each goat fills as its charge comes back. The part of the edge that falls
 * next turns bare and cracked before it goes.
 */
import { LIVE_HZ, type LiveView } from '../../../../shared/quest/kits/live';
import { BACK, BILLY, CRUMBLES, CRUMBLE_BY, CRUMBLE_WARN, GOAT, GOAT_R, TOP_R, billies, billySim, billySize, edgeAt, type BillyHud, type BillyState, type Bumper } from '../../../../shared/quest/minigames/billy';
import { liveScreens, type LiveDraw } from '../kits/live';
import { playNote } from '../sound';
import { INK, drawBody, drawHorns, drawSky, drawTop, oval } from './billy-art';
import { nameOf, type MinigameProps } from './types';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** How much the tilt flattens the top. */
const TILT = 0.7;

const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const colorOf = (p: MinigameProps, seat: string) => p.colors?.[seat] ?? '#64748b';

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
  oval(c, 0, 0, r * 1.16, r * 1.16, INK);
  oval(c, 0, 0, r * 1.06, r * 1.06, colorOf(p, seat));
  c.save();
  c.beginPath();
  c.arc(0, 0, r * 0.84, 0, TAU);
  c.clip();
  c.fillStyle = '#f4efe4';
  c.fillRect(-r, -r, r * 2, r * 2);
  const img = pictureOf(p.people[seat]?.picture);
  if (img) c.drawImage(img, -r * 0.84, -r * 0.84, r * 1.68, r * 1.68);
  else {
    c.fillStyle = INK;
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

// The sky is drawn once for each size.
let sky: { key: string; canvas: HTMLCanvasElement } | null = null;
function skyOf(w: number, h: number): HTMLCanvasElement {
  const key = `${w}x${h}`;
  if (sky?.key !== key) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * 2);
    canvas.height = Math.ceil(h * 2);
    const c = canvas.getContext('2d')!;
    c.scale(2, 2);
    drawSky(c, w, h);
    sky = { key, canvas };
  }
  return sky.canvas;
}

function draw(s: BillyState, { ctx: c, w, h, time, rem, p }: LiveDraw) {
  c.drawImage(skyOf(w, h), 0, 0, w, h);
  const t = s.at / LIVE_HZ;
  const edge = edgeAt(t);
  // Room on top for the score and a goat at the back, and below for the cliff.
  const top = 3.6 * rem;
  const u = Math.min((w - 2 * rem) / (2 * TOP_R + 14), (h - top) / (2 * TOP_R * TILT + 27));
  const mx = w / 2;
  const my = top + (TOP_R * TILT + 14) * u;
  const next = CRUMBLES.find((at) => at > t);
  const warn = next !== undefined && next - t <= CRUMBLE_WARN;
  const shake = warn && !reduceMotion ? Math.sin(time * 60) * 0.25 * u : 0;
  const X = (x: number) => mx + x * u;
  const Y = (y: number) => my + y * TILT * u;

  const size = billySize(billies(s).length);
  const one = (g: { seat: string; big: boolean; face: 1 | -1 }, x: number, y: number, step: number) => {
    const k = ((g.big ? size : GOAT_R) / 3.4) * u;
    const r = (g.big ? size * 0.78 : GOAT_R * 1.02) * u;
    c.save();
    c.translate(x, y);
    c.scale(g.face, 1);
    drawBody(c, k, colorOf(p, g.seat), step, g.big);
    c.restore();
    c.save();
    c.translate(x + g.face * 2.5 * k, y - 6 * k);
    if (g.big) {
      // Billy's beard.
      c.beginPath();
      c.moveTo(-r * 0.5, r * 0.8);
      c.lineTo(0, r * 1.75);
      c.lineTo(r * 0.5, r * 0.8);
      c.fillStyle = '#fffaf0';
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = r * 0.12;
      c.stroke();
    }
    drawHorns(c, r, g.big);
    face(c, p, g.seat, r);
    c.restore();
  };
  const falling = (f: BillyState['falls'][number]) => {
    const go = (s.at - f.at) / LIVE_HZ;
    if (go > 1.3) return;
    const r = Math.hypot(f.x, f.y) || 1;
    const out = reduceMotion ? 5 : 5 + go * 26;
    c.save();
    c.globalAlpha = Math.max(0, Math.min(1, (1.3 - go) * 2.5));
    c.translate(X(f.x + (f.x / r) * out), Y(f.y + (f.y / r) * out) + (reduceMotion ? 0 : (go * go * 60 - go * 26) * u));
    if (!reduceMotion) c.rotate(Math.sign(f.x || 1) * go * (f.big ? 3 : 7));
    const k = (f.big ? size * 0.9 : 3.4) * u;
    drawHorns(c, k, f.big);
    face(c, p, f.seat, k);
    c.restore();
  };

  // Whoever falls off the back goes behind the mountain, off the front before it.
  for (const f of s.falls) if (f.y < 0) falling(f);
  drawTop(c, mx + shake, my, edge * u, TILT, h + 2 * u, warn ? CRUMBLE_BY * u : 0, u);

  const up = s.all.filter((g) => !g.gone && !g.off).sort((a, b) => a.y - b.y);
  const small = s.all.length > 12;
  for (const g of up) {
    const [x, y, r] = [X(g.x), Y(g.y), (g.big ? size : GOAT_R) * u];
    oval(c, x, y, r * 1.1, r * 1.1 * TILT, 'rgb(20 30 20 / 0.35)');
    // The charge coming back, round its feet.
    const ready = 1 - Math.min(1, g.rest / (g.big ? BILLY.rest : GOAT.rest));
    c.beginPath();
    c.ellipse(x, y, r * 1.15, r * 1.15 * TILT, 0, -Math.PI / 2, -Math.PI / 2 + TAU * ready);
    c.strokeStyle = ready >= 1 ? '#ffe14d' : 'rgb(255 255 255 / 0.9)';
    c.lineWidth = (g.big ? 1 : 0.7) * u;
    c.stroke();
    if (g.dash > 0 && !reduceMotion) {
      c.strokeStyle = 'rgb(255 255 255 / 0.8)';
      c.lineWidth = 0.7 * u;
      c.lineCap = 'round';
      for (const side of [-0.6, 0, 0.6]) {
        const [bx, by] = [x - g.dy * side * r - g.dx * r * 1.3, y - r * 0.5 + g.dx * side * r * TILT - g.dy * r * 1.3 * TILT];
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(bx - g.dx * r * 1.4, by - g.dy * r * 1.4 * TILT);
        c.stroke();
      }
    }
  }
  const lift = (g: Bumper) => (Math.hypot(g.vx, g.vy) > 4 && !reduceMotion ? Math.abs(Math.sin(time * 14 + g.x)) * 0.5 * u : 0);
  for (const g of up) {
    // Just back up: it flickers till it can be bumped.
    c.globalAlpha = g.fresh > 0 && t > 0 && (reduceMotion || Math.floor(time * 10) % 2) ? 0.5 : 1;
    one(g, X(g.x), Y(g.y) - lift(g), Math.hypot(g.vx, g.vy) > 4 && !reduceMotion ? time * 16 : 0);
    c.globalAlpha = 1;
  }
  for (const b of s.bumps) {
    const go = (s.at - b.at) / LIVE_HZ / 0.35;
    if (go > 1) continue;
    const r = Math.min(9, 2.5 + b.hard / 12) * u;
    c.save();
    c.translate(X(b.x), Y(b.y) - 3 * u);
    c.globalAlpha = 1 - go;
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const k = r * (i % 2 ? 0.5 : 1) * (reduceMotion ? 1 : 0.6 + go * 0.6);
      c.lineTo(Math.cos(a) * k, Math.sin(a) * k);
    }
    c.closePath();
    c.fillStyle = '#fff3a8';
    c.fill();
    c.strokeStyle = '#ff7a2f';
    c.lineWidth = 0.6 * u;
    c.stroke();
    c.restore();
  }
  // Names over everyone, so none is behind a neighbor.
  for (const g of up) tag(c, nameOf(p, g.seat), X(g.x), Y(g.y) + (g.big ? 2.5 : 1) * u, (g.big ? 1.35 : small ? 0.95 : 1.15) * rem);
  for (const f of s.falls) {
    if (f.y >= 0) falling(f);
    // In a crowd only a Billy's fall is news: the rest would cover the top.
    if ((s.at - f.at) / LIVE_HZ < (f.big ? 1.8 : 1) && (f.big || !small)) {
      const k = (edge * 0.86) / (Math.hypot(f.x, f.y) || 1);
      tag(c, nameOf(p, f.seat), X(f.x * k), Y(f.y * k), (f.big ? 1.8 : 1.15) * rem, f.big ? ' is off!' : ' fell off');
    }
  }
}

const bigsUp = (v: LiveView<BillyHud>) => v.a.filter((k) => !v.hud.out.includes(k));
const many = (n: number) => `${n} ${n === 1 ? 'goat' : 'goats'}`;

function Score({ v, p }: { v: LiveView<BillyHud>; p: MinigameProps }) {
  const up = v.b.length - v.hud.down.length;
  const bigs = bigsUp(v);
  const who = v.a.length === 1 ? `Shove ${nameOf(p, v.a[0]!)} off!` : `${bigs.length} of ${v.a.length} Billies up`;
  return (
    <div className="absolute top-4 left-4 flex max-w-[80%] items-baseline gap-4 rounded-full bg-black/60 px-6 py-1 text-white">
      <span className="font-heading truncate text-3xl font-bold">{who}</span>
      <span className="shrink-0 text-2xl font-semibold text-white/85 tabular-nums">
        {up} of {many(v.b.length)} up
      </span>
    </div>
  );
}

const Top = ({ title, line }: { title: string; line: string }) => (
  <div role="status">
    <p className="font-heading text-xl leading-tight font-bold">{title}</p>
    <p className="text-muted-foreground">{line}</p>
  </div>
);

export default liveScreens<BillyState, BillyHud>({
  sim: billySim,
  draw,
  after(s) {
    if (s.did.charges) playNote(330, 0.09, { gain: 0.05 });
    if (s.did.bump > 30) playNote(105, 0.18, { gain: Math.min(0.28, s.did.bump / 260) });
    if (s.did.crumbled) [82, 64, 52].forEach((f, i) => playNote(f, 0.4, { gain: 0.2, inMs: i * 90 }));
    if (s.did.billyFell) [660, 520, 400, 290, 190].forEach((f, i) => playNote(f, 0.2, { gain: 0.14, inMs: i * 100 }));
    else if (s.did.falls) [520, 390].forEach((f, i) => playNote(f, 0.14, { gain: 0.1, inMs: i * 90 }));
  },
  Over: ({ v, p }) => (v.phase === 'play' ? <Score v={v} p={p} /> : null),
  pad(v, p) {
    const you = p.you ?? '';
    if (v.a.includes(you))
      return {
        button: 'Charge!',
        top: <Top title={v.a.length > 1 ? 'You’re a Big Billy' : 'You’re Big Billy'} line="Stay on till the minute is up. Goats you knock off climb back up." />,
        hint: 'Drag to run. Keep off the edge!',
        color: '#b23a48',
      };
    const down = v.hud.down.includes(you);
    const who = v.a.length > 1 ? 'The Billies' : 'Billy';
    return {
      button: 'Charge!',
      disabled: down,
      top: down ? <Top title="You fell off!" line={`You’ll be back up in about ${BACK} seconds.`} /> : <Top title={v.a.length > 1 ? 'Shove the Billies off!' : `Shove ${v.a[0] ? nameOf(p, v.a[0]) : 'Billy'} off!`} line={`${who} won’t budge for one of you. Charge together.`} />,
      hint: 'Drag to run',
      color: '#15803d',
    };
  },
  Out(v, p) {
    if (!p.you || !v.hud.out.includes(p.you)) return null;
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-center" role="status">
        <p className="font-heading text-3xl font-bold">You’re off the mountain!</p>
        <p className="text-muted-foreground text-lg">Your side still wins if the other Billies last the minute, so cheer them on.</p>
      </div>
    );
  },
  wins: { a: (v) => (v.a.length > 1 ? 'The Billies win!' : 'Big Billy wins!'), b: () => 'The goats win!' },
});
