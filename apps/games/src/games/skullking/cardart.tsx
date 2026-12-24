/**
 * A picture of each Skull King card, so you can match the guide and the setup screen to the
 * cards in your hand: the same border color, the same kind of badge in the corners and the
 * same subject as the real card, all drawn here. None of it is the publisher's art, which
 * is theirs; keep it that way.
 */
import { cn } from '@webecke/ui';
import type { ReactNode } from 'react';

const GOLD = '#e9b23c';
const INK = '#1d1a1a';
const STEEL = '#eef2f5';

/* ---------- Badges: drawn around 0,0, about 8 out ---------- */

const swords = (
  <g stroke={STEEL} strokeWidth="2.2" strokeLinecap="round">
    <path d="M-5-5L5 5M5-5L-5 5" />
    <path d="M-6 2.5L-2.5 6M6 2.5L2.5 6" stroke={GOLD} strokeWidth="1.6" />
  </g>
);
const flag = <path d="M-4.500 6.500V-6q4.500-2 9 0v7q-4.500-2-9 0" fill="#fff" stroke="#8b9bab" strokeWidth="1.200" />;
const skull = (
  <g>
    <path d="M-5-1a5 5 0 0 1 10 0c0 2-1 3-2 3.500V5h-6V2.500C-4 2-5 1-5-1z" fill={GOLD} />
    <path d="M-5-4.500l-.5-3.500 3 1.800L0-9l2.500 2.800 3-1.800-.5 3.500z" fill={GOLD} />
    <circle cx="-2" cy="-.8" r="1.300" fill={INK} />
    <circle cx="2" cy="-.8" r="1.300" fill={INK} />
  </g>
);
const shell = (
  <g stroke="#c46a4a" strokeWidth=".9">
    <path d="M0 5.500L-6.500-1a6.700 6.700 0 0 1 13 0z" fill="#ffd9c2" />
    <path d="M0 5V-5.500M0 5l-3.500-9M0 5l3.500-9" fill="none" />
  </g>
);
const tentacle = <path d="M-4 6c7 1 8-4 4-6s-3-7 2-6 3 4 1 4" fill="none" stroke="#ff9aa8" strokeWidth="2.400" strokeLinecap="round" />;
const tail = <path d="M0 6c-1-5 0-6-6-8 1-3 5-2 6 1 1-3 5-4 6-1-6 2-5 3-6 8z" fill="#fff" stroke="#7f95a3" strokeWidth=".8" />;
const coins = (
  <g fill="#ffd45e" stroke="#8a5a10" strokeWidth=".9">
    <ellipse cx="-2.500" cy="4" rx="4" ry="1.800" />
    <ellipse cx="-2.500" cy="1.500" rx="4" ry="1.800" />
    <ellipse cx="-2.500" cy="-1" rx="4" ry="1.800" />
    <ellipse cx="3.500" cy="4" rx="3.500" ry="1.600" />
  </g>
);
const knuckles = (
  <g fill="none" stroke="#f3c9d6" strokeWidth="1.700">
    <circle cx="-4.500" cy="-1" r="1.900" />
    <circle cx="-1.500" cy="-2.500" r="1.900" />
    <circle cx="1.700" cy="-2.500" r="1.900" />
    <circle cx="4.600" cy="-1" r="1.900" />
    <path d="M-5 2.500q5 4 10 0" strokeLinecap="round" />
  </g>
);
const fin = (
  <g>
    <path d="M-5 3c3-2 3-8 8-9-2 4-1 6 1 9z" fill="#2c4154" />
    <path d="M-7 4.500q2-2 3.500 0t3.500 0 3.500 0 3.500 0" fill="none" stroke="#3d8fc4" strokeWidth="1.500" />
  </g>
);
const ray = <path d="M0-5c2 2 6 1 8-1-1 5-5 6-7 7L0 8l-1-7c-2-1-6-2-7-7 2 2 6 3 8 1z" fill="#9fd3ee" />;
const cannon = (
  <g>
    <path d="M-7 3.500L2-2.500l2.500 3.700-9 6z" fill={INK} />
    <path d="M3-3l2-4 1 3 3-1-2 3 2 2-4 .5z" fill="#ffb02e" />
  </g>
);
const drowned = <path d="M0-7a2.300 2.300 0 0 1 1.500 4L4 0 3 5 1.500 2.500 1 8h-2l-.5-5.500L-3 5-4 0l2.500-3A2.300 2.300 0 0 1 0-7z" fill="#bff3dd" />;

/* ---------- People ---------- */

