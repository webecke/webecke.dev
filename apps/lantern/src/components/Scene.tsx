/**
 * The top of every page: a cabin under the mountains, at dusk (or at night in dark mode), dressed
 * for the season. Each week that moved the theme along is a light: lanterns down the path
 * first, then windows in the foothills. Lights only ever get added; nothing shows where
 * one isn't.
 *
 * The title sits on the plain sky above the drawing, so it's readable in any season.
 */
import { Container } from '@webecke/ui';
import type { ReactNode } from 'react';

type Season = 'winter' | 'spring' | 'summer' | 'autumn';
const seasonOf = (today: string): Season => (['winter', 'spring', 'summer', 'autumn'] as const)[Math.floor((Number(today.slice(5, 7)) % 12) / 3)]!;

/**
 * The hazy far range; the near range's sunny side, shaded side and snow; the foothills and
 * the ground; the path, evergreens and leafy trees (bare in winter); and what's in the air.
 */
const COLORS: Record<Season, { haze: string; lit: string; shade: string; cap: string; mid: string; near: string; path: string; pine: string; leaf: string | null; air: string }> = {
  winter: { haze: '#a56a72', lit: '#c3a3ae', shade: '#8f6f83', cap: '#fff6ee', mid: '#cdb9c6', near: '#f1e7e6', path: '#d9c3bf', pine: '#3d4f4c', leaf: null, air: '#ffffff' },
  spring: { haze: '#a5646a', lit: '#a37f88', shade: '#785a6c', cap: '#fdeee2', mid: '#7f8a63', near: '#93a467', path: '#dcbf94', pine: '#45604a', leaf: '#f0b3b0', air: '#ffd3d0' },
  summer: { haze: '#a06066', lit: '#96717a', shade: '#6c5063', cap: '#f6ddcc', mid: '#5f7a58', near: '#7a9258', path: '#d9bb8c', pine: '#35543f', leaf: '#557d49', air: '#ffe48f' },
  autumn: { haze: '#a55d5a', lit: '#9d6f70', shade: '#6f4c5b', cap: '#fbe6d2', mid: '#96683f', near: '#b98746', path: '#e4c18d', pine: '#4a5540', leaf: '#cf6b32', air: '#e8843c' },
};

/** Summits, back to front: x, y, half the width at the foot, and how far down the snow comes. */
const PEAKS: [number, number, number, number][] = [
  [80, 78, 170, 0.34], [330, 66, 180, 0.36], [1130, 60, 190, 0.36], [700, 104, 130, 0.3], [205, 104, 130, 0.28], [975, 82, 160, 0.34], [520, 44, 190, 0.38], [430, 98, 120, 0.28], [622, 100, 110, 0.28],
];
const FOOT = 200;

function Peak({ at: [x, y, w, snow], c }: { at: [number, number, number, number]; c: (typeof COLORS)[Season] }) {
  const h = FOOT - y;
  /** A point `down` the mountain (0 to 1), `out` toward its edge (-1 to 1). */
  const pt = (out: number, down: number) => `${(x + out * w * down).toFixed(1)} ${(y + h * down).toFixed(1)}`;
  const ridge = [pt(0.2, 0.2), pt(-0.12, 0.38), pt(0.16, 0.6), pt(0.02, 1)].join('L');
  return (
    <>
      <path d={`M${x} ${y}L${pt(-0.82, 0.3)}L${pt(-0.94, 0.42)}L${pt(-0.9, 0.7)}L${pt(-1, 1)}L${pt(1, 1)}L${pt(0.92, 0.66)}L${pt(0.96, 0.44)}L${pt(0.84, 0.26)}Z`} fill={c.lit} />
      <path d={`M${x} ${y}L${ridge}L${pt(1, 1)}L${pt(0.92, 0.66)}L${pt(0.96, 0.44)}L${pt(0.84, 0.26)}Z`} fill={c.shade} />
      <path
        d={`M${x} ${y}L${pt(-0.82, snow * 0.8)}L${pt(-0.52, snow * 0.72)}L${pt(-0.42, snow * 1.15)}L${pt(-0.14, snow * 0.8)}L${pt(0.08, snow * 1.25)}L${pt(0.34, snow * 0.76)}L${pt(0.56, snow)}L${pt(0.84, snow * 0.7)}Z`}
        fill={c.cap}
      />
      {/* The snow's own shaded side. */}
      <path d={`M${x} ${y}L${pt(0.2, 0.2)}L${pt(0.08, snow * 1.25)}L${pt(0.34, snow * 0.76)}L${pt(0.56, snow)}L${pt(0.84, snow * 0.7)}Z`} fill={c.shade} opacity="0.35" />
    </>
  );
}

