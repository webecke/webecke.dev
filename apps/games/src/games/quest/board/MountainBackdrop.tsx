/**
 * Goat Mountain's scene, behind the trail and the spaces: golden hour over alpine
 * country. Far ranges fade into the haze, clouds drift, a waterfall spills down the
 * left cliff, a little lake sits in the first fork's loop, a hut smokes on the right
 * meadow, and the trail starts at a wooden sign. Drawn in map units (1600 × 900),
 * shapes only. The light comes from the low sun on the left.
 *
 * The pines, rocks and flowers are scattered once, by a fixed seed, and kept off the
 * trail and the spaces, so they never hide a piece.
 */
import { memo } from 'react';
import { MAP_H, MAP_W } from '../../../../shared/quest/map';
import { MOUNTAIN } from '../../../../shared/quest/maps/mountain';
import { legPoint, trailLegs, trailPoints, type XY } from './geometry';
import { useBoardIds } from './ids';

/** A small seeded random, so the scenery is the same on every screen. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n1 = (v: number) => Math.round(v * 10) / 10;

const TRAIL = trailPoints(MOUNTAIN, 10);
const SPOTS: XY[] = MOUNTAIN.spaces.map((s) => ({ x: s.x, y: s.y }));

/** Places scenery mustn't cover, besides the trail: the water, the hut, the sign. */
const KEEP_OUT: { x: number; y: number; rx: number; ry: number }[] = [
  { x: 880, y: 706, rx: 104, ry: 46 }, // the lake
  { x: 250, y: 493, rx: 50, ry: 82 }, // the waterfall
  { x: 252, y: 562, rx: 70, ry: 24 }, // its pool
  { x: 46, y: 712, rx: 50, ry: 56 }, // the trailhead sign
  { x: 1196, y: 588, rx: 64, ry: 52 }, // the hut
];

function clear(p: XY, trail: number, space: number): boolean {
  for (const t of TRAIL) if (Math.hypot(t.x - p.x, t.y - p.y) < trail) return false;
  for (const s of SPOTS) if (Math.hypot(s.x - p.x, s.y - p.y) < space) return false;
  for (const k of KEEP_OUT) if (((p.x - k.x) / k.rx) ** 2 + ((p.y - k.y) / k.ry) ** 2 < 1) return false;
  return p.x > -20 && p.x < MAP_W + 20 && p.y < MAP_H + 10;
}

/** The stream, from the waterfall's pool off the left edge. */
const STREAM = 'M214 568C184 590 156 592 128 616C100 640 64 660 -10 668';
const STREAM_PTS: XY[] = [
  [214, 568], [180, 590], [150, 598], [128, 616], [100, 638], [64, 656], [20, 666],
].map(([x, y]) => ({ x, y }));

interface Tree {
  x: number;
  y: number;
  s: number;
  kind: 'pine' | 'pine-dark' | 'bush';
}

/** Trees in groves: [x, y, spread, how many, share of bushes]. */
const GROVES: [number, number, number, number, number][] = [
  [64, 610, 74, 10, 0.1],
  [176, 503, 40, 4, 0],
  [330, 650, 86, 11, 0.25],
  [520, 612, 56, 6, 0.2],
  [436, 552, 36, 3, 0],
  [470, 433, 40, 3, 0],
  [720, 453, 54, 4, 0],
  [830, 461, 64, 5, 0],
  [1000, 484, 64, 6, 0.1],
  [1120, 522, 70, 7, 0.1],
  [1250, 478, 80, 9, 0],
  [1170, 680, 60, 5, 0.3],
  [1280, 760, 80, 8, 0.2],
  [1300, 600, 50, 4, 0],
  [1470, 535, 120, 13, 0],
  [1490, 760, 110, 11, 0.1],
  [600, 890, 110, 6, 0.4],
  [980, 890, 80, 4, 0.4],
  [300, 459, 26, 2, 0],
  [1060, 433, 40, 3, 0],
  [900, 414, 30, 2, 0],
];

