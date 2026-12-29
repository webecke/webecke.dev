/**
 * Round-Up's screens (rules: shared/quest/minigames/roundup.ts): on the TV, a hedge maze from
 * above with the pen in the middle, and on phones a stick and Sprint (the live kit, ../kits/live.tsx).
 *
 * The dogs run in a red glow, bigger than the goats. A gate somebody's standing at fills a ring
 * round them till it opens.
 */
import { LIVE_HZ, type LiveView } from '../../../../shared/quest/kits/live';
import { CELL, holdFor, loose, roundupSim, spotOf, type Maze, type RoundupHud, type RoundupState, type Runner } from '../../../../shared/quest/minigames/roundup';
import { liveScreens, type LiveDraw } from '../kits/live';
import { playNote } from '../sound';
import { drawDog, drawEars, drawGate, drawGoat, drawHorns, drawMaze, ellipse } from './roundup-art';
import { nameOf, type MinigameProps } from './types';

type C = CanvasRenderingContext2D;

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
  ellipse(c, 0, 0, r * 1.05, r * 1.05, colorOf(p, seat));
  c.save();
  c.beginPath();
  c.arc(0, 0, r * 0.86, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = '#f4efe4';
  c.fillRect(-r, -r, r * 2, r * 2);
  const img = pictureOf(p.people[seat]?.picture);
  if (img) c.drawImage(img, -r * 0.86, -r * 0.86, r * 1.72, r * 1.72);
  else {
    c.fillStyle = '#1f2430';
    c.font = `700 ${r}px "Space Grotesk", sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText([...nameOf(p, seat)][0]?.toUpperCase() ?? '?', 0, r * 0.06);
  }
  c.restore();
}

/** Words on a dark tag centered at x, its top at y. */
function tag(c: C, text: string, x: number, y: number, size: number, back = 'rgb(16 20 34 / 0.78)') {
  c.font = `700 ${size}px "Space Grotesk", sans-serif`;
  const w = c.measureText(text).width + size * 0.7;
  c.fillStyle = back;
  c.beginPath();
  c.roundRect(x - w / 2, y, w, size * 1.25, size * 0.6);
  c.fill();
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x, y + size * 0.67);
}
const short = (name: string, most: number) => ([...name].length > most ? `${[...name].slice(0, most - 1).join('')}…` : name);

// The maze is drawn once for each size.
let still: { maze: Maze; u: number; canvas: HTMLCanvasElement } | null = null;
function mazeOf(maze: Maze, u: number, m: number): HTMLCanvasElement {
  if (still?.maze !== maze || still.u !== u) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((maze.w * CELL * u + 2 * m) * 2);
    canvas.height = Math.ceil((maze.h * CELL * u + 2 * m) * 2);
    const c = canvas.getContext('2d')!;
    c.scale(2, 2);
    c.translate(m, m);
    drawMaze(c, maze, u);
    still = { maze, u, canvas };
  }
  return still.canvas;
}

/** Where each runner was last frame, and how far from there it's still drawn. */
const drawn = new WeakMap<RoundupState, Map<string, { x: number; y: number; dx: number; dy: number }>>();
/** Where to draw a runner: a small jump (a late turn goes back to its gap) is glided over, not shown as one. */
function glide(s: RoundupState, r: Runner, dt: number): { x: number; y: number } {
  if (!drawn.has(s)) drawn.set(s, new Map());
  const all = drawn.get(s)!;
  const was = all.get(r.seat) ?? { x: r.x, y: r.y, dx: 0, dy: 0 };
  const far = Math.hypot(was.x - r.x, was.y - r.y);
  // Further than running goes in a frame, and less than a trip out of the pen.
  const jumped = far > 1 + 45 * dt && far <= CELL;
  const ease = far > CELL ? 0 : Math.exp(-16 * dt);
  const dx = (was.dx + (jumped ? was.x - r.x : 0)) * ease;
  const dy = (was.dy + (jumped ? was.y - r.y : 0)) * ease;
  all.set(r.seat, { x: r.x, y: r.y, dx, dy });
  return { x: r.x + dx, y: r.y + dy };
}

function draw(s: RoundupState, { ctx: c, w, h, dt, time, rem, p }: LiveDraw) {
  c.fillStyle = '#123524';
  c.fillRect(0, 0, w, h);
  // The top is for the pen's count and the clock.
  const top = 5 * rem;
  const pad = 0.9 * rem;
  const { maze } = s;
  const u = Math.min((w - 2 * pad) / (maze.w * CELL), (h - top - pad) / (maze.h * CELL + 1));
  const left = (w - maze.w * CELL * u) / 2;
  const above = top + (h - top - pad - maze.h * CELL * u) / 2;
  const X = (x: number) => left + x * u;
  const Y = (y: number) => above + y * u;
  const m = 2 * u;
  c.drawImage(mazeOf(maze, u, m), X(0) - m, Y(0) - m, maze.w * CELL * u + 2 * m, maze.h * CELL * u + 2 * m);

  const ago = (at: number) => (s.at - at) / LIVE_HZ;
  const pen = { x: X(maze.pen.x * CELL), y: Y(maze.pen.y * CELL), w: maze.pen.w * CELL * u, h: maze.pen.h * CELL * u };
  const dogs = s.dogs.filter((d) => !d.gone);
  const goats = s.goats.filter((g) => !g.gone);
  const hold = holdFor(dogs.length, goats.length);
  const opened = s.opened && ago(s.opened.at) < 1.8 ? s.opened : null;

  // The gates: a spot to stand on, and how near it is to opening.
  for (const gate of [0, 1]) {
    const spot = spotOf(maze, maze.gates[gate]!);
    const [x, y] = [X(spot.x), Y(spot.y)];
    const on = s.pen.length > 0;
    const pulse = on && !reduceMotion ? 1 + Math.sin(time * 5) * 0.06 : 1;
    ellipse(c, x, y, 3.6 * u * pulse, 3.6 * u * pulse, on ? 'rgb(255 216 77 / 0.55)' : 'rgb(120 90 40 / 0.18)', on ? '#b07a00' : 'rgb(120 90 40 / 0.4)', 0.4 * u);
    const part = Math.min(1, s.held[gate]! / hold);
    if (part > 0) {
      c.beginPath();
      c.arc(x, y, 4.1 * u, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part);
      c.strokeStyle = '#15803d';
      c.lineWidth = 1.1 * u;
      c.stroke();
    }
    c.save();
    c.translate(gate ? pen.x + pen.w : pen.x, pen.y + pen.h / 2);
    drawGate(c, u, opened ? (gate ? -1 : 1) * Math.min(1, (1.8 - ago(opened.at)) * 2) : 0);
    c.restore();
  }

  const crowd = goats.length + dogs.length;
  const nameAt = (crowd > 12 ? 0.92 : 1.1) * rem;
  const most = crowd > 12 ? 8 : 11;

  /** Someone on their feet, `size` times a goat's. */
  const stand = (r: Pick<Runner, 'seat' | 'face' | 'going'>, x: number, y: number, dog: boolean, size: number) => {
    const k = u * size;
    const step = r.going ? time * 17 : 0;
    const bob = r.going && !reduceMotion ? Math.abs(Math.sin(step)) * 0.5 * k : 0;
    ellipse(c, x, y, 3.8 * k, 1.4 * k, 'rgb(50 35 10 / 0.35)');
    c.save();
    c.translate(x, y - bob);
    c.scale(r.face, 1);
    (dog ? drawDog : drawGoat)(c, k, colorOf(p, r.seat), reduceMotion ? 0 : step);
    c.restore();
    c.save();
    c.translate(x + r.face * 2 * k, y - bob - 5.3 * k);
    (dog ? drawEars : drawHorns)(c, 2.6 * k);
    face(c, p, r.seat, 2.6 * k);
    c.restore();
  };

  // In the pen, in rows.
  const inside = goats.filter((g) => g.penned).sort((a, b) => s.pen.indexOf(a.seat) - s.pen.indexOf(b.seat));
  const rows = inside.length > maze.pen.w * 1.6 ? 2 : 1;
  const each = Math.ceil(inside.length / rows);
  const slot = (i: number) => {
    const row = Math.floor(i / each);
    const inRow = Math.min(each, inside.length - row * each);
    return { x: pen.x + (pen.w * (i - row * each + 0.5 + (each - inRow) / 2)) / each, y: pen.y + pen.h * (rows === 1 ? 0.78 : row ? 0.95 : 0.55) };
  };
  inside.forEach((g, i) => {
    const at = slot(i);
    stand({ ...g, face: i % 2 ? -1 : 1, going: false }, at.x, at.y, false, rows === 2 ? 0.72 : 0.9);
  });

  // Runners, the lower ones in front. Goats on one path keep to a lane each, so none hides another.
  const running = [...loose(s).map((g) => ({ r: g as Runner, dog: false, safe: g.safe })), ...dogs.map((r) => ({ r, dog: true, safe: 0 }))].sort((a, b) => a.r.y - b.r.y);
  const at = new Map(running.map(({ r }) => [r.seat, glide(s, r, dt)]));
  const spot = (r: Runner, dog: boolean) => {
    const o = at.get(r.seat)!;
    const lane = dog ? 0 : ((s.goats.findIndex((g) => g.seat === r.seat) % 3) - 1) * 1.1;
    return { x: X(o.x + (r.dir % 2 ? lane : 0)), y: Y(o.y + 2.6 + (r.dir % 2 ? 0 : lane)) };
  };
  for (const { r, dog, safe } of running) {
    const { x, y } = spot(r, dog);
    if (dog) ellipse(c, x, y - 1.6 * u, 6 * u, 5 * u, 'rgb(220 38 38 / 0.32)', 'rgb(185 28 28 / 0.85)', 0.5 * u);
    else if (safe > 0) ellipse(c, x, y - 2.6 * u, 5 * u, 5 * u, 'rgb(255 255 255 / 0.4)', '#ffffff', 0.4 * u);
    if (r.sprint > 0 && !reduceMotion)
      for (const i of [1, 2, 3]) ellipse(c, x - (r.dir === 0 ? i : r.dir === 2 ? -i : 0) * 2.4 * u, y - (r.dir === 1 ? i : r.dir === 3 ? -i : 0) * 2.4 * u, (1.5 - i * 0.3) * u, (1.1 - i * 0.2) * u, 'rgb(255 255 255 / 0.75)');
    c.globalAlpha = safe > 0 && !reduceMotion && Math.floor(time * 8) % 2 ? 0.65 : 1;
    stand(r, x, y, dog, dog ? 1.15 : 0.95);
    c.globalAlpha = 1;
  }
  for (const { r, dog } of running) {
    const { x, y } = spot(r, dog);
    tag(c, short(nameOf(p, r.seat), most), x, y + 0.3 * u, dog ? nameAt * 1.1 : nameAt, dog ? 'rgb(153 27 27 / 0.92)' : undefined);
  }
  if (rows === 1) inside.forEach((g, i) => tag(c, short(nameOf(p, g.seat), most), slot(i).x, slot(i).y + 0.2 * u, nameAt));
  else inside.forEach((g, i) => tag(c, short(nameOf(p, g.seat), 5), slot(i).x, slot(i).y - 0.4 * u, nameAt * 0.85));

  // News, over everything.
  for (const f of s.caught) {
    const t = ago(f.at);
    if (t > 1.4) continue;
    if (!reduceMotion) ellipse(c, X(f.x), Y(f.y), (3 + t * 9) * u, (3 + t * 9) * u, null, `rgb(220 38 38 / ${Math.max(0, 1 - t)})`, 0.8 * u);
    c.globalAlpha = Math.min(1, (1.4 - t) * 3);
    tag(c, `${short(nameOf(p, f.seat), 11)} is caught!`, X(f.x), Y(f.y) - (7 + (reduceMotion ? 0 : t * 3)) * u, 1.3 * rem, 'rgb(153 27 27 / 0.92)');
    c.globalAlpha = 1;
  }
  if (opened) tag(c, `${short(nameOf(p, opened.by), 11)} opened the gate!`, pen.x + pen.w / 2, pen.y + pen.h / 2 - 1.1 * rem, 1.7 * rem, 'rgb(21 128 61 / 0.95)');
}

function InPen({ v }: { v: LiveView<RoundupHud> }) {
  return (
    <div className="absolute top-4 left-4 flex items-baseline gap-4 rounded-full bg-black/55 px-6 py-1 text-white">
      <span className="font-heading text-4xl font-bold tabular-nums">{v.hud.pen.length} in the pen</span>
      <span className="text-2xl font-semibold text-white/85">{v.a.length === 1 ? 'The dog needs' : 'The dogs need'} {v.hud.need}</span>
    </div>
  );
}

const Top = ({ title, line }: { title: string; line: string }) => (
  <div>
    <p className="font-heading text-xl font-bold">{title}</p>
    <p className="text-muted-foreground">{line}</p>
  </div>
);

export default liveScreens<RoundupState, RoundupHud>({
  sim: roundupSim,
  draw,
  after(s) {
    if (s.did.catches) [440, 330].forEach((f, i) => playNote(f, 0.14, { gain: 0.12, inMs: i * 90 }));
    if (s.did.opens) [523, 659, 784, 1047].forEach((f, i) => playNote(f, 0.16, { gain: 0.13, inMs: i * 80 }));
    // A tick as a gate gives way.
    const held = Math.max(...s.held);
    if (held > 0 && loose(s).length && Math.floor(held * 4) !== Math.floor((held - 1 / LIVE_HZ) * 4)) playNote(600 + held * 180, 0.05, { gain: 0.05 });
  },
  Over: ({ v }) => (v.phase === 'play' ? <InPen v={v} /> : null),
  pad(v, p) {
    const { pen, need } = v.hud;
    if (v.a.includes(p.you ?? ''))
      return { button: 'Sprint!', top: <Top title="You’re a sheepdog" line={`${pen.length} in the pen. Get ${need} in there at once to win.`} />, hint: 'Drag to run, let go to stop', color: '#b91c1c', ways: true };
    return {
      button: 'Sprint!',
      top: <Top title="You’re a goat" line={pen.length ? `${many(pen.length, 'goat')} in the pen. Stand at a gate to let them out!` : 'Keep away from the dogs till time’s up.'} />,
      hint: 'Drag to run, let go to stop',
      color: '#15803d',
      ways: true,
    };
  },
  Out(v, p) {
    if (!p.you || !v.hud.pen.includes(p.you)) return null;
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-center" role="status">
        <p className="font-heading text-3xl font-bold">You’re in the pen!</p>
        <p className="text-muted-foreground text-lg">Call for help. If a goat stands at a gate for about four seconds, with no dog close, everyone gets out.</p>
      </div>
    );
  },
  wins: { a: (v) => (v.a.length > 1 ? 'The dogs win!' : 'The dog wins!'), b: () => 'The goats win!' },
});
