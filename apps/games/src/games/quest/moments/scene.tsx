/**
 * The scene behind the full-screen moments, by map: Goat Mountain at dusk, Treasure Isles at
 * sunset over the sea, Star Station hanging in space. The TV says which map is on
 * (`MomentScene`); `MomentFrame` (parts.tsx) draws its sky and its foreground. Shapes only,
 * in a 1600 × 420 strip along the bottom of the screen; the sky is CSS (`quest-m-*` in
 * src/styles.css).
 */
import { cn } from '@webecke/ui';
import { createContext, useContext } from 'react';
import type { MapId } from '../../../../shared/quest/map';

/** Which map the moments are on. Goat Mountain when nothing says. */
export const MomentScene = createContext<MapId>('mountain');
export const useMomentScene = () => useContext(MomentScene);

/** The sky's class for a map: calm, or hot (the last rounds, a Box). */
export function skyClass(map: MapId, hot?: boolean): string {
  if (map === 'isles') return hot ? 'quest-m-sea quest-sea-hot' : 'quest-m-sea';
  if (map === 'station') return hot ? 'quest-m-space quest-space-hot' : 'quest-m-space';
  return hot ? 'quest-m-sky quest-sky-hot' : 'quest-m-sky';
}

const STRIP = 'quest-mountains pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[52%] w-full';

/** A palm tree, its foot at (0, 0), about 120 tall. */
function Palm({ x, y, s = 1, flip }: { x: number; y: number; s?: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <path d="M0 0C-6 -40 -2 -80 18 -112" fill="none" stroke="#2a1630" strokeWidth="9" strokeLinecap="round" />
      <g fill="#1f1233">
        <path d="M18 -112C-6 -126 -40 -118 -54 -94C-32 -106 -8 -106 18 -112Z" />
        <path d="M18 -112C42 -130 76 -124 88 -98C64 -110 40 -110 18 -112Z" />
        <path d="M18 -112C10 -138 -8 -152 -32 -150C-12 -138 2 -126 18 -112Z" />
        <path d="M18 -112C32 -138 54 -148 74 -142C54 -134 36 -126 18 -112Z" />
        <path d="M18 -112C8 -96 -8 -74 -12 -56C2 -76 12 -92 18 -112Z" />
        <path d="M18 -112C34 -96 44 -74 44 -56C34 -76 26 -92 18 -112Z" />
      </g>
    </g>
  );
}