const TREES: Tree[] = (() => {
  const rnd = seeded(1771);
  const out: Tree[] = [];
  for (const [cx, cy, spread, n, bushes] of GROVES) {
    for (let i = 0, tries = 0; i < n && tries < n * 10; tries++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * spread;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d * 0.7;
      // Farther up the mountain, smaller.
      const s = (0.42 + (y / MAP_H) * 0.6) * (0.82 + rnd() * 0.4);
      const bush = rnd() < bushes;
      const top = { x, y: y - (bush ? 16 : 38) * s };
      if (!clear({ x, y }, 22 + 13 * s, 48) || !clear(top, 20 + 12 * s, 44)) continue;
      if (STREAM_PTS.some((p) => Math.hypot(p.x - x, p.y - y) < 22)) continue;
      out.push({ x, y, s, kind: bush ? 'bush' : rnd() < 0.35 ? 'pine-dark' : 'pine' });
      i++;
    }
  }
  return out.sort((a, b) => a.y - b.y);
})();

const ROCKS: { x: number; y: number; s: number; flip: boolean }[] = (() => {
  const rnd = seeded(42);
  const at: [number, number][] = [
    [520, 395], [860, 371], [1190, 371], [300, 492], [140, 560], [652, 574], [1040, 513],
    [1110, 790], [760, 884], [404, 604], [1290, 420], [540, 355], [1002, 640], [1220, 880],
    [182, 886], [742, 660], [540, 535], [300, 760], [1236, 535],
  ];
  const loose = at
    .map(([x, y]) => ({ x, y, s: 0.42 + (y / MAP_H) * 0.62 + rnd() * 0.2, flip: rnd() < 0.5 }))
    .filter((r) => clear(r, 28 + 14 * r.s, 50));
  // Boulders along both sides of each steep way, so it reads as a scramble up the rocks.
  const scree: typeof loose = [];
  for (const leg of trailLegs(MOUNTAIN)) {
    if (!leg.steep) continue;
    for (const t of [0.3, 0.5, 0.72]) {
      const p = legPoint(leg, t);
      const q = legPoint(leg, t + 0.02);
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      for (const side of [-1, 1]) {
        if (rnd() < 0.25) continue;
        const off = 30 + rnd() * 8;
        const x = p.x + (-(q.y - p.y) / len) * off * side;
        const y = p.y + ((q.x - p.x) / len) * off * side + 8;
        if (SPOTS.some((sp) => Math.hypot(sp.x - x, sp.y - y) < 50)) continue;
        if (TRAIL.some((tp) => Math.hypot(tp.x - x, tp.y - y + 8) < 24)) continue;
        scree.push({ x, y, s: 0.42 + rnd() * 0.22, flip: rnd() < 0.5 });
      }
    }
  }
  return [...loose, ...scree].sort((a, b) => a.y - b.y);
})();

/** Flowers in little patches on the lower meadows: [x, y, color]. */
const FLOWERS: [number, number, number][] = (() => {
  const rnd = seeded(7);
  const out: [number, number, number][] = [];
  const patches: [number, number][] = [
    [40, 820], [180, 760], [300, 860], [420, 720], [520, 860], [640, 806], [180, 880], [760, 872],
    [940, 872], [1080, 860], [560, 690], [330, 560], [520, 520], [700, 560], [1110, 620], [80, 880],
    [860, 640], [980, 700], [400, 770], [1200, 720],
  ];
  patches.forEach(([px, py], n) => {
    const c = n % 4;
    for (let i = 0; i < 9; i++) {
      const x = px + (rnd() - 0.5) * 60;
      const y = py + (rnd() - 0.5) * 26;
      if (!clear({ x, y }, 22, 40)) continue;
      out.push([n1(x), n1(y), rnd() < 0.75 ? c : (c + 1) % 4]);
    }
  });
  return out;
})();

const FLOWER_COLORS = ['#fffaf0', '#ffd84a', '#ff8fb8', '#c4a6ff'];

/** Grass tufts on the meadows. */
const TUFTS: [number, number, number][] = (() => {
  const rnd = seeded(99);
  const out: [number, number, number][] = [];
  for (let i = 0; i < 140; i++) {
    const x = rnd() * 1360;
    const y = 470 + rnd() * 430;
    if (y < 560 && x < 300) continue;
    if (!clear({ x, y }, 22, 38)) continue;
    out.push([n1(x), n1(y), n1(0.6 + (y / MAP_H) * 0.7)]);
  }
  return out;
})();

