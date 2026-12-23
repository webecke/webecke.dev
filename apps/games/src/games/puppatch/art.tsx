/** Puppy Patch on the games list: a baby biscuit pup on a sunny garden spot. */
import { cn } from '@webecke/ui';

export function PuppatchIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#9fd4ff" />
      <circle cx="412" cy="92" r="44" fill="#ffe27a" />
      <path d="M0 300q128-40 256 0t256 0v212H0z" fill="#8ed06a" />
      <path d="M40 360c80-20 140 40 220 10s140-10 212 20" fill="none" stroke="#d2a36a" strokeWidth="36" strokeLinecap="round" />
      <circle cx="256" cy="268" r="78" fill="#e0b15a" />
      <ellipse cx="196" cy="214" rx="28" ry="44" fill="#c48a32" transform="rotate(-20 196 214)" />
      <ellipse cx="316" cy="214" rx="28" ry="44" fill="#c48a32" transform="rotate(20 316 214)" />
      <ellipse cx="256" cy="292" rx="36" ry="28" fill="#f6ddb0" />
      <circle cx="230" cy="256" r="10" fill="#2b1a0e" />
      <circle cx="282" cy="256" r="10" fill="#2b1a0e" />
      <circle cx="234" cy="252" r="3.5" fill="#ffffff" />
      <circle cx="286" cy="252" r="3.5" fill="#ffffff" />
      <ellipse cx="256" cy="276" rx="10" ry="7" fill="#3a2414" />
      <path d="M236 292q20 16 40 0" fill="none" stroke="#3a2414" strokeWidth="6" strokeLinecap="round" />
      <path d="M214 318h84l-42 28z" fill="#e85d4c" />
    </svg>
  );
}
