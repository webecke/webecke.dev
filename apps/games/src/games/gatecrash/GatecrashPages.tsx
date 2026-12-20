/**
 * Gatecrash's pages (they load lazily):
 *
 * - /gatecrash: play the next level, spend coins on upgrades, the levels so far with
 *   their stars, and how to play. Levels keep coming; there is no last one.
 * - /gatecrash/<n>: level n. The band marches on its own; drag (or hold ← →) to pick
 *   gates, dodge spikes and blades, and line up shots. Escape or P pauses. A run ends at
 *   the Gatekeeper, won or lost, and its coins go toward upgrades either way.
 *
 * The rules are shared/gatecrash/; the canvas is PlayField.tsx and draw.ts. Progress stays
 * on the phone (storage.ts).
 */
import { Button, ButtonLink, Container, cn } from '@webecke/ui';
import { ArrowLeft, Coins, Infinity as InfinityIcon, Lock, Pause, Play, RotateCcw, Star, Users } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { isLevelNumber, levelPlan, starsFor } from '../../../shared/gatecrash/levels';
import {
  UPGRADES,
  UPGRADE_INFO,
  UPGRADE_MAX,
  bowPower,
  buy,
  finishRun,
  isOpen,
  levelsDone,
  levelsListed,
  nextLevel,
  startBand,
  upgradeCost,
  type Progress,
  type Upgrade,
} from '../../../shared/gatecrash/progress';
import { Fit, FullScreenButton, PlayFrame, useFullScreenPlay, useQuietFocus } from '../../components/PlayFrame';
import { Link, navigate } from '../../router';
import { GatecrashIcon } from './art';
import { PlayField, type RunEnd } from './PlayField';
import { loadProgress, saveProgress } from './storage';

const NAME = 'Gatecrash';
/** The road's shape on screen: taller than wide, like a phone. */
const RATIO = 9 / 14;

function useProgress(): [Progress, (p: Progress) => void] {
  const [p, set] = useState(loadProgress);
  return [p, (next: Progress) => set(saveProgress(next))];
}

