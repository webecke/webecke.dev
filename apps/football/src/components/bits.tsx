/** Small pieces used all over: team logos, game status, and what a pick earned. */
import { cn } from '@webecke/ui';
import { CircleHelp, Lock } from 'lucide-react';
import { multOf } from '../../shared/contests';
import { type PickScore } from '../../shared/scoring';
import type { Game, Team } from '../../shared/types';
import { kickoffText, shortKickoffText } from '../data';

export function TeamLogo({ team, className }: { team: Team | null | undefined; className?: string }) {
  if (!team) {
    return (
      <span className={cn('bg-muted text-muted-foreground inline-flex size-8 shrink-0 items-center justify-center rounded-full', className)}>
        <CircleHelp className="size-1/2" aria-hidden />
      </span>
    );
  }
  return (
    <picture className={cn('inline-flex size-8 shrink-0', className)}>
      <source srcSet={team.logoDark} media="(prefers-color-scheme: dark)" />
      <img src={team.logo} alt="" className="size-full object-contain" loading="lazy" decoding="async" />
    </picture>
  );
}

export function StatusLine({ game, className, short }: { game: Game; className?: string; short?: boolean }) {
  if (game.status === 'live') {
    return (
      <span className={cn('text-miss inline-flex items-center gap-1 font-semibold', className)}>
        <span className="bg-miss size-1.5 animate-pulse rounded-full" aria-hidden />
        LIVE{game.clock ? ` · ${game.clock}` : ''}
      </span>
    );
  }
  if (game.status === 'final') return <span className={cn('font-semibold', className)}>Final</span>;
  return <span className={className}>{short ? shortKickoffText(game.kickoff) : kickoffText(game.kickoff)}</span>;
}

/** Labels for each way to score, football style. */
export const KIND_LABEL: Record<NonNullable<PickScore['kind']>, string> = {
  touchdown: 'Touchdown',
  fieldGoal: 'Field goal',
  belt: 'Belt',
  safety: 'Safety',
  miss: 'No points',
};

export function scoreLabel(s: PickScore): string {
  if (!s.kind) return '';
  if (s.kind === 'touchdown') {
    const extra = s.bonus === 2 ? ' + two-point' : s.bonus === 1 ? ' + extra point' : '';
    return `Touchdown${extra}`;
  }
  return KIND_LABEL[s.kind];
}

/** "+8" (or "+16 ×2") in the pick's color. */
export function PointsBadge({ score, className }: { score: PickScore; className?: string }) {
  if (!score.done) return null;
  const good = score.points > 0;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums',
        good ? 'bg-win/15 text-win' : 'bg-muted text-muted-foreground',
        className,
      )}
    >
      {good ? `+${score.points}` : '0'}
    </span>
  );
}

export function HiddenPick({ className }: { className?: string }) {
  return (
    <span className={cn('text-muted-foreground inline-flex min-w-0 items-center gap-1 truncate', className)}>
      <Lock className="size-3.5 shrink-0" aria-hidden /> Hidden until kickoff
    </span>
  );
}

export const roundMultText = (g: Game) => {
  const m = multOf(g.contest, g.round);
  return m > 1 ? `Points ×${m}` : null;
};
