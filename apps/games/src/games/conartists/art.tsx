/** Con Artists' pictures: a very bad drawing in a very good frame. Shapes only, in the gallery's colors. */
import { cn } from '@webecke/ui';

const INK = '#2a2118';
const PAPER = '#fffdf7';
const GOLD = '#e0b04a';
const SHADE = '#94691f';
const RED = '#c2331d';

/** The goat someone drew for a patron, framed under a picture light. */
export function Painting({ className }: { className?: string }) {
  return (
    <svg viewBox="40 46 432 384" className={className} aria-hidden>
      <Framed />
    </svg>
  );
}

function Framed() {
  return (
    <g>
      <path d="M196 78h120l132 272H64Z" fill="#ffe9b8" opacity="0.22" />
      <path d="M256 100V74" stroke={SHADE} strokeWidth="10" />
      <rect x="186" y="56" width="140" height="24" rx="12" fill={GOLD} />
      <rect x="56" y="100" width="400" height="254" rx="6" fill={GOLD} />
      <rect x="66" y="110" width="380" height="234" rx="3" fill="none" stroke={SHADE} strokeWidth="5" />
      <rect x="82" y="126" width="348" height="202" fill={PAPER} stroke={SHADE} strokeWidth="4" />
      <g fill="none" stroke={INK} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round">
        <path d="M146 212c30-22 96-20 118 2 12 30 4 50-6 56-34 8-80 8-108-2-12-14-14-38-4-56Z" />
        <path d="M166 272l-4 32M196 276v30M232 276l2 30M254 268l8 34" />
        <path d="M262 214c4-34 26-52 52-48 26 6 32 30 18 46-14 14-40 16-62 14" />
        <path d="M284 168c-6-20-20-26-32-24M302 164c2-20 14-28 28-26" />
        <path d="M318 214l4 20" />
        <path d="M146 214c-14-4-20-14-18-26" />
      </g>
      <circle cx="306" cy="188" r="6" fill={INK} />
      <path d="M376 176l10 22 24 2-18 16 6 24-22-12-20 12 4-24-18-16 24-2Z" fill={RED} />
      <rect x="196" y="376" width="120" height="44" rx="4" fill={PAPER} />
      <path d="M214 392h84M214 406h52" stroke={INK} strokeWidth="6" strokeLinecap="round" />
    </g>
  );
}

/** Con Artists on the games list and the party shelf: the piece on the gallery wall. */
export function ConArtistsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#7a2032" />
      <rect width="512" height="16" fill={GOLD} />
      <Framed />
      <rect y="446" width="512" height="66" fill="#8a5a34" />
      <rect y="438" width="512" height="14" fill="#efe6d2" />
    </svg>
  );
}