interface Look {
  skin: string;
  hair: string;
  coat: string;
  shirt?: string;
  long?: boolean;
  /** Drawn over the head: a hat, a headband. */
  top?: ReactNode;
  beard?: 'full' | 'moustache';
  /** Drawn behind them, and in front. */
  back: ReactNode;
  front?: ReactNode;
}

function Person({ skin, hair, coat, shirt, long, top, beard, back, front }: Look) {
  return (
    <>
      {back}
      {long && <path d="M37 22c-20 0-23 17-22 34 1 12-4 18-5 25h54c-1-7-6-13-5-25 1-17-2-34-22-34z" fill={hair} />}
      <path d="M4 114c0-28 8-38 23-41h20c15 3 23 13 23 41z" fill={coat} />
      {shirt && <path d="M27 73l10 27 10-27z" fill={shirt} />}
      <path d="M30 60h14v13l-7 8-7-8z" fill={skin} />
      <path d="M30 63q7 7 14 0v5q-7 6-14 0z" fill="#000" opacity=".16" />
      <ellipse cx="37" cy="48" rx="14" ry="17.500" fill={skin} />
      <path d="M22 47c-2-17 5-24 15-24s17 7 15 24c-2-6-4-10-6-12-6 3-14 3-19 1-2 3-4 6-5 11z" fill={hair} />
      <path d="M28 44.500q3.500-2.500 7 0M39 44.500q3.500-2.500 7 0" stroke={INK} strokeWidth="1.500" fill="none" strokeLinecap="round" />
      <circle cx="31.500" cy="48" r="1.900" fill={INK} />
      <circle cx="42.500" cy="48" r="1.900" fill={INK} />
      <path d="M37 48l-1.500 6h3" stroke="#000" strokeOpacity=".35" strokeWidth="1.200" fill="none" />
      {beard === 'full' && <path d="M23 50c1 20 7 27 14 27s13-7 14-27c-3 6-7 6.500-14 6.500S26 56 23 50z" fill={hair} />}
      {beard === 'moustache' && <path d="M27 57.500q5-4 10-1.500 5-2.500 10 1.500-5 1.500-10 .5-5 1-10-.5zM35 64h4l-2 4z" fill={hair} />}
      <path d="M33 60.500q4 2.500 8 0" stroke="#7d2f2a" strokeWidth="1.700" fill="none" strokeLinecap="round" />
      {top}
      {front}
    </>
  );
}

const fill = (color: string) => <rect width="74" height="114" fill={color} />;
const tricorn = (color: string, trim: string) => (
  <>
    <path d="M8 35c2-13 14-23 29-23s27 10 29 23c-9-5-18-6-29-6S17 30 8 35z" fill={color} />
    <path d="M8 35c9-5 18-6 29-6s20 1 29 6c-9-2-18-3-29-3s-20 1-29 3z" fill={trim} />
  </>
);
const band = (color: string, knot = true) => (
  <>
    <path d="M22 40c1-4 2-6 4-8 7 3 15 3 22 0 2 2 3 4 4 8-9 3-21 3-30 0z" fill={color} />
    {knot && <path d="M51 36l10 3-3 4 2 8-8-9z" fill={color} />}
  </>
);
const kerchief = (color: string) => <path d="M22 41c-2-14 5-21 15-21s17 7 15 21c-9-5-21-5-30 0zM51 37l9 5-2 10-8-10z" fill={color} />;

/* ---------- Scenes, 74 × 114 ---------- */

const sea = (y: number, color: string) => <path d={`M0 ${y}q9-5 18.500 0t18.500 0 18.500 0 18.500 0V114H0z`} fill={color} />;

/** A tall ship, its waterline at 0,0. */
const ship = (hull: string, sail: string) => (
  <g>
    <path d="M-14-10V-46M2-10V-56M17-10V-42" stroke="#4a3220" strokeWidth="2" />
    <path d="M-23-14q3-7 0-13h17q4 7 0 13zM-21-30q3-6 1-12h13q3 6 0 12zM-8-14q4-9 0-17h20q4 9 0 17zM-6-34q3-8 1-16h14q3 8 0 16zM13-14q3-6 0-12h13q3 6 0 12zM14-28q2-5 0-10h9q2 5 0 10z" fill={sail} />
    <path d="M2-56l9 3-9 3z" fill={INK} />
    <path d="M-29-12h58l-7 14h-43z" fill={hull} />
    <path d="M-27-8h54" stroke={GOLD} strokeWidth="1.500" />
  </g>
);

