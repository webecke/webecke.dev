/**
 * A space on a Quest board: a tile with its kind's color, shape and symbol, so no kind
 * depends on color alone. Drawn at the space's middle, in map units, about 56 wide. Each
 * map dresses the tiles its own way (`theme`): stone on Goat Mountain, driftwood on
 * Treasure Isles, steel on Star Station, and a few symbols to match (an anchor at the
 * harbour, a sea urchin for thorns, a rocket at the docking bay, sparks for thorns). Its
 * gradients come from `SpaceDefs`, inside the same `<svg>` (the board has them).
 */
import type { MapId, Space, SpaceKind } from '../../../../shared/quest/map';
import { cn } from '@webecke/ui';
import { BoardIdsProvider, useBoardIds, useNewBoardPrefix } from './ids';

type Shape = 'circle' | 'hex' | 'square' | 'diamond' | 'octagon';

interface Look {
  /** The face, light then dark. */
  face: [string, string];
  shape: Shape;
  /** Circumradius of the tile; 28 makes it about 56 wide. */
  r: number;
}

export const SPACE_LOOKS: Record<SpaceKind, Look> = {
  marbles: { face: ['#6cc0ff', '#1f6fd1'], shape: 'circle', r: 28 },
  thorns: { face: ['#ff6b6b', '#a3182c'], shape: 'circle', r: 28 },
  powerup: { face: ['#b48cff', '#5b2fc9'], shape: 'hex', r: 31 },
  shop: { face: ['#3fd6b8', '#0f7f70'], shape: 'square', r: 32 },
  duel: { face: ['#ffb057', '#d9521a'], shape: 'octagon', r: 30 },
  surprise: { face: ['#ff8acb', '#c02778'], shape: 'hex', r: 31 },
  fork: { face: ['#ffe07a', '#e29a12'], shape: 'diamond', r: 34 },
  start: { face: ['#7fe08a', '#23914a'], shape: 'circle', r: 33 },
  summit: { face: ['#fff0a8', '#f0a91c'], shape: 'hex', r: 38 },
  boxspot: { face: ['#fff1c2', '#e2a948'], shape: 'hex', r: 36 },
};

/** The tile's rim, for each map: [light, middle, dark] and the side, [top, bottom]. */
const RIMS: Record<MapId, { rim: [string, string, string]; side: [string, string]; edge: string }> = {
  mountain: { rim: ['#f4ede4', '#c9bfb4', '#7d7270'], side: ['#5d5157', '#2c2430'], edge: '#3a2f36' },
  isles: { rim: ['#fff4dc', '#dcb27a', '#8d5f34'], side: ['#74451f', '#3b210e'], edge: '#4a2a12' },
  station: { rim: ['#f1f6fc', '#a7b6c9', '#4d5b70'], side: ['#334157', '#111827'], edge: '#1d2737' },
};

/** How big each symbol is on its face (some shapes leave less room). */
const SYMBOL_SCALE: Record<SpaceKind, number> = {
  marbles: 0.95,
  thorns: 0.95,
  powerup: 0.92,
  shop: 0.82,
  duel: 0.9,
  surprise: 0.9,
  fork: 0.8,
  start: 0.86,
  summit: 0.78,
  boxspot: 0.86,
};

/** What each kind is called, for a legend or a screen reader. */
export const SPACE_NAMES: Record<SpaceKind, string> = {
  start: 'Start',
  marbles: 'Marbles',
  thorns: 'Thorns',
  powerup: 'Power-up',
  shop: 'Shop',
  duel: 'Duel',
  surprise: 'Surprise',
  fork: 'Fork',
  summit: 'Summit',
  boxspot: 'Box spot',
};

/** What a Box spot is on each map, for a screen reader. */
const BOX_SPOT_NAMES: Record<MapId, string> = { mountain: 'Box spot', isles: 'Box beach', station: 'Box room' };

const f = (n: number) => Math.round(n * 100) / 100;

