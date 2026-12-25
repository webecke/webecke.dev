/**
 * Star Station's scene, behind the corridors and the spaces: a station of modules hanging
 * in deep space. Between the corridors sit six modules seen through their glass roofs
 * (the crew's bunks, the reactor, the greenhouse beds, a cargo bay stacked with Boxes,
 * the lab and the control room), with solar wings, a dish and a docked shuttle outside,
 * a ringed planet and a nebula far behind, and stars that twinkle. Drawn in map units
 * (1600 × 900), shapes only.
 */
import { memo, type ReactNode } from 'react';
import { MAP_H, MAP_W } from '../../../../shared/quest/map';
import { useBoardIds } from './ids';
import { n1, seeded } from './seeded';

/** Where the corridors run: the station's columns and rows (Star Station's airlocks). */
export const STATION_X = [160, 520, 880, 1240] as const;
export const STATION_Y = [270, 530, 790] as const;

/** Stars: [x, y, r, twinkles]. */
const STARS: [number, number, number, boolean][] = (() => {
  const rnd = seeded(2024);
  const out: [number, number, number, boolean][] = [];
  for (let i = 0; i < 260; i++) out.push([n1(rnd() * MAP_W), n1(rnd() * MAP_H), n1(0.6 + rnd() * rnd() * 2.4), rnd() < 0.12]);
  return out;
})();

/** A module's box inside the cell between two columns and two rows. */
function cell(c: number, r: number, inset = 40) {
  const x0 = STATION_X[c]! + inset;
  const y0 = STATION_Y[r]! + inset;
  return { x: x0, y: y0, w: STATION_X[c + 1]! - STATION_X[c]! - 2 * inset, h: STATION_Y[r + 1]! - STATION_Y[r]! - 2 * inset };
}

/** A module: a steel frame with a glass roof, what's inside drawn by `children` in its own units (0,0 its top left). */
function Module({ c, r, children, tint }: { c: number; r: number; children: ReactNode; tint: string }) {
  const { url } = useBoardIds();
  const m = cell(c, r);
  return (
    <g transform={`translate(${m.x} ${m.y})`}>
      {/* Struts out to the corridors. */}
      <g fill="#4b5a72" stroke="#1d2737" strokeWidth="1.6">
        <rect x={m.w / 2 - 14} y={-28} width="28" height="30" rx="3" />
        <rect x={m.w / 2 - 14} y={m.h - 2} width="28" height="30" rx="3" />
        <rect x={-28} y={m.h / 2 - 12} width="30" height="24" rx="3" />
        <rect x={m.w - 2} y={m.h / 2 - 12} width="30" height="24" rx="3" />
      </g>
      <rect x="-4" y="2" width={m.w + 8} height={m.h + 6} rx="26" fill="#000" opacity="0.4" />
      <rect width={m.w} height={m.h} rx="24" fill={url('hull')} stroke="#1d2737" strokeWidth="2.4" />
      <rect x="10" y="10" width={m.w - 20} height={m.h - 20} rx="16" fill={tint} />
      <g>{children}</g>
      {/* The glass roof: a sheen and its frame. */}
      <rect x="10" y="10" width={m.w - 20} height={m.h - 20} rx="16" fill={url('glass')} />
      <path d={`M${m.w / 2} 10V${m.h - 10}M10 ${m.h / 2}H${m.w - 10}`} stroke="#9fb0c8" strokeOpacity="0.35" strokeWidth="2" />
      <rect x="10" y="10" width={m.w - 20} height={m.h - 20} rx="16" fill="none" stroke="#c7d4e6" strokeWidth="2" opacity="0.7" />
      {/* Little lights on the frame. */}
      <g fill="#7ee7ff" className="qb-blink">
        <circle cx="18" cy="5" r="2.4" />
        <circle cx={m.w - 18} cy={m.h - 5} r="2.4" />
      </g>
    </g>
  );
}

const W = cell(0, 0).w;
const H = cell(0, 0).h;

/** The crew's bunks: beds with blankets in a row, and lockers. */
function Bunks() {
  const colors = ['#f87171', '#60a5fa', '#fbbf24', '#34d399'];
  return (
    <g>
      {colors.map((c, i) => (
        <g key={c} transform={`translate(${30 + i * 58} 30)`}>
          <rect width="44" height="76" rx="8" fill="#e2e8f0" stroke="#475569" strokeWidth="1.6" />
          <rect x="4" y="28" width="36" height="44" rx="6" fill={c} />
          <rect x="8" y="6" width="28" height="16" rx="6" fill="#fff" stroke="#94a3b8" strokeWidth="1.2" />
        </g>
      ))}
      <g fill="#64748b" stroke="#334155" strokeWidth="1.4">
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x={30 + i * 46} y={H - 54} width="38" height="28" rx="4" />
        ))}
      </g>
      <g fill="#cbd5e1">
        {[0, 1, 2, 3, 4].map((i) => (
          <circle key={i} cx={62 + i * 46} cy={H - 40} r="2.4" />
        ))}
      </g>
    </g>
  );
}