const parrot = (
  <>
    {fill('#8fd0f2')}
    <path d="M0 78q12-12 24-4 14-12 28 0 12-6 22 2v14H0z" fill="#fff" opacity=".8" />
    <path d="M0 96h74v6H0zM8 102h6v12H8zM31 102h6v12h-6zM56 102h6v12h-6z" fill="#7a4b29" />
    <path d="M36 58C24 48 12 40 4 18c16 4 32 14 38 32z" fill="#d8232a" />
    <path d="M44 56c2-16 10-28 26-34 0 18-8 32-22 40z" fill="#2c7fd0" />
    <path d="M44 56c3-11 9-18 18-23-1 11-6 20-15 26z" fill="#f3c12f" />
    <path d="M30 100c0-16 2-26 8-34l8 4c-2 10-6 22-16 30z" fill="#b51a20" />
    <ellipse cx="44" cy="58" rx="10" ry="15" transform="rotate(28 44 58)" fill="#e5343a" />
    <circle cx="52" cy="45" r="8.500" fill="#e5343a" />
    <path d="M56 40q9 0 8 11-4-3-9-3z" fill="#2a2523" />
    <circle cx="53" cy="43" r="3" fill="#fff" />
    <circle cx="53.500" cy="43" r="1.400" fill={INK} />
  </>
);

const chest = (
  <>
    {fill('#9ed8f0')}
    <path d="M50 0c4 20 5 40 4 66h7c0-26-1-46-5-66z" fill="#8a5b32" />
    <path d="M52 6C40 0 28 4 20 14c12-4 22-4 32-4 8 0 16 4 22 12V4C66 0 58 0 52 6z" fill="#3f9a4d" />
    <path d="M0 66h74v48H0z" fill="#f0d79b" />
    <path d="M10 58c0-16 6-22 14-22h30c8 0 12 6 12 18l-4 6z" fill="#7a4a26" />
    <path d="M12 60q25-20 50 0v8H12z" fill={GOLD} />
    <circle cx="26" cy="58" r="3.500" fill="#d8385a" />
    <circle cx="42" cy="55" r="3.500" fill="#7c4fc4" />
    <circle cx="52" cy="60" r="3" fill="#36a768" />
    <path d="M9 64h56v28H9z" fill="#8f5a30" />
    <path d="M9 64h56v5H9zM16 64h6v28h-6zM52 64h6v28h-6z" fill="#5a3518" />
    <rect x="32" y="66" width="10" height="11" rx="2" fill={GOLD} />
    <circle cx="37" cy="71" r="1.700" fill={INK} />
    <g fill={GOLD}>
      <ellipse cx="12" cy="98" rx="5" ry="2.500" />
      <ellipse cx="30" cy="102" rx="5" ry="2.500" />
      <ellipse cx="44" cy="98" rx="5" ry="2.500" />
    </g>
  </>
);

const map = (
  <>
    {fill('#6fc0e4')}
    <path d="M0 82h74v32H0z" fill="#6b4527" />
    <path d="M0 92h74M0 103h74" stroke="#4d3019" strokeWidth="1.500" />
    <path d="M12 16q24 6 48-2l4 78q-26 8-50 2z" fill="#f0dba6" />
    <path d="M12 16q24 6 48-2l1 7q-26 7-49 2zM14 87q24 5 50-2v7q-26 8-50 2z" fill="#d3b46f" />
    <path d="M22 38c6-8 14-4 18-8s12 0 14 8-6 8-6 16 2 14-8 14-8-8-14-10-10-12-4-20z" fill="#9fbf74" stroke="#6d7f45" strokeWidth="1" />
    <path d="M24 78q6-10 14-8t8-14" stroke="#b3261e" strokeWidth="2" strokeDasharray="4 3" fill="none" />
    <path d="M42 42l9 9M51 42l-9 9" stroke="#b3261e" strokeWidth="3.500" strokeLinecap="round" />
  </>
);

const roger = (
  <>
    {fill('#5b3a78')}
    <path d="M0 16q18-10 34 0t40-4v20q-20 8-38 0T0 38z" fill="#8d6bb0" />
    <path d="M56 58l-8 16h6l-7 18" stroke="#f3dcff" strokeWidth="2" fill="none" />
    {sea(96, '#2b2142')}
    <path d="M10 22h4v92h-4z" fill="#7a5533" />
    <path d="M14 28q14-7 28 0t26-2v46q-12 7-26 1t-28 2z" fill="#17151a" />
    <path d="M28 62l28-9M28 53l28 9" stroke={STEEL} strokeWidth="3" strokeLinecap="round" />
    <path d="M32 44a10 10 0 0 1 20 0c0 4-2 6-4 7v5H36v-5c-2-1-4-3-4-7z" fill="#f6f1e4" />
    <path d="M32 42a10 10 0 0 1 20 0q-10-4-20 0zM50 40l7 3-3 5z" fill="#d8232a" />
    <circle cx="38" cy="46" r="2.600" fill="#17151a" />
    <circle cx="46" cy="46" r="2.600" fill="#17151a" />
  </>
);

