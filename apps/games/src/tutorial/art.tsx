/**
 * The pictures on the tutorial cards (steps.ts names them). Each is a small scene with its
 * own background, so it looks the same in light and dark mode. A few parts pulse or move
 * (`.tut-*` in src/styles.css), and stay still for people who reduce motion.
 */
import type { ReactNode } from 'react';
import { SushiPiece } from '../games/maki/Sushi';
import { GemArt, HexArt } from '../games/weave/Art';
import { CityMark, LAND, ResourceMark, TerrainMark, UnitGlyph, VillageMark } from '../games/ember/art';
import { CORNERS } from '../../shared/ember/hex';
import { PieceShape } from '../games/chalice/art';
import { AXES, GARNET, GOLD, type Kind, type Side } from '../../shared/chalice/rules';
import type { ArtName } from './steps';
import { ElementMark, MonsterArt, Portrait } from '../games/lowstar/art';
import { HERO_BY_ID } from '../../shared/lowstar/data';
import { GEM_LOOK } from '../games/gemnook/art';
import { Character } from '../games/solnox/art';
import { TileArt } from '../games/mahjong/Tile';
import { CANDY, Candy, Symbol } from '../games/filler/candy';
import { Disc } from '../games/connect4/Disc';

const BEE_SKY = '#a9dcff';

/** Buzzy Bee's meadow: sky, sun, a cloud and grass. */
function BeeMeadow() {
  return (
    <g>
      <circle cx="210" cy="22" r="11" fill="#ffe27a" />
      <ellipse cx="36" cy="26" rx="18" ry="8" fill="#ffffff" opacity="0.9" />
      <ellipse cx="46" cy="21" rx="11" ry="8" fill="#ffffff" opacity="0.9" />
      <path d="M0 124q60-16 120 0t120 0v26H0z" fill="#9ad67f" />
      <rect y="134" width={W} height="16" fill="#7cc95e" />
      {[[24, 142], [110, 143], [200, 141]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.5" fill={['#ffffff', '#ff9ec0', '#ffd166'][i]} />
      ))}
    </g>
  );
}

/** A chubby striped bee facing right, centered at (x, y). */
function BeePic({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s}) rotate(-8)`}>
      <ellipse cx="-4" cy="-17" rx="8" ry="12" fill="#ffffff" opacity="0.75" transform="rotate(-25 -4 -17)" />
      <path d="M-20 -2l-6 2 6 2z" fill="#5a3a1e" />
      <ellipse cx="0" cy="0" rx="21" ry="17" fill="#f9c32e" stroke="#c98a12" strokeWidth="1.5" />
      <path d="M-12 -15q3 15 0 30h5q3-15 0-30z" fill="#5a3a1e" />
      <path d="M-3 -17q3 17 0 34h5q3-17 0-34z" fill="#5a3a1e" />
      <ellipse cx="-4" cy="-17" rx="8" ry="12" fill="#ffffff" opacity="0.85" transform="rotate(-25 -4 -17)" />
      <path d="M10 -15q3 -9 8 -9" stroke="#5a3a1e" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <circle cx="18.5" cy="-24.5" r="2" fill="#5a3a1e" />
      <ellipse cx="12" cy="-3" rx="3.2" ry="4.2" fill="#2b1a0e" />
      <circle cx="13" cy="-4.5" r="1.3" fill="#ffffff" />
      <ellipse cx="8" cy="5" rx="3.4" ry="2.3" fill="#ff7890" opacity="0.6" />
      <path d="M11 6q3 3.5 6 0" stroke="#5a3a1e" strokeWidth="1.3" fill="none" strokeLinecap="round" />
    </g>
  );
}

/** A pair of flowery tree trunks with a gap between `top` and `bottom`. */
function BeeTrunk({ x, top, bottom, look }: { x: number; top: number; bottom: number; look: number }) {
  const w = 34;
  const petals = look ? ['#ff9ec0', '#c9a7ff'] : ['#ffffff', '#ff9f7a'];
  const bloom = (cx: number, cy: number, petal: string) => (
    <g key={`${cx}-${cy}`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx={cx} cy={cy - 3.4} rx="2.2" ry="3.2" fill={petal} transform={`rotate(${a} ${cx} ${cy})`} />
      ))}
      <circle cx={cx} cy={cy} r="2" fill="#ffc83d" />
    </g>
  );
  return (
    <g>
      <rect x={x} y="0" width={w} height={top} fill="#b5794a" />
      <rect x={x + 8} y="0" width="2" height={top} fill="#9a6239" opacity="0.6" />
      <rect x={x + 22} y="0" width="2" height={top} fill="#9a6239" opacity="0.6" />
      <rect x={x - 4} y={top - 9} width={w + 8} height="9" rx="4" fill="#62b64c" />
      {bloom(x + 4, top - 5, petals[0]!)}
      {bloom(x + w - 4, top - 5, petals[1]!)}
      <rect x={x} y={bottom} width={w} height={134 - bottom} fill="#b5794a" />
      <rect x={x + 8} y={bottom} width="2" height={134 - bottom} fill="#9a6239" opacity="0.6" />
      <rect x={x + 22} y={bottom} width="2" height={134 - bottom} fill="#9a6239" opacity="0.6" />
      <rect x={x - 4} y={bottom} width={w + 8} height="9" rx="4" fill="#62b64c" />
      {bloom(x + 4, bottom + 5, petals[1]!)}
      {bloom(x + w - 4, bottom + 5, petals[0]!)}
    </g>
  );
}


const TROT_SKY = '#9fd3f2';

/** Turkey Trot's farm: sky, sun, a field, a tree and the dirt track (its top at y 122). */
function TrotFarm() {
  return (
    <g>
      <circle cx="206" cy="26" r="13" fill="#ffd66e" />
      <ellipse cx="44" cy="28" rx="18" ry="7" fill="#ffffff" opacity="0.9" />
      <ellipse cx="54" cy="23" rx="11" ry="7" fill="#ffffff" opacity="0.9" />
      <path d="M0 98q60-10 120-2t120-4v30H0z" fill="#e9c27a" />
      <rect x="182" y="84" width="3" height="14" fill="#6b4428" />
      <circle cx="183.5" cy="80" r="10" fill="#e3692b" />
      <rect y="108" width={W} height="14" fill="#d49a52" />
      <rect y="122" width={W} height="28" fill="#b47d45" />
      <rect y="119" width={W} height="5" fill="#9bb24f" />
      {[[30, 136], [96, 140], [170, 134], [214, 142]].map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx="3.5" ry="1.8" fill={['#e3692b', '#94622f', '#c9412c', '#94622f'][i]} />
      ))}
    </g>
  );
}

/** Conductor's railway: a track across (its middle at y 92) and one down (at x 128). */
function StopTracks() {
  const track = (length: number) => (
    <>
      <rect y="-10" width={length} height="20" fill="#cdbb9b" />
      {Array.from({ length: Math.ceil(length / 9) }, (_, i) => (
        <rect key={i} x={i * 9 + 2} y="-8" width="4" height="16" fill="#8a6747" />
      ))}
      <rect y="-5.5" width={length} height="2" fill="#59606b" />
      <rect y="3.5" width={length} height="2" fill="#59606b" />
    </>
  );
  return (
    <g>
      {[[28, 26, 12], [52, 40, 8], [206, 128, 11], [66, 132, 9], [212, 60, 8]].map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} fill="#4f8a45" />
      ))}
      <g transform="translate(128 0) rotate(90)">{track(150)}</g>
      <g transform="translate(0 92)">{track(240)}</g>
    </g>
  );
}

/** One of Conductor's trains, its nose at (x, y), pointing right, or down. */
function StopTrain({ x, y, cars, express = false, down = false }: { x: number; y: number; cars: number; express?: boolean; down?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})${down ? ' rotate(90)' : ''}`}>
      {Array.from({ length: cars }, (_, i) => (
        <g key={i} transform={`translate(${-(i + 1) * 24 - i * 3} 0)`}>
          <rect y="-8" width="24" height="16" rx={i ? 3 : express ? 8 : 5} fill={express ? '#f7f4ec' : i ? '#4b8be0' : '#2f6fc4'} />
          <rect y={express ? -2.5 : -1} width={i ? 24 : 14} height={express ? 5 : 2} fill={express ? '#d2392f' : '#ffffff'} />
          {!i && <rect x="14" y="-5" width="5" height="10" rx="2" fill="#1d2a38" />}
        </g>
      ))}
    </g>
  );
}

/** Fred facing right, his feet at (x, y). */
function TrotFred({ x, y, duck = false }: { x: number; y: number; duck?: boolean }) {
  const by = duck ? -10 : -16;
  const fan = duck ? [-170, -150, -130, -112] : [-160, -136, -112, -88, -64, -40];
  return (
    <g transform={`translate(${x} ${y})`}>
      {fan.map((a, i) => (
        <g key={a} transform={`translate(${duck ? -9 : -7} ${by - 2}) rotate(${a})`}>
          <ellipse cx={duck ? 9 : 11} cy="0" rx={duck ? 10 : 13} ry="3.6" fill="#6b3a1c" />
          <ellipse cx={duck ? 8 : 10} cy="0" rx={duck ? 7 : 9} ry="2.6" fill={i % 2 ? '#d9822b' : '#c56f22'} />
          <ellipse cx={duck ? 17 : 22} cy="0" rx="2.6" ry="2.4" fill="#f6ead0" />
        </g>
      ))}
      <path d={duck ? 'M-3 -3l-1 3M3 -3l3 3' : 'M-3 -6l-4 6M3 -6l4 6'} stroke="#e08a1e" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="0" cy={by} rx="12" ry={duck ? 8 : 10} fill="#7a4a25" />
      <ellipse cx="-2" cy={by + 1} rx="7" ry={duck ? 5 : 6} fill="#4e2f18" />
      <path d={duck ? `M6 ${by - 3}q6 2 9 4` : `M6 ${by - 5}q5-7 6-12`} stroke="#d9b98f" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <circle cx={duck ? 15 : 12} cy={duck ? by + 1 : by - 17} r="5.5" fill="#ebcba0" />
      <path d={duck ? `M20 ${by}l5 1.5-5 1.5z` : `M17 ${by - 18}l5 1.5-5 1.5z`} fill="#f2b22e" />
      <ellipse cx={duck ? 18 : 15} cy={duck ? by + 6 : by - 12} rx="1.8" ry="2.6" fill="#d8342b" />
      <circle cx={duck ? 16.5 : 13.5} cy={duck ? by - 0.5 : by - 18.5} r="1.6" fill="#2b1a0e" />
    </g>
  );
}

/** A hay bale on the track, its left edge at x. */
function TrotBale({ x, tall = false }: { x: number; tall?: boolean }) {
  const h = 18;
  return (
    <g>
      {[0, ...(tall ? [1] : [])].map((k) => (
        <g key={k} transform={`translate(${x + k * 1.5} ${122 - h * (k + 1)})`}>
          <rect width={k ? 21 : 24} height={h} rx="3" fill="#f0d06a" />
          <rect y={h - 6} width={k ? 21 : 24} height="6" rx="2" fill="#d4ab48" />
          <rect x="6" width="2" height={h} fill="#a35d2a" />
          <rect x={k ? 14 : 16} width="2" height={h} fill="#a35d2a" />
        </g>
      ))}
    </g>
  );
}

/** A hawk swooping left, its body at (x, y). */
function TrotHawk({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M12 -1l10-3v8l-10-2z" fill="#b4582f" />
      <path d="M0 -2q6-12 18-18q-4 12-10 20z" fill="#583720" />
      <ellipse cx="2" cy="0" rx="13" ry="5.5" fill="#7d522c" />
      <ellipse cx="1" cy="2" rx="8" ry="2.6" fill="#f2ead8" />
      <circle cx="-11" cy="-2" r="5" fill="#f2ead8" />
      <path d="M-15 -3q-6 1-4 5l3-2z" fill="#f2b22e" />
      <circle cx="-12" cy="-3" r="1.3" fill="#1e140c" />
      <path d="M-3 -2q5-14 16-22q-2 14-8 23z" fill="#7d522c" />
    </g>
  );
}

const BEACON_SEA = '#0e2234';

function BeaconRock({ x, y, lit = true }: { x: number; y: number; lit?: boolean }) {
  return (
    <g>
      {lit && <circle cx={x} cy={y} r="22" fill="#ffd166" opacity="0.25" />}
      <circle cx={x} cy={y} r="15" fill="#3a3440" />
      <circle cx={x} cy={y} r="10" fill="#f2ece2" />
      <circle cx={x} cy={y} r="8" fill="none" stroke="#c4393a" strokeWidth="2.5" />
      <circle cx={x} cy={y} r="4.5" fill={lit ? '#ffe3a0' : '#4a4450'} />
    </g>
  );
}

function BeaconShade({ x, y, c = '#9b7bff', r = 7 }: { x: number; y: number; c?: string; r?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={c} />
      <circle cx={x - r * 0.3} cy={y - r * 0.15} r={r * 0.2} fill="#fff8e6" />
      <circle cx={x + r * 0.3} cy={y - r * 0.15} r={r * 0.2} fill="#fff8e6" />
    </g>
  );
}

const W = 240;
const H = 150;

function Scene({ bg, children }: { bg: string; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" aria-hidden="true" fontFamily="inherit">
      <rect width={W} height={H} rx="14" fill={bg} />
      {children}
    </svg>
  );
}

