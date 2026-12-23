import { cn } from '@webecke/ui';
import { CRITTERS, type CritterKind } from '../../../shared/rangriot/online';

/** Rang Riot on the games list: a boomerang curving out of a portal, over a dusk arena. */
export function RangRiotIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <defs>
        <linearGradient id="rangriot-icon-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0f4c5c" />
          <stop offset="100%" stopColor="#13293d" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" fill="url(#rangriot-icon-bg)" />
      <g fill="#ffffff" opacity="0.07">
        <rect x="0" y="0" width="128" height="128" />
        <rect x="256" y="0" width="128" height="128" />
        <rect x="128" y="128" width="128" height="128" />
        <rect x="384" y="128" width="128" height="128" />
        <rect x="0" y="256" width="128" height="128" />
        <rect x="256" y="256" width="128" height="128" />
        <rect x="128" y="384" width="128" height="128" />
        <rect x="384" y="384" width="128" height="128" />
      </g>
      {/* The portal. */}
      <circle cx="140" cy="370" r="86" fill="#0b1020" />
      <g fill="none" stroke="#22d3ee" strokeWidth="14" strokeLinecap="round">
        <path d="M70 370a70 70 0 0 1 118 -51" />
        <path d="M100 400a44 44 0 0 1 70 -58" opacity="0.8" />
        <path d="M200 400a70 70 0 0 1 -112 24" opacity="0.6" />
      </g>
      {/* Its flight. */}
      <path d="M190 330Q300 120 420 170" fill="none" stroke="#ffe8cc" strokeWidth="10" strokeDasharray="4 26" strokeLinecap="round" />
      {/* The boomerang. */}
      <g transform="translate(330 210) rotate(-25)">
        <path d="M-120 -40Q-10 110 0 70Q10 110 120 -40" fill="none" stroke="#3b2412" strokeWidth="64" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M-120 -40Q-10 110 0 70Q10 110 120 -40" fill="none" stroke="#f76707" strokeWidth="38" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M-100 -36Q-20 70 -4 52" fill="none" stroke="#ffc078" strokeWidth="10" strokeLinecap="round" />
      </g>
      {/* Spin lines. */}
      <g stroke="#ffffff" strokeWidth="12" strokeLinecap="round" opacity="0.85">
        <path d="M420 330l36 20" />
        <path d="M400 370l30 34" />
        <path d="M450 290l40 6" />
      </g>
    </svg>
  );
}

/** A critter's face, for the lobby, the scoreboard and the phone controller. */
export function CritterFace({ slot, className, dim }: { slot: number; className?: string; dim?: boolean }) {
  const look = CRITTERS[slot]!;
  return (
    <svg viewBox="0 0 64 64" className={cn('shrink-0', dim && 'opacity-40 grayscale', className)} aria-hidden>
      <Ears kind={look.kind} color={look.color} dark={look.dark} />
      <circle cx="32" cy="36" r="22" fill={look.color} stroke={look.dark} strokeWidth="3" />
      {look.kind === 'bee' && (
        <g fill="#2b2b2b">
          <rect x="12" y="38" width="40" height="5" />
          <rect x="15" y="47" width="34" height="5" />
        </g>
      )}
      <ellipse cx="32" cy="44" rx="11" ry="8" fill={look.light} />
      {look.kind === 'owl' || look.kind === 'frog' ? (
        <g>
          <circle cx="23" cy="32" r="7" fill="#fff" />
          <circle cx="41" cy="32" r="7" fill="#fff" />
          <circle cx="24" cy="33" r="3.5" fill="#1a1a1a" />
          <circle cx="40" cy="33" r="3.5" fill="#1a1a1a" />
        </g>
      ) : (
        <g fill="#1a1a1a">
          <circle cx="24" cy="33" r="3" />
          <circle cx="40" cy="33" r="3" />
        </g>
      )}
      {look.kind === 'owl' || look.kind === 'bee' ? <path d="M28 41l4 6 4 -6z" fill="#f59f00" /> : <circle cx="32" cy="42" r="2.6" fill="#2b2b2b" />}
      {look.kind === 'seal' && (
        <g stroke="#1a1a1a" strokeWidth="1.2" opacity="0.6">
          <path d="M26 45l-9 -2M26 47l-9 2M38 45l9 -2M38 47l9 2" />
        </g>
      )}
    </svg>
  );
}

function Ears({ kind, color, dark }: { kind: CritterKind; color: string; dark: string }) {
  if (kind === 'fox')
    return (
      <g fill={dark}>
        <path d="M12 26l2 -22 14 14z" />
        <path d="M52 26l-2 -22 -14 14z" />
      </g>
    );
  if (kind === 'bunny')
    return (
      <g fill={color} stroke={dark} strokeWidth="3">
        <ellipse cx="22" cy="12" rx="6" ry="13" />
        <ellipse cx="42" cy="12" rx="6" ry="13" />
      </g>
    );
  if (kind === 'owl')
    return (
      <g fill={dark}>
        <path d="M13 22l2 -14 10 8z" />
        <path d="M51 22l-2 -14 -10 8z" />
      </g>
    );
  if (kind === 'frog')
    return (
      <g fill={color} stroke={dark} strokeWidth="3">
        <circle cx="21" cy="22" r="9" />
        <circle cx="43" cy="22" r="9" />
      </g>
    );
  if (kind === 'bee')
    return (
      <g stroke="#2b2b2b" strokeWidth="2.5" fill="#2b2b2b">
        <path d="M24 16q-4 -10 -10 -10" fill="none" />
        <path d="M40 16q4 -10 10 -10" fill="none" />
        <circle cx="14" cy="6" r="3" />
        <circle cx="50" cy="6" r="3" />
      </g>
    );
  return null;
}