const escape = (
  <>
    {fill('#3f86cf')}
    <path d="M0 50h74v30H0z" fill="#f2a56b" />
    <path d="M0 40h74v14H0z" fill="#c79bb5" />
    <circle cx="16" cy="72" r="9" fill="#ffe3a3" />
    <g transform="translate(38 88) scale(1.05)">{ship('#3a2618', '#6f5a4b')}</g>
    {sea(88, '#1d4a80')}
    <path d="M8 98h16M44 102h20M22 108h18" stroke="#6fa5d8" strokeWidth="1.500" strokeLinecap="round" />
  </>
);

const kraken = (
  <>
    {fill('#1c5560')}
    <circle cx="52" cy="26" r="16" fill="#3f8a8c" />
    <g transform="translate(37 78) scale(.72)">{ship('#241711', '#8fa9a4')}</g>
    {sea(80, '#123741')}
    <g fill="none" stroke="#d8424e" strokeWidth="7" strokeLinecap="round">
      <path d="M8 104C-2 70 26 62 16 38c-4-10-14-4-10 4" />
      <path d="M66 104c12-32-14-38-6-62 4-10 14-6 10 4" />
      <path d="M28 108c-4-18 24-16 20-32-1-6-9-6-8 0" />
    </g>
    <g fill="#ffb3b0">
      <circle cx="10" cy="74" r="1.600" />
      <circle cx="17" cy="60" r="1.600" />
      <circle cx="17" cy="46" r="1.600" />
      <circle cx="64" cy="76" r="1.600" />
      <circle cx="58" cy="62" r="1.600" />
      <circle cx="59" cy="48" r="1.600" />
    </g>
    <path d="M0 102q9-6 18.500 0t18.500 0 18.500 0 18.500 0v12H0z" fill="#0c2a33" />
  </>
);

const whale = (
  <>
    {fill('#e58a72')}
    <path d="M0 22q20-10 40 0t34-4v24H0z" fill="#f6c3a6" />
    <path d="M0 44q18-12 38-2t36-4v76H0z" fill="#1f7a72" />
    <path d="M2 92C10 62 40 40 66 40c8 6 8 14 2 22-12 18-34 34-58 42z" fill="#f4f7f6" />
    <path d="M10 104c24-8 46-24 58-42-10 12-34 24-60 32z" fill="#c4d6d6" />
    <path d="M18 82q14-6 22-16" stroke="#93adae" strokeWidth="1.500" fill="none" />
    <circle cx="50" cy="56" r="2.200" fill={INK} />
    <path d="M58 38c-2-8-8-10-12-8M58 38c0-9 4-13 10-12" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
    <path d="M0 98q10-8 20 0t20 0 18-2 16-2v20H0z" fill="#12564f" />
  </>
);

const stack = (x: number, y: number, n: number) => (
  <g key={x} fill="#f2b632" stroke="#8a5a10" strokeWidth="1.200">
    {Array.from({ length: n }, (_, i) => (
      <path key={i} d={`M${x - 10} ${y - i * 5}v4a10 3.500 0 0 0 20 0v-4z`} />
    ))}
    <ellipse cx={x} cy={y - (n - 1) * 5} rx="10" ry="3.500" fill="#ffd96b" />
  </g>
);
const loot = (
  <>
    {fill('#3a2412')}
    <circle cx="52" cy="26" r="20" fill="#8a4e16" />
    <circle cx="52" cy="26" r="9" fill="#e08a24" />
    {stack(36, 84, 12)}
    {stack(16, 92, 6)}
    {stack(58, 92, 8)}
    <g fill="#ffd96b" stroke="#8a5a10" strokeWidth="1.200">
      <ellipse cx="10" cy="106" rx="9" ry="3.500" />
      <ellipse cx="34" cy="102" rx="9" ry="3.500" />
      <ellipse cx="56" cy="108" rx="9" ry="3.500" />
    </g>
  </>
);

