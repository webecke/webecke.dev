/** Tuned In's pictures: its icon, a radio dial out in space. Shapes only. */
import { cn } from '@webecke/ui';

/** Tuned In on the games list: a radio dial under a ringed planet, its needle on the signal. */
export function TunedIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#0b0a24" />
      <circle cx="96" cy="92" r="4" fill="#ffffff" opacity="0.8" />
      <circle cx="160" cy="150" r="3" fill="#ffffff" opacity="0.6" />
      <circle cx="420" cy="230" r="3" fill="#ffffff" opacity="0.6" />
      <circle cx="70" cy="230" r="3" fill="#ffffff" opacity="0.5" />
      <circle cx="250" cy="70" r="2.5" fill="#ffffff" opacity="0.7" />
      {/* A ringed planet. */}
      <circle cx="372" cy="128" r="54" fill="#6d4ad8" />
      <circle cx="356" cy="112" r="20" fill="#8b6bf0" opacity="0.6" />
      <ellipse cx="372" cy="128" rx="92" ry="20" fill="none" stroke="#ffbf47" strokeWidth="10" transform="rotate(-18 372 128)" />
      {/* The dial: its rim, face, the signal's bands and the needle. */}
      <path d="M56 410a200 200 0 0 1 400 0z" fill="#2d2a6b" />
      <path d="M72 410a184 184 0 0 1 368 0z" fill="#16133d" />
      <path d="M256 410L222 237A176 176 0 0 1 322 245Z" fill="#5b7fe0" />
      <path d="M256 410L236 234A176 176 0 0 1 300 238Z" fill="#35cdb9" />
      <path d="M256 410L250 234A176 176 0 0 1 282 235Z" fill="#ff9f43" />
      <path d="M256 410L262 234A176 176 0 0 1 270 234Z" fill="#ffd166" />
      <path d="M256 410L268 242" stroke="#ffe3a3" strokeWidth="14" strokeLinecap="round" />
      <circle cx="256" cy="410" r="30" fill="#2d2a6b" />
      <circle cx="256" cy="410" r="13" fill="#ffbf47" />
      <rect x="56" y="410" width="400" height="22" rx="6" fill="#2d2a6b" />
    </svg>
  );
}