/** Down both sides of the path, from the cabin door outward. */
const LANTERNS: [number, number][] = [
  [668, 208], [606, 212], [676, 228], [588, 234], [664, 250], [560, 226], [712, 216], [520, 232], [752, 230], [478, 222], [796, 216], [434, 234], [840, 230],
];
/** Lights in the foothills: the rest of a year. */
const FAR: [number, number][] = Array.from({ length: 40 }, (_, i) => [350 + ((i * 197) % 500), 180 + ((i * 37) % 14)]);

const PINES: [number, number, number][] = [
  [505, 190, 1.15], [470, 198, 0.9], [535, 184, 0.8], [772, 188, 1.1], [806, 194, 0.85], [250, 200, 1.2], [215, 206, 0.9], [960, 196, 1.25], [1000, 204, 0.95], [90, 208, 1.1], [1120, 206, 1.15],
];
const LEAFY: [number, number, number][] = [[430, 200, 1], [846, 198, 1.05], [310, 206, 0.9], [905, 206, 0.85], [150, 208, 1.1], [1060, 208, 1]];
/** Snow, petals, fireflies or leaves, depending on the season: where each one starts. */
const AIR: [number, number][] = Array.from({ length: 26 }, (_, i) => [330 + ((i * 211) % 560), 40 + ((i * 83) % 200)]);
/** The treeline where the foothills meet the mountains. */
const TREELINE = Array.from({ length: 74 }, (_, i) => [i * 16.5, 182 + 5 * Math.sin(i * 0.55) + ((i * 7) % 5), 11 + ((i * 5) % 9)] as const);
const STARS: [number, number][] = Array.from({ length: 46 }, (_, i) => [(i * 263 + 41) % 1200, (i * 71 + 9) % 118]);