/** The reactor: a glowing core in a spinning ring, with hazard stripes round it. */
function Reactor() {
  const { url } = useBoardIds();
  const cx = W / 2;
  const cy = H / 2;
  return (
    <g>
      <circle cx={cx} cy={cy} r="70" fill="none" stroke="#facc15" strokeWidth="10" strokeDasharray="12 12" opacity="0.85" />
      <circle cx={cx} cy={cy} r="70" fill="none" stroke="#111827" strokeWidth="10" strokeDasharray="12 12" strokeDashoffset="12" opacity="0.85" />
      <circle cx={cx} cy={cy} r="58" fill={url('core')} />
      <g className="qb-spin" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
        <ellipse cx={cx} cy={cy} rx="52" ry="18" fill="none" stroke="#a5f3fc" strokeWidth="3" opacity="0.8" />
        <ellipse cx={cx} cy={cy} rx="18" ry="52" fill="none" stroke="#a5f3fc" strokeWidth="3" opacity="0.6" />
      </g>
      <circle cx={cx} cy={cy} r="16" fill="#f0fdff" />
      {[[-110, -40], [110, -40], [-110, 40], [110, 40]].map(([dx, dy]) => (
        <rect key={`${dx}${dy}`} x={cx + dx! - 18} y={cy + dy! - 14} width="36" height="28" rx="5" fill="#334155" stroke="#0f172a" strokeWidth="1.4" />
      ))}
      {[[-110, -40], [110, -40], [-110, 40], [110, 40]].map(([dx, dy], i) => (
        <rect key={i} x={cx + dx! - 12} y={cy + dy! - 8} width="24" height="10" rx="2" fill={i % 2 ? '#34d399' : '#38bdf8'} />
      ))}
    </g>
  );
}

/** The greenhouse beds: rows of leafy plants under grow lights. */
function Greenhouse() {
  return (
    <g>
      {[0, 1, 2].map((row) => (
        <g key={row} transform={`translate(26 ${28 + row * 48})`}>
          <rect width={W - 52} height="34" rx="8" fill="#5b3a22" stroke="#2c1a0e" strokeWidth="1.4" />
          {Array.from({ length: 8 }, (_, i) => (
            <g key={i} transform={`translate(${16 + i * ((W - 84) / 7)} 17)`}>
              <circle r="11" fill="#2f8f46" />
              <circle cx="-4" cy="-4" r="6" fill="#57c26a" />
              {i % 3 === 0 && <circle cx="5" cy="3" r="3" fill="#f87171" />}
            </g>
          ))}
        </g>
      ))}
    </g>
  );
}

/** The cargo bay: plain brown shipping Boxes stacked on pallets (it's where they come from). */
function Cargo() {
  const crate = (x: number, y: number, s: number, k: number) => (
    <g key={k} transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-20" y="-20" width="40" height="40" rx="3" fill="#c98b4a" stroke="#6b4423" strokeWidth="2" />
      <path d="M-20 -3H20" stroke="#e8c48a" strokeWidth="6" />
      <path d="M0 -20V20" stroke="#a8703c" strokeWidth="1.6" />
    </g>
  );
  return (
    <g>
      <rect x="24" y="24" width={W - 48} height={H - 48} rx="10" fill="none" stroke="#facc15" strokeWidth="4" strokeDasharray="14 10" opacity="0.6" />
      {[
        [60, 60, 1.1],
        [108, 60, 1.1],
        [60, 108, 1.1],
        [190, 70, 0.9],
        [228, 70, 0.9],
        [210, 116, 1.2],
        [100, 150, 0.8],
      ].map(([x, y, s], i) => crate(x!, y!, s!, i))}
      <g transform={`translate(${W - 46} ${H - 50})`}>
        <rect x="-18" y="-10" width="36" height="22" rx="4" fill="#f59e0b" stroke="#78350f" strokeWidth="1.6" />
        <path d="M-18 12H18" stroke="#78350f" strokeWidth="2" />
        <circle cx="-10" cy="14" r="5" fill="#1f2937" />
        <circle cx="10" cy="14" r="5" fill="#1f2937" />
        <path d="M18 -6H30M18 4H30" stroke="#94a3b8" strokeWidth="3" />
      </g>
    </g>
  );
}

