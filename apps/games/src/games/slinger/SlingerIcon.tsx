/** Spell Slinger on the games list: a mage's staff and the three runes. */
import { cn } from '@webecke/ui';

export function SlingerIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#1a1240" />
      <g fill="#ffffff" opacity="0.6">
        <circle cx="90" cy="80" r="4" />
        <circle cx="420" cy="110" r="3" />
        <circle cx="380" cy="420" r="3" />
        <circle cx="70" cy="300" r="3" />
      </g>
      <path d="M140 440V200" stroke="#8b5a2b" strokeWidth="26" strokeLinecap="round" />
      <circle cx="140" cy="170" r="52" fill="#c4b5fd" opacity="0.35" />
      <circle cx="140" cy="170" r="34" fill="#f0abfc" />
      <circle cx="128" cy="158" r="10" fill="#ffffff" opacity="0.6" />
      <g fill="none" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round">
        <path d="M262 120h170" stroke="#ff7a45" />
        <circle cx="346" cy="262" r="62" stroke="#4cc9f0" />
        <path d="M268 360l78 100 78-100" stroke="#ffd166" />
      </g>
    </svg>
  );
}