const monkey = (
  <>
    {fill('#6fa9cf')}
    <path d="M0 0l30 114M74 6L20 114" stroke="#d6e6ef" strokeWidth="1.500" />
    <path d="M0 104L74 58v9L0 113z" fill="#6b4527" />
    <path d="M30 80c-14 6-16 26 0 26 10 0 10-11 2-11" fill="none" stroke="#2f2622" strokeWidth="4.500" strokeLinecap="round" />
    <path d="M24 82c0-16 8-24 18-24s16 8 14 18c-8 10-20 12-32 6z" fill="#2f2622" />
    <ellipse cx="42" cy="66" rx="8" ry="9" fill="#e9d3a4" />
    <circle cx="28" cy="44" r="5" fill="#d9b88a" />
    <circle cx="58" cy="44" r="5" fill="#d9b88a" />
    <circle cx="43" cy="43" r="15" fill="#f0dfb6" />
    <path d="M43 40c-5-6-12-1-10 6 1 7 6 10 10 10s9-3 10-10c2-7-5-12-10-6z" fill="#d9a987" />
    <circle cx="38" cy="43.500" r="2.200" fill={INK} />
    <circle cx="48" cy="43.500" r="2.200" fill={INK} />
    <path d="M39 51q4 3 8 0" stroke={INK} strokeWidth="1.500" fill="none" strokeLinecap="round" />
    <path d="M30 31l-3-19 9 8 7-12 7 12 9-8-3 19q-13-5-26 0z" fill={GOLD} stroke="#9a6a12" strokeWidth="1" />
    <circle cx="43" cy="24" r="2.300" fill="#d8232a" />
  </>
);

const plank = (
  <>
    {fill('#a9d8f0')}
    <path d="M34 0h40v52H48C38 40 34 20 34 0z" fill="#a4582c" />
    <path d="M36 14h38M39 28h35M44 41h30" stroke="#6d3617" strokeWidth="1.500" />
    <path d="M34 0h40v5H34z" fill={GOLD} />
    <path d="M4 30l40-4v5L4 34z" fill="#5a3518" />
    {sea(54, '#2f8fcb')}
    <path d="M0 60q9-5 18.500 0t18.500 0 18.500 0 18.500 0" stroke="#dff3ff" strokeWidth="2" fill="none" />
    <path d="M10 84c12-10 30-10 42-2l10-7-2 9 3 9-12-5c-14 7-30 6-41-4z" fill="#5f7f95" />
    <path d="M28 77l8-10 3 11z" fill="#5f7f95" />
    <path d="M12 86c10 5 26 6 38 1-12 7-28 7-38-1z" fill="#e4eef3" />
    <circle cx="18" cy="82" r="1.500" fill={INK} />
    <path d="M40 106c8-6 18-6 26-1l6-4-1 6 2 5H46z" fill="#3f6f90" />
  </>
);

const stingray = (
  <>
    {fill('#135a8f')}
    <path d="M22 0h30l18 114H4z" fill="#3b8fc6" opacity=".45" />
    <ellipse cx="38" cy="12" rx="11" ry="7" fill="#d9b13a" />
    <path d="M27 11q11-9 22 0z" fill="#f2d56a" />
    <path d="M44 18l8 38" stroke="#dbe9f2" strokeWidth="1.200" />
    <path d="M34 82Q20 98 6 108" stroke="#14202c" strokeWidth="3" fill="none" strokeLinecap="round" />
    <path d="M58 52c8 6 8 14 2 18 0 10-10 14-26 14-8-14-16-28-24-48 16 6 30 8 48 16z" fill="#1c2c3b" />
    <path d="M58 52c8 6 8 14 2 18-5-2-7-10-2-18z" fill="#3b5468" />
    <circle cx="60" cy="59" r="1.800" fill="#fff" />
    <g fill="#e6f1f8">
      {[[20, 46], [28, 50], [36, 53], [44, 56], [25, 57], [33, 61], [41, 65], [49, 63], [31, 69], [39, 73], [47, 72], [36, 79]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.700" />
      ))}
    </g>
  </>
);

const volley = (
  <>
    {fill('#5a6ca0')}
    <path d="M0 50h74v40H0z" fill="#c9a4a4" />
    <path d="M58 10a8 8 0 1 0 6 13 7 7 0 0 1-6-13z" fill="#fff3c9" />
    <g transform="translate(36 86) rotate(-9) scale(1.08)">{ship('#a4482c', '#fff8ea')}</g>
    {sea(90, '#33558c')}
    <g>
      <path d="M58 72l6-8 1 7 9-3v14l-9-1-2 6z" fill="#ffb02e" />
      <circle cx="8" cy="86" r="8" fill="#f5efe6" />
      <circle cx="18" cy="92" r="7" fill="#f5efe6" />
      <circle cx="6" cy="97" r="8" fill="#e3d8cb" />
    </g>
  </>
);

