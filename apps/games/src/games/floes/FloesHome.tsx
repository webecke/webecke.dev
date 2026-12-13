/** Floes' front page: carry on, today's puzzle, how to play, and every level you've reached. */
import { Button, Card, CardContent, CardHeader, CardTitle, Container, cn } from '@webecke/ui';
import { CalendarDays, Check, Play } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { Link, navigate } from '../../router';
import { dailyRound, levelRound } from './levels';
import { Mark, Penguin } from './Penguin';
import { clock, loadGame, loadProgress } from './storage';

export function FloesHome() {
  const progress = useMemo(loadProgress, []);
  const daily = dailyRound();
  const dailyBest = progress.best[daily.key];
  const current = levelRound(progress.level);
  const started = loadGame(current.key, current.size)?.board.some(Boolean);

  return (
    <Container className="flex flex-1 flex-col gap-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
      <div className="flex items-center gap-4">
        <div className="floe-5 flex size-20 shrink-0 items-center justify-center rounded-2xl border-[3px] border-slate-900">
          <Penguin className="size-16" />
        </div>
        <div>
          <h2 className="text-3xl font-bold">Floes</h2>
          <p className="text-muted-foreground">Every penguin needs its own ice.</p>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="w-full sm:flex-1" onClick={() => navigate(`/floes/${progress.level}`)}>
          <Play /> {started ? 'Keep going' : 'Play'}: level {progress.level}
        </Button>
        <Button size="lg" variant="outline" className="w-full sm:flex-1" onClick={() => navigate('/floes/today')}>
          {dailyBest !== undefined ? <Check /> : <CalendarDays />}
          Today’s puzzle{dailyBest !== undefined && ` · ${clock(dailyBest)}`}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>How to play</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Rule>
            Put <strong>one penguin</strong> in every row, every column and every color of ice.
          </Rule>
          <Rule>Penguins need their space: two can’t touch, not even at the corners.</Rule>
          <Rule>
            Tap a square once to mark it <Mark className="inline size-5 align-middle" /> (no penguin here), twice for a
            penguin, and again to clear it. Drag across squares to mark lots at once.
          </Rule>
          <Rule>Stuck? Hint points at a mistake, or at where a penguin goes.</Rule>
        </CardContent>
      </Card>

      <section className="flex flex-col gap-3">
        <h3 className="text-xl font-bold">Levels</h3>
        <ol className="grid grid-cols-5 gap-2 sm:grid-cols-8">
          {Array.from({ length: progress.level }, (_, i) => i + 1).map((level) => {
            const best = progress.best[`level:${level}`];
            return (
              <li key={level}>
                <Link
                  href={`/floes/${level}`}
                  aria-label={`Level ${level}${best !== undefined ? `, solved in ${clock(best)}` : ''}`}
                  className={cn(
                    'flex h-14 flex-col items-center justify-center rounded-md border text-lg font-semibold tabular-nums',
                    'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
                    best !== undefined ? 'bg-card shadow-card' : 'bg-primary text-primary-foreground border-transparent',
                  )}
                >
                  {level}
                  {best !== undefined && <span className="text-muted-foreground text-xs font-normal">{clock(best)}</span>}
                </Link>
              </li>
            );
          })}
        </ol>
        <p className="text-muted-foreground text-sm">Boards grow as you go: 5×5 to start, up to 9×9.</p>
      </section>
    </Container>
  );
}

function Rule({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-3">
      <Penguin className="mt-0.5 size-5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