/** Quest's Box: a plain brown shipping box with packing tape, centred on (x, y). */
function QsBox({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x - 12 * s} ${y - 12 * s}) scale(${s})`}>
      <path d="M3 8 12 4l9 4v9l-9 4-9-4Z" fill="#c08a4f" />
      <path d="M3 8l9 4 9-4M12 12v9" fill="none" stroke="#8a5a2b" strokeWidth="1.2" />
      <path d="M7.5 6 16.5 10v3" fill="none" stroke="#e8d3a6" strokeWidth="2" />
    </g>
  );
}

/** Connect 4: a disc `y` down, over or in a column. */
function FourDisc({ col, y, seat }: { col: number; y: number; seat: 0 | 1 }) {
  return (
    <g transform={`translate(${36 + col * 28} ${y}) scale(0.27)`}>
      <Disc seat={seat} />
    </g>
  );
}

/** Connect 4: the bottom 4 rows of the board. `rows` go up from the bottom, 0 red, 1 yellow; `ring` circles [column, row] cells. */
function FourBoard({ rows, ring = [], children }: { rows: string[]; ring?: [number, number][]; children?: ReactNode }) {
  const y = (row: number) => 130 - row * 28;
  return (
    <Scene bg="#16308a">
      <rect x="18" y="32" width="204" height="114" rx="8" fill="#3560e6" />
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2, 3, 4, 5, 6].map((c) => {
          const at = rows[r]?.[c];
          return (
            <g key={`${r}${c}`}>
              <circle cx={36 + c * 28} cy={y(r)} r="12" fill="#16308a" />
              {(at === '0' || at === '1') && <FourDisc col={c} y={y(r)} seat={at === '0' ? 0 : 1} />}
            </g>
          );
        }),
      )}
      {ring.map(([c, r]) => (
        <circle key={`${c}${r}`} cx={36 + c * 28} cy={y(r)} r="13" fill="none" stroke="#ffffff" strokeWidth="2.5" />
      ))}
      {children}
    </Scene>
  );
}

/** A finger tap: a ring that pulses where to touch. */
function Tap({ x, y, c = '#ffffff' }: { x: number; y: number; c?: string }) {
  return (
    <g>
      <circle className="tut-pulse" cx={x} cy={y} r="12" fill="none" stroke={c} strokeWidth="2.5" style={{ transformOrigin: `${x}px ${y}px` }} />
      <circle cx={x} cy={y} r="5" fill={c} opacity="0.9" />
    </g>
  );
}

function Arrow({ x1, y1, x2, y2, c = '#ffffff', w = 3, dash }: { x1: number; y1: number; x2: number; y2: number; c?: string; w?: number; dash?: string }) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const h = 4 + w * 2;
  const p = (d: number) => `${x2 - h * Math.cos(a + d)},${y2 - h * Math.sin(a + d)}`;
  return (
    <g>
      <line
        x1={x1}
        y1={y1}
        x2={x2 - Math.cos(a) * h * 0.6}
        y2={y2 - Math.sin(a) * h * 0.6}
        stroke={c}
        strokeWidth={w}
        strokeLinecap="round"
        strokeDasharray={dash}
      />
      <polygon points={`${x2},${y2} ${p(0.5)} ${p(-0.5)}`} fill={c} />
    </g>
  );
}

function Heart({ x, y, s = 1, c = '#ef4444' }: { x: number; y: number; s?: number; c?: string }) {
  return <path transform={`translate(${x} ${y}) scale(${s})`} d="M0 4C-2-2-10-1-10 5c0 5 7 9 10 12 3-3 10-7 10-12 0-6-8-7-10-1Z" fill={c} />;
}

function Label({
  x,
  y,
  children,
  c = '#ffffff',
  size = 12,
  anchor = 'middle',
}: {
  x: number;
  y: number;
  children: ReactNode;
  c?: string;
  size?: number;
  anchor?: 'start' | 'middle' | 'end';
}) {
  return (
    <text x={x} y={y} fill={c} fontSize={size} fontWeight="700" textAnchor={anchor}>
      {children}
    </text>
  );
}

function Cross({ x, y, s = 8, c = '#ef4444', w = 3 }: { x: number; y: number; s?: number; c?: string; w?: number }) {
  return <path d={`M${x - s} ${y - s}L${x + s} ${y + s}M${x + s} ${y - s}L${x - s} ${y + s}`} stroke={c} strokeWidth={w} strokeLinecap="round" />;
}

function Check({ x, y, s = 8, c = '#22c55e', w = 3 }: { x: number; y: number; s?: number; c?: string; w?: number }) {
  return (
    <path
      d={`M${x - s} ${y}l${s * 0.7} ${s * 0.7} ${s * 1.3}-${s * 1.4}`}
      stroke={c}
      strokeWidth={w}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

// ——— Waddles ———

const FLOES = ['AAABB', 'AABBB', 'CCDDE', 'CCDDE', 'CCDDE'];
const FLOE_COLORS: Record<string, string> = {
  A: '#bfe3f7',
  B: '#c9d8ff',
  C: '#d4f1e4',
  D: '#fde8c8',
  E: '#f3d4ec',
};
const ANSWER = [1, 3, 0, 2, 4];
const CELL = 24;
const GX = 60;
const GY = 15;

function Penguin({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="1" rx="7" ry="9" fill="#1f2937" />
      <ellipse cx="0" cy="3" rx="4.5" ry="6" fill="#ffffff" />
      <circle cx="-2" cy="-4" r="1.2" fill="#ffffff" />
      <circle cx="2" cy="-4" r="1.2" fill="#ffffff" />
      <path d="M-2-1.5h4l-2 2.5Z" fill="#f59e0b" />
    </g>
  );
}

function Floes({ dim, children }: { dim?: (r: number, c: number) => boolean; children?: ReactNode }) {
  const cells: ReactNode[] = [];
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 5; c++)
      cells.push(
        <rect
          key={`${r}-${c}`}
          x={GX + c * CELL}
          y={GY + r * CELL}
          width={CELL}
          height={CELL}
          fill={FLOE_COLORS[FLOES[r]![c]!]}
          stroke="#8fb3c9"
          strokeWidth="0.75"
          opacity={dim?.(r, c) ? 0.35 : 1}
        />,
      );
  return (
    <Scene bg="#0b4f6c">
      <rect x={GX - 3} y={GY - 3} width={CELL * 5 + 6} height={CELL * 5 + 6} rx="6" fill="#e9f5fc" />
      {cells}
      {children}
    </Scene>
  );
}

const at = (r: number, c: number) => ({
  x: GX + c * CELL + CELL / 2,
  y: GY + r * CELL + CELL / 2,
});

// ——— Birdle ———

function Egg({ x, y, kind, letter }: { x: number; y: number; kind: 'hatched' | 'speckled' | 'pale' | 'empty'; letter?: string }) {
  const fill = {
    hatched: '#1d8fa8',
    speckled: '#f08a24',
    pale: '#cfd6c4',
    empty: '#f6f3e8',
  }[kind];
  const text = kind === 'empty' || kind === 'pale' ? '#3a4a35' : '#ffffff';
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="0" rx="13" ry="16" fill={fill} stroke={kind === 'empty' ? '#c9c3ad' : 'none'} />
      {kind === 'speckled' && (
        <g fill="#ffffff" opacity="0.6">
          <circle cx="-6" cy="-7" r="1.4" />
          <circle cx="6" cy="-3" r="1.2" />
          <circle cx="-5" cy="8" r="1.1" />
        </g>
      )}
      {kind === 'hatched' && <path d="M-12-9l4 3 4-4 4 4 4-4 4 4 4-3" stroke="#ffffff" strokeWidth="1.3" fill="none" opacity="0.7" />}
      {kind === 'hatched' && <path d="M9-12l6-2-4 5Z" fill="#ffc233" />}
      {letter && (
        <Label x={0} y={5} c={text} size={14}>
          {letter}
        </Label>
      )}
    </g>
  );
}

// ——— Rounds ———

function Meter({ x, y, value, c, icon, dot }: { x: number; y: number; value: number; c: string; icon: ReactNode; dot?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-14" y="-14" width="28" height="28" rx="8" fill="#ffffff" opacity="0.15" />
      <g>{icon}</g>
      <rect x="-14" y="20" width="28" height="56" rx="5" fill="#0d3c4c" />
      <rect x="-14" y={20 + 56 * (1 - value)} width="28" height={56 * value} rx="5" fill={c} />
      {dot && <circle className="tut-pulse" cx="0" cy="-22" r="4" fill="#ffffff" style={{ transformOrigin: '0px -22px' }} />}
    </g>
  );
}

const METERS = [
  { c: '#ef4444', icon: <Heart x={0} y={-6} s={0.7} c="#ffffff" /> },
  {
    c: '#f59e0b',
    icon: (
      <g stroke="#ffffff" strokeWidth="2" fill="none">
        <circle r="7" />
        <path d="M0-4v4l3 2" />
      </g>
    ),
  },
  {
    c: '#22c55e',
    icon: (
      <g fill="#ffffff">
        <circle cx="-3" cy="-2" r="3" />
        <circle cx="4" cy="-2" r="3" />
        <path d="M-8 7a5 5 0 0 1 10 0ZM-1 7a5 5 0 0 1 10 0Z" />
      </g>
    ),
  },
  {
    c: '#3b82f6',
    icon: (
      <g fill="#ffffff">
        <rect x="-7" y="-6" width="14" height="12" rx="2" />
        <rect x="-2" y="-3" width="4" height="6" fill="#145c74" />
      </g>
    ),
  },
];

function Card({ x, y, rot = 0, children }: { x: number; y: number; rot?: number; children?: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <rect x="-40" y="-52" width="80" height="104" rx="10" fill="#ffffff" stroke="#bcdbe4" />
      {children}
    </g>
  );
}

// ——— Dungeon Dash ———

const TILE = 22;

function DungeonFloor({ cols = 8, rows = 5, x0 = 32, y0 = 20, walls = [] as [number, number][] }) {
  const t: ReactNode[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const wall = walls.some(([wr, wc]) => wr === r && wc === c);
      t.push(
        <rect key={`${r}-${c}`} x={x0 + c * TILE} y={y0 + r * TILE} width={TILE} height={TILE} fill={wall ? '#57514a' : (r + c) % 2 ? '#3b3630' : '#443e37'} />,
      );
    }
  return <g>{t}</g>;
}

const tile = (r: number, c: number, x0 = 32, y0 = 20) => ({
  x: x0 + c * TILE + TILE / 2,
  y: y0 + r * TILE + TILE / 2,
});

function Hero({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="0" cy="-3" r="5" fill="#f3d2a2" />
      <rect x="-5" y="1" width="10" height="8" rx="2" fill="#3b82f6" />
      <path d="M-6-8h12l-2 3h-8Z" fill="#9ca3af" />
      <path d="M6 0l6-8" stroke="#e5e7eb" strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

function Slime({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-8 7c0-10 4-14 8-14s8 4 8 14Z" fill="#4ade80" />
      <circle cx="-3" cy="0" r="1.5" fill="#14532d" />
      <circle cx="3" cy="0" r="1.5" fill="#14532d" />
    </g>
  );
}

function Stairs({ x, y }: { x: number; y: number }) {
  return <path transform={`translate(${x - 9} ${y - 9})`} d="M0 18h18V0h-5v5H8v5H4v4H0Z" fill="#f59e0b" />;
}

function Coin({ x, y, r = 5 }: { x: number; y: number; r?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#fbbf24" stroke="#b45309" strokeWidth="1.2" />
      <circle cx={x} cy={y} r={r * 0.45} fill="none" stroke="#b45309" strokeWidth="1" />
    </g>
  );
}

function Potion({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-2" y="-9" width="4" height="4" fill="#d1d5db" />
      <circle cx="0" cy="1" r="6.5" fill="#ef4444" />
      <ellipse cx="-2" cy="-1" rx="1.5" ry="2.5" fill="#ffffff" opacity="0.6" />
    </g>
  );
}

// ——— Parry ———

function ParryArena({ children }: { children?: ReactNode }) {
  return (
    <Scene bg="#27324d">
      <path d="M120 0V150M30 75H210" stroke="#3c4a6c" strokeWidth="22" />
      <circle cx="120" cy="75" r="22" fill="none" stroke="#f5c542" strokeWidth="2" strokeDasharray="6 5" />
      <circle cx="120" cy="75" r="11" fill="#f5c542" />
      <path d="M114 70h12v6c0 4-3 7-6 8-3-1-6-4-6-8Z" fill="#27324d" />
      {children}
    </Scene>
  );
}

function Attacker({ x, y, c = '#f87171', s = 1 }: { x: number; y: number; c?: string; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle r="7" fill={c} />
      <path d="M-3-1h6" stroke="#27324d" strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

// ——— Spell Slinger ———

const RUNE_COLOR = {
  line: '#ff7a45',
  circle: '#4cc9f0',
  v: '#ffd166',
} as const;
type RuneKind = keyof typeof RUNE_COLOR;

function Rune({ x, y, kind, s = 1 }: { x: number; y: number; kind: RuneKind; s?: number }) {
  const c = RUNE_COLOR[kind];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-8" y="-8" width="16" height="16" rx="4" fill="#2a1645" stroke={c} strokeWidth="1.5" />
      <g stroke={c} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {kind === 'line' && <path d="M-4 0h8" />}
        {kind === 'circle' && <circle r="3.8" />}
        {kind === 'v' && <path d="M-4-3l4 6 4-6" />}
      </g>
    </g>
  );
}

function Creature({ x, y, runes }: { x: number; y: number; runes: RuneKind[] }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="8" rx="11" ry="9" fill="#7c3aed" />
      <circle cx="-4" cy="6" r="2" fill="#f5f3ff" />
      <circle cx="4" cy="6" r="2" fill="#f5f3ff" />
      {runes.map((k, i) => (
        <Rune key={i} x={0} y={-8 - i * 17} kind={k} s={0.9} />
      ))}
    </g>
  );
}

// ——— Tiles ———

function Keys({ dark, wrong, children }: { dark: [number, number][]; wrong?: number; children?: ReactNode }) {
  const x0 = 60;
  const lw = 30;
  return (
    <Scene bg="#1d1a2b">
      <rect x={x0} y="8" width={lw * 4} height="134" rx="6" fill="#fbf8f1" />
      {wrong !== undefined && <rect x={x0 + wrong * lw} y="8" width={lw} height="134" fill="#ef4444" opacity="0.5" />}
      {[1, 2, 3].map((i) => (
        <line key={i} x1={x0 + i * lw} y1="8" x2={x0 + i * lw} y2="142" stroke="#d9d3c5" />
      ))}
      {dark.map(([lane, y], i) => (
        <rect key={i} x={x0 + lane * lw + 2} y={y} width={lw - 4} height="34" rx="3" fill="#1d1a2b" />
      ))}
      {children}
    </Scene>
  );
}

// ——— Spellweave ———

/** Another picture (a 100 × 100 one) drawn s wide, centered on x, y. */
function Fit({ x, y, s, children }: { x: number; y: number; s: number; children: ReactNode }) {
  return (
    <svg x={x - s / 2} y={y - s / 2} width={s} height={s} viewBox="0 0 100 100" overflow="visible">
      {children}
    </svg>
  );
}

/** Spellweave's gems: 0 flame, 1 tide, 2 spark, 3 leaf, 4 dusk. */
function Gem({ x, y, k, glow, s = 19 }: { x: number; y: number; k: number; glow?: boolean; s?: number }) {
  return (
    <g>
      {glow && <circle cx={x} cy={y} r={s * 0.62} fill="#fff7c2" opacity="0.45" />}
      <Fit x={x} y={y} s={s}>
        <GemArt color={k} />
      </Fit>
    </g>
  );
}

function Hex({ x, y, cracked, gold }: { x: number; y: number; cracked?: boolean; gold?: boolean }) {
  return (
    <g>
      <Fit x={x} y={y} s={20}>
        <HexArt hp={gold ? 2 : 1} />
      </Fit>
      {cracked && (
        <path transform={`translate(${x} ${y})`} d="M-6-8l3 5-4 3 5 7M3-7l2 4 4 1" stroke="#ffffff" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      )}
    </g>
  );
}

const WG = 22;
const wg = (r: number, c: number, x0 = 65, y0 = 20) => ({
  x: x0 + c * WG + WG / 2,
  y: y0 + r * WG + WG / 2,
});

function WeaveBoard({ children }: { children?: ReactNode }) {
  return (
    <Scene bg="#163f31">
      <rect x="62" y="17" width={WG * 5 + 6} height={WG * 5 + 6} rx="8" fill="#0f2c22" />
      {children}
    </Scene>
  );
}

// ——— Chess ———

function Board8({ x, y, size, children }: { x: number; y: number; size: number; children?: ReactNode }) {
  const s = size / 8;
  const sq: ReactNode[] = [];
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) sq.push(<rect key={`${r}${c}`} x={x + c * s} y={y + r * s} width={s} height={s} fill={(r + c) % 2 ? '#8b6b46' : '#ecdcbc'} />);
  return (
    <g>
      {sq}
      {children}
    </g>
  );
}

function Piece({ x, y, glyph, white, size = 14 }: { x: number; y: number; glyph: string; white?: boolean; size?: number }) {
  return (
    <text
      x={x}
      y={y + size * 0.35}
      fontSize={size}
      textAnchor="middle"
      fill={white ? '#ffffff' : '#1c1a17'}
      stroke={white ? '#1c1a17' : 'none'}
      strokeWidth="0.6"
    >
      {glyph}
    </text>
  );
}

// ——— Tack ———

function ChalkGrid({ x, y, size, w = 2.5, c = '#f2f2ec' }: { x: number; y: number; size: number; w?: number; c?: string }) {
  const t = size / 3;
  return (
    <path
      d={`M${x + t} ${y}V${y + size}M${x + 2 * t} ${y}V${y + size}M${x} ${y + t}H${x + size}M${x} ${y + 2 * t}H${x + size}`}
      stroke={c}
      strokeWidth={w}
      strokeLinecap="round"
      opacity="0.9"
    />
  );
}

function ChalkX({ x, y, s = 9, c = '#f2f2ec', w = 3 }: { x: number; y: number; s?: number; c?: string; w?: number }) {
  return <Cross x={x} y={y} s={s} c={c} w={w} />;
}

function ChalkO({ x, y, r = 9, c = '#f4dc72', w = 3 }: { x: number; y: number; r?: number; c?: string; w?: number }) {
  return <circle cx={x} cy={y} r={r} fill="none" stroke={c} strokeWidth={w} />;
}

// ——— Tidepool ———

const HR = 11;
/** A hex cell's middle, in rows that shift half a cell. */
const hx = (r: number, c: number, x0 = 50, y0 = 40) => ({
  x: x0 + c * HR * 1.8 + (r % 2 ? HR * 0.9 : 0),
  y: y0 + r * HR * 1.6,
});

function HexCell({ x, y, fill = '#e7d7b5' }: { x: number; y: number; fill?: string }) {
  const p = [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return `${x + HR * Math.cos(a)},${y + HR * Math.sin(a)}`;
  });
  return <polygon points={p.join(' ')} fill={fill} stroke="#c9b48a" strokeWidth="1" />;
}

function Shell({ x, y, coral }: { x: number; y: number; coral?: boolean }) {
  const c = coral ? '#f26b5b' : '#f4efe4';
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-7 4a7 7 0 1 1 14 0Z" fill={c} stroke={coral ? '#b8402f' : '#b9ad95'} strokeWidth="1" />
      <path d="M0 4V-5M-4 4l-2-6M4 4l2-6" stroke={coral ? '#b8402f' : '#b9ad95'} strokeWidth="0.9" />
    </g>
  );
}

function Pool({ cells, children }: { cells: [number, number][]; children?: ReactNode }) {
  return (
    <Scene bg="#0f5e5b">
      {cells.map(([r, c]) => {
        const p = hx(r, c);
        return <HexCell key={`${r}-${c}`} x={p.x} y={p.y} />;
      })}
      {children}
    </Scene>
  );
}

const poolCells = (rows: number, cols: number): [number, number][] => Array.from({ length: rows * cols }, (_, i) => [Math.floor(i / cols), i % cols]);

// ——— Skyfleet ———

function Airship({ x, y, c = '#f59e0b', flip }: { x: number; y: number; c?: string; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
      <ellipse cx="0" cy="-3" rx="13" ry="6" fill={c} />
      <path d="M11-3l6-5v10Z" fill={c} />
      <rect x="-5" y="3" width="10" height="4" rx="1.5" fill="#5b4636" />
      <path d="M-4 2-2 3M4 2 2 3" stroke="#5b4636" />
    </g>
  );
}

function Cloud({ x, y, s = 1, o = 0.95 }: { x: number; y: number; s?: number; o?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#e6ecf7" opacity={o}>
      <circle cx="-12" cy="3" r="9" />
      <circle cx="0" cy="-3" r="12" />
      <circle cx="13" cy="3" r="9" />
      <rect x="-20" y="3" width="40" height="9" rx="4" />
    </g>
  );
}

function Sky({ children }: { children?: ReactNode }) {
  const lines: ReactNode[] = [];
  for (let i = 1; i < 10; i++) lines.push(<line key={`v${i}`} x1={i * 24} y1="0" x2={i * 24} y2="150" stroke="#ffffff" opacity="0.07" />);
  for (let i = 1; i < 6; i++) lines.push(<line key={`h${i}`} x1="0" y1={i * 25} x2="240" y2={i * 25} stroke="#ffffff" opacity="0.07" />);
  return (
    <Scene bg="#2c3f73">
      {lines}
      {children}
    </Scene>
  );
}

function Burst({ x, y, r = 10, c = '#fbbf24' }: { x: number; y: number; r?: number; c?: string }) {
  const pts = Array.from({ length: 16 }, (_, i) => {
    const a = (Math.PI / 8) * i;
    const d = i % 2 ? r * 0.5 : r;
    return `${x + d * Math.cos(a)},${y + d * Math.sin(a)}`;
  });
  return <polygon points={pts.join(' ')} fill={c} />;
}

// ——— Rune Duel ———

function Wizard({ x, y, c, flip }: { x: number; y: number; c: string; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
      <path d="M-12 24 0-4l12 28Z" fill={c} />
      <circle cx="0" cy="-8" r="6" fill="#f3d2a2" />
      <path d="M-10-10h20L2-34Z" fill={c} />
      <path d="M8 4l10-10" stroke="#a16207" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="18" cy="-6" r="3" fill="#fde68a" />
    </g>
  );
}

const DUEL_RUNE = {
  spark: '#facc15',
  frost: '#67e8f9',
  storm: '#a78bfa',
  ward: '#60a5fa',
  mirror: '#e5e7eb',
  mend: '#4ade80',
  focus: '#f472b6',
} as const;

function DuelRune({ x, y, kind, s = 1 }: { x: number; y: number; kind: keyof typeof DUEL_RUNE; s?: number }) {
  const c = DUEL_RUNE[kind];
  const glyph = {
    spark: <path d="M1-7-4 1h4l-1 6 5-8H0Z" fill={c} />,
    frost: <path d="M0-7V7M-6-3.5l12 7M-6 3.5l12-7" stroke={c} strokeWidth="1.8" strokeLinecap="round" />,
    storm: <path d="M-5-5h10L-2 1h6l-8 7" stroke={c} strokeWidth="1.8" fill="none" strokeLinejoin="round" />,
    ward: <path d="M0-7l6 2v4c0 4-3 6-6 7-3-1-6-3-6-7v-4Z" fill="none" stroke={c} strokeWidth="1.8" />,
    mirror: <ellipse rx="4.5" ry="7" fill="none" stroke={c} strokeWidth="1.8" />,
    mend: <path d="M0-6v12M-6 0h12" stroke={c} strokeWidth="2.4" strokeLinecap="round" />,
    focus: (
      <g fill="none" stroke={c} strokeWidth="1.8">
        <circle r="6" />
        <circle r="2" fill={c} />
      </g>
    ),
  }[kind];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-11" y="-14" width="22" height="28" rx="4" fill="#1e1b3a" stroke={c} strokeWidth="1.2" />
      {glyph}
    </g>
  );
}

function FaceDown({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-11" y="-14" width="22" height="28" rx="4" fill="#5b2a14" stroke="#d6a24a" strokeWidth="1.2" />
      <Label x={0} y={5} c="#d6a24a" size={14}>
        ?
      </Label>
    </g>
  );
}

// ——— Orbit ———

function Space({ children }: { children?: ReactNode }) {
  const stars = [
    [20, 20],
    [60, 130],
    [100, 12],
    [150, 140],
    [210, 30],
    [225, 110],
    [35, 85],
    [180, 75],
    [130, 40],
    [80, 60],
  ];
  return (
    <Scene bg="#0b1030">
      {stars.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1" fill="#ffffff" opacity="0.7" />
      ))}
      {children}
    </Scene>
  );
}

function Planet({ x, y, r = 22 }: { x: number; y: number; r?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#7c5cff" />
      <ellipse cx={x} cy={y} rx={r * 1.6} ry={r * 0.35} fill="none" stroke="#c4b5fd" strokeWidth="2" opacity="0.7" />
      <circle cx={x - r * 0.35} cy={y - r * 0.3} r={r * 0.25} fill="#ffffff" opacity="0.15" />
    </g>
  );
}

function Moon({ x, y, c, hp }: { x: number; y: number; c: string; hp?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="9" fill={c} />
      <circle cx={x - 3} cy={y - 2} r="2" fill="#000000" opacity="0.15" />
      {hp !== undefined && (
        <g>
          <rect x={x - 12} y={y - 18} width="24" height="4" rx="2" fill="#1f2547" />
          <rect x={x - 12} y={y - 18} width={24 * hp} height="4" rx="2" fill={hp > 0.4 ? '#4ade80' : '#ef4444'} />
        </g>
      )}
    </g>
  );
}

// ——— Heist Night ———

function Museum({ children }: { children?: ReactNode }) {
  return (
    <Scene bg="#17130f">
      <rect x="20" y="15" width="200" height="120" rx="4" fill="#2a2520" stroke="#6b5f52" strokeWidth="3" />
      <path d="M90 15v45M90 85v50M150 15v30M150 70v65M20 75h40M85 75h70M180 75h40" stroke="#6b5f52" strokeWidth="3" />
      {children}
    </Scene>
  );
}

function Thief({ x, y, c = '#f4c430' }: { x: number; y: number; c?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="7" fill={c} />
      <rect x="-6" y="-3" width="12" height="3.5" rx="1.5" fill="#1b1714" />
    </g>
  );
}

function Guard({ x, y, dir = 0 }: { x: number; y: number; dir?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path transform={`rotate(${dir})`} d="M0 0 34-12v24Z" fill="#fde047" opacity="0.25" />
      <circle r="7" fill="#3b82f6" />
      <rect x="-6" y="-8" width="12" height="4" rx="1" fill="#1e3a8a" />
    </g>
  );
}

function Jewel({ x, y }: { x: number; y: number }) {
  return <path transform={`translate(${x} ${y})`} d="M-8-3l4-5h8l4 5-8 10Z" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1" />;
}

const ROLE_ICONS = {
  lookout: (
    <g fill="none" stroke="#f4c430" strokeWidth="2">
      <path d="M-9 0c4-6 14-6 18 0-4 6-14 6-18 0Z" />
      <circle r="3" fill="#f4c430" />
    </g>
  ),
  hacker: (
    <g fill="#f4c430">
      <rect x="-8" y="-5" width="12" height="9" rx="2" />
      <path d="M4-2l6-3v9l-6-3Z" />
    </g>
  ),
  fixer: (
    <g fill="none" stroke="#f4c430" strokeWidth="2">
      <rect x="-8" y="-6" width="16" height="12" rx="1" />
      <path d="M-4-2h8M-4 2h8" />
    </g>
  ),
  safecracker: (
    <g fill="none" stroke="#f4c430" strokeWidth="2">
      <circle r="8" />
      <path d="M0-8v4M0 0l4 3" />
    </g>
  ),
};

// ——— Four Crowns ———

const RC = 24;
const rc = (r: number, c: number, x0 = 48, y0 = 9) => ({
  x: x0 + c * RC + RC / 2,
  y: y0 + r * RC + RC / 2,
});

function Realm({ lakes = [] as [number, number][], children }: { lakes?: [number, number][]; children?: ReactNode }) {
  const t: ReactNode[] = [];
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 6; c++) {
      const lake = lakes.some(([a, b]) => a === r && b === c);
      t.push(
        <rect
          key={`${r}${c}`}
          x={48 + c * RC}
          y={9 + r * RC}
          width={RC - 1}
          height={RC - 1}
          rx="3"
          fill={lake ? '#7fb3d5' : (r + c) % 2 ? '#c9d79e' : '#d3dfa9'}
        />,
      );
    }
  return (
    <Scene bg="#5a1530">
      <rect x="44" y="5" width={RC * 6 + 7} height={RC * 5 + 7} rx="6" fill="#f3ead5" />
      {t}
      {children}
    </Scene>
  );
}

function Army({ x, y, c, n }: { x: number; y: number; c: string; n?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(0.62)`}>
      <path d="M-12 -13h24v10c0 9 -6 14 -12 17c-6 -3 -12 -8 -12 -17z" fill={c} stroke="#2b0a16" strokeWidth={2.5} strokeLinejoin="round" />
      {n === undefined ? (
        <path d="M-6 -6l12 12M6 -6l-12 12" stroke="#ffffff" strokeWidth={2.5} strokeLinecap="round" opacity="0.85" />
      ) : (
        <Label x={0} y={5} size={15}>
          {n}
        </Label>
      )}
    </g>
  );
}

function Crown({ x, y, s = 1, c = '#e8b829' }: { x: number; y: number; s?: number; c?: string }) {
  return <path transform={`translate(${x} ${y}) scale(${s})`} d="M-8 5-9-6l5 4 4-7 4 7 5-4-1 11Z" fill={c} stroke="#8a6a12" strokeWidth="0.8" />;
}

function Castle({ x, y, c }: { x: number; y: number; c: string }) {
  return <path transform={`translate(${x} ${y})`} d="M-9 9V-3h3v-4h3v4h6v-4h3v4h3V9h-6V3h-6v6Z" fill={c} stroke="#2b0a16" strokeWidth="0.8" />;
}

const KINGDOM = {
  ruby: '#c81e4a',
  sapphire: '#2563eb',
  emerald: '#059669',
  topaz: '#d97706',
};

// ——— Goats (Sumo, Royale) ———

function Goat({ x, y, c = '#f8fafc', rot = 0, s = 1, band }: { x: number; y: number; c?: string; rot?: number; s?: number; band?: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <ellipse cx="0" cy="0" rx="13" ry="9" fill={c} stroke="#475569" strokeWidth="1" />
      {band && <rect x="-3" y="-9" width="5" height="18" fill={band} />}
      <circle cx="13" cy="0" r="6" fill={c} stroke="#475569" strokeWidth="1" />
      <path d="M14-5c3-4 7-3 8-1M14 5c3 4 7 3 8 1" stroke="#a8a29e" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <circle cx="16" cy="-1.5" r="1.1" fill="#1f2937" />
    </g>
  );
}

function SpeedLines({ x, y, dx = -1 }: { x: number; y: number; dx?: number }) {
  return (
    <g stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.8">
      <path d={`M${x} ${y - 6}h${14 * dx}M${x + 4 * dx} ${y}h${18 * dx}M${x} ${y + 6}h${14 * dx}`} />
    </g>
  );
}

function Clover({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} fill="#facc15" stroke="#a16207" strokeWidth="0.8">
      <circle cx="0" cy="-4" r="4" />
      <circle cx="-4" cy="1" r="4" />
      <circle cx="4" cy="1" r="4" />
      <path d="M0 3v7" stroke="#a16207" strokeWidth="1.5" />
    </g>
  );
}

// ——— Rang Riot ———

/** A checkered arena floor with a wall along the top. */
function RiotFloor() {
  return (
    <g>
      {Array.from({ length: 6 }, (_, c) =>
        Array.from({ length: 4 }, (_, r) => <rect key={`${r}-${c}`} x={c * 40} y={14 + r * 34} width="40" height="34" fill={(r + c) % 2 ? '#e3d6b4' : '#ead2a0'} opacity="0.2" />),
      )}
      <rect x="0" y="0" width="240" height="14" rx="6" fill="#b0794a" opacity="0.7" />
    </g>
  );
}

/** A critter from above: a round body with ears and eyes. */
function Critter({ x, y, c, s = 1 }: { x: number; y: number; c: string; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-12 -6l-6 -10 10 3zM12 -6l6 -10 -10 3z" fill={c} />
      <circle r="13" fill={c} stroke="#13293d" strokeWidth="2" />
      <ellipse cx="0" cy="5" rx="7" ry="5" fill="#ffffff" opacity="0.6" />
      <circle cx="-4.5" cy="-2" r="2" fill="#1a1a1a" />
      <circle cx="4.5" cy="-2" r="2" fill="#1a1a1a" />
    </g>
  );
}

/** A boomerang, turned by `spin` degrees. */
function Rang({ x, y, c, spin = 0 }: { x: number; y: number; c: string; spin?: number }) {
  const d = 'M-11 -5Q-1 6 0 4Q1 6 11 -5';
  return (
    <g transform={`translate(${x} ${y}) rotate(${spin})`}>
      <path d={d} fill="none" stroke="#3b2412" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={c} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

function Portal({ x, y, c }: { x: number; y: number; c: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="20" fill="#0b1020" />
      <g className="tut-float" fill="none" stroke={c} strokeWidth="3.5" strokeLinecap="round">
        <path d="M-16 0a16 16 0 0 1 27 -11" />
        <path d="M-9 6a10 10 0 0 1 16 -12" />
        <path d="M16 4a16 16 0 0 1 -26 8" />
      </g>
    </g>
  );
}

function Island({ crumble }: { crumble?: boolean }) {
  return (
    <g>
      <ellipse cx="120" cy="88" rx="92" ry="40" fill="#8b5a2b" />
      <ellipse cx="120" cy="80" rx="92" ry="38" fill="#7cc45a" />
      {crumble && (
        <g fill="#8b5a2b">
          <path d="M28 80l10-6 6 10-8 8Z" />
          <path d="M200 70l12 4-4 12-10-4Z" />
          <rect x="22" y="104" width="8" height="8" transform="rotate(20 26 108)" />
          <rect x="214" y="98" width="7" height="7" transform="rotate(-15 217 101)" />
        </g>
      )}
    </g>
  );
}

// ——— Mafia ———

function Phone({ x, y, children }: { x: number; y: number; children?: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-24" y="-46" width="48" height="92" rx="9" fill="#111111" stroke="#c9a227" strokeWidth="1.5" />
      <rect x="-20" y="-40" width="40" height="80" rx="5" fill="#2a0a12" />
      {children}
    </g>
  );
}

function Person({ x, y, c = '#e5e7eb', s = 1 }: { x: number; y: number; c?: string; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={c}>
      <circle cx="0" cy="-8" r="5" />
      <path d="M-8 8a8 9 0 0 1 16 0Z" />
    </g>
  );
}

function Skyline({ night }: { night?: boolean }) {
  return (
    <path d="M0 150V110h18V96h14v14h10V88h20v22h12V100h16v10h14V84h18v26h14V98h12v12h16V92h20v18h10v-8h16v8h18V150Z" fill={night ? '#12060a' : '#5b1b26'} />
  );
}

// ——— Undertow ———

function Helmet({ x, y, mimic, s = 1, empty }: { x: number; y: number; mimic?: boolean; s?: number; empty?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {!empty && <rect x="-9" y="6" width="18" height="12" rx="4" fill="#f59e0b" />}
      <circle r="11" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.5" />
      <circle r="6.5" fill={empty ? '#0f172a' : '#0b3b5a'} />
      {mimic && (
        <g>
          <ellipse cx="0" cy="0" rx="4" ry="2.8" fill="#f472b6" />
          <circle cx="0" cy="0" r="1.4" fill="#0f172a" />
        </g>
      )}
      {!mimic && !empty && <circle cx="-2" cy="-2" r="1.8" fill="#7dd3fc" opacity="0.7" />}
    </g>
  );
}

function Station({ children }: { children?: ReactNode }) {
  return (
    <Scene bg="#06263d">
      <g fill="#0d3b5a" stroke="#1f6f8b" strokeWidth="2">
        <rect x="20" y="18" width="70" height="50" rx="6" />
        <rect x="150" y="18" width="70" height="50" rx="6" />
        <rect x="20" y="88" width="70" height="46" rx="6" />
        <rect x="150" y="88" width="70" height="46" rx="6" />
        <rect x="90" y="36" width="60" height="14" />
        <rect x="90" y="104" width="60" height="14" />
        <rect x="48" y="68" width="14" height="20" />
        <rect x="178" y="68" width="14" height="20" />
      </g>
      {children}
    </Scene>
  );
}

// ——— The pictures ———

/** Maki Loop: a bento box over the belt: pieces fill from the top, and the last one in is nearest the belt. */
function Bento({ x, y, kinds, closed, s = 1 }: { x: number; y: number; kinds: number[]; closed?: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-18" y="-49" width="36" height="98" rx="7" fill="#17110f" />
      <rect x="-15.5" y="-46.5" width="31" height="93" rx="5" fill="#5c0f0f" stroke="#c9a227" strokeOpacity="0.75" />
      {[0, 1, 2, 3].map((k) => (
        <g key={k}>
          <rect x="-13.5" y={-44.5 + k * 22.5} width="27" height="20.5" rx="3.5" fill="#9e2222" />
          <rect x="-13.5" y={-44.5 + k * 22.5} width="27" height="2.5" rx="1.2" fill="#000000" opacity="0.22" />
        </g>
      ))}
      {kinds.map((k, i) => (
        <g key={i} transform={`translate(0 ${-33.75 + i * 22.5}) scale(0.48)`}>
          <SushiPiece kind={k} />
        </g>
      ))}
      {closed !== undefined && (
        <g>
          <rect x="-19" y="-50" width="38" height="100" rx="8" fill="#141010" />
          <rect x="-17" y="-48" width="34" height="96" rx="6" fill="none" stroke="#d4af37" strokeWidth="1.2" />
          <rect x="-1.5" y="-50" width="3" height="100" fill="#c9a227" />
          <ellipse cx="-5" cy="-20" rx="5" ry="3" fill="none" stroke="#c9a227" strokeWidth="2" />
          <ellipse cx="5" cy="-20" rx="5" ry="3" fill="none" stroke="#c9a227" strokeWidth="2" />
          <circle cy="-20" r="2.4" fill="#e0b83c" />
          <circle cy="4" r="12" fill="#f7f1e3" stroke="#d4af37" strokeWidth="1.5" />
          <g transform="translate(0 4) scale(0.48)">
            <SushiPiece kind={closed} shadow={false} />
          </g>
        </g>
      )}
    </g>
  );
}

/** Maki Loop: a straight run of belt between steel rails. */
function BeltRun({ y, x1 = 14, x2 = 226 }: { y: number; x1?: number; x2?: number }) {
  return (
    <g>
      <rect x={x1} y={y - 15} width={x2 - x1} height="30" rx="15" fill="#dde2e8" stroke="#6f7782" strokeWidth="1.5" />
      <rect x={x1 + 3} y={y - 11} width={x2 - x1 - 6} height="22" rx="11" fill="#2c3038" />
      <line x1={x1 + 10} x2={x2 - 10} y1={y} y2={y} stroke="#3e444e" strokeWidth="18" strokeDasharray="10 2" className="maki-belt" style={{ animationDuration: '300ms' }} />
    </g>
  );
}

function OnBelt({ x, y, kind }: { x: number; y: number; kind: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(0.55)`}>
      <SushiPiece kind={kind} />
    </g>
  );
}

/** 36 Questions: someone sitting, seen from the front. */
function Talker({ x, y, c, s = 1 }: { x: number; y: number; c: string; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-20 34a20 20 0 0140 0z" fill={c} />
      <circle cx="0" cy="0" r="12" fill="#f3d3b5" />
      <path d="M-12-2a12 12 0 0124 0c-4-6-20-6-24 0z" fill="#4a2b22" />
    </g>
  );
}

/** 36 Questions: a phone showing a question card, with lines for its words. */
function QuestionPhone({ x, y, rot = 0, s = 1, reader = '#8e2c48' }: { x: number; y: number; rot?: number; s?: number; reader?: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <rect x="-24" y="-42" width="48" height="84" rx="8" fill="#2a1a20" />
      <rect x="-20" y="-36" width="40" height="72" rx="5" fill="#fff6ea" />
      <rect x="-12" y="-28" width="24" height="7" rx="3.5" fill={reader} />
      <rect x="-14" y="-12" width="28" height="4" rx="2" fill="#5a1a2c" />
      <rect x="-14" y="-4" width="28" height="4" rx="2" fill="#5a1a2c" />
      <rect x="-9" y="4" width="18" height="4" rx="2" fill="#5a1a2c" />
      <rect x="-14" y="22" width="28" height="7" rx="3.5" fill="#8e2c48" />
    </g>
  );
}

/** 36 Questions: a speech bubble. */
function Bubble({ x, y, w = 44, c = '#f5b971', tail = 'left' }: { x: number; y: number; w?: number; c?: string; tail?: 'left' | 'right' }) {
  const t = tail === 'left' ? `M${-w / 2 + 8} 12l-8 12 16-12z` : `M${w / 2 - 8} 12l8 12-16-12z`;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-w / 2} y="-14" width={w} height="28" rx="12" fill={c} />
      <path d={t} fill={c} />
      <circle cx="-9" cy="0" r="3" fill="#5a1a2c" />
      <circle cx="0" cy="0" r="3" fill="#5a1a2c" />
      <circle cx="9" cy="0" r="3" fill="#5a1a2c" />
    </g>
  );
}

/** 20 Questions: a thought bubble with a question mark, or whatever's inside. */
function Thought({ x, y, r = 22, children }: { x: number; y: number; r?: number; children?: ReactNode }) {
  return (
    <g>
      <circle cx={x - r * 0.9} cy={y + r * 1.25} r={r * 0.16} fill="#fff4d6" />
      <circle cx={x - r * 0.6} cy={y + r * 0.95} r={r * 0.24} fill="#fff4d6" />
      <circle cx={x} cy={y} r={r} fill="#fff4d6" />
      {children}
    </g>
  );
}

/** 20 Questions: the twenty dots, the first `used` of them filled. */
function Pips({ x, y, used, colors }: { x: number; y: number; used: number; colors?: string[] }) {
  return (
    <g>
      {Array.from({ length: 20 }, (_, i) => (
        <circle key={i} cx={x + (i % 10) * 16} cy={y + Math.floor(i / 10) * 16} r="5.5" fill={i < used ? (colors?.[i] ?? '#f2c14e') : '#3a5480'} />
      ))}
    </g>
  );
}



/** Pulse: the ring of eight pads round (cx, cy); `lit` pads glow. */
function PulseRing({ cx, cy, r, lit = [], keys }: { cx: number; cy: number; r: number; lit?: number[]; keys?: boolean }) {
  const pads = Array.from({ length: 8 }, (_, i) => -Math.PI / 2 + (i * Math.PI) / 4);
  const labels = ['W', 'E', 'D', 'C', 'X', 'Z', 'A', 'Q'];
  return (
    <g>
      {pads.map((a, i) => (
        <line key={`s${i}`} x1={cx + Math.cos(a) * r * 0.25} y1={cy + Math.sin(a) * r * 0.25} x2={cx + Math.cos(a) * r} y2={cy + Math.sin(a) * r} stroke="#ffffff" strokeOpacity="0.12" strokeWidth="1.5" />
      ))}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#3ee6ff" strokeOpacity="0.6" strokeWidth="2.5" />
      <circle cx={cx} cy={cy} r={r * 0.25} fill="#3ee6ff" fillOpacity="0.15" />
      {pads.map((a, i) => (
        <g key={`p${i}`}>
          <circle cx={cx + Math.cos(a) * r} cy={cy + Math.sin(a) * r} r={r * 0.19} fill={lit.includes(i) ? '#ff5fa8' : '#1a1433'} stroke={lit.includes(i) ? '#ffffff' : '#3ee6ff'} strokeWidth="2" />
          {keys ? (
            <text x={cx + Math.cos(a) * r} y={cy + Math.sin(a) * r + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#ffffff">
              {labels[i]}
            </text>
          ) : null}
        </g>
      ))}
    </g>
  );
}

/** A point on the ring's spoke for pad `lane`, `f` of the way out. */
const spoke = (cx: number, cy: number, r: number, lane: number, f: number) => {
  const a = -Math.PI / 2 + (lane * Math.PI) / 4;
  return [cx + Math.cos(a) * r * f, cy + Math.sin(a) * r * f] as const;
};

/** Star Slice: a five-pointed star at (x, y), `r` to its points. */
function SliceStar({ x, y, r, c = '#ffe56a' }: { x: number; y: number; r: number; c?: string }) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 === 0 ? r : r * 0.42;
    return `${x + Math.cos(a) * d},${y + Math.sin(a) * d}`;
  }).join(' ');
  return (
    <g>
      <circle cx={x} cy={y} r={r * 1.7} fill={c} opacity="0.18" />
      <polygon points={pts} fill={c} />
    </g>
  );
}

/** Star Slice: a grumpy rock at (x, y). */
function SliceRock({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#8b909c" stroke="#5c616c" strokeWidth="1.5" />
      <circle cx={x - r * 0.3} cy={y - r * 0.05} r={r * 0.15} fill="#f4f1ea" />
      <circle cx={x + r * 0.3} cy={y - r * 0.05} r={r * 0.15} fill="#f4f1ea" />
      <path d={`M${x - r * 0.5} ${y - r * 0.42} L${x - r * 0.1} ${y - r * 0.26} M${x + r * 0.5} ${y - r * 0.42} L${x + r * 0.1} ${y - r * 0.26} M${x - r * 0.22} ${y + r * 0.45} Q${x} ${y + r * 0.2} ${x + r * 0.22} ${y + r * 0.45}`} stroke="#1a1208" strokeWidth="2" strokeLinecap="round" fill="none" />
    </g>
  );
}

/** Star Slice: a smiling moon at (x, y). */
function SliceMoon({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r * 1.6} fill="#fff3c4" opacity="0.18" />
      <circle cx={x} cy={y} r={r} fill="#fff3c4" />
      <circle cx={x - r * 0.28} cy={y - r * 0.08} r={r * 0.09} fill="#3a3218" />
      <circle cx={x + r * 0.28} cy={y - r * 0.08} r={r * 0.09} fill="#3a3218" />
      <path d={`M${x - r * 0.3} ${y + r * 0.2} Q${x} ${y + r * 0.5} ${x + r * 0.3} ${y + r * 0.2}`} stroke="#3a3218" strokeWidth="1.8" strokeLinecap="round" fill="none" />
    </g>
  );
}

const SLICE_SKY = '#141338';

/** Chalice: a small board of n×n squares, `s` pixels each, its top left at (x, y). */
function ChaliceBoard({ x, y, n = 3, s = 18, tint }: { x: number; y: number; n?: number; s?: number; tint?: (c: number, r: number) => string | undefined }) {
  return (
    <g>
      <rect x={x - 3} y={y - 3} width={n * s + 6} height={n * s + 6} rx="5" fill="#3b1f4a" />
      {Array.from({ length: n * n }, (_, i) => {
        const c = i % n;
        const r = Math.floor(i / n);
        const t = tint?.(c, r);
        return (
          <g key={i}>
            <rect x={x + c * s} y={y + r * s} width={s} height={s} fill={(c + r) % 2 ? '#c3a6d3' : '#efe4f3'} />
            {t ? <rect x={x + c * s} y={y + r * s} width={s} height={s} fill={t} opacity="0.45" /> : null}
          </g>
        );
      })}
    </g>
  );
}

/** Chalice: a piece, `s` pixels wide, centred on (x, y). */
function ChalicePiece({ x, y, kind, side = GOLD, s = 18 }: { x: number; y: number; kind: Kind; side?: Side; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s / 100})`}>
      <PieceShape kind={kind} side={side} />
    </g>
  );
}

/** Emberwild: one hex of land at (x, y), `s` pixels from middle to corner. */
function EmberHex({ x, y, s = 26, t, children }: { x: number; y: number; s?: number; t: keyof typeof LAND; children?: ReactNode }) {
  const pts = CORNERS.map(([cx, cy]) => `${cx * 1.01},${cy * 1.01}`).join(' ');
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <polygon points={pts} fill={LAND[t]} />
      <TerrainMark t={t} />
      {children}
    </g>
  );
}