const skullKing: Look = {
  skin: '#a98a72',
  hair: '#201c1d',
  coat: '#2a2628',
  beard: 'full',
  long: true,
  back: (
    <>
      {fill('#a63a1c')}
      <circle cx="37" cy="36" r="34" fill="#e27a2c" />
    </>
  ),
  top: (
    <g transform="translate(0 -7)">
      {tricorn('#17151a', GOLD)}
      <g transform="translate(37 23) scale(.75)">{skull}</g>
    </g>
  ),
  front: (
    <g fill="none" stroke="#8a5a2b">
      <circle cx="37" cy="118" r="29" strokeWidth="6" />
      <path d="M37 118V80M37 118L12 92M37 118l25-26" strokeWidth="4" strokeLinecap="round" />
    </g>
  ),
};

const pirates = {
  rascal: {
    skin: '#e0a982',
    hair: '#4a2c1b',
    coat: '#26323f',
    shirt: '#f3ece0',
    beard: 'moustache',
    back: fill('#c9ae7f'),
    top: <path d="M23 34c-2-14 8-20 20-17 9 2 11 9 8 17-7-5-20-6-28 0z" fill="#4a2c1b" />,
    front: (
      <g fill="#fff" stroke={INK} strokeWidth="1">
        <rect x="6" y="84" width="13" height="13" rx="2.500" transform="rotate(-14 12 90)" />
        <g fill={INK} stroke="none">
          <circle cx="9" cy="88" r="1.300" />
          <circle cx="12.500" cy="90.500" r="1.300" />
          <circle cx="16" cy="93" r="1.300" />
        </g>
      </g>
    ),
  },
  rosie: {
    skin: '#f3c9a8',
    hair: '#e8c56a',
    coat: '#f4eee4',
    shirt: '#8d2038',
    back: fill('#5a4634'),
    top: <path d="M20 40c-6-20 6-27 17-27s23 7 17 27c-8-9-26-9-34 0z" fill="#efe1c6" />,
    front: (
      <>
        <path d="M14 82l12-6 11 24 11-24 12 6v32H14z" fill="#8d2038" />
        <path d="M60 28l8-20 5 2-8 21z" fill="#a8743f" />
        <path d="M56 84L60 28h6l4 56z" fill="#f3c9a8" />
      </>
    ),
  },
  bendt: {
    skin: '#8c5a3c',
    hair: '#241a18',
    coat: '#262a4a',
    shirt: '#f3ece0',
    long: true,
    back: fill('#76807f'),
    top: kerchief('#e0562b'),
    front: <path d="M52 73l8 5-32 36H16z" fill="#5fa63a" />,
  },
  juanita: {
    skin: '#d79a72',
    hair: '#1f1718',
    coat: '#f1e8dc',
    shirt: '#b3261e',
    long: true,
    back: fill('#b4552e'),
    top: band('#2f9e74', false),
    front: (
      <>
        <circle cx="37" cy="100" r="11" fill="#c8ecff" stroke="#6fa9c9" strokeWidth="1.500" />
        <path d="M31 95q4-5 9-4" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  harry: {
    skin: '#d9976c',
    hair: '#2a201d',
    coat: '#d9976c',
    back: fill('#6f9a4e'),
    top: band('#2c62c4'),
    front: (
      <>
        <path d="M22 76l8-4 7 9 7-9 8 4v38H22z" fill="#4a2f22" />
        <path d="M4 104q14-12 24-2M70 104q-14-12-24-2" stroke="#a5653f" strokeWidth="2" fill="none" />
      </>
    ),
  },
  mary: {
    skin: '#f0bd9a',
    hair: '#c8321f',
    coat: '#6e1c1c',
    long: true,
    back: fill('#5d83ab'),
    top: band('#8e1f17', false),
    front: (
      <>
        <path d="M60 10h8v5h-8z" fill={INK} />
        <path d="M57 15h14l2 20H55z" fill="#ff5a3a" stroke={INK} strokeWidth="1.500" />
        <circle cx="64" cy="25" r="5" fill="#ffe08a" />
      </>
    ),
  },
} satisfies Record<string, Look>;

const tigress: Look = {
  skin: '#f3c9a8',
  hair: '#b5562a',
  coat: '#a3341f',
  shirt: '#2a2022',
  long: true,
  back: (
    <>
      {fill('#6db4e2')}
      <path d="M0 62q18-10 37 0t37 0v20H0z" fill="#fff" opacity=".6" />
    </>
  ),
  top: (
    <>
      <path d="M50 26c12-10 20-6 24 2-8-2-14 2-20 6z" fill="#3f86cf" />
      <ellipse cx="37" cy="34" rx="29" ry="6" fill="#1d1a1a" />
      <path d="M22 33c0-13 5-19 15-19s15 6 15 19q-15 4-30 0z" fill="#1d1a1a" />
      <path d="M22 28q15 4 30 0v5q-15 4-30 0z" fill="#8a5a2b" />
    </>
  ),
};

const mermaid: Look = {
  skin: '#f1c3b4',
  hair: '#a58fd6',
  coat: '#f1c3b4',
  long: true,
  back: (
    <>
      {fill('#1f5f86')}
      <g fill="none" stroke="#9fe0ea" strokeWidth="1.200">
        <circle cx="10" cy="20" r="3" />
        <circle cx="64" cy="14" r="2.500" />
        <circle cx="66" cy="34" r="4" />
      </g>
    </>
  ),
  top: (
    <g stroke="#b04a5a" strokeWidth=".8">
      <path d="M37 18l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#ff8a7a" />
      <circle cx="24" cy="32" r="3" fill="#ffe3d2" />
      <circle cx="50" cy="32" r="3" fill="#ffe3d2" />
    </g>
  ),
  front: (
    <>
      <path d="M12 92q25-10 50 0v22H12z" fill="#1fa39a" />
      <path d="M12 98q6 6 12.500 0t12.500 0 12.500 0 12.500 0M12 107q6 6 12.500 0t12.500 0 12.500 0 12.500 0" stroke="#0f6f6d" strokeWidth="1.500" fill="none" />
      <circle cx="27" cy="90" r="7" fill="#e7618a" />
      <circle cx="47" cy="90" r="7" fill="#e7618a" />
    </>
  ),
};

const firstMate: Look = {
  skin: '#7a4a30',
  hair: '#2b1c16',
  coat: '#7a4a30',
  long: true,
  back: (
    <>
      {fill('#6a4a9c')}
      <path d="M12 0l-5 16h6L4 36M58 0l4 12h-6l8 16" stroke="#e8d5ff" strokeWidth="1.800" fill="none" />
    </>
  ),
  top: (
    <>
      <path d="M17 44v28M22 40v34M57 44v28M52 40v34" stroke="#4a3226" strokeWidth="3.500" strokeLinecap="round" />
      {band('#b3261e', false)}
    </>
  ),
  front: (
    <>
      <path d="M18 78l12-6 7 10 7-10 12 6v36H18z" fill="#8e8a96" />
      <path d="M30 78l7 22 7-22-7 5z" fill="#7a4a30" />
      <path d="M6 96h9M6 101h9M60 96h9M60 101h9" stroke="#3a2016" strokeWidth="2" />
    </>
  ),
};

const davy: Look = {
  skin: '#8fd3bd',
  hair: '#c4efe0',
  coat: '#0f4a48',
  shirt: '#5fae9d',
  beard: 'full',
  back: (
    <>
      {fill('#1c7a72')}
      <circle cx="37" cy="46" r="36" fill="none" stroke="#3fa394" strokeWidth="3" />
      <path d="M37 40C20 34 14 20 6 22M37 40C24 28 26 12 18 8M37 40c-4-14 2-26-2-34M37 40c6-14 2-26 14-32M37 40c14-10 14-20 30-20M37 44c16-6 22 0 32-6M37 44C22 40 12 46 4 40" stroke="#c4efe0" strokeWidth="5" fill="none" strokeLinecap="round" />
    </>
  ),
  front: (
    <>
      <path d="M0 114c0-16 12-20 20-12 5 6-2 12-7 8" fill="none" stroke="#0a3634" strokeWidth="6" strokeLinecap="round" />
      <g fill="#c4efe0">
        <circle cx="25" cy="92" r="1.800" />
        <circle cx="49" cy="92" r="1.800" />
        <circle cx="25" cy="103" r="1.800" />
        <circle cx="49" cy="103" r="1.800" />
      </g>
    </>
  ),
};

/* ---------- The cards ---------- */

const RED = '#c9241f';
const SUITS = { green: '#3fa535', yellow: '#eab41c', purple: '#7440b4', black: '#17151a' };

interface Card {
  /** The border: one color, or a few from top to bottom. */
  border: string | string[];
  badge: ReactNode;
  /** What the badge sits on; the border's color if left out. */
  badgeOn?: string;
  scene: ReactNode;
  /** The expansion's compass in the corner. */
  compass?: boolean;
}

const number = (suit: keyof typeof SUITS, n: string, compass = false): Card => ({
  border: SUITS[suit],
  badge: (
    <text textAnchor="middle" y={n.length > 2 ? 3 : 4.500} fontSize={n.length > 2 ? 8 : 13} fontWeight="800" fill={suit === 'black' ? '#ffd96b' : INK}>
      {n}
    </text>
  ),
  badgeOn: { green: '#b7e0a0', yellow: '#ffe58c', purple: '#d9c2f2', black: '#17151a' }[suit],
  scene: { green: parrot, yellow: chest, purple: map, black: roger }[suit],
  compass,
});
const pirate = (look: Look, compass = false): Card => ({ border: RED, badge: swords, scene: <Person {...look} />, compass });

const CARDS = {
  parrot: number('green', '14'),
  chest: number('yellow', '14'),
  map: number('purple', '14'),
  black: number('black', '14'),
  escape: { border: '#2560a8', badge: flag, badgeOn: '#7fb4e6', scene: escape },
  rascal: pirate(pirates.rascal),
  rosie: pirate(pirates.rosie),
  bendt: pirate(pirates.bendt),
  juanita: pirate(pirates.juanita),
  harry: pirate(pirates.harry),
  mary: pirate(pirates.mary, true),
  // Half pirate, half escape.
  tigress: {
    border: RED,
    badge: (
      <>
        <path d="M-7.500-6.500A10 10 0 0 0 6.500 7.500z" fill="#7fb4e6" />
        <g transform="translate(-2.500 2.500) scale(.62)">{flag}</g>
        <g transform="translate(3 -3) scale(.6)">{swords}</g>
      </>
    ),
    scene: <Person {...tigress} />,
  },
  skullKing: { border: '#17151a', badge: skull, scene: <Person {...skullKing} /> },
  mermaid: { border: '#1fa39a', badge: shell, scene: <Person {...mermaid} /> },
  kraken: { border: '#8e1d52', badge: tentacle, scene: kraken },
  whale: { border: '#c9d3d8', badge: tail, badgeOn: '#8fb2c4', scene: whale },
  loot: { border: '#4b3b30', badge: coins, scene: loot },
  firstMate: { border: '#2a1216', badge: knuckles, badgeOn: '#6e2a52', scene: <Person {...firstMate} />, compass: true },
  wild15: { ...number('purple', '15', true), border: [SUITS.purple, SUITS.yellow, SUITS.green], scene: monkey },
  zero14: number('green', '0/14', true),
  zero14Black: number('black', '0/14', true),
  seven: number('yellow', '7', true),
  eight: number('purple', '8', true),
  plank: { border: '#ec6a1f', badge: fin, badgeOn: '#d5ecf8', scene: plank, compass: true },
  stingray: { border: '#12466f', badge: ray, scene: stingray, compass: true },
  davy: { border: '#125a50', badge: drowned, scene: <Person {...davy} />, compass: true },
  volley: { border: '#9c4038', badge: cannon, badgeOn: '#a9bfe0', scene: volley, compass: true },
} satisfies Record<string, Card>;
export type CardArtName = keyof typeof CARDS;
export const CARD_ART = Object.keys(CARDS) as CardArtName[];

/** One card's picture. The name always sits next to it, so it's hidden from screen readers. */
export function CardArt({ card, className }: { card: CardArtName; className?: string }) {
  const c: Card = CARDS[card];
  const colors = typeof c.border === 'string' ? [c.border] : c.border;
  const each = 130 / colors.length;
  const badge = (
    <>
      <circle r="13" fill={GOLD} />
      <circle r="13" fill="none" stroke="#9a6a12" strokeWidth="1" />
      <circle r="10" fill={c.badgeOn ?? colors[0]} />
      {c.badge}
    </>
  );
  return (
    <svg viewBox="0 0 100 140" className={cn('block shrink-0 drop-shadow-sm', className)} aria-hidden>
      <rect x=".5" y=".5" width="99" height="139" rx="8" fill="#fffdf8" stroke="#000" strokeOpacity=".18" />
      {colors.map((color, i) => (
        <rect key={color} x="5" y={5 + i * each} width="90" height={each + (i < colors.length - 1 ? 0.5 : 0)} fill={color} />
      ))}
      {/* Its own svg, so the picture is cut off at the frame. */}
      <svg x="13" y="13" width="74" height="114" viewBox="0 0 74 114">
        {c.scene}
      </svg>
      <rect x="13" y="13" width="74" height="114" fill="none" stroke={GOLD} strokeWidth="1.800" />
      <g transform="translate(19 19)">{badge}</g>
      <g transform="translate(81 121) rotate(180)">{badge}</g>
      {c.compass && (
        <g transform="translate(15 125)">
          <circle r="7" fill="#7c8790" stroke={GOLD} strokeWidth="1.800" />
          <path d="M0-5l1.300 3.700L5 0 1.300 1.300 0 5l-1.300-3.700L-5 0l3.700-1.300z" fill="#fff" />
        </g>
      )}
    </svg>
  );
}
