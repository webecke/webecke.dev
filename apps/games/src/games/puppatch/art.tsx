/** Puppy Patch on the games list: a baby biscuit pup on a sunny garden spot. */
import { cn } from '@webecke/ui';

export function PuppatchIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#9fd4ff" />
      <circle cx="412" cy="92" r="44" fill="#ffe27a" />
      <path d="M0 300q128-40 256 0t256 0v212H0z" fill="#8ed06a" />
      <path d="M40 360c80-20 140 40 220 10s140-10 212 20" fill="none" stroke="#d2a36a" strokeWidth="36" strokeLinecap="round" />
      <ellipse cx="268" cy="318" rx="78" ry="58" fill="#e0b15a" stroke="#3a2414" strokeWidth="8" />
      <path d="M330 300c40-8 62-48 48-78" fill="none" stroke="#c48a32" strokeWidth="18" strokeLinecap="round" />
      <circle cx="248" cy="236" r="86" fill="#e0b15a" stroke="#3a2414" strokeWidth="8" />
      <path d="M178 196 Q150 150 168 112 Q196 150 214 184 Z" fill="#c48a32" stroke="#3a2414" strokeWidth="8" strokeLinejoin="round" />
      <path d="M318 196 Q346 150 328 112 Q300 150 282 184 Z" fill="#c48a32" stroke="#3a2414" strokeWidth="8" strokeLinejoin="round" />
      <path d="M182 188 Q166 154 176 128 Q196 156 206 180 Z" fill="#f4a8b8" />
      <path d="M314 188 Q330 154 320 128 Q300 156 290 180 Z" fill="#f4a8b8" />
      <ellipse cx="248" cy="262" rx="42" ry="32" fill="#f6ddb0" stroke="#3a2414" strokeWidth="6" />
      <circle cx="214" cy="228" r="12" fill="#2b1a0e" />
      <circle cx="282" cy="228" r="12" fill="#2b1a0e" />
      <circle cx="218" cy="223" r="4" fill="#ffffff" />
      <circle cx="286" cy="223" r="4" fill="#ffffff" />
      <ellipse cx="248" cy="254" rx="12" ry="9" fill="#2b1a0e" />
      <path d="M226 274q22 18 44 0" fill="none" stroke="#3a2414" strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="262" cy="286" rx="10" ry="12" fill="#f08aa0" />
      <ellipse cx="248" cy="312" rx="52" ry="14" fill="#e23b3b" stroke="#3a2414" strokeWidth="6" />
      <circle cx="248" cy="326" r="8" fill="#f2c14e" stroke="#3a2414" strokeWidth="4" />
    </svg>
  );
}