/** The main mountain's outline, left foot to right foot, over the summit. */
const MOUNTAIN_EDGE =
  'M-40 600L40 552L104 527L160 488L206 440L254 407L300 365L346 325L392 278L420 242L446 262L470 286L500 300L534 288L568 303L606 290L650 282L700 268L748 258L800 242L850 234L898 216L948 200L986 184L1012 172L1040 194L1072 212L1106 242L1146 262L1186 290L1226 310L1274 329L1330 355L1396 379L1458 405L1530 427L1640 457V900H-40Z';

/** Where the meadows start, across the mountain. */
const GRASS_EDGE =
  'M-40 572C10 555 60 560 112 552C160 545 180 555 204 547L222 552C250 535 290 513 330 503C380 490 420 486 470 475C510 466 530 478 556 483C566 465 640 461 700 457C760 453 800 446 850 441C900 436 940 446 1000 441C1060 436 1100 446 1150 453C1210 462 1250 467 1310 472C1380 478 1440 479 1500 485C1560 492 1600 495 1640 498V900H-40Z';

/** Rolling knolls on the meadows, lit on top: [x, y, half-width, height]. */
const KNOLLS: [number, number, number, number][] = [
  [380, 640, 260, 110],
  [800, 560, 300, 130],
  [150, 830, 240, 90],
  [1160, 640, 220, 110],
  [640, 900, 330, 120],
  [1060, 900, 240, 90],
  [1460, 560, 220, 110],
];

function Pine({ dark }: { dark?: boolean }) {
  const { id } = useBoardIds();
  const tiers: [number, number, number][] = [
    [-70, -46, 10],
    [-60, -33, 15],
    [-47, -18, 20],
    [-33, -4, 24],
  ];
  const [shade, lit, rim] = dark ? ['#1c4434', '#2c5f45', '#8fb878'] : ['#2a6340', '#4f9a4c', '#d8e47e'];
  return (
    <g id={id(dark ? 'pine-dark' : 'pine')}>
      <ellipse cx="4" cy="1" rx="20" ry="4.5" fill="#1d2a1c" opacity="0.3" />
      <rect x="-2.8" y="-10" width="5.6" height="11" rx="1.2" fill="#5b3a22" />
      {tiers.map(([top, base, w]) => {
        const mid = top + (base - top) * 0.58;
        return (
          <g key={top}>
            <path
              d={`M0 ${top}L${-w * 0.56} ${mid}L${-w * 0.4} ${mid + 1.2}L${-w} ${base}Q0 ${base + 5} ${w} ${base}L${w * 0.4} ${mid + 1.2}L${w * 0.56} ${mid}Z`}
              fill={shade}
            />
            <path d={`M0 ${top}L${-w * 0.56} ${mid}L${-w * 0.4} ${mid + 1.2}L${-w} ${base}Q${-w * 0.4} ${base + 3.6} 0 ${base + 3.2}Z`} fill={lit} />
            <path d={`M0 ${top}L${-w * 0.56} ${mid}M${-w * 0.4} ${mid + 1.2}L${-w} ${base}`} stroke={rim} strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
          </g>
        );
      })}
    </g>
  );
}

function Bush() {
  const { id } = useBoardIds();
  return (
    <g id={id('bush')}>
      <ellipse cx="3" cy="1" rx="22" ry="5" fill="#1d2a1c" opacity="0.3" />
      <circle cx="-9" cy="-9" r="11" fill="#3f7f3c" />
      <circle cx="9" cy="-9" r="11" fill="#2f6a37" />
      <circle cx="0" cy="-17" r="12" fill="#4b9143" />
      <circle cx="-4" cy="-21" r="6" fill="#86be56" />
      <circle cx="-13" cy="-12" r="4.5" fill="#86be56" />
      <circle cx="6" cy="-14" r="2" fill="#ff7a8a" />
      <circle cx="-6" cy="-6" r="2" fill="#fff0f0" />
      <circle cx="11" cy="-5" r="2" fill="#ff7a8a" />
    </g>
  );
}

