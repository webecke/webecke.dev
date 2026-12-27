/** Off Brief's pictures: a billboard with a very bad drawing on it. Shapes only, in the agency's colors. */
import { cn } from '@webecke/ui';

const INK = '#17324d';
const PAPER = '#fffdf7';
const RED = '#e4472f';
const GOLD = '#f7b733';

/** A billboard on its posts: the goat someone drew for the client. */
export function Billboard({ className }: { className?: string }) {
  return (
    <svg viewBox="40 60 432 392" className={className} aria-hidden>
      <Board />
    </svg>
  );
}

function Board() {
  return (
    <g>
      <path d="M150 330V452M362 330V452" stroke="#0c1f33" strokeWidth="22" />
      <path d="M150 400L362 352M150 352L362 400" stroke="#0c1f33" strokeWidth="8" />
      {[136, 256, 376].map((x) => (
        <g key={x}>
          <path d={`M${x} 104V78h26`} stroke="#0c1f33" strokeWidth="8" fill="none" />
          <path d={`M${x + 18} 70h34l-8 20h-18z`} fill={GOLD} />
        </g>
      ))}
      <rect x="56" y="100" width="400" height="240" rx="10" fill={RED} />
      <rect x="74" y="118" width="364" height="204" rx="4" fill={PAPER} />
      <g fill="none" stroke={INK} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round">
        <path d="M146 212c30-22 96-20 118 2 12 30 4 50-6 56-34 8-80 8-108-2-12-14-14-38-4-56Z" />
        <path d="M166 272l-4 32M196 276v30M232 276l2 30M254 268l8 34" />
        <path d="M262 214c4-34 26-52 52-48 26 6 32 30 18 46-14 14-40 16-62 14" />
        <path d="M284 168c-6-20-20-26-32-24M302 164c2-20 14-28 28-26" />
        <path d="M318 214l4 20" />
        <path d="M146 214c-14-4-20-14-18-26" />
      </g>
      <circle cx="306" cy="188" r="6" fill={INK} />
      <path d="M352 176l10 22 24 2-18 16 6 24-22-12-20 12 4-24-18-16 24-2Z" fill={GOLD} />
      <path d="M352 266h64M352 286h44" stroke={RED} strokeWidth="11" strokeLinecap="round" />
    </g>
  );
}

/** Off Brief on the games list and the party shelf: the billboard at dusk. */
export function OffBriefIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#2a5c80" />
      <path d="M0 372h60v-54h70v30h70v-70h80v54h60v-90h80v130h92v140H0Z" fill="#1e4766" />
      <Board />
      <rect y="446" width="512" height="66" fill="#0c1f33" />
    </svg>
  );
}
