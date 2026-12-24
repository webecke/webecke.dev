/** Maki Loop's front page: carry on, today's rush, how to play, settings, every level you've reached and the ones ahead, and the leaderboard. */
import { useUser } from '@webecke/sdk/react';
import { Button, Card, CardContent, CardHeader, CardTitle, Container, cn } from '@webecke/ui';
import { CalendarDays, Check, Infinity as InfinityIcon, Lock, Play } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { BOX_SIZE } from '../../../shared/maki';
import { MAKI_BOARD, type MakiBoard, type MakiEntry } from '../../../shared/maki-board';
import { api } from '../../api';
import { BoardList, EmptyBoard, LeaderboardSection } from '../../components/Leaderboard';
import { Link, navigate } from '../../router';
import { asSwitch, haptic, hapticsAvailable } from '../waddle/haptics';
import { loadHaptics, saveHaptics } from '../waddle/storage';
import { dailyRound, levelRound } from './levels';
import { levelsListed, loadProgress, loadRound, shareLevel, stopwatch } from './storage';
import { KaitenScene } from './Scene';
import { Sushi } from './Sushi';

export const MAKI_SIGN_IN = 'Sign in to see the leaderboard, and to get on it yourself. Levels you clear signed out count once you sign in.';

/** The farthest level reached on this phone, shared with the account once someone's signed in. */
export function useReached(): number {
  const { user } = useUser();
  const [reached, setReached] = useState(() => loadProgress().level);
  useEffect(() => {
    if (!user) return;
    let live = true;
    shareLevel().then(
      (n) => live && setReached(n),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [user]);
  return reached;
}

export function MakiHome() {
  const reached = useReached();
  const [progress] = useState(loadProgress);
  const level = Math.max(progress.level, reached);
  const daily = dailyRound();
  const dailyBest = progress.best[daily.key];
  const current = levelRound(level);
  const started = !!loadRound(current.key)?.taps.length;
  const [haptics, setHaptics] = useState(loadHaptics);

  function pickHaptics(on: boolean) {
    setHaptics(on);
    saveHaptics(on);
    if (on) haptic('tick');
  }

  const last = levelsListed(level);

  return (
    <Container className="flex flex-1 flex-col gap-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
      <Hero />

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="w-full sm:flex-1" onClick={() => navigate('/maki/' + level)}>
          <Play /> {started ? 'Keep going' : 'Play'}: level {level}
        </Button>
        <Button size="lg" variant="outline" className="w-full sm:flex-1" onClick={() => navigate('/maki/today')}>
          {dailyBest !== undefined ? <Check /> : <CalendarDays />}
          Today’s rush{dailyBest !== undefined && ' · ' + stopwatch(dailyBest)}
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
          <span className="font-medium">Vibrate as you play</span>
          <input ref={asSwitch} type="checkbox" checked={haptics} onChange={(e) => pickHaptics(e.target.checked)} className="accent-primary size-6 shrink-0 cursor-pointer" />
        </label>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xl font-bold">Levels</h3>
          <span className="bg-primary/10 text-primary inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold">
            <InfinityIcon className="size-4" aria-hidden /> Endless
          </span>
        </div>
        <ol className="grid grid-cols-5 gap-2 sm:grid-cols-8">
          {/* Every level up to the one you've reached, and the ones still to come, locked, so you can see what's ahead. */}
          {Array.from({ length: last }, (_, i) => i + 1).map((n) => {
            const best = progress.best['level:' + n];
            if (n > level) {
              return (
                <li key={n}>
                  <span
                    aria-label={'Level ' + n + ', locked'}
                    className="bg-muted text-muted-foreground relative flex h-16 flex-col items-center justify-center rounded-xl text-lg font-bold tabular-nums opacity-70"
                  >
                    <span>{n}</span>
                    <Lock className="size-3.5" aria-hidden />
                  </span>
                </li>
              );
            }
            return (
              <li key={n}>
                <Link
                  href={'/maki/' + n}
                  aria-label={'Level ' + n + (best !== undefined ? ', cleared in ' + stopwatch(best) : '')}
                  className={cn(
                    'relative flex h-16 flex-col items-center justify-center overflow-hidden rounded-xl text-lg font-bold tabular-nums',
                    'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
                    best !== undefined ? 'maki-tile-done' : 'maki-tile',
                  )}
                >
                  {best !== undefined ? (
                    <>
                      <Sushi kind={(n - 1) % 8} className="size-9" />
                      <span className="-mt-0.5 text-xs font-bold">{n}</span>
                    </>
                  ) : (
                    <span>{n}</span>
                  )}
                </Link>
              </li>
            );
          })}
          {/* Levels never run out: the list always ends with a tile that says so. */}
          <li aria-label={'More levels after level ' + last + ', and on without end'}>
            <span
              aria-hidden
              className="border-muted-foreground/40 text-muted-foreground relative flex h-16 flex-col items-center justify-center rounded-xl border-2 border-dashed text-lg font-bold opacity-80"
            >
              <span>…</span>
              <InfinityIcon className="size-4" />
            </span>
          </li>
        </ol>
        <p className="bg-muted flex items-start gap-2 rounded-lg px-3 py-2 text-sm">
          <InfinityIcon className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <strong>Endless: there’s no last level.</strong> Level {last + 1}, {last + 2}, {last + 3} and more keep coming. Clear a level to open the next
            one. Levels grow as you go: more kinds of sushi, fewer spare boxes, a shorter belt.
          </span>
        </p>
      </section>

      <LeaderboardSection title="Leaderboard" href="/maki/leaderboard" linkLabel="See all" signIn={MAKI_SIGN_IN}>
        <MakiBoardList limit={5} />
      </LeaderboardSection>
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

/** The board: farthest level reached first. Shares this phone's level first, so you're on it as far as you've got. */
export function MakiBoardList({ limit }: { limit?: number }) {
  return (
    <BoardList<MakiEntry>
      board={'maki:' + MAKI_BOARD}
      load={() =>
        shareLevel()
          .catch(() => {})
          .then(() => api<MakiBoard>('/api/maki/boards/' + MAKI_BOARD))
      }
      limit={limit}
      compact={limit !== undefined}
      empty={<EmptyBoard>Nobody’s cleared a level yet. Be the first!</EmptyBoard>}
      show={(row) => ({ value: 'Level ' + row.reached, detail: 'reached' })}
    />
  );
}