/** The lab: benches with flasks bubbling, and a big screen. */
function Lab() {
  const flask = (x: number, c: string) => (
    <g key={x} transform={`translate(${x} 92)`}>
      <path d="M-5 -26V-12L-16 10C-18 14 -16 16 -12 16H12C16 16 18 14 16 10L5 -12V-26Z" fill="#e0f2fe" stroke="#334155" strokeWidth="1.6" />
      <path d="M-11 4H11L15 11C16 14 14 15 12 15H-12C-14 15 -16 14 -15 11Z" fill={c} />
      <circle cx="-2" cy="-2" r="2.4" fill={c} opacity="0.7" className="qb-bubble" />
    </g>
  );
  return (
    <g>
      <rect x="28" y="70" width={W - 56} height="46" rx="8" fill="#94a3b8" stroke="#334155" strokeWidth="1.6" />
      {flask(70, '#a78bfa')}
      {flask(130, '#34d399')}
      {flask(190, '#f472b6')}
      {flask(250, '#38bdf8')}
      <rect x="40" y="22" width={W - 80} height="34" rx="6" fill="#0f172a" stroke="#334155" strokeWidth="1.6" />
      <path d="M52 44l14 -10l12 6l16 -12l14 8l18 -6" stroke="#34d399" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <g fill="#38bdf8">
        <rect x={W - 110} y="32" width="12" height="16" rx="2" />
        <rect x={W - 92} y="28" width="12" height="20" rx="2" />
        <rect x={W - 74} y="36" width="12" height="12" rx="2" />
      </g>
    </g>
  );
}

/** The control room: a curved desk of consoles and screens. */
function Controls() {
  return (
    <g>
      <path d={`M30 ${H - 30}C30 40 ${W - 30} 40 ${W - 30} ${H - 30}`} fill="none" stroke="#334155" strokeWidth="34" strokeLinecap="round" />
      <path d={`M30 ${H - 30}C30 40 ${W - 30} 40 ${W - 30} ${H - 30}`} fill="none" stroke="#64748b" strokeWidth="24" strokeLinecap="round" />
      {[0.12, 0.3, 0.5, 0.7, 0.88].map((t, i) => {
        const x = 30 + (W - 60) * t;
        const y = 60 + Math.abs(t - 0.5) * 140;
        return <rect key={t} x={x - 16} y={y - 8} width="32" height="14" rx="3" fill={['#38bdf8', '#34d399', '#f472b6', '#facc15', '#38bdf8'][i]} opacity="0.9" />;
      })}
      <circle cx={W / 2} cy={H - 52} r="16" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" />
      <circle cx={W / 2} cy={H - 52} r="7" fill="#ef4444" />
    </g>
  );
}

/** A solar wing: panels on a boom, `dir` 1 to the right, -1 to the left. */
function SolarWing({ x, y, dir }: { x: number; y: number; dir: 1 | -1 }) {
  const { url } = useBoardIds();
  return (
    <g transform={`translate(${x} ${y}) scale(${dir} 1)`}>
      <rect x="0" y="-6" width="60" height="12" fill="#64748b" stroke="#1e293b" strokeWidth="1.4" />
      {[0, 1].map((i) => (
        <g key={i} transform={`translate(${60 + i * 92} 0)`}>
          <rect x="4" y="-70" width="84" height="140" rx="4" fill={url('solar')} stroke="#1e293b" strokeWidth="2" />
          <path d="M46 -70V70M4 -35H88M4 0H88M4 35H88" stroke="#93c5fd" strokeOpacity="0.45" strokeWidth="1.4" />
        </g>
      ))}
    </g>
  );
}

