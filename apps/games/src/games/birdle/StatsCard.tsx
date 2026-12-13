/** Birdle's daily stats: played, won, streaks, and how many tries the wins took. */
import { Card, CardContent, CardHeader, CardTitle, cn } from '@webecke/ui';
import { TRIES } from '../../../shared/birdle';
import { currentStreak, type Stats } from './storage';

export function StatsCard({ stats, today, highlight = null }: { stats: Stats; today: string; highlight?: number | null }) {
  const most = Math.max(1, ...stats.tries);
  const figures = [
    ['Played', stats.played],
    ['Won', stats.played ? `${Math.round((stats.won / stats.played) * 100)}%` : '–'],
    ['Streak', currentStreak(stats, today)],
    ['Best', stats.bestStreak],
  ] as const;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your daily Birdles</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="grid grid-cols-4 gap-2 text-center">
          {figures.map(([label, value]) => (
            <div key={label} className="flex flex-col">
              <dd className="text-2xl font-bold tabular-nums">{value}</dd>
              <dt className="text-muted-foreground text-xs">{label}</dt>
            </div>
          ))}
        </dl>
        <ol className="flex flex-col gap-1" aria-label="Wins by number of tries">
          {Array.from({ length: TRIES }, (_, i) => (
            <li key={i} className="flex items-center gap-2 text-sm tabular-nums">
              <span className="w-3 text-right font-medium">{i + 1}</span>
              <span className="bg-muted flex h-6 flex-1 overflow-hidden rounded">
                <span
                  className={cn('flex min-w-7 items-center justify-end rounded px-2 font-bold', highlight === i + 1 ? 'bg-primary text-primary-foreground' : 'bg-input')}
                  style={{ width: `${(stats.tries[i]! / most) * 100}%` }}
                >
                  {stats.tries[i]}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
