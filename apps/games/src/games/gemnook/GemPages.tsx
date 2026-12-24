/**
 * Gem Nook's pages:
 * - /gemnook: the pictures, how to play, and the next level.
 * - /gemnook/<n>: picture n. Tap a wrong gem to send its matching neighbors to the
 *   tray; tap an empty socket to pull a matching gem from the tray.
 */
import { Button, ButtonLink, Container, cn } from '@webecke/ui';
import { ArrowLeft, Check, Infinity as InfinityIcon, Lock, Play as PlayIcon, RotateCcw, Undo2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { GEM_LOOK, GemArt, GemnookIcon } from './art';
import {
  clonePlay,
  correct,
  isSocket,
  isStuck,
  isWon,
  misplaced,
  startPlay,
  tapBoard,
  trayFree,
  type Play,
} from '../../../shared/gemnook';
import { levelAt, levelsListed } from '../../../shared/gemnook-levels';
import { Link, navigate } from '../../router';
import { isOpen, loadProgress, nextLevel, recordWin } from './storage';
import { trackPlay } from '../../plays';

const NAME = 'Gem Nook';

export function GemnookHome() {
  const progress = loadProgress();
  const next = nextLevel(progress);
  const last = levelsListed(next);
  return (
    <Container wide className="flex flex-1 flex-col gap-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
      <section className="gemnook-hero relative overflow-hidden rounded-3xl p-5 text-white sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <GemnookIcon className="size-20 shrink-0 sm:size-28" />
          <div className="flex flex-col gap-2">
            <h2 className="text-4xl leading-none font-bold sm:text-5xl">{NAME}</h2>
            <p className="max-w-lg text-violet-100 sm:text-lg">Sort the gems into the matching colors. Pictures keep coming, each a little bigger.</p>
          </div>
        </div>
      </section>

      <Button size="lg" className="w-full sm:w-auto sm:self-start" onClick={() => navigate(`/gemnook/${next}`)}>
        <PlayIcon /> {progress.done === 0 ? 'Play level 1' : `Play level ${next}`}
      </Button>

      <section className="flex flex-col gap-3" aria-label="Levels">
        <div className="flex flex-wrap items-baseline gap-3">
          <h3 className="text-lg font-bold">Pictures</h3>
          <span className="bg-primary/10 text-primary inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold">
            <InfinityIcon className="size-4" aria-hidden /> Endless
          </span>
        </div>
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
          {Array.from({ length: last }, (_, i) => levelAt(i + 1)!).map((level) => {
            const cleared = level.n <= progress.done;
            const open = isOpen(progress, level.n);
            return (
              <li key={level.n}>
                {open ? (
                  <Link
                    href={`/gemnook/${level.n}`}
                    aria-label={`Level ${level.n}, ${level.name}${cleared ? ', finished' : ''}`}
                    className={cn(
                      'focus-visible:ring-ring flex min-h-16 flex-col items-center justify-center rounded-xl border px-2 py-2 text-center focus-visible:ring-2 focus-visible:outline-none',
                      cleared ? 'bg-card shadow-card' : 'bg-primary text-primary-foreground shadow-card border-transparent',
                    )}
                  >
                    <span className="text-lg font-bold tabular-nums">{level.n}</span>
                    <span className="text-sm">{level.name}</span>
                    {cleared && <Check className="size-4" aria-hidden />}
                  </Link>
                ) : (
                  <span aria-label={`Level ${level.n}, ${level.name}, locked`} className="bg-muted text-muted-foreground flex min-h-16 flex-col items-center justify-center rounded-xl px-2 py-2 text-center">
                    <span className="text-lg font-bold tabular-nums">{level.n}</span>
                    <span className="text-sm">{level.name}</span>
                    <Lock className="size-4" aria-hidden />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        <p className="text-muted-foreground text-sm">
          Finish a picture to open the next. There’s no last level: {last + 1}, {last + 2}, {last + 3} and more keep coming.
          {progress.done > 0 ? ` ${progress.done} finished.` : ''}
        </p>
      </section>

      <section className="flex flex-col gap-2" aria-label="How to play">
        <h3 className="text-lg font-bold">How to play</h3>
        <HowTo />
      </section>
    </Container>
  );
}

function HowTo() {
  return (
    <ul className="text-muted-foreground flex list-disc flex-col gap-2 pl-5 text-sm sm:text-base">
      <li>Each picture is made of round gems. The socket under a gem shows the color that belongs there.</li>
      <li>Tap a gem that is on the wrong color. It and the touching wrong gems of the same color go into the tray, as many as fit.</li>
      <li>Tap an empty socket to pull a matching gem from the tray. Gems already on the right color stay put.</li>
      <li>Fill every socket to finish. Undo takes back the last move. If the tray is full and nothing can go down, restart the picture.</li>
    </ul>
  );
}

export function GemnookPlay({ n }: { n: number }) {
  const level = levelAt(n);
  if (!level) return null;
  return <PlayLevel key={n} n={n} />;
}

function PlayLevel({ n }: { n: number }) {
  const level = levelAt(n)!;
  const progress = loadProgress();
  const [play, setPlay] = useState<Play>(() => startPlay(level));
  const [past, setPast] = useState<Play[]>([]);
  const [won, setWon] = useState(false);
  // The first move starts the go; Restart starts another once you move again.
  const counted = useRef(false);
  const stuck = isStuck(level, play);
  const free = trayFree(level, play);

  const cells = useMemo(() => Array.from({ length: level.rows * level.cols }, (_, i) => i), [level]);

  function commit(next: Play) {
    setPast((p) => [...p, clonePlay(play)]);
    setPlay(next);
    if (isWon(level, next)) {
      recordWin(n);
      setWon(true);
    }
  }

  function onCell(i: number) {
    if (won) return;
    const next = tapBoard(level, play, i);
    if (!next) return;
    if (!counted.current) {
      counted.current = true;
      trackPlay('gemnook');
    }
    commit(next);
  }

  function undo() {
    const prev = past.at(-1);
    if (!prev) return;
    setPast((p) => p.slice(0, -1));
    setPlay(prev);
    setWon(false);
  }

  function restart() {
    counted.current = false;
    setPlay(startPlay(level));
    setPast([]);
    setWon(false);
  }

  if (!isOpen(progress, n) && progress.done < n) {
    return (
      <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
        <p className="text-lg">Level {n} isn’t open yet. Finish the pictures before it first.</p>
        <ButtonLink href="/gemnook">Back</ButtonLink>
      </Container>
    );
  }

  const trayCols = Math.ceil(level.traySize / 2);

  return (
    <Container wide className="flex flex-1 flex-col gap-3 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:gap-4 sm:py-6">
      <div className="flex items-center gap-2">
        <Link href="/gemnook" aria-label="All pictures" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">
          {level.name} <span className="text-muted-foreground font-normal">· {n}</span>
        </h2>
        <Button variant="outline" className="min-h-11 min-w-11 px-3" onClick={undo} disabled={!past.length} aria-label="Undo">
          <Undo2 /> <span className="hidden sm:inline">Undo</span>
        </Button>
        <Button variant="outline" className="min-h-11 min-w-11 px-3" onClick={restart} aria-label="Restart">
          <RotateCcw /> <span className="hidden sm:inline">Restart</span>
        </Button>
      </div>

      <div className="md:grid md:grid-cols-[minmax(22rem,28rem)_minmax(16rem,1fr)] md:items-start md:gap-8">
        <div className="flex flex-col gap-3">
          <div
            className="gemnook-board mx-auto grid w-full max-w-[min(100%,28rem)] gap-1 rounded-2xl p-2"
            style={{ gridTemplateColumns: `repeat(${level.cols}, minmax(0, 1fr))` }}
            role="grid"
            aria-label={`${level.name} picture`}
          >
            {cells.map((i) => {
              if (!isSocket(level, i)) return <span key={i} className="aspect-square" />;
              const gem = play.gems[i] ?? 0;
              const target = level.target[i]!;
              const look = GEM_LOOK[target - 1]!;
              const home = correct(level, play.gems, i);
              const wrong = misplaced(level, play.gems, i);
              return (
                <button
                  key={i}
                  type="button"
                  role="gridcell"
                  onClick={() => onCell(i)}
                  aria-label={
                    gem
                      ? `${home ? 'Settled' : 'Wrong'} gem, socket wants color ${target}`
                      : `Empty socket, wants color ${target}`
                  }
                  className={cn(
                    'gemnook-socket focus-visible:ring-ring relative aspect-square min-h-11 rounded-full focus-visible:ring-2 focus-visible:outline-none',
                    wrong && 'gemnook-wrong',
                    home && 'gemnook-home',
                  )}
                  style={{ ['--socket' as string]: look.fill }}
                >
                  {gem ? <GemArt color={gem} className={cn('size-full', wrong && 'gemnook-gem-wrong')} /> : <span className="gemnook-hole" />}
                </button>
              );
            })}
          </div>

          <div className="gemnook-tray mx-auto w-full max-w-[min(100%,28rem)] rounded-2xl p-2" aria-label={`Holding tray, ${play.tray.length} of ${level.traySize} filled`}>
            <p className="text-muted-foreground mb-1 px-1 text-xs font-semibold tracking-wide uppercase">Tray · {free} free</p>
            <div className="mx-auto grid w-full max-w-sm gap-2" style={{ gridTemplateColumns: `repeat(${trayCols}, minmax(0, 1fr))` }}>
              {Array.from({ length: level.traySize }, (_, s) => {
                const gem = play.tray[s] ?? 0;
                return (
                  <div key={s} className="gemnook-slot mx-auto flex aspect-square w-full max-w-12 items-center justify-center rounded-full sm:max-w-14">
                    {gem ? <GemArt color={gem} className="size-[78%]" /> : null}
                  </div>
                );
              })}
            </div>
          </div>

          {stuck && !won && (
            <p className="text-center text-sm font-semibold" role="status">
              The tray is full and none of those gems can go down. Undo or restart the picture.
            </p>
          )}
        </div>

        <aside className="mt-4 hidden md:mt-0 md:block">
          <h3 className="mb-2 text-lg font-bold">How to play</h3>
          <HowTo />
        </aside>
      </div>

      {won && (
        <div className="bg-card shadow-card mx-auto flex w-full max-w-md flex-col gap-3 rounded-2xl p-4 text-center">
          <p className="text-xl font-bold">Picture finished!</p>
          <p className="text-muted-foreground text-sm">Every gem is on its matching color.</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button onClick={() => navigate(`/gemnook/${n + 1}`)}>
              <PlayIcon /> Next picture
            </Button>
            <Button variant="outline" onClick={() => navigate('/gemnook')}>
              All pictures
            </Button>
          </div>
        </div>
      )}
    </Container>
  );
}
