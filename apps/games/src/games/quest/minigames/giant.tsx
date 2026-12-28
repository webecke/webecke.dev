/**
 * Sleeping Giant's screens (shared/quest/minigames/giant.ts): the TV shows the meadow from the
 * side, goats creeping right in rows to the marbles by the giant. A goat's phone is one
 * hold-to-creep button; a giant's is a stick, to fake a stir, and a Look! button.
 *
 * Asleep, stirring and awake each look different without color: Zs, a shaking giant with a "?",
 * and wide eyes with a "!" and a beam over the whole meadow.
 */
import { useEffect, useRef, useState } from 'react';
import { LIVE_HZ, type LiveView } from '../../../../shared/quest/kits/live';
import { PATH, giantSim, goatsToReach, type Creeper, type Giant, type GiantHud, type GiantState } from '../../../../shared/quest/minigames/giant';
import { screenTimeout } from '../../../party/clock';
import { liveScreens, type LiveDraw } from '../kits/live';
import { playNote } from '../sound';
import { GIANT_CHEST, GIANT_EYES, drawGiant, drawMarbles, drawMeadow } from './giant-art';
import { drawGoat, drawHorns, ellipse } from './saucer-art';
import { nameOf, type MinigameProps } from './types';

type C = CanvasRenderingContext2D;

const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const colorOf = (p: MinigameProps, seat: string) => p.colors?.[seat] ?? '#64748b';
const FONT = '"Space Grotesk", sans-serif';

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
  else words(c, [...nameOf(p, seat)][0]?.toUpperCase() ?? '?', 0, r * 0.06, r, '#1f2430');
  c.restore();
}

