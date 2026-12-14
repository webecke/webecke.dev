/** Parry on the games list: you in the middle, a shield up, and attackers coming down the lanes. */
import { cn } from '@webecke/ui';

export function ParryIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#0d1726" />
      <circle cx="256" cy="256" r="200" fill="#16253a" />
      <g fill="#ffffff" opacity="0.07">
        <rect x="226" y="0" width="60" height="512" />
        <rect x="0" y="226" width="512" height="60" />
      </g>
      <g stroke="#ffd166" strokeWidth="14" strokeLinecap="round">
        <path d="M226 160h60M226 352h60M160 226v60M352 226v60" />
      </g>
      <path d="M256 92l-26 36h18l8 18 8-18h18z" fill="#e5484d" />
      <path d="M420 256l-36-26v18l-18 8 18 8v18z" fill="#facc15" />
      <rect x="62" y="226" width="60" height="60" rx="14" fill="#7c3aed" />
      <circle cx="256" cy="256" r="46" fill="#ffb703" />
      <circle cx="240" cy="240" r="14" fill="#ffffff" opacity="0.45" />
      <rect x="312" y="206" width="22" height="100" rx="11" fill="#e2e8f0" />
      <g fill="#ffd166">
        <circle cx="370" cy="180" r="7" />
        <circle cx="392" cy="214" r="5" />
        <circle cx="356" cy="150" r="5" />
      </g>
    </svg>
  );
}
