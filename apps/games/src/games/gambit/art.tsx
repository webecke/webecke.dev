/**
 * Gambit Grove's pictures: the icon (a pawn under an autumn oak), and each coach's face
 * (a woodland animal in its own color).
 */
import { cn } from '@webecke/ui';
import { Bird, Cat, Panda, Rabbit, Squirrel, Turtle, type LucideIcon } from 'lucide-react';
import type { Bot } from '../../../shared/gambit/bots';

/** The icon on the games list: a white pawn under a golden tree crown, on chestnut. */
export function GambitIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <rect width="100" height="100" rx="24" fill="#4a2f1b" />
      <circle cx="50" cy="38" r="26" fill="#e8933a" />
      <circle cx="33" cy="46" r="15" fill="#d9772a" />
      <circle cx="67" cy="46" r="15" fill="#d9772a" />
      <circle cx="50" cy="26" r="14" fill="#f2b45c" />
      <rect x="46" y="52" width="8" height="18" fill="#2b1b0f" />
      <g fill="#fdf6e8" stroke="#2b1b0f" strokeWidth="2.5">
        <circle cx="50" cy="58" r="7" />
        <path d="M43 66 Q50 72 57 66 L60 80 H40 Z" />
        <rect x="34" y="80" width="32" height="8" rx="3" />
      </g>
    </svg>
  );
}

const ANIMALS: Record<Bot['animal'], LucideIcon> = { rabbit: Rabbit, turtle: Turtle, squirrel: Squirrel, cat: Cat, panda: Panda, bird: Bird };

/** Each coach's color: from soft spring to deep autumn as they get stronger. */
export const BOT_COLOR: Record<Bot['animal'], string> = {
  rabbit: '#7aa95c',
  turtle: '#3f8f7a',
  squirrel: '#c46a2a',
  cat: '#6b5aa6',
  panda: '#3b4a5a',
  bird: '#7a3b22',
};

/** A coach's face. */
export function BotFace({ bot, className }: { bot: Bot; className?: string }) {
  const Icon = ANIMALS[bot.animal];
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full text-white shadow-sm ring-2 ring-white/70', className ?? 'size-12')}
      style={{ background: BOT_COLOR[bot.animal] }}
      aria-hidden="true"
    >
      <Icon className="size-[58%]" strokeWidth={2.2} />
    </span>
  );
}