function words(c: C, text: string, x: number, y: number, size: number, color: string, outline?: string) {
  c.font = `700 ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (outline) {
    c.lineJoin = 'round';
    c.strokeStyle = outline;
    c.lineWidth = size * 0.22;
    c.strokeText(text, x, y);
  }
  c.fillStyle = color;
  c.fillText(text, x, y);
}

/** A name on a dark tag centered at x and y. */
function tag(c: C, text: string, x: number, y: number, size: number, most = 11) {
  const name = [...text].length > most ? `${[...text].slice(0, most - 1).join('')}…` : text;
  c.font = `700 ${size}px ${FONT}`;
  const w = c.measureText(name).width + size * 0.8;
  c.fillStyle = 'rgb(16 20 34 / 0.78)';
  c.beginPath();
  c.roundRect(x - w / 2, y - size * 0.65, w, size * 1.3, size * 0.65);
  c.fill();
  words(c, name, x, y + size * 0.05, size, '#fff');
}

// The meadow is drawn once for each size.
let meadow: { key: string; canvas: HTMLCanvasElement } | null = null;
function meadowOf(w: number, h: number, ground: number): HTMLCanvasElement {
  const key = `${w}x${h}`;
  if (meadow?.key !== key) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * 2);
    canvas.height = Math.ceil(h * 2);
    const c = canvas.getContext('2d')!;
    c.scale(2, 2);
    drawMeadow(c, w, h, ground);
    meadow = { key, canvas };
  }
  return meadow.canvas;
}

/** How open each giant's eyes are, eased between frames. */
const eyes = new WeakMap<Giant, number>();

/** Seconds a caught goat takes to land back at the start. */
const FLY = 0.7;

function draw(s: GiantState, { ctx: c, w, h, dt, time, rem, p }: LiveDraw) {
  const ground = Math.round(h * 0.4);
  c.drawImage(meadowOf(w, h, ground), 0, 0, w, h);

  const goats = s.goats.filter((g) => !g.gone);
  const giants = s.giants.filter((g) => !g.gone);
  // Rows of goats, a few abreast at the start when there are many. Everyone's path is as long.
  const abreast = goats.length <= 7 ? 1 : goats.length <= 14 ? 2 : 3;
  const rows = Math.ceil(goats.length / abreast);
  const top = ground + h * 0.13;
  const gap = rows > 1 ? Math.min(h * 0.16, (h * 0.95 - top) / (rows - 1)) : 0;
  const first = rows > 1 ? top + (h * 0.95 - top - gap * (rows - 1)) / 2 : h * 0.72;
  // A goat is about 10 units tall and 9 long.
  const u = Math.min(h / 88, w / 175, Math.max(gap / 5.2, h / 155));
  const small = Math.max(0.85 * rem, Math.min(1.15 * rem, u * 3.4));
  const giantW = w * (giants.length > 2 ? 0.25 : 0.22);
  const file = 13 * u;
  const start = 6 * u + 0.6 * rem;
  const run = w - giantW - 7 * u - start - file * (abreast > 1 ? abreast - 0.5 : 0);
  // Everyone has a line of their own, so goats going by each other can both be seen.
  const lane = goats.length > 1 ? (gap * (rows - 1)) / (goats.length - 1) : 0;
  const place = (i: number) => ({ x: start + (i % abreast) * file + (abreast > 1 && Math.floor(i / abreast) % 2 ? file * 0.5 : 0), y: first + i * lane });
  const X = (i: number, x: number) => place(i).x + (x / PATH) * run;

  const line = w - giantW;
  // The start, and the marbles' ground.
  c.fillStyle = 'rgb(255 255 255 / 0.16)';
  c.beginPath();
  c.moveTo(line - 5 * u, ground);
  c.lineTo(w, ground);
  c.lineTo(w, h);
  c.lineTo(line - 5 * u, h);
  c.fill();
  c.setLineDash([1.2 * rem, 0.8 * rem]);
  c.strokeStyle = 'rgb(255 255 255 / 0.75)';
  c.lineWidth = 0.25 * rem;
  c.beginPath();
  c.moveTo(line - 5 * u, ground);
  c.lineTo(line - 5 * u, h);
  c.stroke();
  c.setLineDash([]);

  // The giants: one big, more in a column of two and so on, each with its name.
  const cols = giants.length > 2 ? 2 : 1;
  const deep = Math.ceil(giants.length / cols);
  const room = h - 5 * rem;
  const gu = Math.min((giantW * 0.98) / (74 * cols), room / deep / 104);
  const spots = giants.map((g, i) => ({ g, x: line + (giantW * ((i % cols) + 0.5)) / cols + 2 * gu, y: h - 1.9 * rem - (deep - 1 - Math.floor(i / cols)) * (room / deep) - (giants.length === 1 ? h * 0.05 : 0) }));
  // The look, over the whole meadow: everything it sees goes gold.
  for (const { g, x, y } of spots) {
    if (g.is !== 'look') continue;
    const [ex, ey] = [x + GIANT_EYES.x * gu, y + GIANT_EYES.y * gu];
    const beam = c.createLinearGradient(ex, 0, 0, 0);
    beam.addColorStop(0, 'rgb(255 240 120 / 0.7)');
    beam.addColorStop(1, 'rgb(255 240 120 / 0.32)');
    c.fillStyle = beam;
    c.beginPath();
    c.moveTo(ex, ey - 4 * gu);
    c.lineTo(line - 5 * u, Math.min(ey, ground) * 0.9);
    c.lineTo(0, ground * 0.75);
    c.lineTo(0, h);
    c.lineTo(line - 5 * u, h);
    c.lineTo(ex, ey + 6 * gu);
    c.fill();
  }
  for (const { g, x, y } of spots) {
    const goal = g.is === 'look' ? 1 : 0;
    const was = eyes.get(g) ?? 0;
    const open = reduceMotion ? goal : was + (goal - was) * Math.min(1, dt * 22);
    eyes.set(g, open);
    const stirring = g.is === 'stir' || g.is === 'fake';
    const shake = stirring && !reduceMotion ? Math.sin(time * 55) * 1.3 * gu : 0;
    c.save();
    c.translate(x + shake, y);
    drawGiant(c, gu, colorOf(p, g.seat), { open, breath: reduceMotion || goal || stirring ? 0 : Math.sin(time * 2 + x) });
    c.translate(GIANT_CHEST.x * gu, GIANT_CHEST.y * gu);
    face(c, p, g.seat, GIANT_CHEST.r * gu);
    c.restore();
    tag(c, nameOf(p, g.seat), x, y + 0.75 * rem, Math.max(0.9 * rem, Math.min(1.3 * rem, gu * 9)), cols > 1 ? 8 : 11);
  }
  c.save();
  c.translate(line + 0.2 * u, h - 1.6 * rem);
  drawMarbles(c, giants.length > 2 ? 0.55 * rem : 0.8 * rem);
  c.restore();

  const ago = (at: number) => (s.t - at) / LIVE_HZ;
  const tags: (() => void)[] = [];
  const order = goats.map((g, i) => ({ g, i }));
  for (const { g, i } of order) {
    const { y } = place(i);
    let x = X(i, g.x);
    let up = 0;
    let turn = 0;
    const back = ago(g.caughtAt);
    if (back < FLY && !reduceMotion) {
      // Blown back to the start by the giant's shout.
      const k = back / FLY;
      x = X(i, g.from * (1 - k));
      up = Math.sin(k * Math.PI) * h * 0.12;
      turn = -k * Math.PI * 2;
    }
    if (g.home && !reduceMotion) up = Math.abs(Math.sin(time * 5 + i)) * 1.6 * u;
    drawCreeper(c, p, g, { x, y, up, turn, u });
    const name = nameOf(p, g.seat);
    // Left where it was seen, not over the crowd back at the start.
    if (back < 1.4) tags.push(() => words(c, 'Caught!', X(i, g.from) + 1.5 * u, y - 5 * u, small * (abreast > 1 ? 1.15 : 1.5), '#fff', '#b91c1c'));
    tags.push(() => tag(c, name, x, y + small * 0.55, small, abreast > 1 ? 7 : 11));
  }
  for (const t of tags) t();

  // What each giant's up to, over its head.
  for (const { g, x, y } of spots) {
    const over = Math.max(2 * rem, y - 92 * gu);
    const size = Math.max(1.6 * rem, 17 * gu);
    if (g.is === 'look') words(c, '!', x - 32 * gu, over + size * 0.6, size * 1.8, '#ffe45c', '#7f1d1d');
    else if (g.is !== 'rest') words(c, '?', x - 32 * gu, over + size * 0.6, size * 1.5, '#fff', '#1f2430');
    else
      for (let k = 0; k < 3; k++) {
        const t = reduceMotion ? (k + 1) / 4 : (time * 0.35 + k / 3) % 1;
        c.globalAlpha = Math.min(1, (1 - t) * 2.2) * Math.min(1, t * 5);
        words(c, 'z', x - (22 + t * 18) * gu, y - (64 + t * 24) * gu, size * (0.55 + t * 0.6), '#fff', '#35507a');
        c.globalAlpha = 1;
      }
  }
}

function drawCreeper(c: C, p: MinigameProps, g: Creeper, { x, y, up, turn, u }: { x: number; y: number; up: number; turn: number; u: number }) {
  ellipse(c, x, y, 4.6 * u, 1.2 * u, 'rgb(20 50 30 / 0.35)');
  c.save();
  c.translate(x, y - up);
  if (turn) {
    c.translate(0, -4 * u);
    c.rotate(turn);
    c.translate(0, 4 * u);
  }
  // Its legs go as far as it does, so a still goat is still.
  drawGoat(c, u, colorOf(p, g.seat), g.v > 0 ? (reduceMotion ? g.x * 0.5 : g.x * 1.6) : 0);
  c.translate(3.2 * u, -6.6 * u);
  drawHorns(c, 2.9 * u);
  face(c, p, g.seat, 2.9 * u);
  if (g.home) {
    c.translate(3.8 * u, 2.6 * u);
    ellipse(c, 0, 0, 1.5 * u, 1.5 * u, '#3f8efc', '#1f2430', 0.4 * u);
    ellipse(c, -0.4 * u, -0.5 * u, 0.4 * u, 0.4 * u, '#fff');
  }
  c.restore();
}

const count = (v: LiveView<GiantHud>) => ({ home: v.hud.home.length, need: goatsToReach(v.b.length) });

function Made({ v }: { v: LiveView<GiantHud> }) {
  const { home, need } = count(v);
  return (
    <div className="absolute top-4 left-4 rounded-full bg-black/55 px-6 py-1 text-white">
      <span className="font-heading text-4xl font-bold tabular-nums">
        {home} of {need} made it
      </span>
    </div>
  );
}

const Top = ({ title, line }: { title: string; line: string }) => (
  <div>
    <p className="font-heading text-2xl font-bold">{title}</p>
    <p className="text-muted-foreground">{line}</p>
  </div>
);

/** A goat's words, and for a moment after it's caught, that (and a buzz, so there's no need to look down). */
function GoatTop({ caught, line }: { caught: number; line: string }) {
  const was = useRef(caught);
  const [just, setJust] = useState(false);
  useEffect(() => {
    if (caught === was.current) return;
    was.current = caught;
    setJust(true);
    try {
      navigator.vibrate?.([60, 40, 120]);
    } catch {
      // A missed buzz doesn't matter.
    }
    return screenTimeout(() => setJust(false), 2_500);
  }, [caught]);
  return <div role="status">{just ? <Top title="Caught moving!" line="Back to the start. Let go, then hold to go again." /> : <Top title="You’re a goat" line={line} />}</div>;
}

export default liveScreens<GiantState, GiantHud>({
  sim: giantSim,
  draw,
  after(s) {
    if (s.did.stirs) [130, 105].forEach((f, i) => playNote(f, 0.22, { gain: 0.2, inMs: i * 160 }));
    if (s.did.looks) [392, 587].forEach((f, i) => playNote(f, 0.28, { gain: 0.15, inMs: i * 70 }));
    if (s.did.caught) [440, 330, 220].forEach((f, i) => playNote(f, 0.14, { gain: 0.1, inMs: 40 + i * 90 }));
    if (s.did.home) [660, 880, 1100].forEach((f, i) => playNote(f, 0.14, { gain: 0.12, inMs: i * 80 }));
  },
  Over: ({ v }) => (v.phase === 'play' ? <Made v={v} /> : null),
  pad(v, p) {
    const { home, need } = count(v);
    const left = need - home;
    if (v.a.includes(p.you ?? ''))
      return {
        button: 'Look!',
        top: <Top title={v.a.length > 1 ? 'You’re a giant' : 'You’re the giant'} line={`Look! opens your eyes. Flick the stick to fake a stir. Stop ${left === 1 ? 'the last one' : `${left} more`} getting through.`} />,
        hint: 'Flick to fake a stir',
        color: '#5f6f52',
      };
    return {
      top: <GoatTop caught={v.hud.caught[p.you ?? ''] ?? 0} line={`Let go when the giant stirs! ${left === 1 ? 'One more goat wins it.' : `${left} more goats win it.`}`} />,
      hold: { up: 'Hold to creep', down: 'Creeping…' },
      hint: 'Let go when the giant stirs',
      color: '#15803d',
    };
  },
  Out(v, p) {
    if (!p.you || !v.hud.home.includes(p.you)) return null;
    const { home, need } = count(v);
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-center" role="status">
        <p className="font-heading text-3xl font-bold">You made it!</p>
        <p className="text-muted-foreground text-lg">
          {need - home === 1 ? 'One more goat has' : `${need - home} more goats have`} to reach the marbles. Cheer them on!
        </p>
      </div>
    );
  },
  wins: { a: (v) => (v.a.length > 1 ? 'The giants win!' : 'The giant wins!'), b: () => 'The goats win!' },
});