/** Emberwild: a unit's token. */
function EmberUnit({ x, y, kind, c = '#3f9b5a', d = '#1d5a31', s = 24 }: { x: number; y: number; kind: Parameters<typeof UnitGlyph>[0]['kind']; c?: string; d?: string; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle r="0.42" fill={c} stroke={d} strokeWidth="0.07" />
      <UnitGlyph kind={kind} />
    </g>
  );
}

/** Emberwild's hexes in a little patch: [col, row, terrain]. */
const EMBER_PATCH: [number, number, keyof typeof LAND][] = [
  [0, 0, 'forest'],
  [1, 0, 'field'],
  [2, 0, 'hill'],
  [3, 0, 'shallow'],
  [0, 1, 'field'],
  [1, 1, 'field'],
  [2, 1, 'forest'],
  [3, 1, 'shallow'],
  [0, 2, 'mountain'],
  [1, 2, 'field'],
  [2, 2, 'field'],
  [3, 2, 'deep'],
];
const emberAt = (col: number, row: number, s = 26) => ({ x: 46 + s * Math.sqrt(3) * (col + 0.5 * (row & 1)), y: 32 + s * 1.5 * row });

// ——— Gatecrash ———

const GC_SKY = '#9fd0ff';

/** A road running away to a high horizon, on green grass. */
function GcRoad({ children }: { children?: ReactNode }) {
  return (
    <Scene bg={GC_SKY}>
      <rect x="0" y="34" width={W} height={H - 34} fill="#7cc66a" />
      <path d="M96 34h48l70 116H26Z" fill="#c9b48a" />
      <path d="M120 40v10M120 62v14M120 92v20M120 128v20" stroke="#efe3c4" strokeWidth="3" strokeLinecap="round" />
      {children}
    </Scene>
  );
}

/** A gate panel with its sum: blue grows the band, red shrinks it. */
function GcGate({ x, y, w = 44, h = 26, good, text, target }: { x: number; y: number; w?: number; h?: number; good: boolean; text: string; target?: boolean }) {
  return (
    <g>
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx="4" fill={good ? '#3b82f6' : '#ef4444'} opacity="0.85" stroke="#ffffff" strokeWidth="2" />
      <Label x={x} y={y + 5} size={14}>
        {text}
      </Label>
      {target && <circle cx={x + w / 2 - 6} cy={y - h / 2 + 6} r="4" fill="#ffffff" stroke="#ef4444" strokeWidth="2" />}
    </g>
  );
}

/** A little crowd of archers seen from behind, with their count. */
function GcBand({ x, y, n }: { x: number; y: number; n: number }) {
  const spots = [[0, 0], [-9, 3], [9, 3], [-4, 9], [5, 9], [-13, 10], [13, 10]].slice(0, Math.min(7, Math.max(1, n)));
  return (
    <g>
      {spots.map(([dx, dy], i) => (
        <g key={i}>
          <circle cx={x + dx} cy={y + dy + 6} r="5" fill="#2563c9" />
          <circle cx={x + dx} cy={y + dy - 1} r="3.5" fill="#f3d2a2" />
        </g>
      ))}
      <rect x={x - 12} y={y + 20} width="24" height="15" rx="7" fill="#ffffff" />
      <Label x={x} y={y + 31} c="#1d2a3a" size={11}>
        {n}
      </Label>
    </g>
  );
}

function GcBandit({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y + 5} r="5.5" fill="#b91c1c" />
      <circle cx={x} cy={y - 2} r="4" fill="#d6a070" />
      <path d={`M${x - 4} ${y - 4}l-3-4M${x + 4} ${y - 4}l3-4`} stroke="#3f2a1a" strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}


/* ---------- Lowstar ---------- */

const LS_SKY = '#2a1846';

/** A Lowstar hero's face at (x, y), `s` wide. */
function LsHero({ id, x, y, s = 36 }: { id: string; x: number; y: number; s?: number }) {
  return (
    <svg x={x - s / 2} y={y - s / 2} width={s} height={s} viewBox="0 0 100 100">
      <Portrait hero={HERO_BY_ID[id]} />
    </svg>
  );
}

function LsFoe({ x, y, s = 44, color = '#7cc35a', shape = 'blob' as const, boss = false }: { x: number; y: number; s?: number; color?: string; shape?: 'blob' | 'imp' | 'mushroom'; boss?: boolean }) {
  return (
    <svg x={x - s / 2} y={y - s / 2} width={s} height={s} viewBox="0 0 100 100" overflow="visible">
      <MonsterArt shape={shape} color={color} boss={boss} />
    </svg>
  );
}

function LsBar({ x, y, w, fill, of = 1, c }: { x: number; y: number; w: number; fill: number; of?: number; c: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={6} rx={3} fill="#000000" opacity="0.4" />
      <rect x={x} y={y} width={(w * fill) / of} height={6} rx={3} fill={c} />
    </g>
  );
}

/** A little Tuned In dial at (cx, cy): its bands round `signal`, and needles as [notch, color]. */
function TnDial({ cx, cy, r, signal, needles = [], bands = false, points = false }: { cx: number; cy: number; r: number; signal?: number; needles?: [number, string][]; bands?: boolean; points?: boolean }) {
  const pt = (v: number, rr: number) => [cx + rr * Math.cos(Math.PI - (v / 100) * Math.PI), cy - rr * Math.sin(Math.PI - (v / 100) * Math.PI)] as const;
  const wedge = (a: number, b: number, rr: number) => {
    const p = pt(a, rr);
    const q = pt(b, rr);
    return `M${cx} ${cy}L${p[0]} ${p[1]}A${rr} ${rr} 0 0 1 ${q[0]} ${q[1]}Z`;
  };
  const BANDS: [number, string, number][] = [
    [16, '#5b7fe0', 1],
    [11, '#35cdb9', 2],
    [6, '#ff9f43', 3],
    [1, '#ffd166', 5],
  ];
  return (
    <g>
      <path d={wedge(0, 100, r + 4)} fill="#2d2a6b" />
      <path d={wedge(0, 100, r)} fill="#141236" />
      {bands && signal !== undefined && BANDS.map(([w, c]) => <path key={w} d={wedge(Math.max(0, signal - w - 0.5), Math.min(100, signal + w + 0.5), r)} fill={c} />)}
      {points &&
        signal !== undefined &&
        BANDS.map(([w, , p]) => {
          const at = p === 5 ? signal : signal + w - 2.5;
          const [x, y] = pt(at, r - 10);
          return (
            <Label key={p} x={x} y={y + 3} c="#0b0a22" size={8}>
              {p}
            </Label>
          );
        })}
      {needles.map(([v, c], i) => {
        const [x, y] = pt(v, r - 3);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke={c} strokeWidth="3" strokeLinecap="round" />;
      })}
      <circle cx={cx} cy={cy} r="5" fill="#ffbf47" />
    </g>
  );
}

const TN_SKY = '#16123f';

// ——— Con Artists ———

const CON_WALL = '#7a2032';
const CON_INK = '#2a2118';
const CON_GOLD = '#d9a93f';
const CON_PAPER = '#fffdf7';

/** A drawn fish under an umbrella, about 60 wide, centered at (x, y). */
function ConDoodle({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M-26 14c10-14 30-14 40 0-10 14-30 14-40 0Zm40 0l12-9v18Z" stroke="#2b59c3" />
      <circle cx="-14" cy="12" r="1.5" stroke={CON_INK} />
      <path d="M-24-12c4-24 40-24 46 0Z" stroke="#e03a3e" />
      <path d="M-1-12V4" stroke={CON_INK} />
    </g>
  );
}

/** The drawing in a gilt frame, under a picture light, top left at (x, y). */
function ConPiece({ x, y, w = 84 }: { x: number; y: number; w?: number }) {
  return (
    <g>
      <path d={`M${x + w * 0.3} ${y - 8}h${w * 0.4}l${w * 0.3} ${w + 8}H${x}Z`} fill="#ffe9b8" opacity="0.25" />
      <rect x={x + w * 0.3} y={y - 12} width={w * 0.4} height="6" rx="3" fill={CON_GOLD} />
      <rect x={x} y={y} width={w} height={w} rx="2" fill={CON_GOLD} />
      <rect x={x + 3} y={y + 3} width={w - 6} height={w - 6} fill="none" stroke="#8a6420" strokeWidth="1.5" />
      <rect x={x + w * 0.25} y={y + w + 6} width={w * 0.5} height="10" rx="1.5" fill={CON_PAPER} />
      <rect x={x + 6} y={y + 6} width={w - 12} height={w - 12} fill={CON_PAPER} />
      <ConDoodle x={x + w / 2} y={y + w / 2} s={w / 90} />
    </g>
  );
}

/** A prompt on a gallery placard, top left at (x, y). */
function ConCard({ x, y, text, w = 96, c = CON_PAPER, ink = CON_INK }: { x: number; y: number; text: string; w?: number; c?: string; ink?: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height="22" rx="4" fill={c} />
      <Label x={x + w / 2} y={y + 14.5} c={ink} size={8.5}>
        {text}
      </Label>
    </g>
  );
}

// ——— Clash of Quips ———

const QP_HALL = '#2e1a52';
const QP_RED = '#a3262e';
const QP_BLUE = '#24589e';
const QP_GILT = '#f2b632';
const QP_VELLUM = '#f4e6c4';

/** A scroll with a few lines of writing, centered at (x, y). */
function QpScroll({ x, y, w = 120, lines = 2 }: { x: number; y: number; w?: number; lines?: number }) {
  const h = 14 + lines * 9;
  return (
    <g>
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx="3" fill={QP_VELLUM} />
      <rect x={x - w / 2 - 4} y={y - h / 2 - 2} width="8" height={h + 4} rx="4" fill="#d9bf86" />
      <rect x={x + w / 2 - 4} y={y - h / 2 - 2} width="8" height={h + 4} rx="4" fill="#d9bf86" />
      {Array.from({ length: lines }, (_, i) => (
        <rect key={i} x={x - w / 2 + 12} y={y - h / 2 + 9 + i * 9} width={(w - 24) * (i === lines - 1 ? 0.6 : 1)} height="3" rx="1.5" fill="#8a6a3a" />
      ))}
    </g>
  );
}

/** An answer's banner with a swallowtail foot, top left at (x, y). */
function QpBanner({ x, y, w = 70, h = 56, c, struck }: { x: number; y: number; w?: number; h?: number; c: string; struck?: boolean }) {
  return (
    <g>
      <path d={`M${x} ${y}h${w}v${h}l-${w / 2} -10l-${w / 2} 10z`} fill={struck ? '#6b6158' : c} />
      <rect x={x + 10} y={y + 14} width={w - 20} height="4" rx="2" fill="#ffffff" opacity="0.85" />
      <rect x={x + 10} y={y + 24} width={(w - 20) * 0.6} height="4" rx="2" fill="#ffffff" opacity="0.85" />
    </g>
  );
}

function QpQuill({ x, y, r = -30 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <path d="M0 -40C11 -28 12 -5 4 22L1 32H-1L-4 22C-12 -5 -11 -28 0 -40Z" fill="#fff6df" />
      <path d="M0 -38V36" stroke="#b8862b" strokeWidth="2" />
      <path d="M-2 32L0 42L2 32Z" fill="#2b1d0e" />
    </g>
  );
}

/** Wordwood: a little letter grid on birch paper, with highlighter marks under the letters. */
function WordGrid({
  rows,
  x0 = 70,
  y0 = 18,
  cell = 20,
  marks = [],
}: {
  rows: string[];
  x0?: number;
  y0?: number;
  cell?: number;
  marks?: { from: [number, number]; to: [number, number]; color: string; dash?: boolean }[];
}) {
  const n = rows.length;
  const at = (r: number, c: number) => ({ x: x0 + c * cell + cell / 2, y: y0 + r * cell + cell / 2 });
  return (
    <g>
      <rect x={x0 - 6} y={y0 - 6} width={n * cell + 12} height={n * cell + 12} rx="10" fill="#f8f3e3" />
      {marks.map((m, i) => {
        const a = at(...m.from);
        const b = at(...m.to);
        return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={m.color} strokeWidth={cell * 0.78} strokeLinecap="round" opacity={m.dash ? 0.6 : 0.9} />;
      })}
      {rows.map((row, r) =>
        [...row].map((ch, c) => {
          const p = at(r, c);
          return (
            <text key={`${r}-${c}`} x={p.x} y={p.y + cell * 0.22} textAnchor="middle" fontSize={cell * 0.62} fontWeight="700" fill="#1f2a24">
              {ch}
            </text>
          );
        }),
      )}
    </g>
  );
}

/** Sudoku: a small Sudoku grid on paper, with boxes of br×bc and some cells filled or lit. */
function SudokuGrid({
  n,
  bc,
  br,
  cells,
  x0,
  y0,
  cell,
  lit = [],
  red = [],
  notes = {},
}: {
  n: number;
  br: number;
  bc: number;
  cells: string;
  x0: number;
  y0: number;
  cell: number;
  lit?: number[];
  red?: number[];
  notes?: Record<number, string>;
}) {
  const side = n * cell;
  return (
    <g>
      <rect x={x0 - 3} y={y0 - 3} width={side + 6} height={side + 6} rx="6" fill="#1b2f73" />
      <rect x={x0} y={y0} width={side} height={side} fill="#f7f8fd" />
      {lit.map((i) => (
        <rect key={`l${i}`} x={x0 + (i % n) * cell} y={y0 + Math.floor(i / n) * cell} width={cell} height={cell} fill="#dfe6fb" />
      ))}
      {red.map((i) => (
        <rect key={`r${i}`} x={x0 + (i % n) * cell} y={y0 + Math.floor(i / n) * cell} width={cell} height={cell} fill="#ffd8d2" />
      ))}
      {Array.from({ length: n - 1 }, (_, k) => (
        <g key={k} stroke="#1b2f73" strokeWidth={(k + 1) % bc === 0 ? 2 : 0.6} opacity={(k + 1) % bc === 0 ? 1 : 0.35}>
          <line x1={x0 + (k + 1) * cell} y1={y0} x2={x0 + (k + 1) * cell} y2={y0 + side} />
        </g>
      ))}
      {Array.from({ length: n - 1 }, (_, k) => (
        <g key={k} stroke="#1b2f73" strokeWidth={(k + 1) % br === 0 ? 2 : 0.6} opacity={(k + 1) % br === 0 ? 1 : 0.35}>
          <line x1={x0} y1={y0 + (k + 1) * cell} x2={x0 + side} y2={y0 + (k + 1) * cell} />
        </g>
      ))}
      {[...cells].map((ch, i) =>
        ch === '.' ? null : (
          <text key={i} x={x0 + (i % n) * cell + cell / 2} y={y0 + Math.floor(i / n) * cell + cell * 0.72} textAnchor="middle" fontSize={cell * 0.62} fontWeight="700" fill={red.includes(i) ? '#e2483a' : lit.includes(i) ? '#2549b8' : '#1b2f73'}>
            {ch}
          </text>
        ),
      )}
      {Object.entries(notes).map(([i, ds]) => (
        <text key={`n${i}`} x={x0 + (Number(i) % n) * cell + cell / 2} y={y0 + Math.floor(Number(i) / n) * cell + cell * 0.58} textAnchor="middle" fontSize={cell * 0.3} fill="#5a6aa8">
          {ds}
        </text>
      ))}
    </g>
  );
}

/** Mahjong's felt, and a tile placed on it (`s` scales the 30 × 40 tile). */
function MjTile({ x, y, k, s = 0.8, lift = 0 }: { x: number; y: number; k: number; s?: number; lift?: number }) {
  return (
    <g transform={`translate(${x} ${y - lift}) scale(${s})`}>
      <TileArt k={k} />
    </g>
  );
}

function MjRow({ x, y, tiles, s = 0.8, gap = 1 }: { x: number; y: number; tiles: number[]; s?: number; gap?: number }) {
  return (
    <g>
      {tiles.map((k, i) => (
        <MjTile key={i} x={x + i * (30 * s + gap)} y={y} k={k} s={s} />
      ))}
    </g>
  );
}

/** Filler's tiles in rows of color numbers from x,y; the ones in `mine` are one pool with a line round it. */
function FillerTiles({ rows, mine, paint, x, y, s = 27 }: { rows: string[]; mine: string; paint: number; x: number; y: number; s?: number }) {
  const w = rows[0]!.length;
  return (
    <g>
      <rect x={x - 4} y={y - 4} width={w * s + 8} height={rows.length * s + 8} rx="8" fill="#1a0f33" />
      {rows.flatMap((row, r) => [...row].map((c, k) => <Candy key={`${r}${k}`} color={Number(c)} x={x + k * s} y={y + r * s} size={s} />))}
      <path d={mine} transform={`translate(${x} ${y}) scale(${s})`} fill={CANDY[paint]!.paint} stroke="#ffffff" strokeWidth={0.1} strokeLinejoin="round" />
    </g>
  );
}

