/** Maki Loop's front page: carry on, today's rush, how to play, settings, and every level you've reached. */
import { Button, Card, CardContent, CardHeader, CardTitle, Container, cn } from '@webecke/ui';
import { CalendarDays, Check, Lock, Play } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { BOX_SIZE } from '../../../shared/maki';
import { Link, navigate } from '../../router';
import { asSwitch, haptic, hapticsAvailable } from '../waddle/haptics';
import { loadHaptics, saveHaptics } from '../waddle/storage';
import { dailyRound, levelRound } from './levels';
import { LEVELS_SHOWN, loadProgress, loadRound, stopwatch } from './storage';
import { KaitenScene } from './Scene';
import { Sushi } from './Sushi';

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
          <Rule kind={3}>
            Tap a box: its last piece waits at the box’s opening and hops onto the next empty seat that comes by. The belt carries
            it round past every box.
          </Rule>
          <Rule kind={5}>
            A piece drops into the <strong>first box it reaches</strong> with room: an empty box, or one with the same kind on top.
            It goes all the way round before it can drop back where it came from. Timing matters: whatever reaches an empty box
            first takes it.
          </Rule>
          <Rule kind={2}>
            The belt has only a few seats (the dots over the board), so think before you tap. If every seat is full and nothing on
            them can drop anywhere, the kitchen jams and it’s over: try again.
          </Rule>
          <Rule kind={6}>The clock starts at your first tap. Pause hides the board. Keys 1–9 and 0 tap boxes on a keyboard; P pauses.</Rule>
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
          {/* Every level up to the one you've reached, and the ones still to come, locked, so you can see what's ahead. */}
          {Array.from({ length: Math.max(LEVELS_SHOWN, progress.level + 1) }, (_, i) => i + 1).map((level) => {
            const best = progress.best[`level:${level}`];
            if (level > progress.level) {
              return (
                <li key={level}>
                  <span
                    aria-label={`Level ${level}, locked`}
                    className="bg-muted text-muted-foreground relative flex h-16 flex-col items-center justify-center rounded-xl text-lg font-bold tabular-nums opacity-70"
                  >
                    <span>{level}</span>
                    <Lock className="size-3.5" aria-hidden />
                  </span>
                </li>
              );
            }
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
        <p className="text-muted-foreground text-sm">Clear a level to open the next one. Levels grow as you go: more kinds of sushi, fewer spare boxes, a shorter belt.</p>
      </section>
    </Container>
  );
}

/** The top of the page: the name on the noren, over the counter and its belt. */
function Hero() {
  return (
    <KaitenScene>
      <h2 className="text-4xl font-bold text-white">Maki Loop</h2>
      <p className="max-w-[72%] font-medium text-orange-100">Sort the sushi before the belt backs up.</p>
    </KaitenScene>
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
