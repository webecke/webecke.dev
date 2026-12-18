/**
 * Beacon's pages: /beacon (your best wave, your sparks, and the workshop where you spend
 * them) and /beacon/play (a run). The rules are in shared/beacon/rules.ts; this runs the
 * clock, draws, banks sparks as they come, and passes Flare taps in.
 *
 * Sparks can only be spent between runs: the workshop is on /beacon, and a run's end
 * offers the way there.
 */
import { Button, cn } from '@webecke/ui';
import { ArrowLeft, Flame, Gauge, Lock, Pause, Play, RotateCcw, Shield, Sparkles, Trophy, Volume2, VolumeX, Zap } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BRANCHES,
  BRANCH_NAMES,
  UPGRADES,
  costOf,
  flare,
  flareCharge,
  flareReady,
  fmt,
  isUnlocked,
  newRun,
  recordBonus,
  sparksOf,
  step,
  upgradesIn,
  type Branch,
  type Run,
  type UpgradeId,
} from '../../../shared/beacon/rules';
import { newSeed } from '../../../shared/arcade';
import { FullScreenButton, Fit, PlayFrame, useFullScreenPlay } from '../../components/PlayFrame';
import { Link, navigate } from '../../router';
import { Panel, TablePage } from '../../table/parts';
import { useKeys } from '../arcade/Arcade';
import { haptic } from '../waddle/haptics';
import { BeaconIcon } from './art';
import { advance, draw, freshFx, react, type Fx } from './draw';
import { beaconSounds } from './sound';
import { SPEEDS, affordable, bank, buy, loadSave, writeSave, type Save } from './storage';

const NAME = 'Beacon';

const BRANCH_ICONS: Record<Branch, ReactNode> = {
  attack: <Zap className="size-5 text-[var(--brand-accent)]" />,
  defense: <Shield className="size-5 text-sky-500" />,
  fortune: <Sparkles className="size-5 text-amber-500" />,
};

/** A spark: the little star the game counts in. */
function Spark({ className }: { className?: string }) {
  return (
    <span className={cn('text-amber-500', className)} aria-hidden>
      ✦
    </span>
  );
}

/* ---------------------------------------------------------------------------------- */
/* /beacon                                                                             */
/* ---------------------------------------------------------------------------------- */