/** A sheet of Pen Pals' drawing paper, `s` wide, with a snail on it (`snail`: how much of it is drawn) or a heart. */
function PenPalsPaper({ x, y, s, snail = 0, heart }: { x: number; y: number; s: number; snail?: number; heart?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s / 100})`} fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <rect width="100" height="100" rx="5" fill="#fffdf7" />
      {heart && <path d="M50 78C24 58 18 44 24 33C31 22 45 25 50 38C55 25 69 22 76 33C82 44 76 58 50 78Z" fill="#f2a0a0" stroke="#e03a3e" />}
      {snail > 0 && <path d="M52 56C48 50 56 44 61 50C67 60 54 68 45 61C34 51 45 34 59 38C76 43 75 70 56 72" stroke="#8a5230" />}
      {snail >= 1 && <path d="M80 74H24C14 74 14 62 20 60C27 58 28 66 36 68M19 60L13 46M23 59L25 45" stroke="#2f9e55" />}
    </g>
  );
}

/**
 * A corner of a Dots and Boxes page: 4 by 3 dots. A line is its row, column, `a` (across)
 * or `b` (down) and who drew it; a box its row, column and owner.
 */
function DotsPad({ lines, boxes = [], children }: { lines: string[]; boxes?: string[]; children?: ReactNode }) {
  const ink = ['#1d4ed8', '#c2410c'];
  const x = (c: number) => 65 + c * 40;
  const y = (r: number) => 25 + r * 40;
  return (
    <Scene bg="#fffdf4">
      <path d={Array.from({ length: 16 }, (_, i) => `M${i * 16 + 1} 0V150M0 ${i * 16 + 9}H240`).join('')} stroke="#cfe3e8" strokeWidth="1" />
      {boxes.map((b) => {
        const [r, c, who] = [...b].map(Number) as [number, number, number];
        return (
          <g key={b} transform={`translate(${x(c)} ${y(r)})`}>
            <path d={`M5 15L15 5M5 27L27 5M8 36L36 8M20 36L36 20${who ? 'M5 25L15 35M5 13L27 35M8 4L36 32M20 4L36 20' : ''}`} stroke={ink[who]} strokeWidth="2.5" strokeLinecap="round" opacity="0.5" />
            {who ? <rect x="11" y="11" width="18" height="18" rx="2" fill="#fffdf4" stroke={ink[who]} strokeWidth="2.5" /> : <circle cx="20" cy="20" r="10" fill="#fffdf4" stroke={ink[who]} strokeWidth="2.5" />}
          </g>
        );
      })}
      {lines.map((l) => {
        const [r, c, way, who] = [Number(l[0]), Number(l[1]), l[2], Number(l[3])] as const;
        return <path key={l} d={way === 'a' ? `M${x(c)} ${y(r)}q20 -2 40 0` : `M${x(c)} ${y(r)}q-2 20 0 40`} stroke={ink[who]} strokeWidth="4" strokeLinecap="round" fill="none" />;
      })}
      {Array.from({ length: 12 }, (_, i) => (
        <circle key={i} cx={x(i % 4)} cy={y(Math.floor(i / 4))} r="4.5" fill="#1b2f3a" />
      ))}
      {children}
    </Scene>
  );
}

export const ART: Record<ArtName, () => ReactNode> = {
  'connect4-1': () => (
    <FourBoard rows={['...10..']}>
      <Arrow x1={120} y1={36} x2={120} y2={80} />
      <FourDisc col={3} y={18} seat={0} />
      <Tap x={120} y={102} />
    </FourBoard>
  ),
  'connect4-2': () => (
    <FourBoard rows={['.11010.', '..010..', '..10...', '..0....']} ring={[[2, 3], [3, 2], [4, 1], [5, 0]]} />
  ),
  'connect4-3': () => (
    <FourBoard rows={['1000.1.']}>
      <g className="tut-float">
        <FourDisc col={4} y={34} seat={1} />
      </g>
      <Arrow x1={148} y1={52} x2={148} y2={104} dash="5 5" />
    </FourBoard>
  ),
  'filler-1': () => (
    <Scene bg="#3b2a63">
      <FillerTiles rows={['142', '321', '034']} mine="M0 2H1V3H0Z" paint={0} x={14} y={36} />
      <FillerTiles rows={['142', '321', '034']} mine="M0 1H1V2H2V3H0Z" paint={3} x={145} y={36} />
      <Symbol color={0} x={27.5} y={103.5} size={12} opacity={1} />
      <Symbol color={3} x={158.5} y={103.5} size={12} opacity={1} />
      <Arrow x1={102} y1={76} x2={136} y2={76} c="#ffffff" />
      <Candy color={3} x={106} y={42} size={26} />
    </Scene>
  ),
  'filler-2': () => (
    <Scene bg="#3b2a63">
      {[0, 1, 2, 3, 4, 5].map((c) => (
        <g key={c} opacity={c === 0 || c === 3 ? 0.4 : 1}>
          <Candy color={c} x={15 + c * 36} y={56} size={32} />
        </g>
      ))}
      <path d="M17 86L45 58M125 86L153 58" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
      <Label x={31} y={46} size={11}>
        Yours
      </Label>
      <Label x={139} y={46} size={11}>
        Theirs
      </Label>
      <Tap x={67} y={106} />
    </Scene>
  ),
  'filler-3': () => (
    <Scene bg="#3b2a63">
      <FillerTiles rows={['152413', '345312', '214534', '132145']} mine="M0 1H1V0H2V1H4V2H5V4H0Z" paint={0} x={39} y={32} />
      <Symbol color={0} x={90} y={104} size={34} opacity={1} />
      <rect x="39" y="12" width="162" height="10" rx="5" fill="#1a0f33" />
      <rect x="39" y="12" width="104" height="10" rx="5" fill="#ee3350" />
      <path d="M120 8V26" stroke="#ffffff" strokeWidth="2.5" />
    </Scene>
  ),
  'dots-1': () => (
    <DotsPad lines={['00a0', '11b1', '20a0', '12a0']}>
      <path d="M105 65H135" stroke="#1d4ed8" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 7" />
      <Tap x={120} y={65} c="#1f4e5f" />
    </DotsPad>
  ),
  'dots-2': () => (
    <DotsPad lines={['00a1', '00b1', '01b0', '10a0', '11a0', '12b1', '02a1']} boxes={['000']}>
      <Arrow x1={60} y1={45} x2={42} y2={45} c="#1d4ed8" />
      <Label x={26} y={49} c="#1d4ed8" size={13}>
        +1
      </Label>
    </DotsPad>
  ),
  'dots-3': () => (
    <DotsPad lines={['00a0', '00b0', '01a1', '11a1', '12b1', '02b0', '02a1', '03b1', '12a0']} boxes={['021']}>
      <path d="M105 65V105" stroke="#c2410c" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 7" />
      <Cross x={105} y={85} s={9} c="#dc2626" w={4} />
    </DotsPad>
  ),
  'penpals-1': () => (
    <Scene bg="#b98a5a">
      <PenPalsPaper x={18} y={17} s={116} snail={0.55} />
      {[['apple', '#2f5f8f'], ['igloo', '#3f7a4d'], ['snail', '#c8402f']].map(([w, c], i) => (
        <g key={w}>
          <rect x="146" y={24 + i * 36} width="78" height="29" rx="7" fill="#fffaf0" stroke={i === 2 ? '#c8402f' : 'none'} strokeWidth="3" />
          <rect x="203" y={30 + i * 36} width="14" height="17" fill={c} />
          <Label x={210} y={43 + i * 36} size={11}>
            {i + 1}
          </Label>
          <Label x={175} y={43 + i * 36} size={12} c="#38291a">
            {w}
          </Label>
        </g>
      ))}
    </Scene>
  ),
  'penpals-2': () => (
    <Scene bg="#2f5f8f">
      <PenPalsPaper x={18} y={17} s={116} snail={1} />
      <rect x="144" y="26" width="80" height="24" rx="12" fill="#ffffff" opacity="0.35" />
      <Label x={184} y={42}>shell?</Label>
      <rect x="144" y="58" width="80" height="24" rx="12" fill="#fffaf0" />
      <Label x={180} y={74} c="#38291a">
        snail!
      </Label>
      <Check x={210} y={70} s={5} c="#3f7a4d" />
      <Label x={184} y={112} size={15}>
        3 in a row
      </Label>
    </Scene>
  ),
  'penpals-3': () => (
    <Scene bg="#a63a2b">
      <PenPalsPaper x={16} y={34} s={80} snail={1} />
      <PenPalsPaper x={144} y={34} s={80} heart />
      <Arrow x1={104} y1={58} x2={136} y2={58} />
      <Arrow x1={136} y1={90} x2={104} y2={90} />
    </Scene>
  ),
  'mahjong-1': () => (
    <Scene bg="#0f6b4c">
      <rect x="70" y="14" width="100" height="58" rx="10" fill="#0b5a3f" />
      <MjRow x={78} y={22} tiles={[12, 31, 4, 20, 28]} s={0.55} />
      <MjRow x={78} y={47} tiles={[9, 33, 15]} s={0.55} />
      <MjRow x={14} y={98} tiles={[0, 1, 2, 10, 11, 21, 22]} s={0.68} />
      <MjTile x={174} y={98} k={16} s={0.68} lift={10} />
      <MjTile x={200} y={98} k={24} s={0.68} />
      <Tap x={184} y={128} />
      <Arrow x1={184} y1={82} x2={150} y2={60} c="#ffe08a" w={2.5} />
    </Scene>
  ),
  'mahjong-2': () => (
    <Scene bg="#0f6b4c">
      <MjTile x={105} y={20} k={31} s={1} />
      <Label x={142} y={46} c="#e9f7ef" size={11} anchor="start">
        Thrown
      </Label>
      <MjRow x={40} y={92} tiles={[31, 31]} s={0.8} />
      <MjTile x={90} y={92} k={31} s={0.8} lift={4} />
      <Arrow x1={118} y1={64} x2={102} y2={88} c="#ffe08a" w={2.5} />
      <Label x={74} y={140} c="#ffe08a" size={12}>
        Pung!
      </Label>
      <MjRow x={140} y={92} tiles={[3, 5]} s={0.8} />
      <MjTile x={190} y={92} k={4} s={0.8} lift={4} />
      <Label x={180} y={140} c="#e9f7ef" size={11}>
        Chow, from the left
      </Label>
    </Scene>
  ),
  'mahjong-3': () => (
    <Scene bg="#0f6b4c">
      <MjRow x={10} y={40} tiles={[9, 10, 11]} s={0.62} gap={0} />
      <MjRow x={70} y={40} tiles={[22, 22, 22]} s={0.62} gap={0} />
      <MjRow x={130} y={40} tiles={[29, 29, 29]} s={0.62} gap={0} />
      <MjRow x={190} y={40} tiles={[32, 32]} s={0.62} gap={0} />
      <MjRow x={70} y={86} tiles={[3, 4, 5]} s={0.62} gap={0} />
      <path d="M8 34h50M68 34h50M128 34h50M188 34h40M68 80h50" stroke="#ffe08a" strokeWidth="2" strokeLinecap="round" />
      <Label x={120} y={20} c="#ffe08a" size={12}>
        Four sets and a pair
      </Label>
      <Label x={150} y={104} c="#e9f7ef" size={12} anchor="start">
        = a win!
      </Label>
    </Scene>
  ),
  'waddle-1': () => {
    const p = at(1, ANSWER[1]!);
    return (
      <Floes dim={(r) => r !== 1}>
        <rect x={GX} y={GY + CELL} width={CELL * 5} height={CELL} fill="none" stroke="#ffb703" strokeWidth="3" rx="3" />
        <rect x={GX + 3 * CELL} y={GY} width={CELL} height={CELL * 5} fill="none" stroke="#ffb703" strokeWidth="2" strokeDasharray="4 3" rx="3" />
        <Penguin x={p.x} y={p.y} />
        <Tap x={p.x + 8} y={p.y + 8} />
      </Floes>
    );
  },
  'waddle-2': () => (
    <Floes>
      {ANSWER.map((c, r) => {
        const p = at(r, c);
        return <Penguin key={r} x={p.x} y={p.y} />;
      })}
      <Check x={210} y={75} s={10} c="#ffb703" w={4} />
    </Floes>
  ),
  'waddle-3': () => {
    const a = at(1, 1);
    const b = at(2, 2);
    return (
      <Floes>
        <Penguin x={a.x} y={a.y} />
        <Penguin x={b.x} y={b.y} />
        <circle cx={(a.x + b.x) / 2} cy={(a.y + b.y) / 2} r="26" fill="none" stroke="#ef4444" strokeWidth="3" />
        <Cross x={205} y={75} s={10} w={4} />
      </Floes>
    );
  },
  'waddle-4': () => {
    const p = at(0, 1);
    return (
      <Floes>
        <Penguin x={p.x} y={p.y} />
        {[
          [0, 0],
          [0, 2],
          [0, 3],
          [0, 4],
          [1, 0],
          [1, 1],
          [1, 2],
          [2, 1],
          [3, 1],
          [4, 1],
        ].map(([r, c]) => {
          const q = at(r!, c!);
          return <Cross key={`${r}${c}`} x={q.x} y={q.y} s={4} c="#64748b" w={2} />;
        })}
        <Heart x={210} y={40} />
        <Heart x={210} y={70} />
        <Heart x={210} y={100} c="#ffffff" />
      </Floes>
    );
  },
  'maki-1': () => (
    <Scene bg="#ead2a8">
      <Bento x={60} y={58} kinds={[0, 3]} />
      <Bento x={120} y={58} kinds={[2, 2]} />
      <Bento x={180} y={58} kinds={[]} />
      <BeltRun y={128} />
      <OnBelt x={88} y={128} kind={5} />
      <Arrow x1={60} y1={100} x2={82} y2={120} c="#c2410c" />
      <Tap x={60} y={40} c="#1d3557" />
    </Scene>
  ),
  'maki-2': () => (
    <Scene bg="#ead2a8">
      <Bento x={70} y={58} kinds={[2, 2]} />
      <Bento x={170} y={58} kinds={[]} />
      <BeltRun y={128} />
      <OnBelt x={70} y={128} kind={2} />
      <OnBelt x={130} y={128} kind={6} />
      <Arrow x1={70} y1={114} x2={70} y2={98} c="#15803d" />
      <Arrow x1={146} y1={120} x2={166} y2={100} c="#c2410c" dash="4 4" />
      <Check x={98} y={98} />
    </Scene>
  ),
  'maki-3': () => (
    <Scene bg="#ead2a8">
      <Bento x={70} y={66} kinds={[4, 4, 4]} />
      <OnBelt x={70} y={134} kind={4} />
      <Arrow x1={92} y1={66} x2={136} y2={66} c="#4a2f18" />
      <Bento x={170} y={66} kinds={[4, 4, 4, 4]} closed={4} />
    </Scene>
  ),
  'maki-4': () => (
    <Scene bg="#ead2a8">
      <Bento x={50} y={58} kinds={[1, 3, 0, 2]} s={0.95} />
      <Bento x={120} y={58} kinds={[3, 1, 2, 0]} s={0.95} />
      <Bento x={190} y={58} kinds={[2, 0, 1, 7]} s={0.95} />
      <BeltRun y={128} />
      {[5, 6, 4, 5].map((k, i) => (
        <OnBelt key={i} x={40 + i * 52} y={128} kind={k} />
      ))}
      <Cross x={212} y={128} s={9} />
    </Scene>
  ),
  'birdle-1': () => (
    <Scene bg="#2e6b34">
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3, 4].map((c) => <Egg key={`${r}${c}`} x={44 + c * 28} y={30 + r * 40} kind="empty" letter={r === 0 ? 'ROBIN'[c] : undefined} />),
      )}
      <rect x="184" y="17" width="46" height="26" rx="6" fill="#ffc233" />
      <Label x={207} y={34} c="#2e6b34" size={10}>
        ENTER
      </Label>
      <circle className="tut-pulse" cx="207" cy="30" r="20" fill="none" stroke="#ffffff" strokeWidth="2" style={{ transformOrigin: '207px 30px' }} />
    </Scene>
  ),
  'birdle-2': () => (
    <Scene bg="#2e6b34">
      <Egg x={50} y={58} kind="hatched" letter="R" />
      <Egg x={120} y={58} kind="speckled" letter="O" />
      <Egg x={190} y={58} kind="pale" letter="B" />
      <Label x={50} y={100} size={11}>
        Right spot
      </Label>
      <Label x={120} y={100} size={11}>
        Wrong spot
      </Label>
      <Label x={190} y={100} size={11}>
        Not in it
      </Label>
      <Check x={50} y={124} />
      <path d="M112 124a8 8 0 1 0 16 0" stroke="#f08a24" strokeWidth="3" fill="none" strokeLinecap="round" />
      <Cross x={190} y={124} s={6} c="#cfd6c4" />
    </Scene>
  ),
  'birdle-3': () => {
    const rows: ('hatched' | 'speckled' | 'pale')[][] = [
      ['pale', 'speckled', 'pale', 'pale', 'hatched'],
      ['hatched', 'pale', 'hatched', 'speckled', 'hatched'],
      ['hatched', 'hatched', 'hatched', 'hatched', 'hatched'],
    ];
    return (
      <Scene bg="#2e6b34">
        {rows.map((row, r) => row.map((k, c) => <Egg key={`${r}${c}`} x={64 + c * 28} y={30 + r * 40} kind={k} letter={r === 2 ? 'FINCH'[c] : undefined} />))}
        <g className="tut-float">
          <circle cx="214" cy="100" r="11" fill="#ffd84d" />
          <circle cx="218" cy="97" r="1.5" fill="#1f2937" />
          <path d="M224 100l6 2-6 2Z" fill="#f08a24" />
        </g>
      </Scene>
    );
  },
  'rounds-1': () => (
    <Scene bg="#145c74">
      <Card x={120} y={78} rot={-8}>
        <circle cx="0" cy="-26" r="12" fill="#bfe1ea" />
        <path d="M-14-8a14 10 0 0 1 28 0" fill="#bfe1ea" />
        <rect x="-28" y="4" width="56" height="5" rx="2.5" fill="#d7e9ee" />
        <rect x="-28" y="14" width="44" height="5" rx="2.5" fill="#d7e9ee" />
        <rect x="-28" y="24" width="50" height="5" rx="2.5" fill="#d7e9ee" />
      </Card>
      <Arrow x1={72} y1={78} x2={22} y2={78} />
      <Arrow x1={168} y1={78} x2={218} y2={78} />
      <rect x="10" y="100" width="54" height="22" rx="11" fill="#ffffff" opacity="0.2" />
      <Label x={37} y={115} size={10}>
        Choice A
      </Label>
      <rect x="176" y="100" width="54" height="22" rx="11" fill="#ffffff" opacity="0.2" />
      <Label x={203} y={115} size={10}>
        Choice B
      </Label>
    </Scene>
  ),
  'rounds-2': () => (
    <Scene bg="#145c74">
      {METERS.map((m, i) => (
        <Meter key={i} x={48 + i * 48} y={34} value={[0.6, 0.45, 0.7, 0.5][i]!} c={m.c} icon={m.icon} dot={i === 0 || i === 3} />
      ))}
    </Scene>
  ),
  'rounds-3': () => (
    <Scene bg="#145c74">
      {METERS.map((m, i) => (
        <Meter key={i} x={48 + i * 48} y={34} value={[0.04, 0.5, 0.6, 0.45][i]!} c={m.c} icon={m.icon} />
      ))}
      <rect
        x="30"
        y="50"
        width="36"
        height="64"
        rx="7"
        fill="none"
        stroke="#ef4444"
        strokeWidth="3"
        className="tut-pulse"
        style={{ transformOrigin: '48px 82px' }}
      />
      <rect x="150" y="122" width="80" height="20" rx="10" fill="#ef4444" />
      <Label x={190} y={136} size={10}>
        Case over
      </Label>
    </Scene>
  ),
  'rounds-4': () => (
    <Scene bg="#145c74">
      <rect x="30" y="18" width="120" height="114" rx="10" fill="#ffffff" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x="44" y={32 + i * 24} width="70" height="6" rx="3" fill="#d7e9ee" />
          {i === 2 ? <Cross x={132} y={35 + i * 24} s={5} /> : <Check x={132} y={35 + i * 24} s={6} />}
        </g>
      ))}
      <g className="tut-float">
        <path d="M190 40l8 17 18 2-13 12 4 18-17-9-17 9 4-18-13-12 18-2Z" fill="#ffc233" />
      </g>
      <Label x={190} y={120} size={11}>
        Mastered
      </Label>
    </Scene>
  ),
  'dash-1': () => {
    const h = tile(3, 1);
    const s = tile(1, 6);
    return (
      <Scene bg="#2a2723">
        <DungeonFloor
          walls={[
            [0, 3],
            [1, 3],
            [2, 3],
            [4, 5],
          ]}
        />
        <Stairs x={s.x} y={s.y} />
        <Hero x={h.x} y={h.y} />
        <path d={`M${h.x + 12} ${h.y}H${tile(3, 5).x}V${s.y + 12}`} stroke="#f59e0b" strokeWidth="2.5" strokeDasharray="4 4" fill="none" />
      </Scene>
    );
  },
  'dash-2': () => {
    const h = tile(2, 3);
    const m = tile(2, 4);
    return (
      <Scene bg="#2a2723">
        <DungeonFloor />
        <Hero x={h.x} y={h.y} />
        <Slime x={m.x} y={m.y} />
        <Burst x={(h.x + m.x) / 2 + 4} y={h.y - 6} r={9} c="#fde68a" />
        <Arrow x1={h.x - 30} y1={h.y + 30} x2={h.x - 4} y2={h.y + 30} c="#f59e0b" />
      </Scene>
    );
  },
  'dash-3': () => {
    const h = tile(2, 2);
    return (
      <Scene bg="#2a2723">
        <DungeonFloor />
        <Hero x={h.x} y={h.y} />
        <Coin x={tile(2, 4).x} y={tile(2, 4).y} />
        <Coin x={tile(1, 5).x} y={tile(1, 5).y} />
        <Potion x={tile(3, 5).x} y={tile(3, 5).y} />
        <Heart x={214} y={40} s={0.8} />
        <Heart x={214} y={66} s={0.8} />
        <Label x={214} y={100} c="#f59e0b" size={14}>
          +2
        </Label>
      </Scene>
    );
  },
  'dash-4': () => (
    <Scene bg="#2a2723">
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${45 + i * 75} 75)`}>
          <rect x="-30" y="-46" width="60" height="92" rx="8" fill={i === 1 ? '#f59e0b' : '#443e37'} stroke="#f59e0b" strokeWidth="2" />
          {i === 0 && <Heart x={0} y={-10} s={1.1} />}
          {i === 1 && <path d="M-10 10 10-14M4-14h6v6" stroke="#2a2723" strokeWidth="4" strokeLinecap="round" fill="none" />}
          {i === 2 && <Coin x={0} y={-2} r={10} />}
        </g>
      ))}
      <Tap x={128} y={110} />
    </Scene>
  ),
  'parry-1': () => (
    <ParryArena>
      <Attacker x={120} y={18} />
      <Attacker x={196} y={75} c="#facc15" s={0.8} />
      <Attacker x={48} y={75} c="#a855f7" s={1.3} />
      <Attacker x={120} y={134} />
      <Arrow x1={120} y1={30} x2={120} y2={46} c="#f87171" w={2} />
      <Arrow x1={184} y1={75} x2={160} y2={75} c="#facc15" w={2} />
    </ParryArena>
  ),
  'parry-2': () => (
    <ParryArena>
      <Attacker x={152} y={75} />
      <path d="M142 58a22 22 0 0 1 0 34" stroke="#ffffff" strokeWidth="5" fill="none" strokeLinecap="round" />
      <Label x={190} y={50} c="#f5c542" size={13}>
        PERFECT
      </Label>
      <Tap x={200} y={110} />
    </ParryArena>
  ),
  'parry-3': () => (
    <ParryArena>
      <Label x={40} y={34} c="#f5c542" size={20}>
        ×3
      </Label>
      <Label x={40} y={52} c="#c7d0e2" size={9}>
        streak
      </Label>
      <Heart x={190} y={20} s={0.8} />
      <Heart x={210} y={20} s={0.8} />
      <Heart x={230} y={20} s={0.8} c="#4b5674" />
      <Attacker x={88} y={75} />
      <Cross x={88} y={75} s={10} c="#ffffff" />
    </ParryArena>
  ),
  'slinger-1': () => (
    <Scene bg="#1a0d2e">
      <Creature x={60} y={110} runes={['line', 'circle', 'v']} />
      <Creature x={120} y={110} runes={['circle', 'line']} />
      <Creature x={180} y={110} runes={['v']} />
    </Scene>
  ),
  'slinger-2': () => (
    <Scene bg="#1a0d2e">
      <path d="M40 40h50" stroke={RUNE_COLOR.line} strokeWidth="5" strokeLinecap="round" />
      <circle cx="120" cy="40" r="18" fill="none" stroke={RUNE_COLOR.circle} strokeWidth="5" />
      <path d="M160 26l15 28 15-28" stroke={RUNE_COLOR.v} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Label x={65} y={95} c={RUNE_COLOR.line} size={13}>
        Fire
      </Label>
      <Label x={120} y={95} c={RUNE_COLOR.circle} size={13}>
        Frost
      </Label>
      <Label x={175} y={95} c={RUNE_COLOR.v} size={13}>
        Storm
      </Label>
      <Tap x={138} y={40} />
    </Scene>
  ),
  'slinger-3': () => (
    <Scene bg="#1a0d2e">
      <Creature x={60} y={110} runes={['circle', 'v']} />
      <Creature x={120} y={110} runes={['circle']} />
      <Creature x={180} y={110} runes={['line', 'circle']} />
      <circle cx="60" cy="102" r="14" fill="none" stroke={RUNE_COLOR.circle} strokeWidth="2" className="tut-pulse" style={{ transformOrigin: '60px 102px' }} />
      <circle
        cx="120"
        cy="102"
        r="14"
        fill="none"
        stroke={RUNE_COLOR.circle}
        strokeWidth="2"
        className="tut-pulse"
        style={{ transformOrigin: '120px 102px' }}
      />
      <circle cx="120" cy="30" r="14" fill="none" stroke={RUNE_COLOR.circle} strokeWidth="4" />
      <Label x={200} y={30} c="#ffd166" size={12}>
        ×2!
      </Label>
    </Scene>
  ),
  'tiles-1': () => (
    <Keys
      dark={[
        [1, 96],
        [3, 52],
        [0, 10],
      ]}
    >
      <Tap x={105} y={118} c="#ffc233" />
      <Arrow x1={30} y1={30} x2={30} y2={110} c="#6c6590" />
    </Keys>
  ),
  'tiles-2': () => (
    <Keys
      dark={[
        [1, 100],
        [2, 50],
      ]}
      wrong={3}
    >
      <Tap x={165} y={118} c="#ffffff" />
      <Heart x={210} y={40} />
      <Heart x={210} y={70} c="#4a4560" />
    </Keys>
  ),
  'tiles-3': () => (
    <Keys
      dark={[
        [0, 108],
        [2, 70],
        [1, 30],
      ]}
    >
      <g stroke="#ffc233" strokeWidth="2.5" strokeLinecap="round">
        <path d="M30 30v30M40 50v40M24 80v30" />
        <path d="M210 30v30M200 50v40M216 80v30" />
      </g>
      <Heart x={210} y={130} s={0.7} />
    </Keys>
  ),
  'weave-1': () => {
    const grid = [
      [0, 1, 2, 3, 1],
      [2, 3, 0, 1, 4],
      [1, 0, 3, 0, 0],
      [4, 2, 1, 3, 2],
      [3, 4, 2, 4, 1],
    ];
    const a = wg(2, 2);
    const b = wg(1, 2);
    return (
      <WeaveBoard>
        {grid.map((row, r) => row.map((k, c) => <Gem key={`${r}${c}`} x={wg(r, c).x} y={wg(r, c).y} k={k} glow={r === 2 && k === 0} />))}
        <path d={`M${a.x + 12} ${a.y}c8-4 8-14 0-${a.y - b.y}`} stroke="#ffffff" strokeWidth="2" fill="none" />
        <Arrow x1={a.x - 12} y1={a.y - 2} x2={a.x - 12} y2={b.y + 4} c="#ffffff" w={2} />
        <Tap x={a.x} y={a.y} c="#facc15" />
      </WeaveBoard>
    );
  },
  'weave-2': () => (
    <WeaveBoard>
      {[0, 1, 2].map((c) => (
        <Gem key={c} x={wg(1, c + 1).x} y={wg(1, c + 1).y} k={0} glow />
      ))}
      <Hex x={wg(2, 1).x} y={wg(2, 1).y} cracked />
      <Hex x={wg(2, 2).x} y={wg(2, 2).y} cracked />
      <Hex x={wg(2, 3).x} y={wg(2, 3).y} gold />
      <Hex x={wg(3, 0).x} y={wg(3, 0).y} />
      <Hex x={wg(3, 4).x} y={wg(3, 4).y} gold />
      <Hex x={wg(4, 2).x} y={wg(4, 2).y} />
      <Label x={205} y={60} c="#facc15" size={10}>
        gold:
      </Label>
      <Label x={205} y={74} c="#facc15" size={10}>
        more hits
      </Label>
    </WeaveBoard>
  ),
  'weave-3': () => {
    const shapes: [string, number, [number, number][]][] = [
      [
        'Fire',
        0,
        [
          [1, 0],
          [1, 1],
          [1, 2],
          [1, 3],
        ],
      ],
      [
        'Nova',
        1,
        [
          [0, 0],
          [1, 0],
          [2, 0],
          [2, 1],
          [2, 2],
        ],
      ],
      [
        'Wisp',
        3,
        [
          [0, 0],
          [0, 1],
          [1, 0],
          [1, 1],
        ],
      ],
      [
        'Storm',
        2,
        [
          [0, 0],
          [1, 0],
          [2, 0],
          [3, 0],
          [4, 0],
        ],
      ],
    ];
    return (
      <Scene bg="#163f31">
        {shapes.map(([name, k, cells], i) => {
          const cols = Math.max(...cells.map(([, c]) => c)) + 1;
          const x0 = 30 + i * 60 - (cols * 13) / 2 + 6.5;
          return (
            <g key={name}>
              {cells.map(([r, c], j) => (
                <g key={j} transform={`translate(${x0 + c * 13} ${(cells.length > 4 && cells.every(([, cc]) => cc === 0) ? 38 : 50) + r * 13}) scale(0.75)`}>
                  <Gem x={0} y={0} k={k} />
                </g>
              ))}
              <Label x={30 + i * 60} y={115} c="#f5e9c8" size={11}>
                {name}
              </Label>
            </g>
          );
        })}
      </Scene>
    );
  },
  'weave-4': () => {
    // A bit of the map: two levels won, the one to play next, and one still locked.
    const spots: [number, number][] = [
      [40, 112],
      [95, 78],
      [150, 104],
      [205, 58],
    ];
    const star = (x: number, y: number, on: boolean, k: number) => (
      <path
        key={k}
        transform={`translate(${x} ${y}) scale(0.32)`}
        d="M0-12l3.5 7.2 7.9 1.1-5.7 5.6 1.3 7.9L0 5.1l-7 3.7 1.3-7.9-5.7-5.6 7.9-1.1z"
        fill={on ? '#facc15' : '#4b5563'}
      />
    );
    return (
      <Scene bg="#163f31">
        <path d="M40 112C60 90 75 70 95 78S130 120 150 104 180 50 205 58" stroke="#0f2c22" strokeWidth="9" fill="none" strokeLinecap="round" />
        <path d="M40 112C60 90 75 70 95 78S130 120 150 104" stroke="#facc15" strokeWidth="4" fill="none" strokeLinecap="round" />
        {spots.map(([x, y], i) => (
          <g key={i}>
            {i === 2 && (
              <g transform={`translate(${x} ${y})`}>
                <circle r="20" fill="none" stroke="#facc15" strokeWidth="2" className="tut-pulse" />
              </g>
            )}
            <circle cx={x} cy={y} r={i === 2 ? 15 : 12} fill={i < 2 ? '#c9a227' : i === 2 ? '#f5e9c8' : '#2c4a3e'} stroke={i === 2 ? '#facc15' : 'none'} strokeWidth="3" />
            <Label x={x} y={y + 4} c={i === 3 ? '#8aa79a' : '#163f31'} size={11}>
              {i + 1}
            </Label>
            {i < 2 && [0, 1, 2].map((k) => star(x - 9 + k * 9, y - 19, k <= 1 - i + 1, k))}
          </g>
        ))}
        <Label x={150} y={136} c="#f5e9c8" size={10}>
          next
        </Label>
      </Scene>
    );
  },
  'chess-1': () => (
    <Scene bg="#1c1a17">
      <g transform="translate(44 40)">
        <rect x="-26" y="-26" width="52" height="52" rx="10" fill="#f8f5ee" />
        <Piece x={0} y={0} glyph="♔" white size={34} />
      </g>
      <g transform="translate(110 40)">
        <rect x="-26" y="-26" width="52" height="52" rx="10" fill="#3a352d" stroke="#c9a227" strokeWidth="2" />
        <Piece x={0} y={0} glyph="♚" size={34} />
      </g>
      <g transform="translate(186 40)" stroke="#c9a227" strokeWidth="3" fill="none">
        <circle r="22" />
        <path d="M0-12V0l9 6" strokeLinecap="round" />
      </g>
      <rect x="60" y="96" width="120" height="34" rx="17" fill="#c9a227" />
      <Label x={110} y={118} c="#1c1a17" size={13}>
        Start game
      </Label>
      <Tap x={162} y={113} />
    </Scene>
  ),
  'chess-2': () => (
    <Scene bg="#1c1a17">
      <rect x="30" y="58" width="150" height="34" rx="8" fill="#f8f5ee" />
      <Label x={40} y={80} c="#5f574b" size={11} anchor="start">
        games…/chess/PFWS
      </Label>
      <g transform="translate(205 75)" stroke="#c9a227" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-10 0v12h20V0M0-14v18M-7-8l7-7 7 7" />
      </g>
      <Person x={60} y={30} c="#f8f5ee" s={1.2} />
      <Arrow x1={78} y1={26} x2={160} y2={26} c="#c9a227" w={2} dash="5 4" />
      <Person x={180} y={30} c="#c9a227" s={1.2} />
      <circle className="tut-pulse" cx="205" cy="75" r="18" fill="none" stroke="#ffffff" strokeWidth="2" style={{ transformOrigin: '205px 75px' }} />
    </Scene>
  ),
  'chess-3': () => (
    <Scene bg="#1c1a17">
      <Board8 x={60} y={7} size={136}>
        <Piece x={60 + 17 * 4.5} y={7 + 17 * 6.5} glyph="♘" white size={15} />
        <Piece x={60 + 17 * 3.5} y={7 + 17 * 1.5} glyph="♛" size={15} />
        <Piece x={60 + 17 * 6.5} y={7 + 17 * 0.5} glyph="♚" size={15} />
        <rect x={60 + 17 * 5} y={7 + 17 * 4} width="17" height="17" fill="#c9a227" opacity="0.6" />
      </Board8>
      <Arrow x1={60 + 17 * 4.5} y1={7 + 17 * 6} x2={60 + 17 * 5.5} y2={7 + 17 * 4.6} c="#c9a227" w={2.5} />
      <Tap x={60 + 17 * 5.5} y={7 + 17 * 4.5} />
    </Scene>
  ),
  'tack-1': () => (
    <Scene bg="#1e2b25">
      <ChalkGrid x={75} y={30} size={90} />
      <ChalkX x={90} y={45} />
      <ChalkX x={120} y={75} />
      <ChalkX x={150} y={105} />
      <ChalkO x={150} y={45} />
      <ChalkO x={90} y={105} />
      <path d="M80 35 160 115" stroke="#f4dc72" strokeWidth="4" strokeLinecap="round" />
    </Scene>
  ),
  'tack-2': () => (
    <Scene bg="#1e2b25">
      <ChalkGrid x={66} y={21} size={108} w={4} />
      {[0, 1, 2].map((r) => [0, 1, 2].map((c) => <ChalkGrid key={`${r}${c}`} x={70 + c * 36} y={25 + r * 36} size={28} w={1.3} c="#cfd8cf" />))}
      <ChalkX x={74 + 36 + 0} y={29} s={3} w={2} />
      <ChalkX x={74 + 36 + 9} y={29 + 9} s={3} w={2} />
      <ChalkX x={74 + 36 + 18} y={29 + 18} s={3} w={2} />
      <path d="M108 27 132 51" stroke="#f4dc72" strokeWidth="2.5" />
    </Scene>
  ),
  'tack-3': () => (
    <Scene bg="#1e2b25">
      <ChalkGrid x={20} y={35} size={80} w={3} />
      <ChalkX x={20 + (80 / 6) * 5} y={35 + 80 / 6} s={8} />
      <rect x={20 + (80 / 3) * 2} y="35" width={80 / 3} height={80 / 3} fill="#f4dc72" opacity="0.25" />
      <Arrow x1={110} y1={50} x2={146} y2={50} c="#f4dc72" />
      <ChalkGrid x={150} y={25} size={72} w={3} />
      <rect x={150 + 48} y="25" width="24" height="24" fill="#f4dc72" opacity="0.35" rx="2" />
      <Label x={60} y={136} c="#cfd8cf" size={10}>
        top right square…
      </Label>
      <Label x={186} y={136} c="#cfd8cf" size={10}>
        …top right board
      </Label>
    </Scene>
  ),
  'tack-4': () => (
    <Scene bg="#1e2b25">
      <ChalkGrid x={66} y={21} size={108} w={4} />
      <ChalkX x={84} y={39} s={12} w={4} />
      <ChalkX x={120} y={75} s={12} w={4} />
      <ChalkX x={156} y={111} s={12} w={4} />
      <ChalkO x={156} y={39} r={12} w={4} />
      <path d="M72 27 168 123" stroke="#f4dc72" strokeWidth="4" strokeLinecap="round" />
      <g className="tut-float" fill="#f4dc72">
        <rect x="24" y="30" width="5" height="5" />
        <rect x="200" y="40" width="5" height="5" transform="rotate(30 202 42)" />
        <rect x="210" y="100" width="5" height="5" />
        <rect x="30" y="110" width="5" height="5" transform="rotate(45 32 112)" />
      </g>
    </Scene>
  ),
  'tidepool-1': () => {
    const a = hx(2, 2);
    const b = hx(2, 3);
    const c = hx(2, 4);
    return (
      <Pool cells={poolCells(5, 8)}>
        <Shell x={a.x} y={a.y} coral />
        <Shell x={b.x} y={b.y} coral />
        <Shell x={hx(3, 4).x} y={hx(3, 4).y} coral />
        <circle cx={a.x} cy={a.y} r="10" fill="none" stroke="#ffffff" strokeWidth="2" />
        <circle cx={b.x} cy={b.y} r="10" fill="none" stroke="#ffffff" strokeWidth="2" />
        <Arrow x1={b.x + 10} y1={b.y} x2={c.x + 4} y2={c.y} c="#ffffff" />
      </Pool>
    );
  },
  'tidepool-2': () => {
    const cells = [2, 3, 4].map((c) => hx(2, c));
    const p = hx(2, 5);
    return (
      <Pool cells={poolCells(5, 8)}>
        {cells.map((q, i) => (
          <Shell key={i} x={q.x} y={q.y} coral />
        ))}
        <Shell x={p.x} y={p.y} />
        <Shell x={hx(2, 6).x} y={hx(2, 6).y} />
        <Arrow x1={cells[0]!.x - 12} y1={p.y + 18} x2={hx(2, 7).x} y2={p.y + 18} c="#ffffff" />
        <Label x={cells[1]!.x} y={20} size={11}>
          3 push 2
        </Label>
      </Pool>
    );
  },
  'tidepool-3': () => (
    <Scene bg="#0f5e5b">
      {poolCells(5, 6).map(([r, c]) => {
        const p = hx(r, c, 40);
        return <HexCell key={`${r}${c}`} x={p.x} y={p.y} />;
      })}
      <Shell x={hx(2, 4, 40).x} y={hx(2, 4, 40).y} coral />
      <Shell x={hx(2, 5, 40).x} y={hx(2, 5, 40).y} coral />
      <g className="tut-float">
        <Shell x={196} y={86} />
      </g>
      <path d="M176 104q12-6 24 0t24 0" stroke="#7dd3c8" strokeWidth="2" fill="none" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(${196 + (i % 2) * 18} ${30 + Math.floor(i / 2) * 18}) scale(0.7)`} opacity={i < 3 ? 1 : 0.35}>
          <Shell x={0} y={0} />
        </g>
      ))}
    </Scene>
  ),
  'skyfleet-1': () => (
    <Sky>
      <rect x="0" y="0" width="240" height="150" rx="14" fill="#0e1631" opacity="0.55" />
      <circle cx="70" cy="110" r="52" fill="#2c3f73" />
      <Airship x={70} y={110} />
      <Airship x={100} y={70} c="#38bdf8" flip />
      <Cloud x={175} y={55} s={1.4} />
      <Label x={185} y={128} c="#c7d2fe" size={14}>
        ?
      </Label>
    </Sky>
  ),
  'skyfleet-2': () => (
    <Sky>
      <Airship x={50} y={110} />
      <Arrow x1={50} y1={96} x2={50} y2={72} c="#fde68a" dash="4 4" />
      <path d="M50 70Q120 10 180 60" stroke="#fbbf24" strokeWidth="2" strokeDasharray="3 4" fill="none" />
      <Burst x={180} y={62} />
      <rect x="168" y="50" width="24" height="25" fill="none" stroke="#fbbf24" strokeWidth="1.5" />
    </Sky>
  ),
  'skyfleet-3': () => (
    <Sky>
      <Cloud x={120} y={70} s={1.6} />
      <Burst x={120} y={68} r={12} />
      {[16, 26, 36].map((r) => (
        <circle
          key={r}
          cx="120"
          cy="68"
          r={r + 10}
          fill="none"
          stroke="#fde68a"
          strokeWidth="1.5"
          opacity={1 - r / 50}
          className="tut-pulse"
          style={{ transformOrigin: '120px 68px' }}
        />
      ))}
      <Airship x={40} y={125} />
      <Airship x={200} y={125} c="#f59e0b" flip />
    </Sky>
  ),
  'runes-1': () => (
    <Scene bg="#1a0f2e">
      <Wizard x={50} y={86} c="#c2410c" />
      <Wizard x={190} y={86} c="#1d4ed8" flip />
      <FaceDown x={98} y={60} />
      <FaceDown x={142} y={60} />
      <DuelRune x={64} y={130} kind="spark" s={0.8} />
      <DuelRune x={88} y={130} kind="ward" s={0.8} />
      <DuelRune x={112} y={130} kind="storm" s={0.8} />
      <rect x="52" y="117" width="72" height="26" rx="4" fill="none" stroke="#f4c430" strokeWidth="1.5" />
    </Scene>
  ),
  'runes-2': () => (
    <Scene bg="#1a0f2e">
      <Wizard x={40} y={86} c="#c2410c" />
      <Wizard x={200} y={86} c="#1d4ed8" flip />
      <DuelRune x={92} y={60} kind="spark" />
      <DuelRune x={148} y={60} kind="ward" />
      <path d="M104 60h30" stroke="#facc15" strokeWidth="3" />
      <Burst x={136} y={60} r={14} c="#facc15" />
      <path d="M150 40a22 22 0 0 1 0 40" stroke="#60a5fa" strokeWidth="4" fill="none" />
    </Scene>
  ),
  'runes-3': () => (
    <Scene bg="#1a0f2e">
      {(['spark', 'frost', 'storm', 'ward', 'mirror', 'mend', 'focus'] as const).map((k, i) => (
        <DuelRune key={k} x={30 + i * 30} y={52} kind={k} />
      ))}
      <Crown x={120} y={110} s={2} c="#f4c430" />
    </Scene>
  ),
  'orbit-1': () => (
    <Space>
      <Planet x={140} y={70} />
      <Moon x={40} y={115} c="#38bdf8" />
      <Arrow x1={46} y1={108} x2={96} y2={60} c="#38bdf8" />
      <circle cx="96" cy="60" r="7" fill="none" stroke="#ffffff" strokeWidth="2" />
      <Tap x={108} y={46} />
      <Moon x={210} y={36} c="#f472b6" />
    </Space>
  ),
  'orbit-2': () => (
    <Space>
      <Planet x={125} y={78} r={20} />
      <Moon x={30} y={120} c="#38bdf8" />
      <Moon x={210} y={30} c="#f472b6" />
      <path d="M38 112C80 70 90 30 130 40S190 40 205 36" stroke="#38bdf8" strokeWidth="2" strokeDasharray="2 5" fill="none" strokeLinecap="round" />
      <path d="M204 38C160 70 170 120 120 118S50 118 36 118" stroke="#f472b6" strokeWidth="2" strokeDasharray="2 5" fill="none" strokeLinecap="round" />
    </Space>
  ),
  'orbit-3': () => (
    <Space>
      <Planet x={120} y={80} r={16} />
      <Moon x={40} y={110} c="#38bdf8" hp={0.8} />
      <Moon x={200} y={40} c="#f472b6" hp={0.15} />
      <Burst x={200} y={40} r={16} c="#fb923c" />
      <Label x={200} y={78} c="#fb923c" size={12}>
        −34
      </Label>
      <Crown x={40} y={80} s={1.2} />
    </Space>
  ),
  'heist-1': () => (
    <Museum>
      <Thief x={40} y={118} />
      <Thief x={58} y={118} c="#fb7185" />
      <Thief x={40} y={100} c="#4ade80" />
      <rect x="168" y="25" width="40" height="36" rx="4" fill="#3a3028" stroke="#f4c430" strokeWidth="2" />
      <Jewel x={188} y={43} />
      <path d="M60 100C100 80 130 60 166 46" stroke="#f4c430" strokeWidth="2" strokeDasharray="4 4" fill="none" />
      <rect x="14" y="112" width="8" height="18" fill="#f4c430" />
    </Museum>
  ),
  'heist-2': () => (
    <Scene bg="#17130f">
      {(['lookout', 'hacker', 'fixer', 'safecracker'] as const).map((k, i) => (
        <g key={k} transform={`translate(${36 + i * 56} 62)`}>
          <circle r="22" fill="#2a2520" stroke="#6b5f52" strokeWidth="2" />
          <g transform="scale(1.4)">{ROLE_ICONS[k]}</g>
          <Label x={0} y={46} c="#e7dcc8" size={9}>
            {
              {
                lookout: 'Guards',
                hacker: 'Cameras',
                fixer: 'Plates',
                safecracker: 'Vault',
              }[k]
            }
          </Label>
        </g>
      ))}
    </Scene>
  ),
  'heist-3': () => (
    <Museum>
      <Thief x={50} y={110} />
      <Guard x={120} y={45} dir={160} />
      <g className="tut-float">
        <path d="M120 100c-8 0-12 6-12 11 0 8 12 18 12 18s12-10 12-18c0-5-4-11-12-11Z" fill="#ef4444" />
        <Label x={120} y={117} size={11}>
          !
        </Label>
      </g>
      <g transform="translate(190 110)">
        <path d="M0-10c-7 0-10 5-10 9 0 7 10 15 10 15s10-8 10-15c0-4-3-9-10-9Z" fill="#22c55e" />
        <Check x={-2} y={-2} s={4} c="#ffffff" w={2} />
      </g>
    </Museum>
  ),
  'heist-4': () => (
    <Museum>
      <Thief x={110} y={100} />
      <Guard x={60} y={45} dir={40} />
      <g transform="translate(150 98)">
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x={i * 12} y="0" width="10" height="20" rx="2" fill={i < 2 ? '#ef4444' : '#3a3028'} stroke="#6b5f52" />
        ))}
        <Label x={28} y={-6} c="#e7dcc8" size={9}>
          ALARM
        </Label>
      </g>
      <circle cx="200" cy="40" r="10" fill="#fde68a" opacity="0.8" />
    </Museum>
  ),
  'crowns-1': () => (
    <Realm
      lakes={[
        [1, 3],
        [3, 1],
      ]}
    >
      <Castle x={rc(4, 0).x} y={rc(4, 0).y} c={KINGDOM.ruby} />
      <Army x={rc(3, 0).x} y={rc(3, 0).y} c={KINGDOM.ruby} />
      <Army x={rc(4, 1).x} y={rc(4, 1).y} c={KINGDOM.ruby} />
      <Arrow x1={rc(3, 0).x} y1={rc(3, 0).y - 10} x2={rc(2, 0).x} y2={rc(2, 0).y + 6} c="#2b0a16" w={2.5} />
      <Arrow x1={rc(4, 1).x + 10} y1={rc(4, 1).y} x2={rc(4, 2).x - 6} y2={rc(4, 2).y} c="#2b0a16" w={2.5} />
      <g transform="translate(212 40)">
        <rect x="-18" y="-24" width="36" height="48" rx="3" fill="#f3ead5" stroke="#c9a227" />
        <path d="M-11-12h22M-11-4h22M-11 4h14M-11 12h18" stroke="#8a6a12" strokeWidth="1.5" />
      </g>
    </Realm>
  ),
  'crowns-2': () => (
    <Realm>
      <Army x={rc(2, 1).x} y={rc(2, 1).y} c={KINGDOM.ruby} n={2} />
      <Army x={rc(3, 2).x} y={rc(3, 2).y} c={KINGDOM.ruby} />
      <Army x={rc(2, 3).x} y={rc(2, 3).y} c={KINGDOM.sapphire} n={1} />
      <Arrow x1={rc(2, 1).x + 10} y1={rc(2, 1).y} x2={rc(2, 2).x + 4} y2={rc(2, 2).y} c={KINGDOM.ruby} w={3} />
      <Arrow x1={rc(2, 3).x - 10} y1={rc(2, 3).y} x2={rc(2, 2).x + 8} y2={rc(2, 2).y + 2} c={KINGDOM.sapphire} w={2} />
      <path d={`M${rc(3, 2).x} ${rc(3, 2).y - 10}L${rc(2, 2).x} ${rc(2, 2).y + 8}`} stroke={KINGDOM.ruby} strokeWidth="2" strokeDasharray="2 3" />
      <Burst x={rc(2, 2).x} y={rc(2, 2).y} r={8} c="#fbbf24" />
      <Label x={214} y={130} c="#f3ead5" size={12}>
        2 &gt; 1
      </Label>
    </Realm>
  ),
  'crowns-3': () => (
    <Realm>
      <Crown x={rc(2, 2).x + 12} y={rc(2, 2).y} s={1.3} />
      <Crown x={rc(2, 3).x - 2} y={rc(2, 3).y} s={1.3} />
      <Castle x={rc(4, 0).x} y={rc(4, 0).y} c={KINGDOM.ruby} />
      <Crown x={rc(4, 0).x} y={rc(4, 0).y - 14} s={0.8} />
      {[
        [1, 1],
        [3, 4],
        [0, 4],
      ].map(([r, c]) => (
        <g key={`${r}${c}`}>
          <rect x={rc(r!, c!).x - 9} y={rc(r!, c!).y - 6} width="18" height="12" fill="#a16207" />
          <path d={`M${rc(r!, c!).x - 10} ${rc(r!, c!).y - 6}l10-6 10 6Z`} fill="#7c2d12" />
          <Crown x={rc(r!, c!).x} y={rc(r!, c!).y - 16} s={0.6} />
        </g>
      ))}
      <Army x={rc(1, 1).x + 10} y={rc(1, 1).y + 4} c={KINGDOM.ruby} />
    </Realm>
  ),
  'crowns-4': () => (
    <Scene bg="#5a1530">
      <Castle x={60} y={80} c={KINGDOM.ruby} />
      <g transform="translate(60 80)">
        <Army x={-22} y={22} c={KINGDOM.ruby} />
        <Army x={0} y={26} c={KINGDOM.ruby} />
        <Army x={22} y={22} c={KINGDOM.ruby} />
      </g>
      <Label x={60} y={50} c="#f3ead5" size={11}>
        + armies
      </Label>
      {[0, 1, 2].map((i) => (
        <rect key={i} x="140" y={100 - i * 24} width="70" height="20" rx="4" fill={Object.values(KINGDOM)[i]} opacity={i === 2 ? 1 : 0.7} />
      ))}
      <Crown x={175} y={34} s={1.6} />
    </Scene>
  ),
  'sumo-1': () => (
    <Scene bg="#e8cf9e">
      <circle cx="120" cy="75" r="62" fill="#d8b57a" stroke="#7a3b1e" strokeWidth="4" />
      <Goat x={110} y={75} band="#dc2626" />
      <g className="tut-spin" style={{ transformOrigin: '110px 75px' }}>
        <Arrow x1={135} y1={75} x2={160} y2={75} c="#dc2626" />
      </g>
      <rect x="180" y="110" width="50" height="30" rx="8" fill="#dc2626" />
      <Tap x={205} y={125} />
    </Scene>
  ),
  'sumo-2': () => (
    <Scene bg="#e8cf9e">
      <circle cx="120" cy="75" r="62" fill="#d8b57a" stroke="#7a3b1e" strokeWidth="4" />
      <Goat x={100} y={75} band="#dc2626" />
      <SpeedLines x={82} y={75} />
      <Arrow x1={125} y1={75} x2={150} y2={75} c="#dc2626" />
      <Goat x={160} y={75} rot={180} band="#2563eb" />
    </Scene>
  ),
  'sumo-3': () => (
    <Scene bg="#e8cf9e">
      <circle cx="110" cy="75" r="50" fill="#d8b57a" stroke="#7a3b1e" strokeWidth="4" />
      <circle cx="110" cy="75" r="62" fill="none" stroke="#7a3b1e" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.6" />
      <Goat x={130} y={75} band="#dc2626" />
      <g className="tut-float">
        <Goat x={200} y={70} rot={200} band="#2563eb" />
      </g>
      <g fill="#dc2626">
        <circle cx="20" cy="20" r="5" />
        <circle cx="34" cy="20" r="5" />
        <circle cx="48" cy="20" r="5" fill="#ffffff" stroke="#dc2626" />
      </g>
    </Scene>
  ),
  'royale-1': () => (
    <Scene bg="#2f80c9">
      <Island />
      <Goat x={110} y={78} band="#f97316" />
      <Arrow x1={140} y1={78} x2={168} y2={60} c="#ffffff" dash="4 3" />
      <g transform="translate(36 118)">
        <circle r="20" fill="#ffffff" opacity="0.3" />
        <circle cx="6" cy="-5" r="9" fill="#ffffff" />
      </g>
    </Scene>
  ),
  'royale-2': () => (
    <Scene bg="#2f80c9">
      <Island />
      <Goat x={100} y={78} band="#f97316" />
      <SpeedLines x={82} y={78} />
      <Arrow x1={126} y1={78} x2={160} y2={78} c="#ffffff" />
      <g transform="translate(204 118)">
        <circle r="20" fill="#f97316" stroke="#ffffff" strokeWidth="2" />
        <Label x={0} y={4} size={10}>
          BUTT
        </Label>
      </g>
      <circle className="tut-pulse" cx="204" cy="118" r="24" fill="none" stroke="#ffffff" strokeWidth="2" style={{ transformOrigin: '204px 118px' }} />
    </Scene>
  ),
  'royale-3': () => (
    <Scene bg="#2f80c9">
      <Island />
      <Goat x={90} y={80} band="#f97316" />
      <Burst x={118} y={74} r={10} c="#fde047" />
      <g className="tut-float">
        <Goat x={190} y={36} rot={-30} band="#a855f7" />
        <Label x={190} y={18} c="#ffffff" size={12}>
          87%
        </Label>
      </g>
      <path d="M130 66Q160 40 176 40" stroke="#ffffff" strokeWidth="2" strokeDasharray="3 4" fill="none" />
    </Scene>
  ),
  'royale-4': () => (
    <Scene bg="#2f80c9">
      <Island crumble />
      <Goat x={120} y={78} band="#f97316" s={1.4} />
      <Clover x={70} y={70} />
      <Crown x={120} y={36} s={1.4} />
    </Scene>
  ),
  'rangriot-1': () => (
    <Scene bg="#0f4c5c">
      <RiotFloor />
      <Critter x={60} y={80} c="#f76707" />
      <path d="M78 74Q130 20 190 60Q150 110 82 88" fill="none" stroke="#ffe8cc" strokeWidth="2.5" strokeDasharray="3 5" />
      <Rang x={190} y={60} c="#f76707" spin={30} />
      <Arrow x1={150} y1={96} x2={100} y2={92} c="#ffe8cc" w={2} />
    </Scene>
  ),
  'rangriot-2': () => (
    <Scene bg="#0f4c5c">
      <RiotFloor />
      <Critter x={90} y={80} c="#2f9e44" />
      <path d="M108 56A30 30 0 0 1 108 104" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
      <Rang x={150} y={64} c="#7048e8" spin={-20} />
      <Arrow x1={150} y1={64} x2={196} y2={36} c="#ffffff" w={2.5} />
      <g opacity="0.5">
        <Critter x={40} y={112} c="#2f9e44" />
      </g>
      <Arrow x1={52} y1={106} x2={74} y2={92} c="#ffffff" w={2} dash="3 3" />
    </Scene>
  ),
  'rangriot-3': () => (
    <Scene bg="#0f4c5c">
      <RiotFloor />
      <Portal x={56} y={75} c="#22d3ee" />
      <Portal x={184} y={75} c="#22d3ee" />
      <Arrow x1={20} y1={75} x2={44} y2={75} c="#ffffff" w={2.5} />
      <Arrow x1={198} y1={75} x2={226} y2={75} c="#ffffff" w={2.5} />
      <g transform="translate(120 40)">
        <circle r="13" fill="#ffffff" />
        <circle r="11" fill="#f59f00" />
        <path d="M-7 -2l2.5 5 2.5 -5M-2.5 -2l2.5 5 2.5 -5M2 -2l2.5 5 2.5 -5" stroke="#ffffff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </g>
      <g transform="translate(120 112)">
        <circle r="13" fill="#ffffff" />
        <circle r="11" fill="#15aabf" />
        <path d="M2 -7l-5 8h4.5l-3.5 6" stroke="#ffffff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </Scene>
  ),
  'rangriot-4': () => (
    <Scene bg="#0f4c5c">
      <RiotFloor />
      <Critter x={120} y={86} c="#e64980" s={1.3} />
      <Crown x={120} y={52} s={1.3} />
      <g opacity="0.45">
        <Critter x={50} y={110} c="#1c7ed6" />
        <Critter x={190} y={108} c="#f2b705" />
      </g>
      <Cross x={50} y={110} s={7} />
      <Cross x={190} y={108} s={7} />
    </Scene>
  ),
  'mafia-1': () => (
    <Scene bg="#3f0a14">
      <Phone x={70} y={75}>
        <Person x={0} y={-6} c="#e5e7eb" s={1.4} />
        <rect x="-15" y="16" width="30" height="10" rx="2" fill="#c9a227" />
      </Phone>
      <Phone x={170} y={75}>
        <rect x="-15" y="-30" width="30" height="16" rx="2" fill="#c9a227" />
        <Label x={0} y={-18} c="#3f0a14" size={10}>
          BRWX
        </Label>
        <Label x={0} y={12} c="#e5e7eb" size={18}>
          ?
        </Label>
      </Phone>
    </Scene>
  ),
  'mafia-2': () => (
    <Scene bg="#140812">
      <circle cx="190" cy="34" r="16" fill="#f5f0d8" />
      <circle cx="198" cy="30" r="14" fill="#140812" />
      <Skyline night />
      <g transform="translate(70 70)">
        <Person x={0} y={0} c="#b91c1c" s={1.2} />
        <Label x={0} y={-22} c="#fca5a5" size={10}>
          Mafia
        </Label>
      </g>
      <g transform="translate(130 70)">
        <Person x={0} y={0} c="#60a5fa" s={1.2} />
        <path d="M-6-20h12M0-26v12" stroke="#60a5fa" strokeWidth="3" />
      </g>
    </Scene>
  ),
  'mafia-3': () => (
    <Scene bg="#7a2232">
      <circle cx="200" cy="34" r="18" fill="#fbbf24" />
      <Skyline />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <Person x={50 + i * 40} y={80} c="#f3e7d3" />
          {i !== 2 && <Arrow x1={50 + i * 40} y1={62} x2={(130 + 50 + i * 40) / 2 + (i < 2 ? 10 : -10)} y2={52} c="#fbbf24" w={1.5} />}
        </g>
      ))}
      <circle cx="130" cy="72" r="16" fill="none" stroke="#ef4444" strokeWidth="2.5" />
    </Scene>
  ),
  'mafia-4': () => (
    <Scene bg="#3f0a14">
      <g transform="translate(70 70)">
        <Person x={-18} y={0} c="#60a5fa" />
        <Person x={0} y={-4} c="#60a5fa" s={1.2} />
        <Person x={18} y={0} c="#60a5fa" />
        <Label x={0} y={34} c="#bfdbfe" size={12}>
          Town
        </Label>
      </g>
      <Label x={120} y={74} c="#c9a227" size={16}>
        vs
      </Label>
      <g transform="translate(170 70)">
        <Person x={-10} y={0} c="#ef4444" />
        <Person x={10} y={0} c="#ef4444" />
        <Label x={0} y={34} c="#fecaca" size={12}>
          Mafia
        </Label>
      </g>
    </Scene>
  ),
  'undertow-1': () => (
    <Scene bg="#06263d">
      {[0, 1, 2, 3].map((i) => (
        <Helmet key={i} x={44 + i * 50} y={70} s={1.4} mimic={i === 2} />
      ))}
      <circle cx="144" cy="70" r="24" fill="none" stroke="#f472b6" strokeWidth="2" strokeDasharray="4 3" />
    </Scene>
  ),
  'undertow-2': () => (
    <Station>
      <Helmet x={70} y={110} />
      <path d="M70 96V70h0V50h80" stroke="#2dd4bf" strokeWidth="2" strokeDasharray="4 4" fill="none" />
      <g transform="translate(185 43)">
        <rect x="-14" y="-12" width="28" height="24" rx="4" fill="#2dd4bf" />
        <path d="M-7 0l4 4 8-8" stroke="#06263d" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
      <g transform="translate(70 110)">
        <circle r="22" fill="none" stroke="#ffffff" strokeWidth="1.5" opacity="0.4" />
      </g>
    </Station>
  ),
  'undertow-3': () => (
    <Scene bg="#020b14">
      <circle cx="90" cy="80" r="46" fill="#0d3b5a" />
      <Helmet x={90} y={80} />
      <Helmet x={118} y={62} s={0.9} />
      <g opacity="0.85">
        <Helmet x={190} y={70} mimic />
      </g>
      <path d="M176 92l-24 14" stroke="#f472b6" strokeWidth="2" strokeDasharray="3 3" />
      <Helmet x={40} y={124} empty s={0.8} />
    </Scene>
  ),
  'undertow-4': () => (
    <Scene bg="#06263d">
      <g transform="translate(120 36)">
        <path d="M-14 8c0-14 4-20 14-20s14 6 14 20l4 4h-36Z" fill="#fbbf24" />
        <circle cx="0" cy="15" r="3" fill="#fbbf24" />
      </g>
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <Helmet x={40 + i * 40} y={104} s={0.9} />
          {i !== 3 && <Arrow x1={40 + i * 40} y1={88} x2={160 - (i - 3) * 4} y2={82} c="#2dd4bf" w={1.5} />}
        </g>
      ))}
      <circle cx="160" cy="104" r="16" fill="none" stroke="#f472b6" strokeWidth="2.5" />
    </Scene>
  ),
  'tuned-1': () => (
    <Scene bg={TN_SKY}>
      <circle cx="30" cy="22" r="1.5" fill="#ffffff" />
      <circle cx="210" cy="30" r="1.5" fill="#ffffff" />
      <circle cx="196" cy="18" r="9" fill="#6d4ad8" />
      <TnDial cx={120} cy={120} r={74} needles={[[70, '#ffe3a3']]} />
      <Label x={46} y={140} c="#c7c3ff" size={11}>
        Cozy
      </Label>
      <Label x={194} y={140} c="#c7c3ff" size={11}>
        Fancy
      </Label>
    </Scene>
  ),
  'tuned-2': () => (
    <Scene bg={TN_SKY}>
      <Person x={60} y={96} c="#ffbf47" s={1.8} />
      <rect x="90" y="36" width="126" height="44" rx="14" fill="#ffffff" />
      <path d="M100 76l-14 16 26-12z" fill="#ffffff" />
      <Label x={153} y={63} c="#16123f" size={14}>
        “velvet slippers”
      </Label>
    </Scene>
  ),
  'tuned-3': () => (
    <Scene bg={TN_SKY}>
      {(
        [
          [48, 30, '#7dd3fc'],
          [120, 62, '#f0abfc'],
          [192, 78, '#86efac'],
        ] as const
      ).map(([x, v, c]) => (
        <g key={x}>
          <Person x={x} y={44} c={c} s={1.3} />
          <TnDial cx={x} cy={124} r={30} needles={[[v, c]]} />
        </g>
      ))}
    </Scene>
  ),
  'tuned-4': () => (
    <Scene bg={TN_SKY}>
      <TnDial cx={120} cy={128} r={96} signal={55} bands points needles={[[57, '#ffe3a3']]} />
    </Scene>
  ),
  'conartists-1': () => (
    <Scene bg={CON_WALL}>
      <rect x="76" y="8" width="88" height="134" rx="12" fill="#0c1f33" stroke={CON_GOLD} strokeWidth="2" />
      <rect x="83" y="18" width="74" height="22" rx="3" fill="#f3e3b8" />
      <Label x={120} y={31} c="#2b1c00" size={5.5}>
        UMBRELLAS FOR FISH
      </Label>
      <rect x="83" y="46" width="74" height="70" rx="3" fill={CON_PAPER} />
      <ConDoodle x={120} y={82} />
      {['#e03a3e', '#ffd23f', '#2f9e55', '#2b59c3', '#f582b4'].map((c, i) => (
        <circle key={c} cx={92 + i * 14} cy="128" r="5" fill={c} />
      ))}
    </Scene>
  ),
  'conartists-2': () => (
    <Scene bg={CON_WALL}>
      <ConPiece x={16} y={28} />
      <ConCard x={116} y={26} text="HATS FOR WHALES" w={108} />
      <ConCard x={116} y={56} text="A BEACH FOR TUNA" w={108} />
      <ConCard x={116} y={86} text="…" w={108} />
      <Person x={170} y={142} c={CON_PAPER} />
    </Scene>
  ),
  'conartists-3': () => (
    <Scene bg={CON_WALL}>
      <ConCard x={40} y={14} text="HATS FOR WHALES" w={160} />
      <ConCard x={40} y={42} text="UMBRELLAS FOR FISH" w={160} c="#fde7b3" />
      <ConCard x={40} y={70} text="A BEACH FOR TUNA" w={160} />
      <Person x={80} y={138} c={CON_PAPER} />
      <Person x={120} y={138} c={CON_PAPER} />
      <Person x={160} y={138} c={CON_PAPER} />
    </Scene>
  ),
  'conartists-4': () => (
    <Scene bg={CON_WALL}>
      <ConCard x={30} y={18} text="UMBRELLAS FOR FISH" w={180} c="#f0c04f" ink="#2b1c00" />
      {[70, 48, 30].map((h, i) => (
        <g key={h}>
          <rect x={52 + i * 50} y={136 - h} width="36" height={h} rx="3" fill={CON_GOLD} />
          <Label x={70 + i * 50} y={130} c="#2b1c00" size={11}>
            $
          </Label>
        </g>
      ))}
    </Scene>
  ),
  'quips-1': () => (
    <Scene bg={QP_HALL}>
      <rect x="78" y="14" width="84" height="124" rx="12" fill="#1a0f2e" stroke={QP_GILT} strokeWidth="2" />
      <QpScroll x={120} y={46} w={64} lines={2} />
      <rect x="90" y="76" width="60" height="16" rx="4" fill="#ffffff" />
      <rect x="95" y="82" width="34" height="4" rx="2" fill="#4a2a7a" />
      <rect x="110" y="102" width="40" height="16" rx="8" fill={QP_GILT} />
      <QpQuill x={186} y={84} r={24} />
      <Label x={120} y={146} c="#fff6df" size={9}>
        2 prompts
      </Label>
    </Scene>
  ),
  'quips-2': () => (
    <Scene bg={QP_HALL}>
      <QpScroll x={120} y={30} w={150} lines={1} />
      <QpBanner x={36} y={58} w={78} h={62} c={QP_RED} />
      <QpBanner x={126} y={58} w={78} h={62} c={QP_BLUE} />
      <circle cx="120" cy="88" r="11" fill={QP_GILT} />
      <path d="M114 82l12 12M126 82l-12 12" stroke="#3a2600" strokeWidth="2.5" strokeLinecap="round" />
    </Scene>
  ),
  'quips-3': () => (
    <Scene bg={QP_HALL}>
      <QpBanner x={30} y={22} w={84} h={66} c={QP_RED} />
      <QpBanner x={126} y={22} w={84} h={66} c={QP_BLUE} />
      <rect x="36" y="60" width="70" height="16" rx="3" fill={QP_GILT} />
      <Label x={71} y={72} c="#3a2600" size={10}>
        Unhorsed!
      </Label>
      {[44, 72, 100].map((x) => (
        <g key={x}>
          <Person x={x} y={128} c="#fff6df" s={1.2} />
          <Arrow x1={x} y1={108} x2={72} y2={92} c={QP_GILT} w={1.5} />
        </g>
      ))}
      <Person x={170} y={128} c="#fff6df" s={1.2} />
    </Scene>
  ),
  'quips-4': () => (
    <Scene bg={QP_HALL}>
      <path d="M104 30l6-14 10 10 10-10 6 14z" fill={QP_GILT} />
      {[0, 1, 2, 3].map((i) => (
        <QpBanner key={i} x={22 + i * 52} y={50} w={44} h={50} c={i % 2 ? QP_BLUE : QP_RED} struck={i === 3} />
      ))}
      <Check x={96} y={120} c={QP_GILT} />
      <Person x={60} y={136} c="#fff6df" />
      <Person x={180} y={136} c="#fff6df" />
    </Scene>
  ),
  'quest-1': () => (
    <Scene bg="#7dd3fc">
      <rect x="30" y="16" width="180" height="104" rx="10" fill="#1e293b" />
      <path d="M38 112 L140 30 L202 112Z" fill="#a3b18a" />
      <path d="M140 30 l-16 26 9-4 7 6 8-7 8 5Z" fill="#f8fafc" />
      <QsBox x={140} y={24} s={0.9} />
      {[60, 88, 116].map((x, i) => (
        <circle key={x} cx={x} cy={100 - i * 18} r="6" fill={['#e4572e', '#2e86de', '#38b000'][i]} stroke="#fff" strokeWidth="2" />
      ))}
      <rect x="112" y="120" width="16" height="10" fill="#1e293b" />
      {[64, 120, 176].map((x) => (
        <Person key={x} x={x} y={152} c="#0f172a" s={1.1} />
      ))}
    </Scene>
  ),
  'quest-2': () => (
    <Scene bg="#e0f2fe">
      <rect x="22" y="40" width="56" height="56" rx="12" fill="#fff" stroke="#0f172a" strokeWidth="3" />
      {[
        [36, 54],
        [64, 54],
        [50, 68],
        [36, 82],
        [64, 82],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="5" fill="#0f172a" />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <circle key={i} cx={104 + i * 26} cy={120 - i * 14} r="10" fill={['#2563eb', '#b91c1c', '#7c3aed', '#111827', '#db2777'][i]} stroke="#fff" strokeWidth="3" />
      ))}
      <Arrow x1={104} y1={100} x2={178} y2={60} c="#0f172a" w={2} dash="4 4" />
      <circle cx="104" cy="104" r="8" fill="#e4572e" stroke="#fff" strokeWidth="2" />
    </Scene>
  ),
  'quest-3': () => (
    <Scene bg="#1e293b">
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={30 + i * 66} y={30} width="48" height="84" rx="10" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
          <rect x={36 + i * 66} y={40} width="36" height="56" rx="6" fill={['#22c55e', '#f43f5e', '#f43f5e'][i]} />
        </g>
      ))}
      <Label x={54} y={132} c="#fde047" size={14}>
        +10
      </Label>
      <Label x={120} y={132} c="#e2e8f0" size={14}>
        +7
      </Label>
      <Label x={186} y={132} c="#e2e8f0" size={14}>
        +5
      </Label>
    </Scene>
  ),
  'quest-4': () => (
    <Scene bg="#fef3c7">
      <QsBox x={120} y={46} s={3.2} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <circle key={i} cx={52 + i * 27} cy={136} r="8" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="2" />
      ))}
      <Check x={204} y={40} c="#16a34a" />
    </Scene>
  ),
  'questions-1': () => (
    <Scene bg="#fbeee0">
      <circle cx="120" cy="150" r="90" fill="#f5d6b0" />
      <Talker x={58} y={80} c="#8e2c48" s={1.4} />
      <Talker x={182} y={80} c="#d9894a" s={1.4} />
      <QuestionPhone x={120} y={98} s={0.7} />
      <Heart x={120} y={32} s={0.9} c="#e05a6d" />
    </Scene>
  ),
  'questions-2': () => (
    <Scene bg="#fbeee0">
      <QuestionPhone x={120} y={78} s={1.2} />
      <Talker x={42} y={92} c="#8e2c48" />
      <Bubble x={58} y={42} tail="left" />
      <Talker x={198} y={92} c="#d9894a" />
      <Bubble x={182} y={42} c="#fff" tail="right" />
    </Scene>
  ),
  'questions-3': () => (
    <Scene bg="#fbeee0">
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={30 + i * 66} y={100 - i * 26} width="54" height={30 + i * 26} rx="8" fill={['#f5b971', '#d9894a', '#8e2c48'][i]} />
          <rect x={40 + i * 66} y={110 - i * 26} width="34" height="5" rx="2.5" fill="#fff6ea" opacity="0.85" />
        </g>
      ))}
      <Arrow x1={40} y1={60} x2={196} y2={22} c="#8e2c48" w={2.5} dash="5 5" />
      <Heart x={210} y={40} s={0.8} c="#e05a6d" />
    </Scene>
  ),
  'questions-4': () => (
    <Scene bg="#e9d2b4">
      <rect x="40" y="40" width="160" height="70" rx="16" fill="#c79a6a" />
      <Talker x={120} y={124} c="#8e2c48" />
      <g transform="translate(120 26) rotate(180)">
        <Talker x={0} y={0} c="#d9894a" />
      </g>
      <g className="tut-spin" style={{ transformOrigin: '120px 75px' }}>
        <QuestionPhone x={120} y={75} rot={90} s={0.65} />
      </g>
      <Arrow x1={170} y1={60} x2={170} y2={36} c="#8e2c48" w={2} />
      <Arrow x1={70} y1={90} x2={70} y2={114} c="#8e2c48" w={2} />
    </Scene>
  ),  'twenty-1': () => (
    <Scene bg="#233a5e">
      <Talker x={80} y={102} c="#f2c14e" s={1.3} />
      <Thought x={140} y={42} r={26}>
        <Label x={140} y={51} c="#233a5e" size={26}>?</Label>
      </Thought>
      <Talker x={196} y={112} c="#7f9cc9" />
      <path d="M186 108h20" stroke="#233a5e" strokeWidth="4" strokeLinecap="round" />
    </Scene>
  ),
  'twenty-2': () => (
    <Scene bg="#233a5e">
      <Talker x={44} y={100} c="#7f9cc9" />
      <rect x="40" y="22" width="92" height="30" rx="14" fill="#fff4d6" />
      <path d="M52 50l-6 12 16-12z" fill="#fff4d6" />
      <Label x={86} y={42} c="#233a5e" size={12}>Does it fly?</Label>
      <g transform="translate(176 78)">
        <rect x="-36" y="-56" width="72" height="112" rx="10" fill="#0e1522" />
        <rect x="-31" y="-49" width="62" height="98" rx="6" fill="#f3f5f9" />
        <rect x="-25" y="-6" width="24" height="18" rx="4" fill="#059669" />
        <rect x="1" y="-6" width="24" height="18" rx="4" fill="#e11d48" />
        <rect x="-25" y="16" width="24" height="18" rx="4" fill="#fbbf24" />
        <rect x="1" y="16" width="24" height="18" rx="4" fill="#cbd5e1" />
        <Label x={-13} y={7} size={9}>Yes</Label>
        <Label x={13} y={7} size={9}>No</Label>
        {[0, 1, 2].map((i) => (
          <rect key={i} x="-25" y={-40 + i * 10} width={50 - i * 12} height="5" rx="2.5" fill="#a9b6cc" />
        ))}
      </g>
      <Tap x={163} y={81} />
    </Scene>
  ),
  'twenty-3': () => (
    <Scene bg="#233a5e">
      <Pips x={48} y={44} used={13} colors={['#059669', '#e11d48', '#e11d48', '#059669', '#fbbf24', '#e11d48', '#059669', '#059669', '#e11d48', '#7c3aed', '#059669', '#e11d48', '#059669']} />
      <Label x={120} y={100} c="#f2c14e" size={22}>7 left</Label>
      <Label x={120} y={124} c="#cbd5e1" size={12}>Is it a penguin?</Label>
    </Scene>
  ),
  'twenty-4': () => (
    <Scene bg="#233a5e">
      <Talker x={64} y={100} c="#f2c14e" s={1.2} />
      <Thought x={100} y={36} r={18}>
        <Label x={100} y={43} c="#233a5e" size={18}>?</Label>
      </Thought>
      <g transform="translate(172 82)">
        <rect x="-28" y="-48" width="56" height="96" rx="9" fill="#0e1522" />
        <rect x="-23" y="-41" width="46" height="82" rx="5" fill="#2e4b78" />
        <circle cx="0" cy="-4" r="16" fill="#f2c14e" />
        <Label x={0} y={3} c="#233a5e" size={20}>?</Label>
      </g>
      <Arrow x1={110} y1={76} x2={136} y2={76} c="#fff4d6" w={2.5} />
      <Arrow x1={136} y1={92} x2={110} y2={92} c="#f2c14e" w={2.5} />
    </Scene>
  ),
  'ember-1': () => (
    <Scene bg="#2a211b">
      {EMBER_PATCH.map(([c, r, t]) => (
        <EmberHex key={`${c},${r}`} {...emberAt(c, r)} t={t} />
      ))}
      <g transform={`translate(${emberAt(1, 1).x} ${emberAt(1, 1).y}) scale(26)`}>
        <CityMark level={2} color="#3f9b5a" dark="#1d5a31" walls={false} capital />
      </g>
      <g transform="translate(196 28)">
        <rect x="-30" y="-14" width="60" height="28" rx="14" fill="#fff8ee" />
        <path transform="translate(-26 -9) scale(0.75)" d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.5L12 17.3 6.1 20.5l1.3-6.5L2.5 9.4l6.6-.8z" fill="#f2b33d" stroke="#b9791b" strokeWidth="1.2" />
        <Label x={8} y={5} c="#2a211b" size={13}>+3</Label>
      </g>
    </Scene>
  ),
  'ember-2': () => (
    <Scene bg="#2a211b">
      {EMBER_PATCH.map(([c, r, t]) => (
        <EmberHex key={`${c},${r}`} {...emberAt(c, r)} t={t} />
      ))}
      {[
        [1, 0],
        [0, 1],
        [2, 2],
        [1, 2],
      ].map(([c, r]) => (
        <circle key={`${c},${r}`} cx={emberAt(c!, r!).x} cy={emberAt(c!, r!).y} r="5" fill="#ffffff" stroke="#00000055" strokeWidth="1.5" />
      ))}
      <EmberUnit {...emberAt(1, 1)} kind="spear" />
      <g transform={`translate(${emberAt(2, 1).x} ${emberAt(2, 1).y})`}>
        <polygon points={CORNERS.map(([x, y]) => `${x * 23},${y * 23}`).join(' ')} fill="none" stroke="#ff4a3d" strokeWidth="3" />
      </g>
      <EmberUnit {...emberAt(2, 1)} kind="bow" c="#c8443b" d="#7a1f19" />
      <rect x={emberAt(2, 1).x - 14} y={emberAt(2, 1).y - 36} width="28" height="16" rx="8" fill="#c4271d" />
      <Label x={emberAt(2, 1).x} y={emberAt(2, 1).y - 24} size={11}>−6</Label>
      <Tap x={emberAt(2, 1).x + 4} y={emberAt(2, 1).y + 6} />
    </Scene>
  ),
  'ember-3': () => (
    <Scene bg="#2a211b">
      {EMBER_PATCH.map(([c, r, t]) => (
        <EmberHex key={`${c},${r}`} {...emberAt(c, r)} t={t} />
      ))}
      <g transform={`translate(${emberAt(1, 1).x} ${emberAt(1, 1).y}) scale(26)`}>
        <VillageMark />
      </g>
      <EmberUnit {...emberAt(1, 1)} kind="rider" s={20} />
      <Arrow x1={emberAt(0, 2).x + 8} y1={emberAt(0, 2).y - 6} x2={emberAt(1, 1).x - 14} y2={emberAt(1, 1).y + 10} c="#ffd36e" w={2.5} dash="4 4" />
      <g transform="translate(196 118)">
        <rect x="-34" y="-15" width="68" height="30" rx="10" fill="#e8792b" />
        <Label x={0} y={5} c="#2a1505" size={13}>Take</Label>
      </g>
      <Tap x={204} y={122} />
    </Scene>
  ),
  'ember-4': () => (
    <Scene bg="#2a211b">
      <EmberHex x={60} y={60} s={34} t="field">
        <ResourceMark res="fruit" />
      </EmberHex>
      <Arrow x1={98} y1={60} x2={134} y2={60} c="#ffd36e" w={2.5} />
      <g transform="translate(176 62) scale(34)">
        <CityMark level={3} color="#3f9b5a" dark="#1d5a31" walls={false} capital={false} />
      </g>
      <Label x={176} y={24} c="#ffd36e" size={13}>Level 3!</Label>
      {['Hunting', 'Archery', 'Bows'].map((name, i) => (
        <g key={name} transform={`translate(${30 + i * 64} 112)`}>
          <rect width="56" height="22" rx="8" fill={i < 2 ? '#e8792b' : '#4a3a2c'} />
          <Label x={28} y={15} c={i < 2 ? '#2a1505' : '#efe6dc'} size={10}>{name}</Label>
        </g>
      ))}
      <Arrow x1={86} y1={123} x2={93} y2={123} c="#ffd36e" w={1.5} />
      <Arrow x1={150} y1={123} x2={157} y2={123} c="#ffd36e" w={1.5} />
    </Scene>
  ),
  'gambit-1': () => (
    <Scene bg="#3a2414">
      {[
        ['#7aa95c', 50],
        ['#3f8f7a', 90],
        ['#c46a2a', 130],
        ['#6b5aa6', 170],
        ['#7a3b22', 210],
      ].map(([c, x], i) => (
        <g key={i} transform={`translate(${x} ${i === 2 ? 58 : 70})`}>
          <circle r={i === 2 ? 24 : 17} fill={c as string} stroke="#fdf6e8" strokeWidth="2.5" />
          <circle cx={-5} cy={-3} r="2.5" fill="#fdf6e8" />
          <circle cx={5} cy={-3} r="2.5" fill="#fdf6e8" />
          <path d="M-5 6 Q0 10 5 6" stroke="#fdf6e8" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      ))}
      <rect x="80" y="104" width="100" height="30" rx="15" fill="#e8933a" />
      <Label x={130} y={124} c="#2a1605" size={13}>
        Play
      </Label>
      <Tap x={160} y={119} />
    </Scene>
  ),
  'gambit-2': () => (
    <Scene bg="#3a2414">
      <Board8 x={14} y={14} size={112}>
        <Piece x={14 + 14 * 4.5} y={14 + 14 * 3.5} glyph="♞" white size={13} />
        <Piece x={14 + 14 * 2.5} y={14 + 14 * 1.5} glyph="♚" size={13} />
        <Piece x={14 + 14 * 6.5} y={14 + 14 * 1.5} glyph="♜" size={13} />
      </Board8>
      <Arrow x1={14 + 14 * 4.5} y1={14 + 14 * 3.3} x2={14 + 14 * 4.5} y2={14 + 14 * 1.9} c="#2e8b57" w={3} />
      <rect x="138" y="24" width="96" height="26" rx="13" fill="#dcefe2" />
      <Label x={186} y={42} c="#2e7d4f" size={12}>
        Best move
      </Label>
      <rect x="138" y="58" width="96" height="58" rx="10" fill="#fdf6e8" />
      <rect x="148" y="70" width="76" height="6" rx="3" fill="#cdb995" />
      <rect x="148" y="84" width="64" height="6" rx="3" fill="#cdb995" />
      <rect x="148" y="98" width="70" height="6" rx="3" fill="#cdb995" />
    </Scene>
  ),
  'gambit-3': () => (
    <Scene bg="#3a2414">
      <g transform="translate(70 70)">
        <rect x="-42" y="-40" width="84" height="80" rx="12" fill="#fdf6e8" />
        <path d="M-26 -22h52M-26 -8h40M-26 6h46M-26 20h30" stroke="#cdb995" strokeWidth="5" strokeLinecap="round" />
      </g>
      <g transform="translate(176 70)">
        <rect x="-40" y="-40" width="80" height="80" rx="12" fill="#e8933a" />
        <path d="M0 -18c8 8 14 14 14 22a14 14 0 0 1-28 0c0-6 4-10 7-14 1 6 4 8 7 8 0-6-2-11 0-16Z" fill="#fdf6e8" />
        <Label x={0} y={32} c="#2a1605" size={12}>
          7 days
        </Label>
      </g>
    </Scene>
  ),
  'chalice-1': () => (
    <Scene bg="#2b1636">
      {[0, 1, 2].map((b) => (
        <ChaliceBoard key={b} x={24 + b * 70} y={44} />
      ))}
      {[0, 1, 2].map((b) => (
        <rect key={b} x={24 + b * 70 + 18} y={62} width="18" height="18" fill="none" stroke={AXES[2]!.color} strokeWidth="2.5" />
      ))}
      <ChalicePiece x={24 + 18 + 9} y={71} kind="rook" />
      <Arrow x1={52} y1={34} x2={126} y2={34} c={AXES[2]!.color} w={2.5} />
      <Arrow x1={122} y1={34} x2={196} y2={34} c={AXES[2]!.color} w={2.5} />
      <Arrow x1={28} y1={112} x2={74} y2={112} c={AXES[0]!.color} w={2.5} />
      <Arrow x1={16} y1={48} x2={16} y2={96} c={AXES[1]!.color} w={2.5} />
      <Label x={52} y={132} c={AXES[0]!.color} size={11}>X: across</Label>
      <Label x={124} y={20} c={AXES[2]!.color} size={11}>Z: board to board</Label>
    </Scene>
  ),
  'chalice-2': () => (
    <Scene bg="#2b1636">
      <ChaliceBoard x={70} y={13} n={4} s={31} tint={(c, r) => (r === 1 ? AXES[0]!.color : c === 2 ? AXES[1]!.color : undefined)} />
      <ChalicePiece x={70 + 2 * 31 + 15.5} y={13 + 31 + 15.5} kind="rook" s={27} />
      {[
        [0, 1],
        [1, 1],
        [3, 1],
        [2, 0],
        [2, 2],
      ].map(([c, r]) => (
        <circle key={`${c},${r}`} cx={70 + c! * 31 + 15.5} cy={13 + r! * 31 + 15.5} r="5" fill="#2b1636" opacity="0.6" />
      ))}
      <ChalicePiece x={70 + 2 * 31 + 15.5} y={13 + 3 * 31 + 15.5} kind="pawn" side={GARNET} s={24} />
      <circle cx={70 + 2 * 31 + 15.5} cy={13 + 3 * 31 + 15.5} r="13" fill="none" stroke="#2b1636" strokeWidth="3" />
      <Tap x={70 + 2 * 31 + 27} y={13 + 31 + 27} />
    </Scene>
  ),
  'chalice-3': () => (
    <Scene bg="#2b1636">
      {(['rook', 'bishop', 'knight'] as const).map((kind, i) => {
        const x = 18 + i * 74;
        const at = [0, 2];
        const path: [number, number][] = kind === 'rook' ? [[1, 2], [2, 2]] : kind === 'bishop' ? [[1, 1], [2, 0]] : [[2, 1]];
        return (
          <g key={kind}>
            <ChaliceBoard x={x} y={34} s={20} tint={(c, r) => (path.some(([pc, pr]) => pc === c && pr === r) ? (kind === 'rook' ? AXES[0]!.color : kind === 'bishop' ? AXES[3]!.color : AXES[4]!.color) : undefined)} />
            <ChalicePiece x={x + at[0]! * 20 + 10} y={34 + at[1]! * 20 + 10} kind={kind} s={18} />
            <Label x={x + 30} y={114} size={12}>
              {kind === 'rook' ? 'Rook' : kind === 'bishop' ? 'Bishop' : 'Knight'}
            </Label>
            <Label x={x + 30} y={130} size={10} c="#c3a6d3">
              {kind === 'rook' ? '1 direction' : kind === 'bishop' ? '2 at once' : '2 and 1'}
            </Label>
          </g>
        );
      })}
    </Scene>
  ),
  'chalice-4': () => (
    <Scene bg="#2b1636">
      <ChaliceBoard x={62} y={20} n={4} s={29} />
      <circle className="tut-pulse" cx={62 + 29 + 14.5} cy={20 + 2 * 29 + 14.5} r="15" fill="#ef4444" opacity="0.5" style={{ transformOrigin: `${62 + 29 + 14.5}px ${20 + 2 * 29 + 14.5}px` }} />
      <ChalicePiece x={62 + 29 + 14.5} y={20 + 2 * 29 + 14.5} kind="king" side={GARNET} s={25} />
      <rect x={62 + 3 * 29 + 2} y={20 + 2 * 29 + 2} width="25" height="25" rx="4" fill="none" stroke="#ef4444" strokeWidth="2.5" />
      <ChalicePiece x={62 + 3 * 29 + 14.5} y={20 + 2 * 29 + 14.5} kind="rook" s={25} />
      <ChalicePiece x={62 + 3 * 29 + 14.5} y={20 + 0 * 29 + 14.5} kind="queen" s={25} />
      <Label x={120} y={12} c="#f6c443" size={11}>Check: the king glows red</Label>
    </Scene>
  ),
  'pulse-1': () => {
    const [nx, ny] = spoke(90, 75, 58, 2, 0.78);
    const [fx, fy] = spoke(90, 75, 58, 7, 0.45);
    const [px, py] = spoke(90, 75, 58, 2, 1);
    return (
      <Scene bg="#0e0b1c">
        <PulseRing cx={90} cy={75} r={58} lit={[2]} />
        <circle cx={fx} cy={fy} r="5" fill="#ff5fa8" stroke="#ffffff" strokeWidth="1.5" />
        <circle cx={nx} cy={ny} r="8" fill="#ff5fa8" stroke="#ffffff" strokeWidth="2" />
        <Tap x={px} y={py} />
        <Label x={196} y={58} c="#ffe27a" size={14}>PERFECT</Label>
        <Label x={196} y={80} c="#ff7ac8" size={12}>GREAT</Label>
        <Label x={196} y={100} c="#6fd3ff" size={11}>GOOD</Label>
      </Scene>
    );
  },
  'pulse-2': () => {
    const [hx, hy] = spoke(100, 75, 58, 6, 1);
    const [tx, ty] = spoke(100, 75, 58, 6, 0.35);
    return (
      <Scene bg="#0e0b1c">
        <PulseRing cx={100} cy={75} r={58} lit={[6]} />
        <line x1={tx} y1={ty} x2={hx} y2={hy} stroke="#b46bff" strokeWidth="12" strokeLinecap="round" opacity="0.85" />
        <polygon points={`${hx + 9},${hy} ${hx},${hy - 9} ${hx - 9},${hy} ${hx},${hy + 9}`} fill="#b46bff" stroke="#ffffff" strokeWidth="2" />
        <Tap x={hx} y={hy} />
        <Label x={200} y={70} size={13}>Hold</Label>
        <Label x={200} y={88} c="#c9b8f0" size={10}>to the tail’s end</Label>
      </Scene>
    );
  },
  'pulse-3': () => {
    const [ax, ay] = spoke(120, 75, 58, 1, 0.7);
    const [bx, by] = spoke(120, 75, 58, 5, 0.7);
    const [p1x, p1y] = spoke(120, 75, 58, 1, 1);
    const [p2x, p2y] = spoke(120, 75, 58, 5, 1);
    return (
      <Scene bg="#0e0b1c">
        <PulseRing cx={120} cy={75} r={58} lit={[1, 5]} />
        <circle cx={120} cy={75} r={58 * 0.7} fill="none" stroke="#ffd166" strokeOpacity="0.5" strokeWidth="2" />
        <circle cx={ax} cy={ay} r="8" fill="#ffd166" stroke="#ffffff" strokeWidth="2" />
        <circle cx={bx} cy={by} r="8" fill="#ffd166" stroke="#ffffff" strokeWidth="2" />
        <Tap x={p1x} y={p1y} />
        <Tap x={p2x} y={p2y} />
      </Scene>
    );
  },
  'pulse-4': () => (
    <Scene bg="#0e0b1c">
      <PulseRing cx={80} cy={75} r={56} keys />
      <Label x={190} y={56} c="#ff9a6b" size={13}>SLOW?</Label>
      <Label x={190} y={78} size={11}>Check your</Label>
      <Label x={190} y={94} size={11}>timing</Label>
    </Scene>
  ),
  'starslice-1': () => (
    <Scene bg={SLICE_SKY}>
      <circle cx="30" cy="20" r="1.2" fill="#fff6d4" />
      <circle cx="200" cy="30" r="1.5" fill="#fff6d4" />
      <circle cx="120" cy="12" r="1" fill="#fff6d4" />
      <SliceStar x={70} y={70} r={16} />
      <SliceStar x={150} y={58} r={16} c="#9fd4ff" />
      <SliceStar x={196} y={104} r={13} c="#ffb4d8" />
      <Arrow x1={40} y1={112} x2={176} y2={34} c="#fff6d0" w={3} />
      <Tap x={196} y={104} />
      <Label x={60} y={138} c="#c9c4f0" size={11}>Drag or tap</Label>
    </Scene>
  ),
  'starslice-2': () => (
    <Scene bg={SLICE_SKY}>
      <polygon points="50,72 98,64 98,80" fill="#b9f3ff" opacity="0.8" />
      <SliceStar x={50} y={72} r={14} c="#9fd4ff" />
      <Label x={60} y={116} c="#b9f3ff" size={16}>×2</Label>
      <SliceMoon x={170} y={70} r={22} />
      <Label x={170} y={116} c="#fff3c4" size={16}>×3</Label>
    </Scene>
  ),
  'starslice-3': () => (
    <Scene bg={SLICE_SKY}>
      <SliceRock x={70} y={66} r={22} />
      <Cross x={70} y={66} s={30} w={4} />
      <SliceStar x={170} y={118} r={12} />
      <Arrow x1={170} y1={88} x2={170} y2={140} c="#ef4444" w={2.5} dash="4 4" />
      <Heart x={140} y={26} c="#ef4444" />
      <Heart x={164} y={26} c="#ef4444" />
      <Heart x={188} y={26} c="#4b4b6b" />
    </Scene>
  ),
  'buzzybee-1': () => (
    <Scene bg={BEE_SKY}>
      <BeeMeadow />
      <g className="tut-float">
        <BeePic x={80} y={72} />
      </g>
      <Arrow x1={80} y1={112} x2={80} y2={94} c="#7a4a12" w={2.5} />
      <Tap x={160} y={104} c="#7a4a12" />
      <Label x={160} y={44} c="#7a4a12" size={13}>
        Tap to flap
      </Label>
    </Scene>
  ),
  'buzzybee-2': () => (
    <Scene bg={BEE_SKY}>
      <BeeMeadow />
      <BeeTrunk x={150} top={44} bottom={104} look={0} />
      <BeePic x={70} y={76} />
      <Arrow x1={92} y1={78} x2={140} y2={74} c="#7a4a12" w={2.5} dash="4 4" />
    </Scene>
  ),
  'lowstar-1': () => (
    <Scene bg={LS_SKY}>
      <Label x={120} y={22} c="#ffd166" size={11}>
        who moves next
      </Label>
      <circle cx={60} cy={50} r={20} fill="none" stroke="#ffd166" strokeWidth="3" />
      <LsHero id="hettie" x={60} y={50} s={36} />
      <LsFoe x={104} y={50} s={30} color="#f07a3c" shape="imp" />
      <LsHero id="pip" x={144} y={50} s={28} />
      <LsHero id="hettie" x={182} y={50} s={28} />
      <Arrow x1={40} y1={96} x2={200} y2={96} c="#ffffff" w={2} dash="5 4" />
      <Label x={60} y={124} c="#ffffff" size={11}>
        fast
      </Label>
      <Label x={182} y={124} c="#ffffff" size={11}>
        moves again
      </Label>
    </Scene>
  ),
  'lowstar-2': () => (
    <Scene bg={LS_SKY}>
      <LsFoe x={120} y={44} s={50} />
      <circle cx={120} cy={44} r={30} fill="none" stroke="#ffd166" strokeWidth="2.5" />
      <Tap x={120} y={44} c="#ffd166" />
      <rect x={30} y={96} width={84} height={34} rx={8} fill="#a3245f" />
      <Label x={72} y={112} size={12}>
        Strike
      </Label>
      <Label x={72} y={125} size={9}>
        +1 point
      </Label>
      <rect x={126} y={96} width={84} height={34} rx={8} fill="#f4e3ea" />
      <Label x={168} y={112} c="#3a2440" size={12}>
        Skill
      </Label>
      <Label x={168} y={125} c="#3a2440" size={9}>
        −1 point
      </Label>
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={`p${i}`} x={22 + i * 14} y={74} width={9} height={9} rx={2} transform={`rotate(45 ${26.5 + i * 14} 78.5)`} fill={i < 3 ? '#ffd166' : 'none'} stroke="#ffd166" strokeWidth="1.5" />
      ))}
    </Scene>
  ),
  'lowstar-3': () => (
    <Scene bg={LS_SKY}>
      <LsFoe x={80} y={54} s={60} color="#d65a6a" shape="mushroom" boss />
      <LsBar x={50} y={98} w={60} fill={0.8} c="#ff5d6c" />
      <LsBar x={50} y={108} w={60} fill={0.15} c="#ffffff" />
      <svg x={64} y={118} width={14} height={14} viewBox="0 0 24 24">
        <ElementMark element="ember" />
      </svg>
      <svg x={82} y={118} width={14} height={14} viewBox="0 0 24 24">
        <ElementMark element="gale" />
      </svg>
      <LsHero id="pip" x={180} y={64} s={44} />
      <Arrow x1={156} y1={68} x2={118} y2={62} c="#f2683c" w={3} />
      <Label x={180} y={112} c="#ffd166" size={14}>
        Break!
      </Label>
    </Scene>
  ),
  'lowstar-4': () => (
    <Scene bg={LS_SKY}>
      <LsHero id="nell" x={60} y={62} s={52} />
      <Label x={60} y={112} c="#ffd166" size={13}>
        ★
      </Label>
      <Arrow x1={96} y1={62} x2={144} y2={62} c="#ffffff" w={3} />
      <circle cx={180} cy={62} r={32} fill="#ffd166" opacity="0.25" />
      <LsHero id="nell" x={180} y={62} s={52} />
      <Label x={180} y={112} c="#ffd166" size={13}>
        ★★★★★
      </Label>
      <Label x={120} y={138} c="#ffffff" size={10}>
        gold, shards and copies
      </Label>
    </Scene>
  ),
  'gatecrash-1': () => (
    <GcRoad>
      <GcBand x={120} y={92} n={3} />
      <Arrow x1={112} y1={138} x2={70} y2={138} c="#1d2a3a" w={2.5} />
      <Arrow x1={128} y1={138} x2={170} y2={138} c="#1d2a3a" w={2.5} />
      <Tap x={120} y={138} c="#1d2a3a" />
    </GcRoad>
  ),
  'gatecrash-2': () => (
    <GcRoad>
      <GcGate x={92} y={54} good text="+9" />
      <GcGate x={148} y={54} good text="×2" />
      <GcBand x={92} y={96} n={14} />
      <Arrow x1={98} y1={90} x2={94} y2={72} c="#1d2a3a" w={2.5} dash="4 3" />
      <Label x={196} y={112} c="#1d2a3a" size={11}>
        14 + 9 = 23
      </Label>
      <Label x={196} y={128} c="#1d2a3a" size={11}>
        14 × 2 = 28
      </Label>
    </GcRoad>
  ),
  'gatecrash-3': () => (
    <GcRoad>
      <GcGate x={92} y={54} good={false} text="−4" target />
      <GcGate x={148} y={54} good text="+3" />
      {[[100, 82], [112, 70], [96, 98]].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y + 8}v-9`} stroke="#5b4636" strokeWidth="2" strokeLinecap="round" />
      ))}
      <GcBand x={104} y={104} n={6} />
      <Label x={40} y={58} c="#1d2a3a" size={11}>
        shoot it!
      </Label>
      <Arrow x1={62} y1={56} x2={68} y2={56} c="#1d2a3a" w={2} />
    </GcRoad>
  ),
  'gatecrash-4': () => (
    <GcRoad>
      <rect x="88" y="14" width="64" height="40" rx="6" fill="#7b8794" />
      <rect x="106" y="26" width="28" height="28" rx="12" fill="#3b4652" />
      <circle cx="120" cy="36" r="8" fill="#9aa5b1" />
      <rect x="104" y="4" width="32" height="16" rx="8" fill="#ffffff" />
      <Label x={120} y={16} c="#1d2a3a" size={11}>
        20
      </Label>
      <GcBandit x={86} y={76} />
      <GcBandit x={98} y={80} />
      <GcBand x={124} y={100} n={31} />
    </GcRoad>
  ),
  'buzzybee-3': () => (
    <Scene bg={BEE_SKY}>
      <BeeMeadow />
      <BeeTrunk x={70} top={40} bottom={108} look={1} />
      <BeePic x={150} y={70} />
      <Label x={196} y={52} c="#7a4a12" size={22}>
        +1
      </Label>
      <Label x={150} y={30} c="#ffffff" size={18}>
        7
      </Label>
      {[[176, 84], [186, 96], [166, 98]].map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx="4" ry="2.2" fill={['#ff8fb1', '#c9a7ff', '#ffd166'][i]} transform={`rotate(${i * 50} ${x} ${y})`} />
      ))}
    </Scene>
  ),
  'beacon-1': () => (
    <Scene bg={BEACON_SEA}>
      <circle cx="120" cy="75" r="52" fill="none" stroke="#ffd166" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="3 6" />
      <BeaconRock x={120} y={75} />
      <line x1="132" y1="68" x2="158" y2="52" stroke="#ffd166" strokeWidth="3" strokeLinecap="round" />
      <BeaconShade x={166} y={47} />
      <BeaconShade x={38} y={110} c="#ff6fb5" r={5} />
      <BeaconShade x={210} y={120} c="#e0533d" r={9} />
      <BeaconShade x={60} y={28} />
    </Scene>
  ),
  'beacon-2': () => (
    <Scene bg={BEACON_SEA}>
      <circle cx="120" cy="75" r="46" fill="none" stroke="#fff4c2" strokeWidth="6" opacity="0.7" />
      <circle cx="120" cy="75" r="34" fill="#fff4c2" opacity="0.12" />
      <BeaconRock x={120} y={75} />
      <BeaconShade x={160} y={92} />
      <BeaconShade x={86} y={52} c="#ff6fb5" r={5} />
      <BeaconShade x={92} y={104} />
      <Tap x={200} y={40} />
      <Label x={200} y={70} c="#ffd166" size={13}>
        Flare!
      </Label>
    </Scene>
  ),
  'beacon-3': () => (
    <Scene bg={BEACON_SEA}>
      <BeaconRock x={46} y={75} lit={false} />
      <rect x="92" y="34" width="128" height="26" rx="8" fill="#1f3a52" />
      <Label x={104} y={52} anchor="start" size={11}>
        Power 3 → 4
      </Label>
      <Label x={210} y={52} anchor="end" c="#ffd166" size={11}>
        ✦ 12
      </Label>
      <rect x="92" y="68" width="128" height="26" rx="8" fill="#1f3a52" />
      <Label x={104} y={86} anchor="start" size={11}>
        Stone 2 → 3
      </Label>
      <Label x={210} y={86} anchor="end" c="#ffd166" size={11}>
        ✦ 9
      </Label>
      <Label x={156} y={120} c="#ffd166" size={14}>
        Light it again
      </Label>
    </Scene>
  ),
  'gemnook-1': () => (
    <Scene bg="#3b2458">
      <NookGem x={70} y={48} c={2} />
      <NookGem x={108} y={48} c={2} />
      <NookGem x={146} y={48} c={1} />
      <NookGem x={70} y={88} c={1} />
      <NookGem x={108} y={88} c={2} />
      <Tap x={108} y={48} c="#f2c14e" />
      <NookTray gems={[2, 2]} />
    </Scene>
  ),
  'gemnook-2': () => (
    <Scene bg="#3b2458">
      <NookGem x={56} y={50} c={4} />
      <NookGem x={94} y={50} c={4} />
      <NookGem x={132} y={50} c={4} />
      <NookGem x={170} y={50} c={4} />
      <NookTray gems={[4, 4, 4]} />
      <Label x={120} y={28} c="#f2c14e" size={12}>
        tray holds 3
      </Label>
    </Scene>
  ),
  'gemnook-3': () => (
    <Scene bg="#3b2458">
      <NookSocket x={80} y={52} c={1} />
      <NookGem x={128} y={52} c={1} home />
      <Tap x={80} y={52} c="#f2c14e" />
      <NookTray gems={[1, 3]} />
    </Scene>
  ),
  'gemnook-4': () => (
    <Scene bg="#3b2458">
      <NookGem x={78} y={42} c={1} home />
      <NookGem x={116} y={42} c={1} home />
      <NookGem x={78} y={80} c={3} home />
      <NookGem x={116} y={80} c={3} home />
      <NookTray gems={[]} />
      <Label x={176} y={70} c="#f2c14e" size={13}>
        Done!
      </Label>
    </Scene>
  ),
  'wordwood-1': () => (
    <Scene bg="#1f5c4c">
      <WordGrid rows={['FROGX', 'ELILY', 'RDUCK', 'NUSWA', 'MOSSE']} x0={22} y0={22} cell={21} marks={[{ from: [0, 0], to: [0, 3], color: '#b5e48c' }]} />
      <g fontSize="12" fontWeight="700">
        <rect x="150" y="26" width="70" height="20" rx="10" fill="#b5e48c" />
        <text x="185" y="40" textAnchor="middle" fill="#1f2a24" textDecoration="line-through">FROG</text>
        <rect x="150" y="52" width="70" height="20" rx="10" fill="#f8f3e3" />
        <text x="185" y="66" textAnchor="middle" fill="#1f2a24">LILY</text>
        <rect x="150" y="78" width="70" height="20" rx="10" fill="#f8f3e3" />
        <text x="185" y="92" textAnchor="middle" fill="#1f2a24">DUCK</text>
        <rect x="150" y="104" width="70" height="20" rx="10" fill="#f8f3e3" />
        <text x="185" y="118" textAnchor="middle" fill="#1f2a24">MOSS</text>
      </g>
    </Scene>
  ),
  'wordwood-2': () => (
    <Scene bg="#1f5c4c">
      <WordGrid rows={['TCAKE', 'ROLLS', 'PIEBU', 'DOUGH', 'BREAD']} x0={70} y0={22} cell={21} marks={[{ from: [3, 0], to: [3, 4], color: '#f6c445', dash: true }]} />
      <Arrow x1={80} y1={128} x2={156} y2={128} c="#f6c445" />
      <Tap x={164} y={95} c="#f6c445" />
      <Label x={120} y={143} c="#f6c445" size={10}>
        drag from first letter to last
      </Label>
    </Scene>
  ),
  'wordwood-3': () => (
    <Scene bg="#1f5c4c">
      {(
        [
          [1, 0, '#b5e48c'],
          [0, 1, '#b5e48c'],
          [1, 1, '#ffd166'],
          [1, -1, '#ffd166'],
          [-1, 0, '#90e0ef'],
          [0, -1, '#90e0ef'],
          [-1, -1, '#f4a6c6'],
          [-1, 1, '#f4a6c6'],
        ] as const
      ).map(([dx, dy, c], i) => {
        const len = dx && dy ? 40 : 52;
        return <Arrow key={i} x1={120} y1={75} x2={120 + dx * len} y2={75 + dy * len} c={c} w={3} />;
      })}
      <circle cx="120" cy="75" r="10" fill="#f8f3e3" />
      <Label x={36} y={24} c="#b5e48c" size={10}>
        level 1
      </Label>
      <Label x={204} y={24} c="#f4a6c6" size={10}>
        level 18
      </Label>
    </Scene>
  ),
  'wordwood-4': () => (
    <Scene bg="#1f5c4c">
      <WordGrid rows={['SUN', 'EAR', 'AMY']} x0={26} y0={46} cell={16} />
      <Arrow x1={88} y1={70} x2={112} y2={70} c="#f6c445" />
      <WordGrid rows={['PLANETX', 'ORBITSA', 'COMETRK', 'SATURNY', 'MOONSTR', 'GALAXYQ', 'NEBULAE']} x0={124} y0={16} cell={15} marks={[{ from: [0, 0], to: [0, 5], color: '#90e0ef' }, { from: [5, 0], to: [5, 5], color: '#cdb4db' }]} />
      <g transform="translate(30 116)">
        {[0, 1, 2].map((i) => (
          <path key={i} transform={`translate(${i * 18} 0)`} d="M8 0l2.4 5 5.6.8-4 3.9.9 5.5L8 12.6 3.1 15.2l.9-5.5-4-3.9 5.6-.8z" fill="#f6c445" />
        ))}
      </g>
    </Scene>
  ),
  'ninefold-1': () => (
    <Scene bg="#2549b8">
      <SudokuGrid n={6} br={2} bc={3} cells="12.4563.5..245..1.6.2..43..5.4..1..." x0={12} y0={14} cell={20} lit={[2, 3, 4, 5]} />
      <Label x={190} y={60} c="#ffc857" size={11}>
        every row,
      </Label>
      <Label x={190} y={76} c="#ffc857" size={11}>
        column and box
      </Label>
      <Label x={190} y={92} c="#ffc857" size={11}>
        holds each once
      </Label>
    </Scene>
  ),
  'ninefold-2': () => (
    <Scene bg="#2549b8">
      <SudokuGrid n={6} br={2} bc={3} cells="1.3...45...2...........4.6...3.....5" x0={20} y0={14} cell={20} lit={[1]} />
      <Tap x={50} y={24} c="#ffc857" />
      <g fontSize="16" fontWeight="700">
        {[1, 2, 3, 4, 5, 6].map((d, k) => (
          <g key={d}>
            <rect x={150 + (k % 3) * 26} y={36 + Math.floor(k / 3) * 30} width="22" height="26" rx="6" fill={d === 2 ? '#ffc857' : '#f7f8fd'} />
            <text x={161 + (k % 3) * 26} y={55 + Math.floor(k / 3) * 30} textAnchor="middle" fill="#1b2f73">
              {d}
            </text>
          </g>
        ))}
      </g>
      <Label x={189} y={115} c="#ffc857" size={10}>
        tap a cell, then a number
      </Label>
    </Scene>
  ),
  'ninefold-3': () => (
    <Scene bg="#2549b8">
      <SudokuGrid n={6} br={2} bc={3} cells="1.3...45..4........................." x0={20} y0={14} cell={20} notes={{ 1: '2 6', 9: '1 3' }} red={[10]} />
      <Label x={180} y={40} c="#ffc857" size={11}>
        pencil: small notes
      </Label>
      <Label x={180} y={78} c="#ffd8d2" size={11}>
        red: a mistake
      </Label>
      <Label x={180} y={94} c="#ffd8d2" size={10}>
        3 and it starts over
      </Label>
    </Scene>
  ),
  'ninefold-4': () => (
    <Scene bg="#2549b8">
      <SudokuGrid n={6} br={2} bc={3} cells="..3.5.4.......2..1.6....3....5.2.4.." x0={18} y0={22} cell={15} />
      <Arrow x1={116} y1={66} x2={136} y2={66} c="#ffc857" />
      <SudokuGrid n={9} br={3} bc={3} cells="5.3.7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79" x0={142} y0={14} cell={12} />
      <g transform="translate(34 120)">
        {[0, 1, 2].map((i) => (
          <path key={i} transform={`translate(${i * 18} 0)`} d="M8 0l2.4 5 5.6.8-4 3.9.9 5.5L8 12.6 3.1 15.2l.9-5.5-4-3.9 5.6-.8z" fill="#ffc857" />
        ))}
      </g>
    </Scene>
  ),
  'skullking-1': () => (
    <Scene bg="#14505c">
      <ellipse cx="120" cy="84" rx="92" ry="46" fill="#1b6472" />
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        const colors = ['#c8452a', '#11867c', '#e9a93a', '#6a4c9c', '#2f6fd6'];
        return <circle key={i} cx={120 + Math.cos(a) * 86} cy={84 + Math.sin(a) * 44} r="11" fill={colors[i]} stroke="#fff7e4" strokeWidth="2" />;
      })}
      <g transform="translate(120 84) rotate(-8)">
        <rect x="-18" y="-24" width="36" height="48" rx="4" fill="#fff7e4" />
        <rect x="-12" y="-18" width="24" height="36" rx="3" fill="none" stroke="#c8452a" strokeWidth="2" />
      </g>
      <g transform="translate(134 90) rotate(10)">
        <rect x="-18" y="-24" width="36" height="48" rx="4" fill="#fff7e4" />
        <rect x="-12" y="-18" width="24" height="36" rx="3" fill="none" stroke="#11867c" strokeWidth="2" />
      </g>
    </Scene>
  ),
  'skullking-2': () => (
    <Scene bg="#14505c">
      <g transform="translate(120 75)">
        <rect x="-70" y="-62" width="140" height="124" rx="12" fill="#0c1b20" />
        <rect x="-64" y="-56" width="128" height="112" rx="8" fill="#f7f2e7" />
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(0 ${-34 + i * 34})`}>
            <circle cx="-46" cy="0" r="9" fill={['#c8452a', '#11867c', '#6a4c9c'][i]} />
            <rect x="-32" y="-4" width="30" height="8" rx="4" fill="#d9ccb0" />
            <circle cx="16" cy="0" r="9" fill="none" stroke="#14505c" strokeWidth="2" />
            <path d="M12 0h8" stroke="#14505c" strokeWidth="2" strokeLinecap="round" />
            <Label x={34} y={5} c="#14505c" size={14}>
              {[2, 0, 1][i]}
            </Label>
            <circle cx="52" cy="0" r="9" fill="none" stroke="#14505c" strokeWidth="2" />
            <path d="M48 0h8M52 -4v8" stroke="#14505c" strokeWidth="2" strokeLinecap="round" />
          </g>
        ))}
      </g>
      <Tap x={172} y={41} />
    </Scene>
  ),
  'skullking-3': () => (
    <Scene bg="#14505c">
      <g transform="translate(78 75)">
        <rect x="-50" y="-44" width="100" height="88" rx="10" fill="#fff7e4" />
        <rect x="-38" y="-30" width="22" height="22" rx="5" fill="#1f1f24" />
        <Label x={-27} y={-14} size={10}>
          14
        </Label>
        <Label x={14} y={-15} c="#14505c" size={12}>
          +20
        </Label>
        <rect x="-38" y="4" width="22" height="22" rx="5" fill="#6a4c9c" />
        <Label x={14} y={20} c="#14505c" size={12}>
          +40
        </Label>
      </g>
      <Arrow x1={136} y1={75} x2={160} y2={75} c="#e9a93a" w={3} />
      <g transform="translate(196 75)">
        <circle r="30" fill="#1d7a4f" />
        <Check x={-2} y={-6} s={9} c="#ffffff" w={4} />
        <Label x={0} y={18} size={12}>
          +100
        </Label>
      </g>
    </Scene>
  ),
  'nightshift-1': () => (
    <DsRoom>
      <rect x="104" y="6" width="32" height="144" fill="#0b0e22" />
      <rect x="104" y="70" width="32" height="52" fill="#b8bfd6" stroke="#7c849c" strokeWidth="3" />
      <line x1="120" y1="6" x2="120" y2="70" stroke="#4b5068" strokeWidth="2" />
      <DsFox x={120} y={122} />
      <Arrow x1={150} y1={92} x2={150} y2={130} c="#ffd166" w={2.5} />
      <Arrow x1={150} y1={84} x2={150} y2={46} c="#ffd166" w={2.5} />
    </DsRoom>
  ),
  'nightshift-2': () => (
    <DsRoom>
      <DsDoor x={120} lit />
      <DsFox x={120} y={122} />
      <Arrow x1={150} y1={110} x2={150} y2={78} c="#36e2c7" w={2.5} />
      <Label x={196} y={70} c="#36e2c7" size={12}>
        +500
      </Label>
      <DsDoor x={44} />
    </DsRoom>
  ),
  'nightshift-3': () => (
    <DsRoom>
      <DsDoor x={196} />
      <DsBot x={176} y={122} />
      <DsFox x={66} y={122} duck />
      <line x1="100" y1="92" x2="130" y2="92" stroke="#ffb14a" strokeWidth="3.5" strokeLinecap="round" />
      <Label x={64} y={40} c="#ffffff" size={11}>
        high? duck
      </Label>
      <Label x={64} y={56} c="#ffffff" size={11}>
        low? jump
      </Label>
    </DsRoom>
  ),
  'nightshift-4': () => (
    <DsRoom dark>
      <line x1="150" y1="20" x2="150" y2="62" stroke="#11131f" strokeWidth="2" />
      <path d="M144 62h12l7 10h-26Z" fill="#c9cfe0" />
      <Arrow x1={150} y1={78} x2={150} y2={98} c="#ffd166" w={2} dash="3 3" />
      <DsBot x={150} y={122} />
      <DsFox x={70} y={104} />
      <line x1="94" y1="66" x2="120" y2="66" stroke="#8ff7ff" strokeWidth="3.5" strokeLinecap="round" />
      <Label x={200} y={40} c="#ffd166" size={12}>
        +300
      </Label>
    </DsRoom>
  ),
  'bannerfall-1': () => (
    <Scene bg="#86c25f">
      <rect x="0" y="34" width="240" height="30" fill="#3d93d6" />
      <rect x="132" y="28" width="46" height="42" fill="#9a683c" />
      <path d="M132 28V70M178 28V70" stroke="#5a361c" strokeWidth="4" />
      <path d="M0 84H240" stroke="#9cc0ff" strokeWidth="2" strokeDasharray="6 4" />
      <BfCard x={28} y={124} c="#2f6fdc" on />
      <path d="M44 114Q96 96 148 112" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeDasharray="5 4" />
      <BfMan x={155} y={118} c="#2f6fdc" />
      <Tap x={160} y={112} />
      <Arrow x1={155} y1={92} x2={155} y2={14} c="#ffffff" w={2.5} />
    </Scene>
  ),
  'bannerfall-2': () => (
    <Scene bg="#86c25f">
      <rect x="0" y="62" width="240" height="22" fill="#3d93d6" />
      <rect x="32" y="58" width="16" height="30" fill="#9a683c" />
      <rect x="112" y="58" width="16" height="30" fill="#9a683c" />
      <rect x="192" y="58" width="16" height="30" fill="#9a683c" />
      <rect x="66" y="18" width="16" height="22" fill="#b1ab9f" />
      <path d="M74 18V8L84 11L74 14" fill="#d6453a" />
      <rect x="160" y="18" width="16" height="22" fill="#b1ab9f" />
      <path d="M168 18V8L178 11L168 14" fill="#d6453a" />
      <BfMan x={56} y={128} c="#2f6fdc" />
      <path d="M52 112L40 92L40 58L68 44" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeDasharray="5 4" />
      <path d="M62 40l8 2-5 6Z" fill="#ffffff" />
    </Scene>
  ),
  'bannerfall-3': () => (
    <Scene bg="#86c25f">
      <ellipse cx="70" cy="118" rx="18" ry="7" fill="none" stroke="#ffffff" strokeWidth="2.5" />
      <BfMan x={70} y={116} c="#2f6fdc" pike />
      <path d="M78 108L150 62" fill="none" stroke="#ffffff" strokeWidth="2" strokeDasharray="4 4" />
      <rect x="143" y="52" width="16" height="16" fill="none" stroke="#ffffff" strokeWidth="3" />
      <g stroke="#9a6a3c" strokeWidth="4" strokeLinecap="round">
        <path d="M176 128L192 100M192 128L176 100M196 128L212 100M212 128L196 100" />
      </g>
      <rect x="172" y="112" width="44" height="5" fill="#7a5130" />
      <Label x={120} y={24} size={12}>
        Hold · Defend · Attack
      </Label>
    </Scene>
  ),
  'bannerfall-4': () => (
    <Scene bg="#86c25f">
      <BfKeep x={120} y={96} c="#d6453a" hurt />
      <path d="M30 140Q70 20 112 74" fill="none" stroke="#ffffff" strokeWidth="2" strokeDasharray="4 4" />
      <circle cx="112" cy="74" r="7" fill="#6b6560" />
      <circle cx="120" cy="86" r="22" fill="#ff8a3c" opacity="0.45" />
      <BfHorse x={80} y={130} c="#2f6fdc" />
      <BfMan x={156} y={130} c="#2f6fdc" pike />
    </Scene>
  ),
  'solnox-1': () => (
    <Scene bg={DUSK}>
      <SnGround />
      <SnChar role={0} x={62} feet={122} />
      <SnChar role={1} x={150} feet={122} />
      <SnKeys x={40} y={20} keys={['W', 'A', 'S', 'D']} />
      <SnKeys x={128} y={20} keys={['↑', '←', '↓', '→']} />
    </Scene>
  ),
  'solnox-2': () => (
    <Scene bg={DUSK}>
      <SnGround />
      <rect x="22" y="122" width="80" height="18" fill="#ffb347" />
      <rect x="138" y="122" width="80" height="18" fill="#3a2b8c" />
      <SnChar role={0} x={62} feet={136} />
      <SnChar role={1} x={178} feet={136} />
      <Label x={62} y={30} c="#ffd34d" size={11}>
        Sol wades in sun
      </Label>
      <Label x={178} y={30} c="#b9c3ff" size={11}>
        Nox in shadow
      </Label>
    </Scene>
  ),
  'solnox-3': () => (
    <Scene bg={DUSK}>
      <SnGround />
      <rect x="34" y="116" width="34" height="6" fill="#7ee081" />
      <SnChar role={0} x={51} feet={116} />
      <rect x="140" y="30" width="14" height="38" fill="#7d8499" />
      <rect x="140" y="64" width="14" height="4" fill="#7ee081" />
      <SnChar role={1} x={186} feet={122} />
      <Arrow x1={78} y1={100} x2={130} y2={60} c="#ffffff" w={2.5} dash="4 4" />
    </Scene>
  ),
  'solnox-4': () => (
    <Scene bg={DUSK}>
      <SnGround />
      <path d="M70 122V64a22 22 0 0 1 44 0V122Z" fill="#ffcf5a" />
      <circle cx="92" cy="70" r="7" fill="#b5650d" />
      <path d="M130 122V64a22 22 0 0 1 44 0V122Z" fill="#9aa9ff" />
      <circle cx="152" cy="70" r="8" fill="#2a2f78" />
      <circle cx="156" cy="67" r="7" fill="#9aa9ff" />
      <SnChar role={0} x={92} feet={122} />
      <SnChar role={1} x={152} feet={122} />
    </Scene>
  ),
  'puppatch-1': () => (
    <Scene bg="#9fd4ff">
      <PupMeadow />
      <path d="M200 28v28H48v52h150" fill="none" stroke="#d2a36a" strokeWidth="14" strokeLinecap="round" />
      <PupPic x={78} y={48} />
      <PupPic x={118} y={48} />
      <PupPest x={188} y={40} />
      <PupHouse x={206} y={118} />
    </Scene>
  ),
  'puppatch-2': () => (
    <Scene bg="#9fd4ff">
      <PupMeadow />
      <PupPic x={70} y={78} />
      <PupPic x={118} y={78} />
      <Arrow x1={88} y1={78} x2={104} y2={78} c="#7a4a12" w={2.5} />
      <g className="tut-pulse">
        <circle cx={168} cy={78} r="18" fill="none" stroke="#ffd24a" strokeWidth="3" />
      </g>
      <PupPic x={168} y={78} big />
      <Label x={168} y={112} c="#7a4a12" size={12}>
        Lv 2
      </Label>
    </Scene>
  ),
  'puppatch-3': () => (
    <Scene bg="#9fd4ff">
      <PupMeadow />
      <PupPic x={64} y={80} />
      <rect x="118" y="62" width="36" height="28" rx="6" fill="#e8c98a" stroke="#b8894a" strokeWidth="2" />
      <circle cx="136" cy="74" r="8" fill="#f4f7ff" />
      <Label x={136} y={52} c="#7a4a12" size={12}>
        30
      </Label>
      <Tap x={136} y={78} c="#7a4a12" />
      <Arrow x1={84} y1={80} x2={114} y2={78} c="#7a4a12" w={2.5} dash="4 4" />
    </Scene>
  ),
  'puppatch-4': () => (
    <Scene bg="#9fd4ff">
      <PupMeadow />
      <PupPic x={70} y={70} />
      <PupPic x={112} y={70} />
      <rect x="148" y="96" width="72" height="28" rx="10" fill="#c4843a" />
      <Label x={184} y={114} c="#fff8e0" size={11}>
        Call a Puppy
      </Label>
      <Label x={184} y={48} c="#7a4a12" size={12}>
        Treats
      </Label>
    </Scene>
  ),
  'turkeytrot-1': () => (
    <Scene bg={TROT_SKY}>
      <TrotFarm />
      <TrotBale x={150} tall />
      <path d="M44 121Q150 0 214 121" stroke="#7a3a12" strokeWidth="2" strokeDasharray="4 4" fill="none" />
      <g className="tut-float">
        <TrotFred x={104} y={76} />
      </g>
      <Tap x={36} y={60} c="#7a3a12" />
      <Label x={120} y={24} c="#7a3a12" size={13}>
        Hold for higher
      </Label>
    </Scene>
  ),
  'turkeytrot-2': () => (
    <Scene bg={TROT_SKY}>
      <TrotFarm />
      <TrotHawk x={118} y={92} />
      <TrotFred x={70} y={122} duck />
      <Arrow x1={200} y1={56} x2={200} y2={92} c="#7a3a12" w={2.5} />
      <Tap x={200} y={56} c="#7a3a12" />
      <Label x={120} y={30} c="#7a3a12" size={13}>
        Swipe down to duck
      </Label>
    </Scene>
  ),
  'turkeytrot-3': () => (
    <Scene bg={TROT_SKY}>
      <TrotFarm />
      <TrotBale x={34} />
      <TrotFred x={120} y={122} />
      <Arrow x1={140} y1={108} x2={180} y2={108} c="#7a3a12" w={2.5} dash="4 3" />
      <Label x={226} y={34} c="#ffffff" size={22} anchor="end">
        412 m
      </Label>
      <Label x={226} y={50} c="#7a3a12" size={10} anchor="end">
        faster and faster
      </Label>
    </Scene>
  ),
  'conductor-1': () => (
    <Scene bg="#a9cf7d">
      <StopTracks />
      <StopTrain x={128} y={132} cars={3} down />
      <StopTrain x={104} y={92} cars={3} />
      <circle cx="92" cy="92" r="13" fill="#ffffff" stroke="#e5383b" strokeWidth="3.5" />
      <rect x="87" y="86.5" width="3.5" height="11" fill="#e5383b" />
      <rect x="93.5" y="86.5" width="3.5" height="11" fill="#e5383b" />
      <Tap x={92} y={122} c="#14502f" />
      <Label x={190} y={34} c="#14502f" size={14}>
        Hold on!
      </Label>
    </Scene>
  ),
  'conductor-2': () => (
    <Scene bg="#a9cf7d">
      <StopTracks />
      <StopTrain x={104} y={92} cars={3} express />
      <Tap x={92} y={122} c="#14502f" />
      <Arrow x1={104} y1={122} x2={192} y2={122} c="#14502f" w={3} />
      <Label x={186} y={30} c="#14502f" size={13}>
        Swipe!
      </Label>
    </Scene>
  ),
  'conductor-3': () => (
    <Scene bg="#a9cf7d">
      <StopTracks />
      <StopTrain x={128} y={62} cars={2} down />
      <StopTrain x={98} y={92} cars={3} />
      <circle className="tut-pulse" cx="128" cy="92" r="20" fill="none" stroke="#e5383b" strokeWidth="3" style={{ transformOrigin: '128px 92px' }} />
      <Label x={192} y={34} c="#b3202a" size={14}>
        Look out!
      </Label>
    </Scene>
  ),
};

// ——— Sol & Nox ———

const DUSK = '#1b2050';

function SnGround() {
  return (
    <g>
      <rect x="0" y="122" width={W} height={H - 122} fill="#3b3154" />
      <rect x="0" y="122" width={W} height="4" fill="#7d69a6" />
    </g>
  );
}

/** Sol or Nox, about 24 wide and 34 tall, centered on x with its feet at `feet`. */
function SnChar({ role, x, feet }: { role: 0 | 1; x: number; feet: number }) {
  return (
    <g transform={`translate(${x - 12} ${feet - 34}) scale(0.18)`}>
      <Character role={role} x={0} y={0} color={role === 0 ? '#ffc93c' : '#4656c8'} />
    </g>
  );
}

function SnKeys({ x, y, keys }: { x: number; y: number; keys: string[] }) {
  const at = [
    [22, 0],
    [0, 22],
    [22, 22],
    [44, 22],
  ];
  return (
    <g>
      {keys.map((k, i) => (
        <g key={k} transform={`translate(${x + at[i]![0]!} ${y + at[i]![1]!})`}>
          <rect width="20" height="20" rx="4" fill="#ffffff" opacity="0.9" />
          <text x="10" y="14.5" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1b2050">
            {k}
          </text>
        </g>
      ))}
    </g>
  );
}

// ——— Bannerfall ———

function BfKeep({ x, y, c, hurt }: { x: number; y: number; c: string; hurt?: boolean }) {
  return (
    <g>
      <rect x={x - 34} y={y - 16} width="68" height="34" fill="#a7a39b" />
      <rect x={x - 18} y={y - 34} width="36" height="34" fill="#bdb8ae" />
      <path d={`M${x - 21} ${y - 34}L${x} ${y - 52}L${x + 21} ${y - 34}Z`} fill={c} />
      <rect x={x - 6} y={y + 4} width="12" height="14" fill="#4a3a2a" />
      <rect x={x - 1} y={y - 70} width="2" height="20" fill="#5b4630" />
      <rect x={x + 1} y={y - 70} width="14" height="9" fill={c} />
      {hurt && <circle cx={x - 20} cy={y - 26} r="8" fill="#5a504a" opacity="0.6" />}
    </g>
  );
}

function BfCard({ x, y, c, on }: { x: number; y: number; c: string; on?: boolean }) {
  return (
    <g>
      <rect x={x - 15} y={y - 18} width="30" height="36" rx="5" fill={on ? '#9cc0ff' : '#ffffff'} stroke={on ? c : '#c9c9c9'} strokeWidth="2.5" />
      <BfMan x={x} y={y + 8} c={c} />
    </g>
  );
}

/** A little fighter; (x, y) is where its feet are. */
function BfMan({ x, y, c, hat, pike, bow }: { x: number; y: number; c: string; hat?: boolean; pike?: boolean; bow?: boolean }) {
  return (
    <g>
      <path d={`M${x - 6} ${y}L${x - 5} ${y - 14}H${x + 5}L${x + 6} ${y}Z`} fill={c} />
      <circle cx={x} cy={y - 19} r="5" fill="#f1c9a0" />
      {hat ? <rect x={x - 8} y={y - 24} width="16" height="3" fill="#e8c35a" /> : <path d={`M${x - 5.5} ${y - 19}a5.5 5.5 0 0 1 11 0Z`} fill="#b9bfc8" />}
      {pike && <line x1={x - 4} y1={y - 2} x2={x + 22} y2={y - 26} stroke="#8a6a44" strokeWidth="2" />}
      {bow && <path d={`M${x - 5} ${y - 18}a8 8 0 0 0 0 14`} fill="none" stroke="#7a4f28" strokeWidth="2" />}
    </g>
  );
}

function BfHorse({ x, y, c }: { x: number; y: number; c: string }) {
  return (
    <g>
      <ellipse cx={x} cy={y - 8} rx="14" ry="7" fill="#7a5434" />
      <ellipse cx={x + 14} cy={y - 14} rx="4" ry="7" fill="#7a5434" />
      <BfMan x={x - 1} y={y - 10} c={c} />
    </g>
  );
}

// ——— Night Shift ———

/** One floor of the tower, seen from the side. */
function DsRoom({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return (
    <Scene bg="#1b2150">
      <rect x="0" y="6" width={W} height="116" fill="#2c3150" />
      <rect x="0" y="108" width={W} height="4" fill="#3d4470" />
      <rect x="0" y="122" width={W} height="28" fill="#141729" />
      {children}
      {dark && <rect x="0" y="0" width={W} height={H} rx="14" fill="#04050e" opacity="0.45" />}
    </Scene>
  );
}

function DsDoor({ x, lit }: { x: number; lit?: boolean }) {
  return (
    <g>
      <rect x={x - 15} y={58} width="30" height="64" fill={lit ? '#36e2c7' : '#1a1d2e'} />
      <rect x={x - 12} y={61} width="24" height="61" fill={lit ? '#17685f' : '#4a5072'} />
      {lit && <rect x={x - 7} y={72} width="14" height="10" fill="#7fb8ff" />}
    </g>
  );
}

/** The fox burglar: orange, masked, in a navy coat. (x, y) is where its feet are. */
function DsFox({ x, y, duck }: { x: number; y: number; duck?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(1 ${duck ? 0.65 : 1})`}>
      <ellipse cx="-13" cy="-18" rx="10" ry="5" fill="#f07a2b" transform="rotate(-30 -13 -18)" />
      <rect x="-5" y="-12" width="4" height="12" fill="#1a1a24" />
      <rect x="1" y="-12" width="4" height="12" fill="#1a1a24" />
      <rect x="-9" y="-33" width="18" height="23" rx="4" fill="#2d3a5a" />
      <rect x="2" y="-28" width="12" height="4" fill="#9aa3b5" />
      <circle cx="1" cy="-39" r="8" fill="#f07a2b" />
      <path d="M-6 -43l2-9 4 6M2 -46l4-6 2 9" fill="#f07a2b" />
      <path d="M2 -39l11 2-11 3Z" fill="#fff3e4" />
      <rect x="-3" y="-43" width="12" height="3.5" fill="#1a1a24" />
    </g>
  );
}

