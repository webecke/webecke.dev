/**
 * Wordwood's pictures: the icon on the games list, the forest over its front page, and
 * the highlighter colors found words are marked in (each word its own, round the list).
 */
import { cn } from '@webecke/ui';

/** Highlighter colors for found words, soft enough for dark letters to read through. */
export const MARKS = ['#ffb4a2', '#ffd166', '#b5e48c', '#90e0ef', '#cdb4db', '#f4a6c6', '#a0c4ff', '#ffc89e', '#9be7c4', '#e9d56a'];

export const markFor = (i: number) => MARKS[i % MARKS.length]!;

/** Wordwood on the games list: letter tiles on moss, a word marked across them, fireflies. */
export function WordwoodIcon({ className }: { className?: string }) {
  const tiles: [number, number][] = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) tiles.push([116 + c * 72, 132 + r * 72]);
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#1f5c4c" />
      <path d="M0 470 L60 380 L120 470 Z M70 470 L140 350 L210 470 Z M330 470 L400 360 L470 470 Z M400 470 L460 390 L512 450 L512 470 Z" fill="#164638" />
      <rect x="92" y="108" width="328" height="328" rx="34" fill="#f8f3e3" />
      {tiles.map(([x, y], i) => (
        <rect key={i} x={x - 26} y={y - 26} width="52" height="52" rx="12" fill="#ece3c8" />
      ))}
      <line x1="116" y1="132" x2="332" y2="348" stroke="#f6c445" strokeWidth="50" strokeLinecap="round" opacity="0.85" />
      <line x1="116" y1="348" x2="332" y2="348" stroke="#9be7c4" strokeWidth="50" strokeLinecap="round" opacity="0.8" />
      {tiles.map(([x, y], i) => (
        <rect key={i} x={x - 9} y={y - 12} width="18" height="24" rx="5" fill="#1f2a24" opacity="0.82" />
      ))}
      <circle cx="430" cy="70" r="12" fill="#f6c445" />
      <circle cx="430" cy="70" r="26" fill="#f6c445" opacity="0.25" />
      <circle cx="70" cy="86" r="8" fill="#f6c445" />
      <circle cx="70" cy="86" r="18" fill="#f6c445" opacity="0.25" />
    </svg>
  );
}

/** The forest across the top of Wordwood's page: pines in layers, and fireflies (CSS). */
export function Woods({ className }: { className?: string }) {
  const far = [20, 90, 150, 230, 300, 370, 450, 520, 600, 680, 750];
  const near = [-10, 70, 180, 280, 400, 500, 620, 720];
  return (
    <svg viewBox="0 0 760 220" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      {far.map((x, i) => (
        <path key={`f${i}`} d={`M${x} 220 L${x + 34} ${110 + (i % 3) * 14} L${x + 68} 220 Z`} fill="#2a6b58" opacity="0.6" />
      ))}
      {near.map((x, i) => (
        <g key={`n${i}`}>
          <path d={`M${x} 220 L${x + 50} ${120 + (i % 2) * 22} L${x + 100} 220 Z`} fill="#123d31" />
          <path d={`M${x + 12} 190 L${x + 50} ${150 + (i % 2) * 22} L${x + 88} 190 Z`} fill="#174a3c" />
        </g>
      ))}
      <rect y="210" width="760" height="10" fill="#0f3329" />
    </svg>
  );
}