export function GatecrashHome() {
  const [progress, setProgress] = useProgress();
  const done = levelsDone(progress);
  const next = nextLevel(progress);
  const last = levelsListed(next);
  const stars = Object.values(progress.stars).reduce<number>((s, n) => s + n, 0);
  return (
    <Container wide className="flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <section className="gatecrash-sky relative overflow-hidden rounded-3xl p-5 text-[#1d2a3a] sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <GatecrashIcon className="size-20 shrink-0 shadow-md sm:size-32" />
          <div className="flex flex-col gap-2">
            <h2 className="text-4xl leading-none font-bold sm:text-5xl">{NAME}</h2>
            <p className="max-w-lg sm:text-lg">
              Your little band of archers marches on its own. Steer it through the gates that make it bigger, dodge the traps, and crash through the Gatekeeper at the end of the road.
            </p>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:items-start">
        <div className="flex flex-col gap-5">
          <Button size="lg" className="w-full sm:w-auto sm:self-start" onClick={() => navigate(`/gatecrash/${next}`)}>
            <Play /> {done === 0 ? 'Play level 1' : `Play level ${next}`}
          </Button>

          <section className="flex flex-col gap-3" aria-label="Levels">
            <div className="flex flex-wrap items-baseline gap-3">
              <h3 className="text-lg font-bold">Levels</h3>
              <span className="bg-primary/10 text-primary inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold">
                <InfinityIcon className="size-4" aria-hidden /> Endless
              </span>
              <span className="text-muted-foreground flex items-center gap-1 text-sm">
                <Star className="size-4 fill-[#f2c14e] text-[#b07800]" aria-hidden /> {stars} {stars === 1 ? 'star' : 'stars'}
              </span>
            </div>
            <ol className="grid grid-cols-5 gap-2 sm:grid-cols-8">
              {Array.from({ length: last }, (_, i) => i + 1).map((level) => {
                const won = progress.stars[level];
                const open = isOpen(progress, level);
                return (
                  <li key={level}>
                    {open ? (
                      <Link
                        href={`/gatecrash/${level}`}
                        aria-label={`Level ${level}${won ? `, ${won} ${won === 1 ? 'star' : 'stars'}` : ''}`}
                        className={cn(
                          'focus-visible:ring-ring flex h-14 flex-col items-center justify-center rounded-xl border text-lg font-bold tabular-nums focus-visible:ring-2 focus-visible:outline-none',
                          won ? 'bg-card shadow-card' : 'bg-primary text-primary-foreground shadow-card border-transparent',
                        )}
                      >
                        {level}
                        {won ? <StarRow stars={won} small /> : null}
                      </Link>
                    ) : (
                      <span aria-label={`Level ${level}, locked`} className="bg-muted text-muted-foreground flex h-14 flex-col items-center justify-center rounded-xl text-lg font-bold tabular-nums">
                        {level}
                        <Lock className="size-3.5" aria-hidden />
                      </span>
                    )}
                  </li>
                );
              })}
              <li aria-label={`More levels after level ${last}, and on without end`}>
                <span
                  aria-hidden
                  className="border-muted-foreground/40 text-muted-foreground flex h-14 flex-col items-center justify-center rounded-xl border-2 border-dashed text-lg font-bold"
                >
                  <span>…</span>
                  <InfinityIcon className="size-3.5" />
                </span>
              </li>
            </ol>
            <p className="text-muted-foreground text-sm">
              Beat the Gatekeeper to open the next level. More archers left over means more stars. There’s no last level: {last + 1}, {last + 2}, {last + 3} and more keep coming.
            </p>
          </section>

          <section className="flex flex-col gap-2" aria-label="How to play">
            <h3 className="text-lg font-bold">How to play</h3>
            <HowTo />
          </section>
        </div>

        <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="Upgrades">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold">Upgrades</h3>
            <CoinCount coins={progress.coins} className="ml-auto" />
          </div>
          <p className="text-muted-foreground text-sm">Every run earns coins, even one the Gatekeeper wins. Spend them here; upgrades last for every level.</p>
          <UpgradeList progress={progress} onBuy={(which) => setProgress(buy(progress, which))} />
        </section>
      </div>
    </Container>
  );
}

function HowTo() {
  return (
    <ul className="text-muted-foreground flex list-disc flex-col gap-1.5 pl-5 text-sm [&_b]:text-foreground">
      <li>
        <b>Drag</b> left and right anywhere on the road to steer, or hold <b>← →</b> (or <b>A D</b>). The band marches forward by itself.
      </li>
      <li>
        Walk through <b>one gate</b> in each row. Blue ones grow your band, red ones shrink it. Do the sums: is <b>+9</b> or <b>×2</b> better right now?
      </li>
      <li>
        Your archers <b>shoot ahead</b> all the time. Gates with a target <b>grow when you shoot them</b>, so a −4 can turn into a +10. Shoot crates open for archers or coins.
      </li>
      <li>
        <b>Bandits</b> charge and fight one for one; shoot them down as they come. Steer round <b>spikes</b> and the swinging <b>blade</b>.
      </li>
      <li>
        The <b>Gatekeeper</b> waits at the end. Get there with more archers than its number to win.
      </li>
      <li>
        <b>Esc</b> or <b>P</b> pauses.
      </li>
    </ul>
  );
}

function CoinCount({ coins, className }: { coins: number; className?: string }) {
  return (
    <span className={cn('flex items-center gap-1 font-bold tabular-nums', className)} aria-label={`${coins} coins`}>
      <Coins className="size-4 text-[#b8860b]" aria-hidden />
      {coins.toLocaleString()}
    </span>
  );
}

function StarRow({ stars, small }: { stars: number; small?: boolean }) {
  return (
    <span className="flex gap-0.5" aria-hidden>
      {[1, 2, 3].map((i) => (
        <Star key={i} className={cn(small ? 'size-3' : 'size-7', i <= stars ? 'fill-[#f2c14e] text-[#b07800]' : 'text-muted-foreground/40')} />
      ))}
    </span>
  );
}

function UpgradeList({ progress, onBuy, compact }: { progress: Progress; onBuy: (which: Upgrade) => void; compact?: boolean }) {
  return (
    <ul className="flex flex-col gap-2">
      {UPGRADES.map((which) => {
        const level = progress.upgrades[which];
        const cost = upgradeCost(which, level);
        const info = UPGRADE_INFO[which];
        const can = cost !== null && progress.coins >= cost;
        return (
          <li key={which} className={cn('flex items-center gap-3', !compact && 'bg-muted/50 rounded-xl p-2 pl-3')}>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold">
                {info.name} <span className="text-muted-foreground text-sm font-normal tabular-nums">{level}/{UPGRADE_MAX}</span>
              </span>
              <span className={cn('text-sm', compact ? 'opacity-80' : 'text-muted-foreground')}>{info.what(level)}</span>
            </div>
            {cost === null ? (
              <span className={cn('text-sm font-semibold', compact ? 'opacity-80' : 'text-muted-foreground')}>Maxed</span>
            ) : (
              <Button size="sm" variant={can ? 'default' : 'outline'} disabled={!can} onClick={() => onBuy(which)} aria-label={`Buy ${info.name} for ${cost} coins`}>
                <Coins aria-hidden /> {cost}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

type End = RunEnd & { stars: 0 | 1 | 2 | 3; coins: number; best: number };

export function GatecrashPlay({ level }: { level: number }) {
  const [progress, setProgress] = useProgress();
  const open = isOpen(progress, level);
  // Don't build a road for a locked or nonsense level: a huge number must not hang the page.
  const plan = open ? levelPlan(level) : undefined;
  const [runId, setRunId] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState({ band: startBand(progress), coins: 0, started: false });
  const [end, setEnd] = useState<End | null>(null);
  const play = useFullScreenPlay({ touchDefault: true });

  const again = useCallback(() => {
    setRunId((n) => n + 1);
    setEnd(null);
    setPaused(false);
  }, []);

  const onEnd = useCallback(
    (run: RunEnd) => {
      if (!plan) return;
      const current = loadProgress();
      const stars = run.won ? starsFor(run.leftover, plan.bossHp) : 0;
      const { progress: next, coins } = finishRun(current, { level, won: run.won, picked: run.picked, leftover: run.leftover, stars });
      setProgress(next);
      setEnd({ ...run, stars, coins, best: next.stars[level] ?? 0 });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [level, plan],
  );

  // Escape or P pauses; leaving the page pauses too.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'p') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    const hide = () => document.visibilityState === 'hidden' && setPaused(true);
    window.addEventListener('keydown', key);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('keydown', key);
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);

  if (!isLevelNumber(level)) return <Missing text={`There’s no level ${level}.`} />;
  if (!open) return <Missing text={`Level ${level} opens once you beat level ${level - 1}.`} level={nextLevel(progress)} />;
  if (!plan) return <Missing text={`There’s no level ${level}.`} />;

  const status = (
    <div className="flex items-center gap-3">
      <span className="flex items-center gap-1 text-lg font-bold tabular-nums" aria-label={`${hud.band} archers`}>
        <Users className="size-5 text-[#2f7de1]" aria-hidden />
        {hud.band}
      </span>
      <CoinCount coins={hud.coins} />
      <span className="ml-auto flex items-baseline gap-2">
        <span className="text-muted-foreground text-sm">Level</span>
        <span className="text-xl font-bold tabular-nums">{level}</span>
      </span>
      <Button variant="outline" size="icon" aria-label={paused ? 'Carry on' : 'Pause'} aria-pressed={paused} disabled={!!end} onClick={() => setPaused((p) => !p)}>
        {paused ? <Play /> : <Pause />}
      </Button>
    </div>
  );

  return (
    <Container className="flex flex-1 flex-col gap-4 py-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link href="/gatecrash" aria-label={`Back to ${NAME}`} className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">
          {NAME} · level {level}
        </h2>
        <FullScreenButton play={play} className="-mr-2 shrink-0" />
      </div>
      <PlayFrame
        play={play}
        bar={
          <>
            <FullScreenButton play={play} className="-ml-2 shrink-0" />
            <span className="min-w-0 flex-1 truncate font-bold">
              {NAME} · level {level}
            </span>
          </>
        }
        className={cn('mx-auto w-full max-w-md', play.on && 'max-w-none [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-xl')}
      >
        {status}
        <Fit ratio={RATIO} reserve="13rem" minWidth="16rem">
          <PlayField key={runId} plan={plan} band={startBand(progress)} power={bowPower(progress.upgrades.bows)} paused={paused || !!end} onHud={setHud} onEnd={onEnd} />
          {paused && !end && (
            <Over>
              <p className="text-2xl font-bold">Paused</p>
              <p className="opacity-80">The band will wait.</p>
              <OverButtons>
                <FocusedButton onClick={() => setPaused(false)}>
                  <Play /> Carry on
                </FocusedButton>
                <ButtonLink href="/gatecrash" variant="outline">
                  All levels
                </ButtonLink>
              </OverButtons>
            </Over>
          )}
          {end && <EndCard level={level} end={end} progress={progress} onBuy={(which) => setProgress(buy(progress, which))} onAgain={again} />}
        </Fit>
      </PlayFrame>
      {!play.on && <p className="text-muted-foreground text-center text-sm">Drag left and right, or hold ← →. Pick the gate that grows your band most.</p>}
    </Container>
  );
}

function EndCard({ level, end, progress, onBuy, onAgain }: { level: number; end: End; progress: Progress; onBuy: (which: Upgrade) => void; onAgain: () => void }) {
  return (
    <Over>
      <p className="text-2xl font-bold">{end.won ? `Level ${level} cleared!` : 'The Gatekeeper holds'}</p>
      {end.won ? (
        <>
          <StarRow stars={end.stars} />
          <p className="opacity-90">
            {end.leftover} {end.leftover === 1 ? 'archer' : 'archers'} made it through.
          </p>
        </>
      ) : (
        <p className="opacity-90">Your band was beaten. Biggest band this run: {end.peak}.</p>
      )}
      <p className="flex items-center gap-1 font-semibold">
        <Coins className="size-4 text-[#f5b912]" aria-hidden /> +{end.coins} coins
      </p>
      {!end.won && (
        <div className="w-full rounded-xl bg-white/10 p-2 text-left">
          <p className="mb-1 flex items-center text-sm font-semibold">
            Upgrade before you go again <CoinCount coins={progress.coins} className="ml-auto" />
          </p>
          <UpgradeList progress={progress} onBuy={onBuy} compact />
        </div>
      )}
      <OverButtons>
        {end.won ? (
          <FocusedButton onClick={() => navigate(`/gatecrash/${level + 1}`)}>
            <Play /> Level {level + 1}
          </FocusedButton>
        ) : (
          <FocusedButton onClick={onAgain}>
            <RotateCcw /> Try again
          </FocusedButton>
        )}
        {end.won && (
          <Button variant="outline" className="text-foreground" onClick={onAgain}>
            <RotateCcw /> Play again
          </Button>
        )}
        <ButtonLink href="/gatecrash" variant="outline" className="text-foreground">
          {end.won ? 'Levels and upgrades' : 'All levels'}
        </ButtonLink>
      </OverButtons>
    </Over>
  );
}

/** A card over the road: paused, or how the run went. */
function Over({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto rounded-2xl bg-[#121a2b]/80 p-4 text-center text-white" role="dialog" aria-modal="false">
      <div className="flex w-full max-w-xs flex-col items-center gap-2">{children}</div>
    </div>
  );
}

function OverButtons({ children }: { children: ReactNode }) {
  return <div className="mt-2 flex w-full flex-col gap-2 text-left [&>*]:w-full">{children}</div>;
}

function FocusedButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  const ref = useQuietFocus<HTMLButtonElement>(50);
  return (
    <Button ref={ref} onClick={onClick}>
      {children}
    </Button>
  );
}

function Missing({ text, level }: { text: string; level?: number }) {
  return (
    <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
      <p className="text-lg">{text}</p>
      {level !== undefined && <ButtonLink href={`/gatecrash/${level}`}>Play level {level}</ButtonLink>}
      <Link href="/gatecrash" className="text-muted-foreground text-sm underline">
        All levels
      </Link>
    </Container>
  );
}