export function BeaconHome() {
  const [save, setSave] = useState(loadSave);
  const [bought, setBought] = useState<UpgradeId | null>(null);

  // Another tab (or a run that just ended) may have changed the save.
  useEffect(() => {
    const on = () => setSave(loadSave());
    window.addEventListener('storage', on);
    window.addEventListener('focus', on);
    return () => {
      window.removeEventListener('storage', on);
      window.removeEventListener('focus', on);
    };
  }, []);

  function purchase(id: UpgradeId) {
    const next = buy(loadSave(), id);
    if (!next) return;
    writeSave(next);
    setSave(next);
    setBought(id);
    haptic('tick');
  }

  const ready = affordable(save);
  const start = (
    <Button size="lg" className="h-14 w-full px-8 text-lg sm:w-auto" onClick={() => navigate('/beacon/play')}>
      <Flame /> {save.runs ? 'Light it again' : 'Light the beacon'}
    </Button>
  );

  return (
    <TablePage title={NAME} back="/" backLabel="All games">
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_50%_120%,var(--highlight),transparent_70%)] p-5 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-8">
          <BeaconIcon className="size-24 shrink-0 sm:size-36" />
          <div className="flex flex-1 flex-col gap-2">
            <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Keep the light burning</p>
            <h1 className="font-heading text-5xl leading-none font-bold">{NAME}</h1>
            <p className="text-muted-foreground max-w-lg sm:text-lg">
              A lighthouse on a rock in a storm. Shades come out of the dark from every side, and the light shoots them down on its own. Each one drops sparks. When the light goes out, spend your sparks on upgrades that last, and light it again.
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center">
          {start}
          <dl className="grid flex-1 grid-cols-3 gap-2 text-center sm:max-w-md">
            <Stat label="Best wave" value={save.bestWave ? String(save.bestWave) : '–'} />
            <Stat label="Sparks" value={fmt(save.sparks)} spark />
            <Stat label="Runs" value={String(save.runs)} />
          </dl>
        </div>
      </section>

      <Panel
        title="Workshop"
        icon={<Gauge className="text-primary size-5" />}
        action={
          <span className="font-heading text-xl font-bold tabular-nums" aria-label={`${save.sparks} sparks`}>
            <Spark /> {fmt(save.sparks)}
          </span>
        }
      >
        <p className="text-muted-foreground text-sm">
          {save.runs === 0
            ? 'Play a run first: sparks come from the shades the light puts out.'
            : ready
              ? `You can buy ${ready === 1 ? 'one upgrade' : `${ready} upgrades`} now. They last for every run from here on.`
              : 'Upgrades last for every run from here on. Some open once you reach a wave.'}
        </p>
        <div className="grid gap-4 lg:grid-cols-3">
          {BRANCHES.map((b) => (
            <div key={b} className="flex flex-col gap-2">
              <h4 className="flex items-center gap-2 font-bold">
                {BRANCH_ICONS[b]} {BRANCH_NAMES[b]}
              </h4>
              {upgradesIn(b).map((id) => (
                <UpgradeRow key={id} id={id} save={save} onBuy={() => purchase(id)} pop={bought === id} onPopped={() => setBought(null)} />
              ))}
            </div>
          ))}
        </div>
      </Panel>

      <div className="flex justify-center">{start}</div>

      <Panel title="How it works" icon={<Trophy className="text-primary size-5" />}>
        <div className="text-muted-foreground grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <p>
            <b className="text-foreground">The light aims itself.</b> It shoots the nearest shades within the dashed circle. Shades from further out walk in until they reach it.
          </p>
          <p>
            <b className="text-foreground">Flare</b> is yours to set off: tap the sea or the Flare button (or press Space) when it's charged, to blast every shade near the rock.
          </p>
          <p>
            <b className="text-foreground">Waves</b> get tougher. Darts are quick, Brutes are tough, Spitters stop out of reach and spit, and every tenth wave a Leviathan rises.
          </p>
          <p>
            <b className="text-foreground">Sparks</b> are kept as you earn them. Reaching a wave further than ever before adds a bonus. Spend them here, between runs.
          </p>
        </div>
      </Panel>
    </TablePage>
  );
}

function Stat({ label, value, spark }: { label: string; value: string; spark?: boolean }) {
  return (
    <div className="bg-card/70 rounded-xl border px-2 py-2">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="font-heading text-2xl font-bold tabular-nums">
        {spark && <Spark className="text-lg" />} {value}
      </dd>
    </div>
  );
}

function UpgradeRow({ id, save, onBuy, pop, onPopped }: { id: UpgradeId; save: Save; onBuy: () => void; pop: boolean; onPopped: () => void }) {
  const u = UPGRADES[id];
  const level = save.levels[id];
  const price = costOf(id, level);
  const open = isUnlocked(id, save.bestWave);
  const can = open && price !== null && price <= save.sparks;

  useEffect(() => {
    if (!pop) return;
    const t = setTimeout(onPopped, 400);
    return () => clearTimeout(t);
  }, [pop, onPopped]);

  return (
    <div className={cn('bg-muted/50 flex items-center gap-3 rounded-xl border p-3', !open && 'opacity-60', pop && 'beacon-pop')}>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2">
          <span className="font-bold">{u.name}</span>
          <span className="text-muted-foreground text-xs tabular-nums">
            {level}/{u.max}
          </span>
        </p>
        {open ? (
          <p className="text-muted-foreground text-sm">
            {u.effect(level)}
            {price !== null && <span className="text-foreground"> → {u.effect(level + 1)}</span>}
          </p>
        ) : (
          <p className="text-muted-foreground flex items-center gap-1 text-sm">
            <Lock className="size-3.5" /> Opens at wave {u.unlock}
          </p>
        )}
        <p className="text-muted-foreground/80 text-xs">{u.blurb}</p>
      </div>
      {open &&
        (price === null ? (
          <span className="text-muted-foreground text-sm font-semibold">Top level</span>
        ) : (
          <Button variant={can ? 'default' : 'outline'} disabled={!can} onClick={onBuy} className="min-w-24 tabular-nums" aria-label={`Buy ${u.name} level ${level + 1} for ${price} sparks`}>
            <Spark className={can ? 'text-current' : undefined} /> {fmt(price)}
          </Button>
        ))}
    </div>
  );
}