/** A polygon with rounded corners, centered on 0,0. */
function roundedPoly(sides: number, r: number, rot: number, round = 0.22): string {
  const pts = Array.from({ length: sides }, (_, i) => {
    const a = rot + (i * 2 * Math.PI) / sides;
    return [r * Math.cos(a), r * Math.sin(a)] as const;
  });
  let d = '';
  pts.forEach((p, i) => {
    const prev = pts[(i + sides - 1) % sides];
    const next = pts[(i + 1) % sides];
    const a = [p[0] + (prev[0] - p[0]) * round, p[1] + (prev[1] - p[1]) * round];
    const b = [p[0] + (next[0] - p[0]) * round, p[1] + (next[1] - p[1]) * round];
    d += `${i ? 'L' : 'M'}${f(a[0])} ${f(a[1])}Q${f(p[0])} ${f(p[1])} ${f(b[0])} ${f(b[1])}`;
  });
  return d + 'Z';
}

function shapePath(shape: Shape, r: number): string {
  switch (shape) {
    case 'circle':
      return `M${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
    case 'hex':
      return roundedPoly(6, r, -Math.PI / 2, 0.2);
    case 'square':
      return roundedPoly(4, r, Math.PI / 4, 0.24);
    case 'diamond':
      return roundedPoly(4, r, -Math.PI / 2, 0.2);
    case 'octagon':
      return roundedPoly(8, r, Math.PI / 8, 0.18);
  }
}

/** The gradients every space's tile uses. Put once inside each `<svg>`'s `<defs>`. */
export function SpaceDefs() {
  const { id } = useBoardIds();
  const radial = (name: string, stops: [number, string, number?][], cx = 0.35, cy = 0.3, r = 0.8) => (
    <radialGradient key={name} id={id(name)} cx={cx} cy={cy} r={r}>
      {stops.map(([o, c, op], i) => (
        <stop key={i} offset={o} stopColor={c} stopOpacity={op ?? 1} />
      ))}
    </radialGradient>
  );
  return (
    <>
      {(Object.keys(RIMS) as MapId[]).map((m) => (
        <g key={m}>
          <linearGradient id={id(m === 'mountain' ? 'rim' : `rim-${m}`)} x1="0" y1="0" x2="0.3" y2="1">
            <stop offset="0" stopColor={RIMS[m].rim[0]} />
            <stop offset="0.45" stopColor={RIMS[m].rim[1]} />
            <stop offset="1" stopColor={RIMS[m].rim[2]} />
          </linearGradient>
          <linearGradient id={id(m === 'mountain' ? 'side' : `side-${m}`)} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={RIMS[m].side[0]} />
            <stop offset="1" stopColor={RIMS[m].side[1]} />
          </linearGradient>
        </g>
      ))}
      {radial('face-boxspot-station', [
        [0, '#c9f6ff'],
        [1, '#2f5fd0'],
      ], 0.38, 0.28, 0.85)}
      {radial('beam', [[0, '#e9fdff', 0.95], [0.5, '#7ee7ff', 0.5], [1, '#38bdf8', 0]], 0.5, 0.5, 0.5)}
      <linearGradient id={id('sand')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff3cf" />
        <stop offset="1" stopColor="#e9c27c" />
      </linearGradient>
      <linearGradient id={id('steel')} x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="0.5" stopColor="#c3cfdd" />
        <stop offset="1" stopColor="#6f7f95" />
      </linearGradient>
      {(Object.keys(SPACE_LOOKS) as SpaceKind[]).map((k) =>
        radial(`face-${k}`, [
          [0, SPACE_LOOKS[k].face[0]],
          [1, SPACE_LOOKS[k].face[1]],
        ], 0.38, 0.28, 0.85),
      )}
      {radial('marble-red', [[0, '#ffd3cf'], [0.35, '#ff4d4d'], [1, '#9c0d22']])}
      {radial('marble-gold', [[0, '#fff8d8'], [0.35, '#ffcc33'], [1, '#b86e00']])}
      {radial('marble-mint', [[0, '#e9fff4'], [0.35, '#3ee08f'], [1, '#0b7a4b']])}
      {radial('star-glow', [[0, '#fff6b0', 0.95], [0.5, '#ffd84d', 0.45], [1, '#ffd84d', 0]], 0.5, 0.5, 0.5)}
      <linearGradient id={id('gold')} x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0" stopColor="#fffbe0" />
        <stop offset="0.45" stopColor="#ffd84a" />
        <stop offset="1" stopColor="#f29a0c" />
      </linearGradient>
      <linearGradient id={id('horn')} x1="0" y1="1" x2="0.6" y2="0">
        <stop offset="0" stopColor="#c9a874" />
        <stop offset="0.5" stopColor="#fff3dc" />
        <stop offset="1" stopColor="#fffaf0" />
      </linearGradient>
      {radial('glow', [[0, '#fff7c2', 0.95], [0.55, '#ffe066', 0.55], [1, '#ffd23f', 0]], 0.5, 0.5, 0.5)}
    </>
  );
}

/** The drawing on a space's face, about 36 across. */
function Symbol({ kind, theme }: { kind: SpaceKind; theme: MapId }) {
  const { url } = useBoardIds();
  if (theme !== 'mountain') {
    const own = themedSymbol(kind, theme, url);
    if (own) return own;
  }
  switch (kind) {
    case 'marbles':
      return (
        <g>
          {([
            [-7.6, 5, 'marble-red'],
            [7.6, 5, 'marble-gold'],
            [0, -7.4, 'marble-mint'],
          ] as const).map(([x, y, g]) => (
            <g key={g} transform={`translate(${x} ${y})`}>
              <circle cy="1.4" r="8" fill="#062a55" opacity="0.35" />
              <circle r="8" fill={url(g)} stroke="#0b2f5c" strokeOpacity="0.45" strokeWidth="0.8" />
              <ellipse cx="-2.6" cy="-3.2" rx="2.8" ry="1.9" fill="#fff" opacity="0.9" transform="rotate(-30 -2.6 -3.2)" />
            </g>
          ))}
        </g>
      );
    case 'thorns': {
      // A bramble: three big hooked thorns on a crooked branch.
      const stem = 'M-18 9C-10 6 -4 10 2 7S12 4 18 6';
      const thorn = 'M-7 2Q-4.4 -2.6 -1.6 -7.6Q1 -12.6 5 -16Q3.8 -7.6 7 2Z';
      const thorns: [number, number, number][] = [
        [-10.5, 6.6, 0.8],
        [0.5, 6.2, 1.05],
        [11, 4.8, 0.8],
      ];
      const draw = (fill: string, stroke: string, wood: string, grain: string) => (
        <>
          {thorns.map(([x, y, k]) => (
            <path key={x} d={thorn} transform={`translate(${x} ${y}) scale(${k})`} fill={fill} stroke={stroke} strokeWidth="1.5" />
          ))}
          <path d={stem} fill="none" stroke={stroke} strokeWidth="7.6" />
          <path d={stem} fill="none" stroke={wood} strokeWidth="5" />
          <path d={stem} fill="none" stroke={grain} strokeWidth="1.4" transform="translate(0 -1.1)" />
        </>
      );
      return (
        <g strokeLinecap="round" strokeLinejoin="round" transform="translate(0 -1)">
          <g transform="translate(0.8 2)" opacity="0.4">
            {draw('#4a0712', '#4a0712', '#4a0712', '#4a0712')}
          </g>
          {draw('#fff1de', '#3a0612', '#8b4a26', '#c98a54')}
        </g>
      );
    }
    case 'powerup': {
      const star = 'M0 -18C1.8 -6 6 -1.8 18 0C6 1.8 1.8 6 0 18C-1.8 6 -6 1.8 -18 0C-6 -1.8 -1.8 -6 0 -18Z';
      return (
        <g>
          <circle r="17" fill={url('star-glow')} />
          <path d={star} fill={url('gold')} stroke="#fff7d1" strokeWidth="1" />
          <path d={star} transform="translate(11 -11) scale(0.38)" fill="#fffbe6" />
          <path d={star} transform="translate(-11 11) scale(0.28)" fill="#fffbe6" />
        </g>
      );
    }
    case 'shop':
      return (
        <g strokeLinejoin="round">
          {/* Posts and counter. */}
          <rect x="-13.5" y="-5" width="3" height="16" fill="#7a4a24" />
          <rect x="10.5" y="-5" width="3" height="16" fill="#7a4a24" />
          <rect x="-16" y="5" width="32" height="9" rx="1.6" fill="#f6dcaa" stroke="#8a5a2b" strokeWidth="1.4" />
          <path d="M-16 9.2h32" stroke="#d9b57a" strokeWidth="1.2" />
          {/* Goods: marbles and a little box. */}
          <circle cx="-7" cy="1.8" r="3.2" fill={url('marble-red')} />
          <circle cx="-1.2" cy="2.2" r="2.8" fill={url('marble-gold')} />
          <rect x="4" y="-1.6" width="7" height="6.6" rx="0.8" fill="#c98b4a" stroke="#7a4a24" strokeWidth="1" />
          {/* Striped awning with a scalloped edge. */}
          <path d="M-17 -6L-13 -16H13L17 -6Z" fill="#fff8ee" />
          <path d="M-17 -6L-13 -16H-6.5L-8.5 -6ZM-0.1 -6L0 -16H6.5L8.5 -6Z" fill="#ef4444" />
          <path
            d="M-17 -6a4.25 4.25 0 0 0 8.5 0a4.25 4.25 0 0 0 8.5 0a4.25 4.25 0 0 0 8.5 0a4.25 4.25 0 0 0 8.5 0Z"
            fill="#ef4444"
          />
          <path d="M-8.5 -6a4.25 4.25 0 0 0 8.5 0M8.5 -6a4.25 4.25 0 0 0 8.5 0" fill="#fff8ee" />
          <path d="M-17 -6L-13 -16H13L17 -6" fill="none" stroke="#8a1f1f" strokeWidth="1.2" />
        </g>
      );
    case 'duel': {
      const horn = 'M-15 15C-16 2 -8 -11 13 -16C4 -9 -5 -1 -7 15Z';
      const ridges = 'M-14.2 8.5L-7.6 9.6M-13 2.2L-6.6 4.2M-10.6 -3.6L-4.8 -0.8M-7 -8.4L-1.8 -5.2M-2.2 -12L1.6 -9';
      return (
        <g strokeLinecap="round" strokeLinejoin="round">
          {[1, -1].map((s) => (
            <g key={s} transform={`scale(${s} 1)`}>
              <path d={horn} transform="translate(0 1.6)" fill="#5a1d06" opacity="0.4" />
              <path d={horn} fill={url('horn')} stroke="#6e3a12" strokeWidth="1.3" />
              <path d={ridges} stroke="#a8743c" strokeWidth="1.2" fill="none" />
            </g>
          ))}
          <g stroke="#fff7d6" strokeWidth="2.2">
            <path d="M0 -20v-3.5M-6 -18.5l-2 -3M6 -18.5l2 -3" />
          </g>
        </g>
      );
    }
    case 'surprise':
      return (
        <g strokeLinecap="round" strokeLinejoin="round">
          <g transform="translate(0.6 1.8)" opacity="0.4">
            <path d="M-7.5 -6.5C-7.5 -16 9 -16 9 -6.8C9 -0.6 1 0 1 6.5" fill="none" stroke="#5c0634" strokeWidth="6.4" />
            <circle cx="1" cy="13.6" r="3.6" fill="#5c0634" />
          </g>
          <path d="M-7.5 -6.5C-7.5 -16 9 -16 9 -6.8C9 -0.6 1 0 1 6.5" fill="none" stroke="#fff" strokeWidth="6" />
          <circle cx="1" cy="13.6" r="3.6" fill="#fff" />
          <path d="M-14 6l1.4 -3.2l1.4 3.2l3.2 1.4l-3.2 1.4l-1.4 3.2l-1.4 -3.2l-3.2 -1.4z" fill="#fff3a8" />
          <path d="M13 -15l1 -2.4l1 2.4l2.4 1l-2.4 1l-1 2.4l-1 -2.4l-2.4 -1z" fill="#fff3a8" />
        </g>
      );
    case 'fork':
      return (
        <g strokeLinejoin="round">
          <rect x="-2" y="-17" width="4" height="34" rx="1.2" fill="#5a3416" />
          <path d="M9 -15H-6.5L-12.5 -9.5L-6.5 -4H9Z" fill="#8a5426" stroke="#4a2810" strokeWidth="1.3" />
          <path d="M-9 -1H6.5L12.5 4.5L6.5 10H-9Z" fill="#a86a32" stroke="#4a2810" strokeWidth="1.3" />
          <path d="M-5.5 -9.5H5.5M-6 4.5H5" stroke="#f3d29a" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="0" cy="17" rx="6" ry="1.8" fill="#5a3416" opacity="0.6" />
        </g>
      );
    case 'start':
      return (
        <g strokeLinejoin="round" strokeLinecap="round">
          <ellipse cx="-6" cy="16" rx="8" ry="2.6" fill="#14532d" opacity="0.5" />
          <rect x="-8.2" y="-19" width="3.4" height="35" rx="1.4" fill="#fdf6e3" stroke="#3b2a1a" strokeWidth="1" />
          <circle cx="-6.5" cy="-19.5" r="2.6" fill="#ffd84a" stroke="#8a5a00" strokeWidth="0.8" />
          <path d="M-4.8 -17C1 -20 6 -12 15 -15.5V-1C6 2 1 -6 -4.8 -3Z" fill="#fff" stroke="#3b2a1a" strokeWidth="1.2" />
          <path d="M-4.8 -12.4C1 -15.2 6 -7.6 15 -10.8V-5.8C6 -2.6 1 -10.4 -4.8 -7.6Z" fill="#ef4444" />
        </g>
      );
    case 'summit':
      return (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path d="M-20 15L-4 -9L2 -2L8 -9L21 15Z" fill="#4b4f72" stroke="#2a2c45" strokeWidth="1.4" />
          <path d="M-4 -9L4 15H21L8 -9L2 -2Z" fill="#363955" />
          <path d="M-4 -9L-9.5 -0.6L-5.6 -2.4L-2.4 1.6L2 -2Z" fill="#fff" />
          <path d="M8 -9L4.4 -3.4L7.6 -4.6L10.6 -2.2L12.6 -2.6Z" fill="#fff" />
          <path d="M-4 -9V-22" stroke="#3b2a1a" strokeWidth="1.8" />
          <path d="M-4 -22L9 -18.5L-4 -14.6Z" fill="#ef4444" stroke="#8a1f1f" strokeWidth="1" />
        </g>
      );
    case 'boxspot':
      // A pad for the Box: rings round a glowing middle.
      return (
        <g>
          <circle r="17" fill={url('beam')} />
          <circle r="14" fill="none" stroke="#fff" strokeWidth="2.4" strokeDasharray="5 3.4" />
          <circle r="6.5" fill="#fff" opacity="0.9" />
        </g>
      );
  }
}

/** The symbols each map draws its own way; null where it keeps the usual one. */
function themedSymbol(kind: SpaceKind, theme: MapId, url: (name: string) => string) {
  if (theme === 'isles') {
    switch (kind) {
      case 'boxspot':
        // A beach: a sand bar with a palm and an X where the Box washes up.
        return (
          <g strokeLinecap="round" strokeLinejoin="round">
            <path d="M-20 13C-14 3 -4 1 4 2C12 3 18 7 21 13Z" fill={url('sand')} stroke="#9a6a2e" strokeWidth="1.3" />
            <path d="M-20 13C-10 10 10 10 21 13" fill="none" stroke="#6fd6e8" strokeWidth="2.6" />
            <path d="M-3 4C-4 -4 -2 -11 2 -16" fill="none" stroke="#6b3e1c" strokeWidth="3.6" />
            <path d="M-3 4C-4 -4 -2 -11 2 -16" fill="none" stroke="#a8693a" strokeWidth="1.6" />
            <g fill="#2f9a4a" stroke="#14532d" strokeWidth="1">
              <path d="M2 -16C-5 -20 -13 -17 -16 -11C-9 -14 -4 -14 2 -16Z" />
              <path d="M2 -16C8 -21 16 -19 19 -13C12 -15 7 -15 2 -16Z" />
              <path d="M2 -16C0 -22 -4 -25 -9 -25C-4 -21 -1 -19 2 -16Z" />
              <path d="M2 -16C6 -21 10 -23 14 -22C9 -20 6 -18 2 -16Z" />
            </g>
            <circle cx="0" cy="-15" r="2" fill="#7a4a24" />
            <path d="M8 3l7 6M15 3l-7 6" stroke="#d62828" strokeWidth="2.8" />
          </g>
        );
      case 'start':
        // The harbour: an anchor.
        return (
          <g strokeLinecap="round" strokeLinejoin="round" fill="none">
            <g transform="translate(0.8 1.8)" stroke="#0b3b1e" strokeOpacity="0.45" strokeWidth="5.4">
              <path d="M0 -12V15M-8 -6H8M-15 3C-14 12 -7 16 0 16C7 16 14 12 15 3" />
            </g>
            <circle cy="-15.5" r="4.4" stroke="#fff" strokeWidth="3.2" />
            <path d="M0 -11V15M-8 -6H8M-15 3C-14 12 -7 16 0 16C7 16 14 12 15 3" stroke="#fff" strokeWidth="4.2" />
            <path d="M-18 6l3 -4l3 4M12 6l3 -4l3 4" stroke="#fff" strokeWidth="3" />
          </g>
        );
      case 'thorns':
        // A sea urchin: a dark ball of spines.
        return (
          <g strokeLinecap="round">
            <ellipse cy="12" rx="15" ry="3.4" fill="#4a0712" opacity="0.35" />
            <g stroke="#2a0b2e" strokeWidth="2.4">
              {Array.from({ length: 14 }, (_, i) => {
                const a = (i / 14) * Math.PI * 2;
                return <path key={i} d={`M${f(Math.cos(a) * 7)} ${f(2 + Math.sin(a) * 7)}L${f(Math.cos(a) * 18)} ${f(2 + Math.sin(a) * 16)}`} />;
              })}
            </g>
            <g stroke="#fff1de" strokeWidth="0.9" opacity="0.8">
              {Array.from({ length: 7 }, (_, i) => {
                const a = Math.PI + (i / 6) * Math.PI;
                return <path key={i} d={`M${f(Math.cos(a) * 8)} ${f(2 + Math.sin(a) * 8)}L${f(Math.cos(a) * 15)} ${f(2 + Math.sin(a) * 13.5)}`} />;
              })}
            </g>
            <circle cy="2" r="9" fill="#3b0d40" stroke="#1a0420" strokeWidth="1.4" />
            <ellipse cx="-3" cy="-1.5" rx="3.4" ry="2.2" fill="#b66ad1" opacity="0.8" />
          </g>
        );
      default:
        return null;
    }
  }
  switch (kind) {
    case 'boxspot':
      // A room's beam pad: rings and a beam going up.
      return (
        <g strokeLinecap="round">
          <circle r="18" fill={url('beam')} />
          <ellipse cy="8" rx="16" ry="6" fill="none" stroke="#e9fdff" strokeWidth="2.4" />
          <ellipse cy="8" rx="9" ry="3.4" fill="#fff" opacity="0.85" />
          <path d="M-9 7V-14M9 7V-14" stroke="#e9fdff" strokeWidth="1.6" opacity="0.7" />
          <path d="M-5 6V-18M5 6V-18M0 5V-20" stroke="#fff" strokeWidth="2" strokeDasharray="3 3.4" />
        </g>
      );
    case 'start':
      // The docking bay: a little rocket.
      return (
        <g strokeLinejoin="round" strokeLinecap="round">
          <g transform="rotate(35)">
            <path d="M-4 12L0 20L4 12Z" fill="#ffb020" />
            <path d="M-6 6L-12 13V5L-6 0ZM6 6L12 13V5L6 0Z" fill="#ef4444" stroke="#1f2937" strokeWidth="1.2" />
            <path d="M0 -20C7 -13 8 -2 6 12H-6C-8 -2 -7 -13 0 -20Z" fill={url('steel')} stroke="#1f2937" strokeWidth="1.4" />
            <circle cy="-5" r="3.6" fill="#7dd3fc" stroke="#1f2937" strokeWidth="1.2" />
            <path d="M-3.6 -15.6Q0 -18 3.6 -15.6" stroke="#ef4444" strokeWidth="2.6" fill="none" />
          </g>
        </g>
      );
    case 'thorns':
      // A short circuit: sparks off a broken cable.
      return (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path d="M-18 14C-10 14 -8 6 -3 4" fill="none" stroke="#1f2937" strokeWidth="5" />
          <path d="M-18 14C-10 14 -8 6 -3 4" fill="none" stroke="#475569" strokeWidth="3" />
          <path d="M2 -18L-6 0H2L-3 16L11 -4H3L8 -18Z" fill="#fff36b" stroke="#5c1608" strokeWidth="1.6" />
          <path d="M-12 -10l-4 -4M-14 -2h-5M12 6l5 3M14 -10l4 -3" stroke="#fff3a8" strokeWidth="2.2" />
        </g>
      );
    default:
      return null;
  }
}

/** One space's tile, at its place on the board. `highlight` glows: "you can land here". */
export function SpaceMark({ space, highlight, theme = 'mountain' }: { space: Space; highlight?: boolean; theme?: MapId }) {
  const { url } = useBoardIds();
  const look = SPACE_LOOKS[space.kind];
  const { r } = look;
  const outer = shapePath(look.shape, r);
  const face = shapePath(look.shape, r * 0.8);
  const s = r / 28;
  const own = (name: string) => url(theme === 'mountain' ? name : `${name}-${theme}`);
  const faceFill = space.kind === 'boxspot' && theme === 'station' ? url('face-boxspot-station') : url(`face-${space.kind}`);
  return (
    <g transform={`translate(${space.x} ${space.y})`} data-space={space.id}>
      <title>{space.kind === 'boxspot' ? BOX_SPOT_NAMES[theme] : SPACE_NAMES[space.kind]}</title>
      {highlight && (
        <g>
          <circle r={r + 20} fill={url('glow')} className="qb-glow" />
          <circle r={r + 10} fill="none" stroke="#fffbe0" strokeWidth="4" className="qb-ring" />
        </g>
      )}
      {/* A beach the Box can wash up on: a treasure-map ring of red dashes round it, so it reads as a Box spot even empty. */}
      {space.kind === 'boxspot' && theme === 'isles' && <circle r={r + 10} fill="none" stroke="#d62828" strokeWidth="3.4" strokeDasharray="9 7" strokeLinecap="round" opacity="0.75" />}
      <ellipse cy={r * 0.4} rx={r * 0.98} ry={r * 0.5} fill="#1a1020" opacity="0.4" />
      <path d={outer} transform="translate(0 5)" fill={own('side')} />
      <path d={outer} fill={own('rim')} stroke={RIMS[theme].edge} strokeWidth="1.4" />
      {theme === 'isles' && <path d={shapePath(look.shape, r * 0.9)} fill="none" stroke="#6b3e1c" strokeOpacity="0.35" strokeWidth="1.2" strokeDasharray="7 5" />}
      {theme === 'station' && <path d={shapePath(look.shape, r * 0.9)} fill="none" stroke="#7ee7ff" strokeOpacity="0.55" strokeWidth="1.3" />}
      <path d={face} fill={faceFill} stroke="#000" strokeOpacity="0.28" strokeWidth="1.6" />
      <path d={face} transform="translate(0 -1.2) scale(0.93)" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="1.4" />
      <g transform={`scale(${f(s * SYMBOL_SCALE[space.kind])})`}>
        <Symbol kind={space.kind} theme={theme} />
      </g>
    </g>
  );
}

/** A space's tile on its own, as a small square picture (for a legend or a phone). */
export function SpaceIcon({ kind, className, title, theme }: { kind: SpaceKind; className?: string; title?: string; theme?: MapId }) {
  const prefix = useNewBoardPrefix();
  return (
    <svg viewBox="-44 -44 88 88" className={cn('inline-block', className)} role="img" aria-label={title ?? SPACE_NAMES[kind]}>
      <BoardIdsProvider value={prefix}>
        <defs>
          <SpaceDefs />
        </defs>
        <SpaceMark space={{ id: 0, kind, x: 0, y: -3, next: [] }} theme={theme} />
      </BoardIdsProvider>
    </svg>
  );
}