/** A watchbot: round steel, one red visor. */
function DsBot({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-10" y="-8" width="20" height="8" rx="3" fill="#2b2f3d" />
      <rect x="-10" y="-35" width="20" height="28" rx="5" fill="#a4adbf" />
      <path d="M-9 -35a9 9 0 0 1 18 0Z" fill="#a4adbf" />
      <rect x="-11" y="-42" width="11" height="5" rx="2" fill="#41101a" />
      <rect x="-9" y="-41" width="4" height="3" fill="#ff3b4e" />
      <rect x="-16" y="-24" width="12" height="3" fill="#5f6779" />
    </g>
  );
}

function NookGem({ x, y, c, home }: { x: number; y: number; c: number; home?: boolean }) {
  const look = GEM_LOOK[c - 1]!;
  return (
    <g>
      <circle cx={x} cy={y} r="16" fill={look.fill} stroke={home ? '#f2c14e' : look.dark} strokeWidth={home ? 3 : 2} />
      <circle cx={x - 4} cy={y - 4} r="3" fill="#fff" opacity="0.45" />
    </g>
  );
}

function NookSocket({ x, y, c }: { x: number; y: number; c: number }) {
  const look = GEM_LOOK[c - 1]!;
  return <circle cx={x} cy={y} r="16" fill={look.fill} opacity="0.28" stroke={look.fill} strokeWidth="2" strokeDasharray="4 3" />;
}

