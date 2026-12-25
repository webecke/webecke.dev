/** Waddles' front page: carry on, today's puzzle and its leader bird, the furthest leader bird, how to play, and every level you've reached. */
import { Button, Card, CardContent, CardHeader, CardTitle, Container, cn } from '@webecke/ui';
import { CalendarDays, Check, Play } from 'lucide-react';
import { useUser } from '@webecke/sdk/react';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../../api';
import { Link, navigate } from '../../router';
import { FurthestLeaderboard, RoundLeaderboard } from './LeaderboardPage';
import { sendUnsent } from './sync';
import { dailyRound, levelRound, makeAhead } from './levels';
import { Mark, Penguin } from './Penguin';
import { Scene } from './Scene';
import { Lives } from './Lives';
import { asSwitch, haptic, hapticsAvailable } from './haptics';
import { clock } from '../../../shared/boards';
import { LATEST_WIPE } from '../../../shared/waddle-save';
import { loadGame, loadHaptics, loadMode, loadProgress, loadSuperPenguin, mergeSolved, saveHaptics, saveMode, saveSuperPenguin, type Mode } from './storage';

export function WaddleHome() {
  const [progress, setProgress] = useState(loadProgress);
  const { user } = useUser();
  // Set once this phone's progress has reached the account, so the furthest leaderboard
  // shows it.
  const [synced, setSynced] = useState(false);

  // Signed in: share this phone's progress with the account, pick up any made on another
  // phone, and send any solves that didn't reach the leaderboard when they were made.
  useEffect(() => {
    if (!user) return;
    api<{ solved: number }>('/api/waddle/progress', { method: 'POST', body: JSON.stringify({ solved: loadProgress().level - 1, wipe: LATEST_WIPE }) })
      .then(({ solved }) => setProgress(mergeSolved(solved)))
      .then(() => sendUnsent())
      .catch(() => {}) // Offline: this phone's progress is enough for now.
      .finally(() => setSynced(true));
  }, [user]);
  const daily = dailyRound();
  const dailyBest = progress.best[daily.key];
  const current = levelRound(progress.level);
  const started = loadGame(current.key, current.size)?.board.some(Boolean);
  // The level Play opens gets its board made now, so a big one is ready when it opens.
  useEffect(() => makeAhead(current), [current.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [mode, setMode] = useState<Mode>(loadMode);

  const [haptics, setHaptics] = useState(loadHaptics);
  const [superPenguin, setSuperPenguin] = useState(loadSuperPenguin);

  function pick(m: Mode) {
    setMode(m);
    saveMode(m);
  }

  function pickSuper(on: boolean) {
    setSuperPenguin(on);
    saveSuperPenguin(on);
  }

  function pickHaptics(on: boolean) {
    setHaptics(on);
    saveHaptics(on);
    if (on) haptic('tick'); // A sample, so you know what it feels like.
  }

  return (
    <Container className="flex flex-1 flex-col gap-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
      <Scene className="h-56 sm:h-64">
        <div className="relative max-w-[75%] px-5 pt-4">
          <h2 className="text-4xl font-bold text-[#0d3b52] dark:text-white">Waddles</h2>
          <p className="font-medium text-[#24536b] dark:text-sky-100">Every penguin needs its own ice.</p>
        </div>
      </Scene>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="w-full sm:flex-1" onClick={() => navigate(`/waddles/${progress.level}`)}>
          <Play /> {started ? 'Keep going' : 'Play'}: level {progress.level}
        </Button>
        <Button size="lg" variant="outline" className="w-full sm:flex-1" onClick={() => navigate('/waddles/today')}>
          {dailyBest !== undefined ? <Check /> : <CalendarDays />}
          Today’s puzzle{dailyBest !== undefined && ` · ${clock(dailyBest)}`}
        </Button>
      </div>
      {/* Loaded again once this phone's waiting solves have gone up. */}
      <RoundLeaderboard key={`${daily.key}:${synced}`} board={daily.key} />
      <FurthestLeaderboard key={String(synced)} />

      <div className="flex flex-col gap-2">
        <div className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1" role="group" aria-label="Mode">
          <Button variant={mode === 'lives' ? 'default' : 'ghost'} aria-pressed={mode === 'lives'} onClick={() => pick('lives')}>
            <Lives left={3} decorative /> 3 lives
          </Button>
          <Button variant={mode === 'relaxed' ? 'default' : 'ghost'} aria-pressed={mode === 'relaxed'} onClick={() => pick('relaxed')}>
            Relaxed
          </Button>
        </div>
        <p className="text-muted-foreground text-center text-sm">
          {mode === 'lives'
            ? 'Every penguin is checked as you place it. A wrong one costs a life; lose all three and the level starts over.'
            : 'No lives: place penguins anywhere, and rule breaks show in red. Good for learning, but a Relaxed solve gets no time on the leader bird, and it still counts as a try.'}
        </p>
        <label className="bg-muted flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2">
          <span className="flex min-w-0 flex-col">
            <span className="font-medium">Super penguin</span>
            <span className="text-muted-foreground text-sm">
              Each penguin marks × on every square it rules out. Stays on for every level until you turn it off. Times go on the leader birds marked “super penguin”.
            </span>
          </span>
          <input
            ref={asSwitch}
            type="checkbox"
            checked={superPenguin}
            onChange={(e) => pickSuper(e.target.checked)}
            className="accent-primary size-6 shrink-0 cursor-pointer"
          />
        </label>
        {hapticsAvailable() && (
          // A native switch: Safari draws it as one (and it ticks on iPhones); others show a checkbox.
          <label className="bg-muted flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2">
            <span className="font-medium">Vibrate as you play</span>
            <input
              ref={asSwitch}
              type="checkbox"
              checked={haptics}
              onChange={(e) => pickHaptics(e.target.checked)}
              className="accent-primary size-6 shrink-0 cursor-pointer"
            />
          </label>
        )}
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
            Tap a square to mark it <Mark className="inline size-5 align-middle" /> (no penguin here), and tap it again
            to clear it. Double-tap a square for a penguin. Drag across squares to mark lots at once.
          </Rule>
          <Rule>Hold a square for a second to put a ? on it: a note that means nothing to the rules, so you can point at it. Tap it to clear it.</Rule>
          <Rule>Each time a level starts, its board is turned or flipped and recolored: the same puzzle, a new look. Close the browser and an unfinished level starts over.</Rule>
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
                  href={`/waddles/${level}`}
                  aria-label={`Level ${level}${best !== undefined ? `, solved in ${clock(best)}` : ''}`}
                  className={cn(
                    'ice relative flex h-16 flex-col items-center justify-center overflow-hidden rounded-xl text-lg font-bold tabular-nums',
                    'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
                    best !== undefined ? `${TILE[(level - 1) % TILE.length]} text-[#0d3b52]` : 'sea-frame text-white',
                  )}
                >
                  {best !== undefined ? (
                    <>
                      <Penguin className="relative size-9" mood="happy" />
                      <span className="relative -mt-0.5 text-xs font-bold">{level}</span>
                    </>
                  ) : (
                    <span className="relative">{level}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
        <p className="text-muted-foreground text-sm">Boards grow as you go: 5×5 to start, up to 11×11.</p>
      </section>
    </Container>
  );
}

const TILE = ['floe-5', 'floe-4', 'floe-3', 'floe-2', 'floe-1', 'floe-0', 'floe-6'];

function Rule({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-3">
      <span className="floe-5 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full">
        <Penguin className="size-5" />
      </span>
      <span>{children}</span>
    </p>
  );
}
