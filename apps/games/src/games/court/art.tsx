/**
 * Kangaroo Court's art, all shapes: Judge Roo (a kangaroo in a curly white wig and a black
 * robe, with a gavel when it's time to rule), the game's icon, and the Case Closed stamp.
 */
import { cn } from '@webecke/ui';

export type RooMood = 'calm' | 'gavel' | 'gasp';

const FUR = '#b5733d';
const FUR_DARK = '#8a5226';
const MUZZLE = '#ecc597';
const WIG = '#fbf8f1';
const WIG_SHADE = '#d9d1bf';

/** Judge Roo's head, wig and robe, in a 120 × 120 box. */
export function RooFigure({ mood = 'calm' }: { mood?: RooMood }) {
  return (
    <g>
      {/* Ears, poking up through the wig. */}
      <ellipse cx="44" cy="20" rx="8" ry="20" fill={FUR} transform="rotate(-16 44 20)" />
      <ellipse cx="44" cy="22" rx="4" ry="13" fill="#e8a7a0" transform="rotate(-16 44 22)" />
      <ellipse cx="76" cy="20" rx="8" ry="20" fill={FUR} transform="rotate(16 76 20)" />
      <ellipse cx="76" cy="22" rx="4" ry="13" fill="#e8a7a0" transform="rotate(16 76 22)" />
      {/* The robe and its white bands. */}
      <path d="M18 120c2-20 18-30 42-30s40 10 42 30z" fill="#17141c" />
      <path d="M52 92h16l-3 18h-10z" fill={WIG} />
      <path d="M60 92v18" stroke={WIG_SHADE} strokeWidth="1.5" />
      {/* The wig's side rolls, behind the head. */}
      {[48, 58, 68, 78].map((y) => (
        <g key={y}>
          <circle cx="31" cy={y} r="7.5" fill={WIG} stroke={WIG_SHADE} strokeWidth="1.5" />
          <circle cx="89" cy={y} r="7.5" fill={WIG} stroke={WIG_SHADE} strokeWidth="1.5" />
        </g>
      ))}
      <ellipse cx="60" cy="56" rx="26" ry="29" fill={FUR} />
      <ellipse cx="60" cy="74" rx="16" ry="13" fill={MUZZLE} />
      {/* The wig's top curls. */}
      {[
        [38, 38],
        [46, 32],
        [55, 29],
        [65, 29],
        [74, 32],
        [82, 38],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="7" fill={WIG} stroke={WIG_SHADE} strokeWidth="1.5" />
      ))}
      {/* Eyes, brows and nose. */}
      <circle cx="50" cy="53" r="4" fill="#1d120b" />
      <circle cx="70" cy="53" r="4" fill="#1d120b" />
      <circle cx="51.3" cy="51.7" r="1.3" fill="#fff" />
      <circle cx="71.3" cy="51.7" r="1.3" fill="#fff" />
      {mood === 'gavel' ? (
        <path d="M43 44l12 4M77 44l-12 4" stroke={FUR_DARK} strokeWidth="3" strokeLinecap="round" />
      ) : mood === 'gasp' ? (
        <path d="M44 43q6-4 11 0M65 43q5-4 11 0" stroke={FUR_DARK} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      ) : (
        <path d="M44 45h10M66 45h10" stroke={FUR_DARK} strokeWidth="2.5" strokeLinecap="round" />
      )}
      <ellipse cx="60" cy="67" rx="6.5" ry="4.5" fill="#3b2416" />
      {mood === 'gasp' ? (
        <ellipse cx="60" cy="79" rx="4" ry="5" fill="#3b2416" />
      ) : (
        <path d={mood === 'gavel' ? 'M53 80h14' : 'M53 78q7 6 14 0'} stroke="#3b2416" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      )}
      {mood === 'gavel' && (
        <g transform="rotate(-30 104 86)">
          <rect x="102" y="80" width="5" height="34" rx="2" fill="#7a4a24" />
          <rect x="92" y="70" width="26" height="13" rx="3" fill="#5e3517" />
          <rect x="92" y="73" width="26" height="3" fill="#e2b04a" />
        </g>
      )}
    </g>
  );
}

/** Judge Roo, for the pages. */
export function JudgeRoo({ mood = 'calm', className }: { mood?: RooMood; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label="Judge Roo, a kangaroo in a judge’s wig">
      <RooFigure mood={mood} />
    </svg>
  );
}

/** Kangaroo Court on the games list: Judge Roo before wood panels and a brass seal. */
export function CourtIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="120" height="120" fill="#5b3219" />
      {[0, 24, 48, 72, 96].map((x) => (
        <rect key={x} x={x + 2} y="0" width="20" height="120" fill="#6b3d20" />
      ))}
      <circle cx="60" cy="58" r="44" fill="#e2b04a" />
      <circle cx="60" cy="58" r="39" fill="#f4d98f" />
      <g transform="translate(6 6) scale(0.9)">
        <RooFigure mood="gavel" />
      </g>
    </svg>
  );
}

/** The red stamp a unanimous case gets. */
export function Stamp({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'court-stamp inline-flex -rotate-6 items-center rounded-md border-4 border-(--stamp) px-3 py-1 font-heading text-lg font-black tracking-widest text-(--stamp) uppercase',
        className,
      )}
    >
      {children}
    </span>
  );
}