function NookTray({ gems }: { gems: number[] }) {
  return (
    <g>
      <rect x="28" y="112" width="184" height="28" rx="10" fill="#2a1840" stroke="#f2c14e" strokeWidth="2" />
      {gems.map((c, i) => (
        <circle key={i} cx={48 + i * 28} cy={126} r="9" fill={GEM_LOOK[c - 1]!.fill} />
      ))}
    </g>
  );
}

function PupMeadow() {
  return (
    <g>
      <rect y="28" width={W} height="122" fill="#8ed06a" />
      <circle cx="210" cy="18" r="10" fill="#ffe27a" />
    </g>
  );
}

function PupPic({ x, y, big }: { x: number; y: number; big?: boolean }) {
  const s = big ? 1.2 : 1;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="-7" cy="-8" rx="4" ry="6" fill="#c48a32" />
      <ellipse cx="7" cy="-8" rx="4" ry="6" fill="#c48a32" />
      <circle cx="0" cy="-2" r="10" fill="#e0b15a" />
      <ellipse cx="0" cy="6" rx="11" ry="8" fill="#e0b15a" />
      <circle cx="-3" cy="-3" r="1.4" fill="#2b1a0e" />
      <circle cx="3" cy="-3" r="1.4" fill="#2b1a0e" />
      <path d="M-6 4h12l-6 5z" fill="#e85d4c" />
    </g>
  );
}

function PupPest({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="2" rx="8" ry="6" fill="#a86b3c" />
      <ellipse cx="8" cy="-3" rx="3.5" ry="6" fill="#a86b3c" transform="rotate(30 8 -3)" />
    </g>
  );
}

function PupHouse({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-12" y="-6" width="24" height="16" fill="#c4844a" />
      <path d="M-15 -6L0 -18 15 -6Z" fill="#d4543c" />
    </g>
  );
}
