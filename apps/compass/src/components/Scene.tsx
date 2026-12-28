/**
 * The top of every page: a cabin in the hills, at dusk (or at night in dark mode), dressed
 * for the season. Each week that moved the theme along is a light: lanterns down the path
 * first, then windows in the far hills. Lights only ever get added; nothing shows where
 * one isn't.
 *
 * The title sits on the plain sky above the drawing, so it's readable in any season.
 */
import { Container } from '@webecke/ui';
import type { ReactNode } from 'react';

type Season = 'winter' | 'spring' | 'summer' | 'autumn';
const seasonOf = (today: string): Season => (['winter', 'spring', 'summer', 'autumn'] as const)[Math.floor((Number(today.slice(5, 7)) % 12) / 3)]!;

/** Hills from far to near, the path, evergreens, and the leafy trees (none in winter). */
const COLORS: Record<Season, { far: string; mid: string; near: string; path: string; pine: string; leaf: string | null }> = {
  winter: { far: '#a98a9c', mid: '#cdb9c6', near: '#f1e7e6', path: '#d9c3bf', pine: '#3d4f4c', leaf: null },
  spring: { far: '#8f7280', mid: '#7f8a63', near: '#93a467', path: '#dcbf94', pine: '#45604a', leaf: '#f0b3b0' },
  summer: { far: '#7d6a78', mid: '#5f7a58', near: '#7a9258', path: '#d9bb8c', pine: '#35543f', leaf: '#557d49' },
  autumn: { far: '#8a6270', mid: '#96683f', near: '#b98746', path: '#e4c18d', pine: '#4a5540', leaf: '#cf6b32' },
};

/** Down both sides of the path, from the cabin door outward. */
const LANTERNS: [number, number][] = [
  [668, 208], [606, 212], [676, 228], [588, 234], [664, 250], [560, 226], [712, 216], [520, 232], [752, 230], [478, 222], [796, 216], [434, 234], [840, 230],
];
/** Lights in the far and middle hills: the rest of a year. */
const FAR: [number, number][] = Array.from({ length: 40 }, (_, i) => [350 + ((i * 197) % 500), 152 + ((i * 37) % 26)]);

const PINES: [number, number, number][] = [
  [505, 190, 1.15], [470, 198, 0.9], [535, 184, 0.8], [772, 188, 1.1], [806, 194, 0.85], [250, 200, 1.2], [215, 206, 0.9], [960, 196, 1.25], [1000, 204, 0.95], [90, 208, 1.1], [1120, 206, 1.15],
];
const LEAFY: [number, number, number][] = [[430, 200, 1], [846, 198, 1.05], [310, 206, 0.9], [905, 206, 0.85], [150, 208, 1.1], [1060, 208, 1]];
const STARS: [number, number][] = Array.from({ length: 46 }, (_, i) => [(i * 263 + 41) % 1200, (i * 71 + 9) % 118]);

function Drawing({ season, lights }: { season: Season; lights: number }) {
  const c = COLORS[season];
  const snow = season === 'winter';
  return (
    <svg viewBox="0 0 1200 296" preserveAspectRatio="xMidYMax slice" aria-hidden className="sky block h-50 w-full sm:h-72">
      <defs>
        <radialGradient id="glow">
          <stop offset="0" stopColor="#ffd98a" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#ffc061" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g fill="#fff3df" opacity="var(--stars)">
        {STARS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 5 ? 1 : 1.7} />)}
      </g>
      <circle cx="800" cy="112" r="62" fill="url(#glow)" />
      <circle cx="800" cy="112" r="22" fill="var(--orb)" />

      {/* .land dims at night; the cabin and the lights don't. */}
      <g className="land">
      <path d="M0 158Q110 112 240 148T480 140T700 146T930 128T1200 150V296H0Z" fill={c.far} />
      <path d="M0 182Q160 146 330 176T640 168T900 172T1200 164V296H0Z" fill={c.mid} />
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

      {FAR.slice(0, Math.max(0, lights - LANTERNS.length)).map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle r="7" fill="url(#glow)" />
          <rect x="-1.5" y="-1.5" width="3" height="3" rx="0.8" fill="#ffe2a0" />
        </g>
      ))}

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