function Rock() {
  const { id } = useBoardIds();
  return (
    <g id={id('boulder')}>
      <ellipse cx="3" cy="2" rx="27" ry="6" fill="#1d1a24" opacity="0.3" />
      <path d="M-24 2L-20 -12L-8 -22L8 -20L20 -10L25 2Z" fill="#76657a" />
      <path d="M-24 2L-20 -12L-8 -22L-2 -8L-10 2Z" fill="#e0bb9c" />
      <path d="M-8 -22L8 -20L20 -10L4 -9L-2 -8Z" fill="#b89d8e" />
      <path d="M-24 2L-20 -12L-8 -22L8 -20L20 -10L25 2Z" fill="none" stroke="#3e3240" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M8 -4q6 -2 10 2" stroke="#7fae55" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </g>
  );
}

function Cloud({ x, y, s, className }: { x: number; y: number; s: number; className: string }) {
  const { url } = useBoardIds();
  return (
    <g className={className}>
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <path
          d="M-104 22C-128 22 -126 -2 -100 -4C-102 -28 -66 -38 -50 -20C-44 -50 2 -58 18 -28C30 -48 70 -44 72 -14C96 -22 120 0 104 22Z"
          fill={url('cloud')}
        />
        <path d="M-50 -20C-44 -50 2 -58 18 -28C4 -40 -30 -42 -50 -20Z" fill="#fffdf6" opacity="0.9" />
        <path d="M-104 22C-60 12 50 12 104 22Z" fill="#c4809c" opacity="0.4" />
      </g>
    </g>
  );
}

/** A far range of peaks, closed off along the bottom. */
function range(points: [number, number][], base = 900): string {
  return `M-40 ${base}` + points.map(([x, y]) => `L${x} ${y}`).join('') + `L1640 ${base}Z`;
}

const FAR_PTS: [number, number][] = [
  [-40, 430], [60, 352], [130, 390], [210, 296], [290, 360], [360, 330], [430, 380], [520, 300], [600, 350],
  [700, 270], [790, 330], [880, 290], [980, 340], [1080, 250], [1160, 300], [1240, 214], [1330, 290], [1420, 236],
  [1500, 300], [1580, 256], [1640, 300],
];
const FAR = range(FAR_PTS);
const MID = range([
  [-40, 480], [40, 424], [110, 452], [180, 384], [250, 432], [330, 404], [400, 460], [480, 420], [560, 470],
  [1080, 330], [1150, 286], [1220, 340], [1300, 296], [1380, 350], [1460, 306], [1540, 360], [1640, 336],
]);

/** Snow on the far peaks: a little cap under each top. */
const FAR_SNOW = FAR_PTS.slice(1, -1)
  .filter((p, i, a) => i > 0 && i < a.length - 1 && p[1] < a[i - 1][1] && p[1] < a[i + 1][1])
  .map(([x, y]) => `M${x} ${y}l-14 18l7 -3l7 6l6 -5l8 2Z`)
  .join('');

/** A row of tiny far-off pines along the bottom of a range. */
function treeline(x0: number, x1: number, y: number, seed: number): string {
  const rnd = seeded(seed);
  let d = '';
  for (let x = x0; x < x1; x += 7 + rnd() * 7) {
    const h = 10 + rnd() * 14;
    const yy = y + rnd() * 8;
    d += `M${n1(x - 5)} ${n1(yy)}L${n1(x)} ${n1(yy - h)}L${n1(x + 5)} ${n1(yy)}Z`;
  }
  return d;
}
const TREELINE_LEFT = treeline(-30, 230, 520, 3);
const TREELINE_RIGHT = treeline(1200, 1640, 410, 5);

function knollPath([x, y, w, h]: [number, number, number, number]): string {
  return `M${x - w} ${y + h * 0.5}C${x - w * 0.6} ${y - h * 0.4} ${x - w * 0.25} ${y - h * 0.5} ${x} ${y - h * 0.5}C${x + w * 0.35} ${y - h * 0.5} ${x + w * 0.65} ${y - h * 0.3} ${x + w} ${y + h * 0.5}Z`;
}

