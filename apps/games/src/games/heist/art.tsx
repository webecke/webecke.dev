import { cn } from '@webecke/ui';
import { Eye, KeyRound, Laptop, Wrench, type LucideProps } from 'lucide-react';
import type { Role } from '../../../shared/heist';

const ICONS: Record<Role, (p: LucideProps) => React.ReactNode> = {
  lookout: (p) => <Eye {...p} />,
  hacker: (p) => <Laptop {...p} />,
  safecracker: (p) => <KeyRound {...p} />,
  fixer: (p) => <Wrench {...p} />,
};

/** A role's little picture. */
export function RoleIcon({ role, className }: { role: Role; className?: string }) {
  return ICONS[role]({ className, 'aria-hidden': true });
}

/** Heist Night on the games list: a masked thief's eyes and a gem under a guard's torch beam, at night. */
export function HeistIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <defs>
        <linearGradient id="heist-icon-beam" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffe066" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#ffe066" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" fill="#14110f" />
      <path d="M0 0H512V512H0Z" fill="#1b1714" />
      <path d="M512 40L170 300L270 400Z" fill="url(#heist-icon-beam)" />
      <circle cx="256" cy="230" r="120" fill="#212529" stroke="#f06595" strokeWidth="16" />
      <path d="M150 200h212v-40h-212z" fill="#f06595" />
      <circle cx="210" cy="190" r="18" fill="#fff" />
      <circle cx="302" cy="190" r="18" fill="#fff" />
      <circle cx="214" cy="192" r="8" fill="#14110f" />
      <circle cx="306" cy="192" r="8" fill="#14110f" />
      <path d="M256 330l46 46-46 46-46-46z" fill="#63e6be" stroke="#087f5b" strokeWidth="10" strokeLinejoin="round" />
      <path d="M256 330v92M210 376h92" stroke="#c3fae8" strokeWidth="6" opacity="0.7" />
    </svg>
  );
}