/** Treasure Isles at sunset: the sea, far islands, the sun with Skull Island and the pirate ship (`peak`), and a beach with palms in front. */
function Isles({ peak, className }: { peak: boolean; className?: string }) {
  return (
    <svg className={cn(STRIP, className)} viewBox="0 0 1600 420" preserveAspectRatio="xMidYMax slice" aria-hidden>
      {/* The sun going down (left out behind a busy card, so its words stay clear). */}
      {peak && (
        <>
          <circle cx="800" cy="196" r="96" fill="#ffd27a" opacity="0.9" />
          <circle cx="800" cy="196" r="140" fill="#ffd27a" opacity="0.18" />
        </>
      )}
      {/* The sea, and the sun's path on it. */}
      <rect x="0" y="196" width="1600" height="224" fill="#2a4f86" />
      <rect x="0" y="196" width="1600" height="40" fill="#e98a6a" opacity="0.45" />
      {peak && (
        <g fill="#ffd27a" opacity="0.7">
          {[214, 236, 258, 282, 308].map((y, i) => (
            <rect key={y} x={800 - (60 - i * 6)} y={y} width={(60 - i * 6) * 2} height="5" rx="2.5" opacity={1 - i * 0.15} />
          ))}
        </g>
      )}
      <g stroke="#9fd0ff" strokeWidth="3" strokeLinecap="round" opacity="0.35" fill="none">
        {[
          [160, 250],
          [420, 290],
          [1180, 270],
          [1420, 300],
          [300, 340],
          [1300, 350],
        ].map(([x, y]) => (
          <path key={x} d={`M${x! - 30} ${y}q15 -8 30 0q15 -8 30 0`} />
        ))}
      </g>
      {/* Far islands on the horizon. */}
      <g fill="#3b2a5c" opacity="0.8">
        <path d="M60 200C120 168 200 166 260 200Z" />
        <path d="M1240 200C1300 160 1420 158 1500 200Z" />
        <path d="M430 200C460 186 500 186 520 200Z" />
      </g>
      {peak && (
        <g>
          {/* Skull Island, a rock like a goat's skull, with palms. */}
          <path d="M600 300C590 240 640 196 720 194C800 192 850 236 846 290L860 300Z" fill="#2d1d46" />
          <path d="M600 300C590 240 640 196 720 194C680 210 650 250 660 300Z" fill="#4a3168" />
          <path d="M680 236C688 222 706 222 710 236C712 248 690 252 680 236ZM752 236C756 222 776 222 780 236C782 248 760 252 752 236Z" fill="#14091f" />
          <path d="M728 254L736 266L744 254Z" fill="#14091f" />
          <path d="M650 214C626 190 632 166 652 158C644 176 652 190 668 202ZM790 210C812 186 806 162 786 156C796 174 788 188 772 200Z" fill="#5c4580" />
          <Palm x={820} y={290} s={0.9} />
          <Palm x={630} y={296} s={0.75} flip />
          <path d="M560 304C640 296 820 296 900 304" stroke="#ffe0b0" strokeWidth="4" opacity="0.5" fill="none" />
          {/* The pirate ship, sailing past. */}
          <g transform="translate(1060 262)">
            <path d="M-80 0H80L66 22C30 30 -30 30 -66 22Z" fill="#26142f" />
            <path d="M-30 0V-110M24 0V-126" stroke="#26142f" strokeWidth="6" />
            <path d="M-62 -96C-40 -104 -10 -104 2 -96C6 -70 6 -46 2 -28C-10 -22 -40 -22 -62 -28C-66 -50 -66 -74 -62 -96Z" fill="#3a2246" />
            <path d="M-6 -116C10 -124 38 -124 52 -116C56 -90 56 -58 52 -34C38 -28 10 -28 -6 -34C-10 -58 -10 -90 -6 -116Z" fill="#3a2246" />
            <path d="M24 -126L50 -132L48 -112L24 -108Z" fill="#26142f" />
            <path d="M-88 30C-40 40 40 40 88 30" stroke="#ffe0b0" strokeWidth="3" opacity="0.4" fill="none" />
          </g>
        </g>
      )}
      {/* The beach in front, with palms at the sides. */}
      <path d="M0 420L0 352C200 330 380 346 560 362C760 380 980 372 1180 352C1360 334 1500 338 1600 346L1600 420Z" fill="#3a2244" />
      <path d="M0 360C200 338 380 354 560 370C760 388 980 380 1180 360C1360 342 1500 346 1600 354" stroke="#ffd9a0" strokeWidth="4" opacity="0.35" fill="none" />
      <Palm x={90} y={372} s={1.3} />
      <Palm x={200} y={366} s={1} flip />
      <Palm x={1440} y={360} s={1.25} flip />
      <Palm x={1530} y={364} s={0.95} />
    </svg>
  );
}