export const MountainBackdrop = memo(function MountainBackdrop() {
  const { id, url, href } = useBoardIds();
  return (
    <g aria-hidden>
      <defs>
        <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#36407f" />
          <stop offset="0.2" stopColor="#6f68ab" />
          <stop offset="0.4" stopColor="#cf8ea6" />
          <stop offset="0.58" stopColor="#f6ae7e" />
          <stop offset="0.76" stopColor="#ffd590" />
          <stop offset="1" stopColor="#ffe9bb" />
        </linearGradient>
        <radialGradient id={id('sun')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fffbe0" />
          <stop offset="0.1" stopColor="#fff1b0" stopOpacity="0.95" />
          <stop offset="0.38" stopColor="#ffd27a" stopOpacity="0.42" />
          <stop offset="1" stopColor="#ffb36b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('cloud')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff4e6" />
          <stop offset="0.55" stopColor="#ffd2bd" />
          <stop offset="1" stopColor="#eda1a8" />
        </linearGradient>
        <linearGradient id={id('far')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c296b8" />
          <stop offset="0.5" stopColor="#ebb8b0" />
        </linearGradient>
        <linearGradient id={id('mid')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8f74a6" />
          <stop offset="0.5" stopColor="#c597a8" />
        </linearGradient>
        <linearGradient id={id('rock')} x1="0" y1="0" x2="0.15" y2="1">
          <stop offset="0" stopColor="#c9907e" />
          <stop offset="0.3" stopColor="#a27a80" />
          <stop offset="0.6" stopColor="#7a6a7e" />
        </linearGradient>
        <linearGradient id={id('cliff')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#d9a88c" />
          <stop offset="0.45" stopColor="#a48088" />
          <stop offset="1" stopColor="#5f5070" />
        </linearGradient>
        <linearGradient id={id('grass')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b7c25c" />
          <stop offset="0.2" stopColor="#93bb50" />
          <stop offset="0.62" stopColor="#6aa947" />
          <stop offset="1" stopColor="#4e913e" />
        </linearGradient>
        <linearGradient id={id('knoll')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e6e488" stopOpacity="0.5" />
          <stop offset="0.5" stopColor="#c9d873" stopOpacity="0.16" />
          <stop offset="1" stopColor="#c9d873" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id('shade')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1f3a5c" stopOpacity="0" />
          <stop offset="0.35" stopColor="#1f3a5c" stopOpacity="0.22" />
          <stop offset="1" stopColor="#1f3a5c" stopOpacity="0.34" />
        </linearGradient>
        <linearGradient id={id('snow')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffaf2" />
          <stop offset="0.6" stopColor="#ffe6d6" />
          <stop offset="1" stopColor="#d9c8e6" />
        </linearGradient>
        <linearGradient id={id('water')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b68aa" />
          <stop offset="0.55" stopColor="#69a3d4" />
          <stop offset="1" stopColor="#c2e3f2" />
        </linearGradient>
        <linearGradient id={id('fall')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e8f6ff" />
          <stop offset="1" stopColor="#a3d2ef" />
        </linearGradient>
        <radialGradient id={id('summit-glow')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff4c4" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffd27a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('haze')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd9a8" stopOpacity="0" />
          <stop offset="1" stopColor="#ffd9a8" stopOpacity="0.6" />
        </linearGradient>
        <radialGradient id={id('vignette')} cx="0.45" cy="0.48" r="0.78">
          <stop offset="0.62" stopColor="#1b1030" stopOpacity="0" />
          <stop offset="1" stopColor="#1b1030" stopOpacity="0.32" />
        </radialGradient>
        <Pine />
        <Pine dark />
        <Bush />
        <Rock />
      </defs>

      {/* Sky, the low sun and its rays. */}
      <rect width={MAP_W} height={MAP_H} fill={url('sky')} />
      <g fill="#fff3c8" opacity="0.13">
        <path d="M140 372L-40 120L-40 40Z" />
        <path d="M140 372L120 -10L230 -10Z" />
        <path d="M140 372L420 -10L560 -10Z" />
        <path d="M140 372L860 40L900 150Z" />
      </g>
      <circle cx="140" cy="372" r="440" fill={url('sun')} />
      <circle cx="140" cy="372" r="42" fill="#fff8dc" />
      <g stroke="#fff3e0" strokeWidth="3" strokeLinecap="round" opacity="0.35">
        <path d="M520 60h180M560 74h120M1180 40h150M1220 54h90" />
      </g>

      <Cloud x={300} y={104} s={1.05} className="qb-cloud" />
      <Cloud x={690} y={46} s={0.62} className="qb-cloud qb-slow" />
      <Cloud x={1370} y={118} s={0.95} className="qb-cloud qb-slower" />

      {/* Far ranges, fading into the haze. */}
      <path d={FAR} fill={url('far')} />
      <path d={FAR_SNOW} fill="#fbe9ea" opacity="0.75" />
      <path d={MID} fill={url('mid')} />
      <path d={TREELINE_LEFT + TREELINE_RIGHT} fill="#86709c" />
      <rect y="240" width={MAP_W} height="320" fill={url('haze')} />
      <Cloud x={120} y={300} s={0.55} className="qb-cloud qb-slower" />

      {/* The mountain: rock, its ridges and shadowed faces, then snow. */}
      <path d={MOUNTAIN_EDGE} fill={url('rock')} />
      <g fill="#3e3266" opacity="0.3">
        <path d="M1012 172L1040 194L1072 212L1106 242L1146 262L1186 290L1226 310L1274 329L1330 355L1396 379L1458 405L1530 427L1640 457V560L1120 535L1070 414L1034 319Z" />
        <path d="M420 242L446 262L470 286L500 300L470 363L430 414L404 344Z" />
        <path d="M800 242L850 234L898 216L948 200L986 184L1012 172L966 280L910 338L884 300Z" opacity="0.45" />
        <path d="M606 290L650 282L700 268L690 332L650 363L628 325Z" opacity="0.6" />
      </g>
      <g stroke="#ffd9b0" strokeWidth="3" fill="none" opacity="0.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M1012 172L1034 319L1070 414" />
        <path d="M420 242L404 344L430 414" />
        <path d="M1012 172L966 280L910 338" />
        <path d="M606 290L628 325L650 363" />
      </g>
      {/* Strata on the rock. */}
      <g stroke="#f3c6a4" strokeWidth="2.2" fill="none" opacity="0.4" strokeLinecap="round">
        <path d="M760 306l40 -5l30 4M720 341l48 -6l22 3M860 325l40 -8M300 395l36 -5M340 363l30 -6M478 329l40 -4M560 370l34 -3l20 4M860 370l50 -6" />
      </g>
      <g stroke="#4a3a66" strokeWidth="2.2" fill="none" opacity="0.32" strokeLinecap="round">
        <path d="M1110 325l50 6M1150 363l60 9M1090 395l40 4M1200 408l50 9M1260 382l40 8" />
      </g>
      {/* Snow lingering in the gullies near the top. */}
      <g fill={url('snow')} opacity="0.9">
        <path d="M934 262L944 254L930 300L916 329L910 327L922 300Z" />
        <path d="M1088 248L1100 254L1120 300L1132 323L1124 324L1108 300Z" opacity="0.7" />
        <path d="M868 240L878 238L862 270L846 300L842 296L856 268Z" />
        <path d="M1150 268L1162 274L1190 306L1182 308L1164 290Z" opacity="0.7" />
        <path d="M380 300L390 294L380 319L368 338L364 336L374 319Z" />
      </g>
      <circle cx="1012" cy="250" r="180" fill={url('summit-glow')} />
      <g fill="#fffbe6">
        {[
          [1092, 190, 1],
          [930, 180, 0.8],
          [1120, 270, 0.6],
          [900, 246, 0.55],
        ].map(([x, y, k]) => (
          <path key={x} d="M0 -10C1 -3 3 -1 10 0C3 1 1 3 0 10C-1 3 -3 1 -10 0C-3 -1 -1 -3 0 -10Z" transform={`translate(${x} ${y}) scale(${k})`} />
        ))}
      </g>
      <path
        d="M1012 172L1040 194L1072 212L1100 238L1084 246L1070 236L1056 260L1040 250L1026 282L1010 266L992 290L980 268L962 278L956 254L936 260L948 232L966 210L986 184Z"
        fill={url('snow')}
      />
      <path d="M1012 172L1040 194L1072 212L1100 238L1084 246L1070 236L1056 260L1040 250L1026 282L1014 214Z" fill="#b6a2d8" opacity="0.55" />
      <path d="M420 242L446 262L462 278L450 282L440 274L430 296L420 282L408 300L398 286L388 292L404 262Z" fill={url('snow')} />
      <path d="M420 242L446 262L462 278L450 282L440 274L430 296L424 260Z" fill="#b6a2d8" opacity="0.5" />

      {/* The cliffs the steep ways climb. */}
      <path d="M540 495L548 446L566 395L600 348L652 311L708 306L700 351L668 395L650 446L640 492Z" fill={url('cliff')} opacity="0.9" />
      <g stroke="#4a3a5e" strokeWidth="2" opacity="0.35" strokeLinecap="round">
        <path d="M570 484l6 -32M620 471l4 -38M600 408l10 -32M650 370l12 -32M680 332l6 -19" />
      </g>

      {/* The meadows, their knolls and the shade on the far side. */}
      <path d={GRASS_EDGE} fill={url('grass')} />
      {KNOLLS.map((k, i) => (
        <path key={i} d={knollPath(k)} fill={url('knoll')} />
      ))}
      <path d="M1060 433C1090 497 1110 560 1180 680C1230 760 1260 840 1280 900H1640V484Z" fill={url('shade')} />

      {/* The waterfall's cliff, the fall and its pool, and the stream. */}
      <path d="M204 446L276 418L296 471L294 537L210 551L194 492Z" fill="#6a5670" />
      <path d="M204 446L240 433L236 551L210 551L194 492Z" fill="#b38c84" />
      <path d="M204 446L276 418" stroke="#f0c6a4" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
      <path d="M234 428C238 471 234 509 240 555L262 555C256 509 262 471 258 426Z" fill={url('fall')} />
      <path
        d="M240 431C244 471 240 509 246 554M250 429C252 471 248 509 254 554M256 428C258 471 256 509 260 552"
        stroke="#fff"
        strokeWidth="2.2"
        strokeDasharray="14 10"
        fill="none"
        className="qb-fall"
        opacity="0.9"
      />
      <ellipse cx="252" cy="562" rx="62" ry="17" fill="#e8dfc0" />
      <ellipse cx="252" cy="561" rx="56" ry="14" fill={url('water')} />
      <path d={STREAM} stroke="#e8dfc0" strokeWidth="17" fill="none" strokeLinecap="round" />
      <path d={STREAM} stroke="#6fb0dc" strokeWidth="12" fill="none" strokeLinecap="round" />
      <path d={STREAM} stroke="#d4eef8" strokeWidth="3" fill="none" strokeDasharray="10 16" strokeLinecap="round" />
      <g fill="#fff" opacity="0.9">
        <ellipse cx="238" cy="556" rx="17" ry="7" />
        <ellipse cx="266" cy="556" rx="15" ry="6" />
        <ellipse cx="252" cy="552" rx="11" ry="6" />
        <circle cx="222" cy="551" r="4" opacity="0.6" />
        <circle cx="282" cy="550" r="5" opacity="0.5" />
      </g>

      {/* The lake in the first fork's loop, with the summit in it. */}
      <ellipse cx="880" cy="709" rx="94" ry="35" fill="#e6d59e" />
      <ellipse cx="880" cy="707" rx="86" ry="30" fill={url('water')} />
      <path d="M868 690L888 724L908 690Z" fill="#fff6e0" opacity="0.35" />
      <path d="M828 702h40M892 714h44M848 722h24" stroke="#fff5cf" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
      <g fill="#5fa64a">
        <ellipse cx="926" cy="696" rx="7" ry="3" />
        <ellipse cx="840" cy="716" rx="6" ry="2.6" />
      </g>
      <circle cx="928" cy="694" r="2.2" fill="#ffb3c8" />
      <g stroke="#3f7a3a" strokeWidth="2.4" strokeLinecap="round">
        <path d="M798 718l-4 -16M804 720l2 -18M810 718l6 -14M954 706l-2 -16M960 708l4 -14" />
      </g>

      {/* Tufts, rocks and trees, back to front. */}
      <g stroke="#3f7f35" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.7">
        {TUFTS.map(([x, y, s], i) => (
          <path key={i} d={`M${x} ${y}l${-3 * s} ${-7 * s}M${x} ${y}l0 ${-9 * s}M${x} ${y}l${3 * s} ${-7 * s}`} />
        ))}
      </g>
      {ROCKS.map((r, i) => (
        <use key={`r${i}`} href={href('boulder')} transform={`translate(${r.x} ${r.y}) scale(${n1(r.flip ? -r.s * 10 : r.s * 10) / 10} ${n1(r.s * 10) / 10})`} />
      ))}
      {TREES.map((t, i) => (
        <use key={`t${i}`} href={href(t.kind)} transform={`translate(${n1(t.x)} ${n1(t.y)}) scale(${t.s.toFixed(3)})`} />
      ))}
      <g>
        {FLOWERS.map(([x, y, c], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r="3" fill={FLOWER_COLORS[c]} />
            <circle cx={x} cy={y} r="1" fill="#e0902a" />
          </g>
        ))}
      </g>

      {/* The hut on the right meadow, smoke going up. */}
      <g transform="translate(1196 610)">
        <ellipse cx="4" cy="4" rx="54" ry="10" fill="#1d2a1c" opacity="0.3" />
        <rect x="-36" y="-34" width="72" height="38" fill="#a8693a" />
        <path d="M-36 -34h72v38h-72z" fill="none" stroke="#5a3416" strokeWidth="2" />
        <path d="M0 -34h36v38h-36z" fill="#7a4626" />
        <path d="M-36 -22h72M-36 -10h72" stroke="#5a3416" strokeWidth="1.4" opacity="0.6" />
        <rect x="-26" y="-24" width="14" height="12" rx="1" fill="#ffd36b" stroke="#5a3416" strokeWidth="2" />
        <path d="M-19 -24v12M-26 -18h14" stroke="#5a3416" strokeWidth="1.4" />
        <rect x="6" y="-20" width="14" height="24" rx="1.5" fill="#4a2a14" />
        <path d="M-46 -30L0 -66L46 -30Z" fill="#6b3a2a" />
        <path d="M-46 -30L0 -66L0 -30Z" fill="#b25a3c" />
        <path d="M-46 -30L0 -66L46 -30" fill="none" stroke="#3e1e14" strokeWidth="2.4" strokeLinejoin="round" />
        <rect x="18" y="-66" width="10" height="20" fill="#7a6a72" stroke="#3e3240" strokeWidth="1.6" />
        <g fill="#f4ece8" opacity="0.6">
          <circle cx="25" cy="-76" r="6" />
          <circle cx="31" cy="-90" r="8" />
          <circle cx="40" cy="-106" r="10" opacity="0.7" />
        </g>
      </g>

      {/* The trailhead sign. */}
      <g transform="translate(46 742)">
        <ellipse cx="0" cy="4" rx="36" ry="7" fill="#1d2a1c" opacity="0.3" />
        <rect x="-24" y="-44" width="6" height="48" rx="2" fill="#6b4425" />
        <rect x="18" y="-44" width="6" height="48" rx="2" fill="#6b4425" />
        <rect x="-33" y="-60" width="66" height="32" rx="5" fill="#b9793f" stroke="#5a3416" strokeWidth="2.4" />
        <path d="M-31 -50h62M-31 -40h62" stroke="#9a6232" strokeWidth="1.2" />
        <path d="M-24 -34L-12 -51L-4 -41L4 -53L18 -34Z" fill="#5a3416" />
        <path d="M-12 -51L-16 -45L-12 -46L-9 -43L-8 -46Z" fill="#fff4dc" />
        <path d="M4 -53L1 -48L4 -49L7 -46L8 -48Z" fill="#fff4dc" />
        <path d="M22 -60l6 -10l6 10z" fill="#ef4444" stroke="#5a3416" strokeWidth="1.6" strokeLinejoin="round" />
      </g>

      {/* Birds, heading home, and a foreground rock to frame the meadow. */}
      <g stroke="#3a2a4a" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.65">
        <path d="M330 236q6 -6 12 0q6 -6 12 0" />
        <path d="M362 214q5 -5 10 0q5 -5 10 0" />
        <path d="M306 206q4 -4 8 0q4 -4 8 0" />
      </g>
      <g transform="translate(-6 904)">
        <path d="M-10 0L4 -40L40 -58L78 -44L96 0Z" fill="#5d4c62" />
        <path d="M-10 0L4 -40L40 -58L44 -20L20 0Z" fill="#a8857e" />
        <path d="M4 -40L40 -58L78 -44" fill="none" stroke="#f0c6a4" strokeWidth="2.4" strokeLinecap="round" opacity="0.7" />
      </g>

      <rect width={MAP_W} height={MAP_H} fill={url('vignette')} />
    </g>
  );
});