/* ---------------------------------------------------------------------------------- */
/* /beacon/play                                                                        */
/* ---------------------------------------------------------------------------------- */

type Phase = 'ready' | 'playing' | 'paused' | 'over';

interface Ending {
  wave: number;
  earned: number;
  bonus: number;
  bestBefore: number;
}

export function BeaconPlay() {
  const play = useFullScreenPlay({ touchDefault: true });
  const [save, setSave] = useState(loadSave);
  const saveRef = useRef(save);
  saveRef.current = save;
  const run = useRef<Run>(newRun(save.levels, newSeed()));
  const fx = useRef<Fx>(freshFx());
  const carry = useRef({ left: 0 });
  const banked = useRef(0);
  const bestBefore = useRef(save.bestWave);
  const done = useRef(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sounds = useRef<ReturnType<typeof beaconSounds> | null>(null);
  const [phase, setPhase] = useState<Phase>('ready');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [ending, setEnding] = useState<Ending | null>(null);
  const [, setTick] = useState(0);
  const r = run.current;

  const sfx = () => {
    if (!saveRef.current.sound) return null;
    sounds.current ??= beaconSounds();
    return sounds.current;
  };

  /** Writes this run's sparks so far into the save. */
  function bankNow(final: boolean) {
    const cur = run.current;
    let next = bank(loadSave(), cur.sparks, banked.current, cur.wave);
    banked.current = Math.floor(cur.sparks);
    if (final) {
      const bonus = recordBonus(bestBefore.current, cur.wave);
      next = { ...next, sparks: next.sparks + bonus, earned: next.earned + bonus, runs: next.runs + 1 };
    }
    writeSave(next);
    setSave(next);
  }

  /** The run's over: bank it all, once. */
  function finish() {
    if (done.current) return;
    done.current = true;
    const cur = run.current;
    bankNow(true);
    setEnding({ wave: cur.wave, earned: sparksOf(cur), bonus: recordBonus(bestBefore.current, cur.wave), bestBefore: bestBefore.current });
    window.setTimeout(() => setPhase('over'), 1200);
  }

  // The clock: a frame at a time, at the speed you picked. It stops while paused or hidden.
  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    let lastHud = 0;
    let lastBank = 0;
    const frame = (now: number) => {
      const cur = run.current;
      const ms = prev === null ? 0 : Math.min(60, now - prev);
      prev = now;
      if (phaseRef.current === 'playing' && !cur.over) {
        cur.events.length = 0;
        step(cur, (ms / 1000) * saveRef.current.speed, carry.current);
        const ev = [...cur.events];
        react(fx.current, ev);
        const s = sfx();
        for (const e of ev) {
          if (e.type === 'kill') s?.pop();
          else if (e.type === 'hurt') {
            s?.thud();
            if (e.dmg > cur.stats.maxHp * 0.08) haptic('buzz');
          } else if (e.type === 'wave' && cur.wave > 1) s?.wave();
          else if (e.type === 'over') {
            s?.over();
            haptic('buzz');
            finish();
          }
        }
        if (now - lastBank > 2000) {
          lastBank = now;
          if (!cur.over) bankNow(false);
        }
      }
      advance(fx.current, ms / 1000, cur.stats.fireRate, cur.over);
      draw(canvas.current, cur, fx.current);
      if (now - lastHud > 90) {
        lastHud = now;
        setTick((n) => n + 1);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const vis = () => {
      if (document.hidden && phaseRef.current === 'playing') {
        setPhase('paused');
        bankNow(false);
      }
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', vis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leaving the page mid-run keeps what it earned, and counts it as a run.
  useEffect(() => {
    const leave = () => {
      if (!done.current && run.current.t > 3) {
        done.current = true;
        bankNow(true);
      } else if (!done.current) bankNow(false);
    };
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function begin() {
    sfx()?.wake();
    setPhase('playing');
  }

  function fire() {
    const cur = run.current;
    if (phaseRef.current !== 'playing') return;
    cur.events.length = 0;
    if (flare(cur)) {
      react(fx.current, [...cur.events]);
      sfx()?.flare();
      haptic('tick');
    }
  }

  function again() {
    const s = loadSave();
    setSave(s);
    run.current = newRun(s.levels, newSeed());
    fx.current = freshFx();
    carry.current = { left: 0 };
    banked.current = 0;
    bestBefore.current = s.bestWave;
    done.current = false;
    setEnding(null);
    sfx()?.wake();
    setPhase('playing');
  }

  function giveUp() {
    const cur = run.current;
    if (cur.over) return;
    cur.over = true;
    cur.events.length = 0;
    react(fx.current, [{ type: 'over' }]);
    sfx()?.over();
    finish();
    setPhase('playing');
  }

  function setSetting(next: Partial<Pick<Save, 'speed' | 'sound'>>) {
    const s = { ...loadSave(), ...next };
    writeSave(s);
    setSave(s);
  }
  const nextSpeed = () => setSetting({ speed: SPEEDS[(SPEEDS.indexOf(save.speed) + 1) % SPEEDS.length]! });
  const togglePause = () => {
    if (phase === 'playing' && !r.over) setPhase('paused');
    else if (phase === 'paused') setPhase('playing');
  };

  useKeys((e) => {
    const onButton = (e.target as HTMLElement | null)?.tagName === 'BUTTON';
    if (e.key === ' ' || e.key === 'f' || e.key === 'F') {
      if (onButton && e.key === ' ') return;
      e.preventDefault();
      if (e.repeat) return;
      if (phase === 'ready') begin();
      else if (phase === 'paused') setPhase('playing');
      else fire();
    } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      togglePause();
    } else if (e.key === 'Enter' && phase === 'over' && !onButton) {
      again();
    }
  });

  const hp = r.hp / r.stats.maxHp;
  const charge = flareCharge(r);
  const ready = flareReady(r) && phase === 'playing';
  const runSparks = sparksOf(r);
  const back = (
    <Link href="/beacon" aria-label="Workshop" className="hover:bg-muted focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
      <ArrowLeft className="size-5" />
    </Link>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-2 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <PlayFrame
        play={play}
        bar={
          <>
            {back}
            <span className="font-heading flex-1 truncate text-lg font-bold">{NAME}</span>
          </>
        }
        className="flex-1"
      >
        <div className="mx-auto flex w-full max-w-xl items-center gap-3">
          {!play.on && <span className="-ml-2">{back}</span>}
          <span className="font-heading shrink-0 text-lg font-bold tabular-nums">Wave {r.wave}</span>
          <div className="bg-muted relative h-3 flex-1 overflow-hidden rounded-full border" role="meter" aria-label="The beacon's health" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hp * 100)}>
            <div className={cn('h-full rounded-full transition-[width] duration-100', hp > 0.5 ? 'bg-emerald-500' : hp > 0.25 ? 'bg-amber-500' : 'bg-red-500')} style={{ width: `${hp * 100}%` }} />
          </div>
          <span className="font-heading shrink-0 text-lg font-bold tabular-nums" aria-label={`${runSparks} sparks this run`}>
            <Spark /> {fmt(runSparks)}
          </span>
        </div>

        <Fit ratio={1} reserve="13rem" minWidth="16rem">
          <canvas
            ref={canvas}
            className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none [-webkit-touch-callout:none]"
            onPointerDown={(e) => {
              e.preventDefault();
              if (phase === 'ready') begin();
              else fire();
            }}
            onContextMenu={(e) => e.preventDefault()}
            role="img"
            aria-label="A lighthouse on a rock in a storm, shooting bolts of light at shades coming from every side. Tap to set off Flare when it's charged."
          />
          {phase === 'ready' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <Button size="lg" className="h-14 px-8 text-lg" onClick={begin}>
                <Flame /> Light it
              </Button>
              <p className="max-w-64 rounded-lg bg-black/60 px-3 py-2 text-sm text-white">The light shoots on its own. Tap the sea to set off Flare when it's charged.</p>
            </div>
          )}
          {phase === 'paused' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/40">
              <p className="font-heading text-3xl font-bold text-white">Paused</p>
              <Button size="lg" className="h-14 px-8 text-lg" onClick={() => setPhase('playing')}>
                <Play /> Carry on
              </Button>
              <Button variant="secondary" onClick={giveUp}>
                Let the light go out
              </Button>
            </div>
          )}
          {phase === 'over' && ending && <RunOver ending={ending} save={save} onAgain={again} />}
        </Fit>

        <div className="mx-auto flex w-full max-w-xl items-center gap-2">
          <Button variant="outline" size="icon" aria-label={phase === 'paused' ? 'Carry on' : 'Pause'} disabled={phase !== 'playing' && phase !== 'paused'} onClick={togglePause}>
            {phase === 'paused' ? <Play /> : <Pause />}
          </Button>
          <Button variant="outline" className="w-14 tabular-nums" aria-label={`Game speed ${save.speed} times; change it`} onClick={nextSpeed}>
            {save.speed}×
          </Button>
          <button
            type="button"
            onClick={fire}
            disabled={!ready}
            className={cn(
              'focus-visible:ring-ring relative h-11 flex-1 overflow-hidden rounded-md border font-bold focus-visible:ring-2 focus-visible:outline-none',
              ready ? 'beacon-ready border-amber-400 bg-amber-400 text-[#2a1a00]' : 'bg-muted text-muted-foreground',
            )}
            aria-label={ready ? 'Set off Flare' : `Flare charging, ${Math.round(charge * 100)} percent`}
          >
            {!ready && <span className="absolute inset-y-0 left-0 bg-amber-400/35" style={{ width: `${charge * 100}%` }} aria-hidden />}
            <span className="relative flex items-center justify-center gap-2">
              <Sparkles className="size-4" /> {ready ? 'Flare!' : 'Flare'}
            </span>
          </button>
          <Button variant="outline" size="icon" aria-label={save.sound ? 'Turn sound off' : 'Turn sound on'} aria-pressed={save.sound} onClick={() => setSetting({ sound: !save.sound })}>
            {save.sound ? <Volume2 /> : <VolumeX />}
          </Button>
          <FullScreenButton play={play} variant="outline" />
        </div>
      </PlayFrame>
    </div>
  );
}

function RunOver({ ending, save, onAgain }: { ending: Ending; save: Save; onAgain: () => void }) {
  const newBest = ending.wave > ending.bestBefore;
  const ready = affordable(save);
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/45 p-3">
      <div className="bg-card/95 shadow-card pop flex w-full max-w-xs flex-col items-center gap-2 rounded-2xl border p-5 text-center backdrop-blur" role="dialog" aria-label="The light went out">
        <p className="text-muted-foreground text-sm">The light went out at</p>
        <p className="font-heading text-5xl leading-none font-bold">Wave {ending.wave}</p>
        <p className={cn('text-sm font-semibold', newBest ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground')}>{newBest ? (ending.bestBefore ? `New best! (was wave ${ending.bestBefore})` : 'Your first run!') : `Best: wave ${save.bestWave}`}</p>
        <div className="bg-muted/60 my-1 w-full rounded-xl p-3">
          <p className="font-heading text-2xl font-bold tabular-nums">
            +{fmt(ending.earned + ending.bonus)} <Spark />
          </p>
          {ending.bonus > 0 && <p className="text-muted-foreground text-xs">including {fmt(ending.bonus)} for new waves</p>}
          <p className="text-muted-foreground mt-1 text-sm">
            You have <Spark /> {fmt(save.sparks)}
            {ready ? `: ${ready} upgrade${ready === 1 ? '' : 's'} ready` : ''}
          </p>
        </div>
        <Button size="lg" className="w-full" variant={ready ? 'default' : 'outline'} onClick={() => navigate('/beacon')}>
          <Gauge /> Spend sparks
        </Button>
        <Button size="lg" className="w-full" variant={ready ? 'outline' : 'default'} onClick={onAgain}>
          <RotateCcw /> Light it again
        </Button>
      </div>
    </div>
  );
}