/** Star Station: a ringed planet, the station with its modules and solar wings (`peak`), and the deck's edge in front with its lights. */
function Station({ peak, className }: { peak: boolean; className?: string }) {
  return (
    <svg className={cn(STRIP, className)} viewBox="0 0 1600 420" preserveAspectRatio="xMidYMax slice" aria-hidden>
      {/* The planet, low on the left, its ring passing behind it and in front, and a small moon. */}
      <g>
        <path d="M-40 300A300 54 0 0 1 560 300" fill="none" stroke="#f9c88f" strokeWidth="12" opacity="0.45" transform="rotate(-10 260 300)" />
        <circle cx="260" cy="300" r="190" fill="#c0607a" />
        <path d="M70 300C70 196 156 110 260 110C190 150 150 220 156 300C162 380 210 440 260 490C156 490 70 404 70 300Z" fill="#7a3366" opacity="0.6" />
        <path d="M100 250C180 236 320 238 430 256M90 320C190 306 330 308 440 326" stroke="#ffe0d0" strokeWidth="16" opacity="0.15" fill="none" />
        <path d="M560 300A300 54 0 0 1 -40 300" fill="none" stroke="#f9c88f" strokeWidth="12" opacity="0.7" transform="rotate(-10 260 300)" />
      </g>
      <circle cx="1400" cy="110" r="34" fill="#7dd3fc" opacity="0.85" />
      <circle cx="1390" cy="100" r="8" fill="#e0f2fe" opacity="0.6" />
      {peak && (
        <g>
          {/* Solar wings. */}
          <g fill="#2b3f8a" stroke="#0b1030" strokeWidth="3">
            <rect x="430" y="150" width="120" height="70" rx="4" />
            <rect x="560" y="150" width="120" height="70" rx="4" />
            <rect x="920" y="150" width="120" height="70" rx="4" />
            <rect x="1050" y="150" width="120" height="70" rx="4" />
          </g>
          <path d="M680 186H920" stroke="#5b6b86" strokeWidth="10" />
          {/* The station: a hub with a glowing window ring, and modules either side. */}
          <g>
            <rect x="660" y="214" width="280" height="64" rx="28" fill="#4d5b70" stroke="#0b1030" strokeWidth="3" />
            <circle cx="800" cy="200" r="78" fill="#6b7b92" stroke="#0b1030" strokeWidth="3" />
            <circle cx="800" cy="200" r="54" fill="#1b2434" />
            <circle cx="800" cy="200" r="54" fill="none" stroke="#7ee7ff" strokeWidth="6" strokeDasharray="10 10" opacity="0.8" />
            <circle cx="800" cy="200" r="26" fill="#a5f3fc" opacity="0.7" />
            <path d="M800 122V70" stroke="#94a3b8" strokeWidth="5" />
            <circle cx="800" cy="66" r="7" fill="#ef4444" />
            <g fill="#ffd27a">
              {[690, 720, 750, 850, 880, 910].map((x) => (
                <rect key={x} x={x} y="240" width="14" height="10" rx="2" />
              ))}
            </g>
          </g>
          {/* A shuttle coming in. */}
          <g transform="translate(1240 250) rotate(-12)">
            <path d="M-40 0C-40 -16 10 -22 40 -12V8C10 14 -40 12 -40 0Z" fill="#cbd5e1" stroke="#0b1030" strokeWidth="2" />
            <path d="M-40 0C-40 -8 -30 -12 -22 -12L-18 0Z" fill="#7dd3fc" />
            <path d="M40 -6H70" stroke="#7ee7ff" strokeWidth="6" strokeLinecap="round" opacity="0.7" />
          </g>
        </g>
      )}
      {/* The deck's edge in front: a hull with lights along it. */}
      <path d="M0 420L0 350H1600V420Z" fill="#141a33" />
      <path d="M0 350H1600" stroke="#5b6b86" strokeWidth="6" />
      <g fill="#7ee7ff">
        {Array.from({ length: 20 }, (_, i) => (
          <circle key={i} cx={40 + i * 80} cy="368" r="4" opacity={i % 3 === 0 ? 1 : 0.5} />
        ))}
      </g>
      <g fill="#1d2540" stroke="#0b1030" strokeWidth="2">
        <rect x="120" y="318" width="120" height="34" rx="6" />
        <rect x="1360" y="318" width="140" height="34" rx="6" />
      </g>
    </svg>
  );
}

/** The foreground of a map's scene, for the Isles and the Station (Goat Mountain's is `Mountains`, parts.tsx). */
export function SceneFront({ map, peak, className }: { map: 'isles' | 'station'; peak: boolean; className?: string }) {
  return map === 'isles' ? <Isles peak={peak} className={className} /> : <Station peak={peak} className={className} />;
}