export const StationBackdrop = memo(function StationBackdrop() {
  const { id, url } = useBoardIds();
  return (
    <g aria-hidden>
      <defs>
        <linearGradient id={id('space')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0b1030" />
          <stop offset="0.55" stopColor="#141a46" />
          <stop offset="1" stopColor="#24124a" />
        </linearGradient>
        <radialGradient id={id('nebula-a')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#c026d3" stopOpacity="0.45" />
          <stop offset="1" stopColor="#c026d3" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id('nebula-b')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#06b6d4" stopOpacity="0.35" />
          <stop offset="1" stopColor="#06b6d4" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id('planet')} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ffd9a8" />
          <stop offset="0.45" stopColor="#f08a5d" />
          <stop offset="1" stopColor="#5b2a5e" />
        </radialGradient>
        <radialGradient id={id('moon')} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#e0f2fe" />
          <stop offset="0.6" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#1e3a8a" />
        </radialGradient>
        <linearGradient id={id('hull')} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#c3cfdd" />
          <stop offset="0.5" stopColor="#8494aa" />
          <stop offset="1" stopColor="#4d5b70" />
        </linearGradient>
        <linearGradient id={id('glass')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e0f2fe" stopOpacity="0.32" />
          <stop offset="0.35" stopColor="#e0f2fe" stopOpacity="0.05" />
          <stop offset="0.5" stopColor="#e0f2fe" stopOpacity="0.16" />
          <stop offset="0.6" stopColor="#e0f2fe" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={id('core')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#f0fdff" />
          <stop offset="0.35" stopColor="#67e8f9" />
          <stop offset="0.75" stopColor="#0891b2" stopOpacity="0.8" />
          <stop offset="1" stopColor="#0e7490" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('solar')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b82f6" />
          <stop offset="0.5" stopColor="#1e3a8a" />
          <stop offset="1" stopColor="#312e81" />
        </linearGradient>
        <radialGradient id={id('station-vignette')} cx="0.45" cy="0.5" r="0.8">
          <stop offset="0.6" stopColor="#020617" stopOpacity="0" />
          <stop offset="1" stopColor="#020617" stopOpacity="0.5" />
        </radialGradient>
      </defs>

      {/* Deep space: the nebula, stars, a ringed planet and a small blue moon. */}
      <rect width={MAP_W} height={MAP_H} fill={url('space')} />
      <ellipse cx="1060" cy="160" rx="460" ry="220" fill={url('nebula-a')} />
      <ellipse cx="420" cy="720" rx="520" ry="260" fill={url('nebula-b')} />
      <ellipse cx="1420" cy="560" rx="300" ry="300" fill={url('nebula-a')} opacity="0.6" />
      <g fill="#fff">
        {STARS.map(([x, y, r, tw], i) => (
          <circle key={i} cx={x} cy={y} r={r} opacity={tw ? undefined : 0.75} className={tw ? 'qb-twinkle' : undefined} style={tw ? { animationDelay: `${(i % 7) * 0.6}s` } : undefined} />
        ))}
      </g>
      <g>
        <ellipse cx="1440" cy="790" rx="320" ry="64" fill="none" stroke="#f9c88f" strokeWidth="14" opacity="0.5" transform="rotate(-14 1440 790)" />
        <circle cx="1440" cy="790" r="190" fill={url('planet')} />
        <path d="M1260 760C1360 740 1520 744 1630 770M1270 820C1380 800 1520 806 1630 830" stroke="#fff3e0" strokeOpacity="0.18" strokeWidth="18" fill="none" />
        <path d="M1130 870C1300 800 1560 700 1760 690" stroke="#f9c88f" strokeWidth="14" opacity="0.55" fill="none" />
      </g>
      <circle cx="80" cy="96" r="44" fill={url('moon')} />
      <circle cx="66" cy="84" r="8" fill="#bae6fd" opacity="0.5" />
      <circle cx="94" cy="110" r="5" fill="#1e3a8a" opacity="0.4" />

      {/* Outside the station: solar wings, the dish, the shuttle at the docking bay. */}
      <SolarWing x={STATION_X[3] + 40} y={400} dir={1} />
      <SolarWing x={STATION_X[0] - 40} y={400} dir={-1} />
      <g transform="translate(680 180)" strokeLinejoin="round" strokeLinecap="round">
        <path d="M0 50V10" stroke="#64748b" strokeWidth="8" />
        <path d="M-44 0C-44 30 44 30 44 0Z" fill="#e2e8f0" stroke="#334155" strokeWidth="2" transform="rotate(-18)" />
        <path d="M0 0L24 -26" stroke="#94a3b8" strokeWidth="3" transform="rotate(-18)" />
        <circle cx="0" cy="0" r="5" fill="#ef4444" className="qb-blink" transform="rotate(-18) translate(24 -26)" />
      </g>
      <g transform="translate(70 860)" strokeLinejoin="round">
        <path d="M40 -20H90V-6H40Z" fill="#64748b" stroke="#1e293b" strokeWidth="1.6" />
        <path d="M-40 -14C-40 -34 10 -40 40 -30V0C10 6 -40 4 -40 -14Z" fill="#e2e8f0" stroke="#1e293b" strokeWidth="2" />
        <path d="M-40 -14C-40 -24 -30 -28 -20 -28L-16 -14Z" fill="#7dd3fc" stroke="#1e293b" strokeWidth="1.6" />
        <path d="M0 -36L20 -52H32L24 -32Z" fill="#ef4444" stroke="#1e293b" strokeWidth="1.6" />
        <path d="M-6 -16H30" stroke="#ef4444" strokeWidth="4" />
      </g>

      {/* The modules between the corridors. */}
      <Module c={0} r={0} tint="#334155">
        <Bunks />
      </Module>
      <Module c={1} r={0} tint="#0f172a">
        <Reactor />
      </Module>
      <Module c={2} r={0} tint="#14321f">
        <Greenhouse />
      </Module>
      <Module c={0} r={1} tint="#3f3a2e">
        <Cargo />
      </Module>
      <Module c={1} r={1} tint="#1e293b">
        <Lab />
      </Module>
      <Module c={2} r={1} tint="#172033">
        <Controls />
      </Module>

      <rect width={MAP_W} height={MAP_H} fill={url('station-vignette')} />
    </g>
  );
});
