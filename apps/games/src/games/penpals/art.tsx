/** Pen Pals' drawings: the icon, the envelope, and the stamp each word's level puts on a drawing. */
import { cn } from '@webecke/ui';
import type { Level } from '../../../shared/penpals/levels';

const RED = '#c8402f';
const BLUE = '#2f5f8f';

/** An airmail envelope with a doodle coming out of it, in a 512 box. */
function Letter() {
  return (
    <g>
      <g transform="rotate(-5 256 200)">
        <rect x="126" y="66" width="260" height="250" rx="12" fill="#fffdf7" />
        <path d="M186 206C176 150 226 128 256 164C286 128 336 150 326 206C318 244 280 262 256 282C232 262 194 244 186 206Z" fill="#f2a0a0" stroke={RED} strokeWidth="13" strokeLinejoin="round" />
        <path d="M160 112Q176 96 190 114T220 112" fill="none" stroke={BLUE} strokeWidth="10" strokeLinecap="round" />
        <path d="M330 98l8 16 17 3-12 13 3 17-16-8-15 8 2-17-12-13 17-3Z" fill="#f0b63f" />
      </g>
      <path d="M66 238L256 372L446 238V424a22 22 0 0 1-22 22H88a22 22 0 0 1-22-22Z" fill="#f7ead0" />
      <path d="M72 438L212 324M440 438L300 324" stroke="#dcc79c" strokeWidth="9" strokeLinecap="round" />
      <path d="M66 238L256 372L446 238" fill="none" stroke="#dcc79c" strokeWidth="9" strokeLinejoin="round" />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <path key={i} d={`M${84 + i * 50} 446l12-22h24l-12 22Z`} fill={i % 2 ? BLUE : RED} />
      ))}
    </g>
  );
}

export function PenPalsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#b98a5a" />
      <path d="M0 90H512M0 210H512M0 330H512M0 450H512" stroke="#a97a4b" strokeWidth="6" opacity="0.5" />
      <Letter />
    </svg>
  );
}

export function LetterArt({ className }: { className?: string }) {
  return (
    <svg viewBox="50 40 412 420" className={className} aria-hidden>
      <Letter />
    </svg>
  );
}

/** A postage stamp saying how hard the word was. */
export function LevelStamp({ level, className }: { level: Level; className?: string }) {
  const color = [BLUE, '#3f7a4d', RED][level - 1]!;
  return (
    <svg viewBox="0 0 60 70" className={className} role="img" aria-label={level === 1 ? 'Worth 1 point' : `Worth ${level} points`}>
      <rect x="3" y="3" width="54" height="64" fill="#fffdf7" stroke="#fffdf7" strokeWidth="5" strokeDasharray="0 7.4" strokeLinecap="round" />
      <rect x="8" y="8" width="44" height="54" fill={color} />
      <text x="30" y="43" textAnchor="middle" fontSize="30" fontWeight="800" fill="#fffdf7">
        {level}
      </text>
      <text x="30" y="56" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fffdf7">
        {level === 1 ? 'POINT' : 'POINTS'}
      </text>
    </svg>
  );
}
