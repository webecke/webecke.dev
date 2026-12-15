/** Maki Loop's front page: carry on, today's rush, how to play, settings, and every level you've reached. */
import { Button, Card, CardContent, CardHeader, CardTitle, Container, cn } from '@webecke/ui';
import { CalendarDays, Check, Play } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { BOX_SIZE } from '../../../shared/maki';
import { Link, navigate } from '../../router';
import { asSwitch, haptic, hapticsAvailable } from '../waddle/haptics';
import { loadHaptics, saveHaptics } from '../waddle/storage';
import { dailyRound, levelRound } from './levels';
import { loadProgress, loadRound, stopwatch } from './storage';
import { SushiPiece, Sushi } from './Sushi';

export function MakiHome() {
  const [progress] = useState(loadProgress);
  const daily = dailyRound();
  const dailyBest = progress.best[daily.key];
  const current = levelRound(progress.level);
  const started = !!loadRound(current.key)?.taps.length;
  const [haptics, setHaptics] = useState(loadHaptics);

  function pickHaptics(on: boolean) {
    setHaptics(on);
    saveHaptics(on);
    if (on) haptic('tick');
  }

  return (
    <Container className="flex flex-1 flex-col gap-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
      <Hero />

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="w-full sm:flex-1" onClick={() => navigate(`/maki/${progress.level}`)}>
          <Play /> {started ? 'Keep going' : 'Play'}: level {progress.level}
        </Button>
        <Button size="lg" variant="outline" className="w-full sm:flex-1" onClick={() => navigate('/maki/today')}>
          {dailyBest !== undefined ? <Check /> : <CalendarDays />}
          Today’s rush{dailyBest !== undefined && ` · ${stopwatch(dailyBest)}`}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>How to play</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Rule kind={0}>
            Sort the sushi: every bento box ends up with <strong>{BOX_SIZE} of one kind</strong>, and then its lid closes.
          </Rule>
          <Rule kind={3}>Tap a box to put its last piece on the belt. The belt carries it round past every box.</Rule>
          <Rule kind={5}>
            A piece drops into the <strong>first box it reaches</strong> with room: an empty box, or one with the same kind on top.
            It goes all the way round before it can drop back where it came from. Timing matters: whatever reaches an empty box
            first takes it.
          </Rule>
          <Rule kind={2}>
            The belt only holds so many (the dots over the board). If it’s full and nothing on it can drop anywhere, the kitchen
            jams and it’s over: try again.
          </Rule>
          <Rule kind={6}>The clock starts at your first tap. Pause hides the board. Keys 1–9 tap boxes on a keyboard; P pauses.</Rule>
        </CardContent>
      </Card>

      {hapticsAvailable() && (
        <label className="bg-muted flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2">
          <span className="flex min-w-0 flex-col">
            <span className="font-medium">Vibrate as you play</span>
            <span className="text-muted-foreground text-sm">The same switch as Waddles’.</span>
          </span>
          <input ref={asSwitch} type="checkbox" checked={haptics} onChange={(e) => pickHaptics(e.target.checked)} className="accent-primary size-6 shrink-0 cursor-pointer" />
        </label>
      )}

      <section className="flex flex-col gap-3">
        <h3 className="text-xl font-bold">Levels</h3>
        <ol className="grid grid-cols-5 gap-2 sm:grid-cols-8">
          {Array.from({ length: progress.level }, (_, i) => i + 1).map((level) => {
            const best = progress.best[`level:${level}`];
            return (
              <li key={level}>
                <Link
                  href={`/maki/${level}`}
                  aria-label={`Level ${level}${best !== undefined ? `, cleared in ${stopwatch(best)}` : ''}`}
                  className={cn(
                    'relative flex h-16 flex-col items-center justify-center overflow-hidden rounded-xl text-lg font-bold tabular-nums',
                    'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
                    best !== undefined ? 'maki-tile-done' : 'maki-tile',
                  )}
                >
                  {best !== undefined ? (
                    <>
                      <Sushi kind={(level - 1) % 8} className="size-9" />
                      <span className="-mt-0.5 text-xs font-bold">{level}</span>
                    </>
                  ) : (
                    <span>{level}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
        <p className="text-muted-foreground text-sm">Levels grow as you go: more kinds of sushi, fewer spare boxes, a shorter belt.</p>
      </section>
    </Container>
  );
}

/** The top of the page: the name over a little loop of belt with sushi riding it. */
function Hero() {
  return (
    <div className="maki-counter relative overflow-hidden rounded-2xl">
      <div className="relative px-5 pt-4">
        <h2 className="text-4xl font-bold text-white">Maki Loop</h2>
        <p className="font-medium text-orange-100">Sort the sushi before the belt backs up.</p>
      </div>
      <svg viewBox="0 0 400 110" className="mt-1 block h-auto w-full" aria-hidden>
        <rect x="20" y="22" width="360" height="66" rx="33" fill="none" stroke="#3d4148" strokeWidth="30" />
        <rect x="20" y="22" width="360" height="66" rx="33" fill="none" stroke="#6d737e" strokeWidth="22" strokeDasharray="3 9" className="maki-belt" style={{ animationDuration: '450ms' }} />
        <g className="maki-ride">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => (
            <g key={k} transform={`translate(${50 + k * 42} ${k % 2 ? 88 : 22}) scale(0.62)`}>
              <SushiPiece kind={k} />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

function Rule({ kind, children }: { kind: number; children: ReactNode }) {
  return (
    <p className="flex gap-3">
      <Sushi kind={kind} className="mt-0.5 size-7 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