function Drawing({ season, lights }: { season: Season; lights: number }) {
  const c = COLORS[season];
  const snow = season === 'winter';
  return (
    <svg viewBox="0 0 1200 296" preserveAspectRatio="xMidYMax slice" aria-hidden className="sky block h-50 w-full sm:h-[max(18rem,22vw)]">
      <defs>
        <radialGradient id="glow">
          <stop offset="0" stopColor="#ffd98a" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#ffc061" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
        {/* Moonlight: everything darker, and less so in blue. */}
        <filter id="night" colorInterpolationFilters="sRGB">
          <feColorMatrix values="0.4 0 0 0 0  0 0.46 0 0 0  0 0 0.66 0 0.03  0 0 0 1 0" />
        </filter>
        <radialGradient id="mist">
          <stop offset="0" stopColor="#fff0e2" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff0e2" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g fill="#fff3df" opacity="var(--stars)">
        {STARS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 5 ? 1 : 1.7} />)}
      </g>
      {/* Long thin clouds, catching the last light. */}
      <g fill="var(--cloud)">
        <path d="M640 40Q720 30 800 38T940 36Q860 48 780 46T640 40Z" />
        <path d="M330 26Q390 18 450 25T540 24Q480 33 430 32T330 26Z" />
        <path d="M840 66Q900 58 960 64T1060 62Q990 73 930 71T840 66Z" />
        <path d="M120 48Q190 40 250 47T340 46Q270 56 210 54T120 48Z" />
      </g>
      <g className="orb">
        <circle cx="806" cy="122" r="92" fill="url(#glow)" className="halo" />
        <circle cx="806" cy="122" r="24" fill="var(--orb)" />
      </g>

      {/* .land dims at night; the cabin and the lights don't. */}
      <g className="land">
      <path d="M0 150L70 122 130 140 200 108 262 132 330 112 400 138 470 116 540 140 610 124 680 146 750 134 820 152 890 126 950 140 1020 104 1090 134 1150 116 1200 136V230H0Z" fill={c.haze} opacity="0.7" />
      {PEAKS.map((at) => <Peak key={at[0]} at={at} c={c} />)}
      <path d={TREELINE.map(([x, y, h]) => `M${x} ${y - h}l5.5 ${h + 14}h-11z`).join('')} fill={c.pine} opacity="0.75" />
      <path d="M0 190Q160 172 330 186T640 180T900 184T1200 176V296H0Z" fill={c.mid} />
      <path d="M0 208Q200 182 420 194T760 186T1200 204V296H0Z" fill={c.near} />
      <path d="M632 190Q650 202 618 214T600 252T560 296H640Q628 266 652 244T662 210Q656 200 644 190Z" fill={c.path} />

      {LEAFY.map(([x, y, s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
          <path d="M-2 0V-22M0-10L9-20M0-14L-8-23" stroke="#5a3d35" strokeWidth="3.5" strokeLinecap="round" />
          {c.leaf && <path d="M0-52C13-52 19-42 17-34C25-28 19-15 8-17C2-12-8-12-12-17C-23-17-25-28-17-34C-20-43-12-52 0-52Z" fill={c.leaf} />}
        </g>
      ))}
      {PINES.map(([x, y, s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
          <path d="M-2.5 0h5v-8h-5z" fill="#5a3d35" />
          <path d="M0-58 13-34H7L18-18H10L21-4H-21L-10-18H-18L-7-34H-13Z" fill={c.pine} strokeLinejoin="round" stroke={c.pine} strokeWidth="3" />
          {snow && <path d="M0-59 8-44Q3-47 0-43Q-4-47-8-44ZM-13-33Q-6-37 0-32Q6-37 13-33L7-34 0-38-7-34Z" fill="#fff8f0" />}
        </g>
      ))}

      </g>

      {/* Mist lying in the valley. */}
      <g fill="url(#mist)" className="mist">
        <ellipse cx="420" cy="186" rx="330" ry="17" />
        <ellipse cx="900" cy="182" rx="360" ry="16" />
      </g>

      {FAR.slice(0, Math.max(0, lights - LANTERNS.length)).map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle r="7" fill="url(#glow)" />
          <rect x="-1.5" y="-1.5" width="3" height="3" rx="0.8" fill="#ffe2a0" />
        </g>
      ))}

      {/* Window light spilling out onto the ground. */}
      <ellipse cx="638" cy="200" rx="92" ry="20" fill="url(#glow)" className="lamp" />
      <g transform="translate(638 192)">
        <path className="smoke" d="M22-54C14-62 32-68 24-78C17-87 33-92 27-104" fill="none" stroke="#fff3df" strokeOpacity="0.5" strokeWidth="6" strokeLinecap="round" />
        <path d="M17-54h10v20H17z" fill="#7c4a41" />
        <path d="M-34-30H34V0H-34Z" fill="#7a4a35" />
        <path d="M-34-22H34M-34-14H34M-34-6H34" stroke="#5f3728" strokeWidth="1.5" />
        <path d="M-42-28 0-56 42-28Z" fill={snow ? '#fff8f0' : '#4b2a2f'} stroke={snow ? '#fff8f0' : '#4b2a2f'} strokeWidth="4" strokeLinejoin="round" />
        <path d="M-5 0V-19Q0-23 5-19V0Z" fill="#42242a" />
        <g className="lamp">
          <circle cx="-20" cy="-14" r="24" fill="url(#glow)" />
          <circle cx="21" cy="-14" r="24" fill="url(#glow)" />
        </g>
        <rect x="-26" y="-20" width="12" height="12" rx="1.5" fill="#ffd98a" />
        <rect x="15" y="-20" width="12" height="12" rx="1.5" fill="#ffd98a" />
        <path d="M-20-20v12M-26-14h12M21-20v12M15-14h12" stroke="#7a4a35" strokeWidth="1.5" />
      </g>

      {LANTERNS.slice(0, lights).map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <circle cy="-13" r="17" fill="url(#glow)" className="lamp" />
          <path d="M0 2V-9" stroke="#42242a" strokeWidth="2" strokeLinecap="round" />
          <rect x="-3.5" y="-18" width="7" height="9" rx="2" fill="#ffe2a0" stroke="#42242a" strokeWidth="1.3" />
        </g>
      ))}

      <g className={`air air-${season}`} fill={c.air}>
        {AIR.map(([x, y], i) => {
          // Each one on its own clock, already under way when the page opens.
          const when = { animationDelay: `${-((i * 37) % 160) / 10}s`, animationDuration: `${11 + ((i * 5) % 9)}s` };
          return season === 'winter' || season === 'summer' ? (
            <circle key={i} cx={x} cy={season === 'summer' ? 190 + (y % 60) : y} r={season === 'summer' ? 1.7 : 1.1 + (i % 3) * 0.5} style={when} />
          ) : i % 2 ? (
            <ellipse key={i} cx={x} cy={y} rx="3" ry="1.6" style={when} />
          ) : null;
        })}
      </g>
    </svg>
  );
}

export function Scene({ today, lights = 0, wide, children }: { today: string; lights?: number; wide?: boolean; children?: ReactNode }) {
  return (
    <div className="bg-header text-header-foreground overflow-hidden">
      {children && <Container wide={wide} className="pt-6 pb-1 sm:pt-10">{children}</Container>}
      <Drawing season={seasonOf(today)} lights={lights} />
    </div>
  );
}

/** What each page's writing sits on: a paper patch that overlaps the bottom of the scene. */
export function Patch({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`bg-card stitched shadow-lifted min-w-0 rounded-xl px-5 py-7 sm:px-10 sm:py-10 ${className}`}>{children}</div>;
}
