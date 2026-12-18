/**
 * A Beacon run: /beacon/play (Endless) and /beacon/level/<n> (a campaign level).
 *
 * The rules are in shared/beacon/rules.ts; this runs the clock, draws, banks sparks as
 * they come, and passes ability presses in (the buttons, keys 1 to 3, or a tap on the sea
 * or Space for the first one). Sparks are kept as they're earned, win or lose.
 */
import { Button, cn } from '@webecke/ui';
import { ArrowLeft, Backpack, ChevronRight, Flame, Gauge, Map as MapIcon, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { newSeed } from '../../../shared/arcade';
import { LEVELS, levelOpen } from '../../../shared/beacon/campaign';
import { GEAR } from '../../../shared/beacon/gear';
import { abilityCharge, abilityReady, fmt, newRun, recordBonus, sparksOf, step, useAbility as fireAbility, wavesOf, type Run } from '../../../shared/beacon/rules';
import { FullScreenButton, Fit, PlayFrame, useFullScreenPlay } from '../../components/PlayFrame';
import { Link, navigate } from '../../router';
import { useKeys } from '../arcade/Arcade';
import { haptic } from '../waddle/haptics';
import { advance, draw, freshFx, react, type Fx } from './draw';
import { GearIcon, Spark, Stars } from './parts';
import { beaconSounds } from './sound';
import { SPEEDS, affordable, bank, loadSave, recordLevel, writeSave, type Save } from './storage';

const NAME = 'Beacon';

type Phase = 'ready' | 'playing' | 'paused' | 'over';

interface Ending {
  won: boolean;
  stars: number;
  /** Stars the level had before this run. */
  starsBefore: number;
  wave: number;
  stage: number;
  earned: number;
  /** Sparks for new stars or a new best wave. */
  bonus: number;
  bestBefore: number;
}

const startRun = (s: Save, level: number | undefined): Run => newRun(s.levels, newSeed(), { gear: s.gear, loadout: s.loadout, level });

export function BeaconPlay({ level }: { level?: number }) {
  const first = loadSave();
  if (level !== undefined && (!LEVELS[level - 1] || !levelOpen(level, first.stars))) return <Closed level={level} />;
  return <Playing level={level} />;
}

function Closed({ level }: { level: number }) {
  const real = !!LEVELS[level - 1];
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-10 text-center">
      <p className="font-heading text-2xl font-bold">{real ? `Level ${level} isn't open yet` : 'No such level'}</p>
      <p className="text-muted-foreground">{real ? 'Clear the level before it first. Each cleared level opens the next.' : 'The campaign has 20 levels.'}</p>
      <Button size="lg" onClick={() => navigate('/beacon/campaign')}>
        <MapIcon /> Campaign
      </Button>
    </div>
  );
}

function Playing({ level }: { level?: number }) {
  const play = useFullScreenPlay({ touchDefault: true });
  const [save, setSave] = useState(loadSave);
  const saveRef = useRef(save);
  saveRef.current = save;
  const run = useRef<Run>(startRun(save, level));
  const fx = useRef<Fx>(freshFx());
  const carry = useRef({ left: 0 });
  const banked = useRef(0);
  const bestBefore = useRef(save.bestWave);
  const starsBefore = useRef(level ? (save.stars[level - 1] ?? 0) : 0);
  const done = useRef(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sounds = useRef<ReturnType<typeof beaconSounds> | null>(null);
  const [phase, setPhase] = useState<Phase>('ready');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [ending, setEnding] = useState<Ending | null>(null);
  const [, setTick] = useState(0);
  const r = run.current;
  const campaign = r.level !== null;

  const sfx = () => {
    if (!saveRef.current.sound) return null;
    sounds.current ??= beaconSounds();
    return sounds.current;
  };

  /** Writes this run's sparks so far into the save. A campaign run doesn't count toward Endless's best wave. */
  function bankNow(final: boolean): number {
    const cur = run.current;
    let next = bank(loadSave(), cur.sparks, banked.current, cur.level ? 0 : cur.wave);
    banked.current = Math.floor(cur.sparks);
    let bonus = 0;
    if (final) {
      if (cur.level) {
        if (cur.won) {
          const got = recordLevel(next, cur.level.n, cur.stars);
          next = got.save;
          bonus = got.reward;
        }
      } else {
        bonus = recordBonus(bestBefore.current, cur.wave);
        next = { ...next, sparks: next.sparks + bonus, earned: next.earned + bonus };
      }
      next = { ...next, runs: next.runs + 1 };
    }
    writeSave(next);
    setSave(next);
    return bonus;
  }

  /** The run's over (won or lost): bank it all, once. */
  function finish() {
    if (done.current) return;
    done.current = true;
    const cur = run.current;
    const bonus = bankNow(true);
    setEnding({ won: cur.won, stars: cur.stars, starsBefore: starsBefore.current, wave: cur.wave, stage: cur.stage, earned: sparksOf(cur), bonus, bestBefore: bestBefore.current });
    window.setTimeout(() => setPhase('over'), cur.won ? 1600 : 1200);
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
        react(fx.current, ev, wavesOf(cur));
        const s = sfx();
        for (const e of ev) {
          if (e.type === 'kill') s?.pop();
          else if (e.type === 'hurt') {
            s?.thud();
            if (e.dmg > cur.stats.maxHp * 0.08) haptic('buzz');
          } else if (e.type === 'wave' && e.stage > 1) s?.wave();
          else if (e.type === 'relight') {
            s?.flare();
            haptic('buzz');
          } else if (e.type === 'won') {
            s?.wave();
            haptic('tick');
            finish();
          } else if (e.type === 'over') {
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
      advance(fx.current, ms / 1000, cur.stats.fireRate, cur.over && !cur.won);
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

  function press(slot: number) {
    const cur = run.current;
    if (phaseRef.current !== 'playing') return;
    cur.events.length = 0;
    if (fireAbility(cur, slot)) {
      react(fx.current, [...cur.events], wavesOf(cur));
      sfx()?.flare();
      haptic('tick');
    }
  }

  function again() {
    const s = loadSave();
    setSave(s);
    run.current = startRun(s, level);
    fx.current = freshFx();
    carry.current = { left: 0 };
    banked.current = 0;
    bestBefore.current = s.bestWave;
    starsBefore.current = level ? (s.stars[level - 1] ?? 0) : 0;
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
      else press(0);
    } else if (e.key === '1' || e.key === '2' || e.key === '3') {
      if (!e.repeat) press(Number(e.key) - 1);
    } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      togglePause();
    } else if (e.key === 'Enter' && phase === 'over' && !onButton) {
      again();
    }
  });

  const hp = r.hp / r.stats.maxHp;
  const runSparks = sparksOf(r);
  const waves = wavesOf(r);
  const title = r.level ? `${r.level.n}. ${r.level.name}` : `${NAME}: Endless`;
  const backTo = campaign ? '/beacon/campaign' : '/beacon';
  const back = (
    <Link href={backTo} aria-label={campaign ? 'Campaign' : NAME} className="hover:bg-muted focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
      <ArrowLeft className="size-5" />
    </Link>
  );

  const abilityButtons = (className: string) => (
    <div className={cn('gap-2', className)}>
      {r.abilities.map((a, i) => {
        const ready = abilityReady(r, i) && phase === 'playing';
        const charge = abilityCharge(r, i);
        const name = GEAR[a.id].name;
        return (
          <button
            key={a.id}
            type="button"
            onClick={() => press(i)}
            disabled={!ready}
            className={cn(
              'focus-visible:ring-ring relative h-11 min-w-0 flex-1 overflow-hidden rounded-md border px-2 font-bold focus-visible:ring-2 focus-visible:outline-none',
              ready ? 'beacon-ready border-amber-400 bg-amber-400 text-[#2a1a00]' : 'bg-muted text-muted-foreground',
            )}
            aria-label={ready ? `Use ${name} (key ${i + 1})` : `${name} charging, ${Math.round(charge * 100)} percent`}
          >
            {!ready && <span className="absolute inset-y-0 left-0 bg-amber-400/35" style={{ width: `${charge * 100}%` }} aria-hidden />}
            <span className="relative flex items-center justify-center gap-1.5">
              <GearIcon id={a.id} className={cn('size-4', ready && 'text-current')} />
              <span className="truncate">{name}</span>
              <kbd className="hidden text-[10px] font-normal opacity-60 lg:inline">{i + 1}</kbd>
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-2 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <PlayFrame
        play={play}
        bar={
          <>
            {back}
            <span className="font-heading flex-1 truncate text-lg font-bold">{title}</span>
          </>
        }
        className="flex-1"
      >
        <div className="mx-auto flex w-full max-w-xl items-center gap-3">
          {!play.on && <span className="-ml-2">{back}</span>}
          <span className="font-heading shrink-0 text-lg font-bold tabular-nums">{waves ? `Wave ${r.stage}/${waves}` : `Wave ${r.wave}`}</span>
          <div className="bg-muted relative h-3 flex-1 overflow-hidden rounded-full border" role="meter" aria-label="The beacon's health" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hp * 100)}>
            <div className={cn('h-full rounded-full transition-[width] duration-100', hp > 0.5 ? 'bg-emerald-500' : hp > 0.25 ? 'bg-amber-500' : 'bg-red-500')} style={{ width: `${hp * 100}%` }} />
          </div>
          <span className="font-heading shrink-0 text-lg font-bold tabular-nums" aria-label={`${runSparks} sparks this run`}>
            <Spark /> {fmt(runSparks)}
          </span>
        </div>

        <Fit ratio={1} reserve="12.5rem" minWidth="16rem">
          <canvas
            ref={canvas}
            className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none [-webkit-touch-callout:none]"
            onPointerDown={(e) => {
              e.preventDefault();
              if (phase === 'ready') begin();
              else press(0);
            }}
            onContextMenu={(e) => e.preventDefault()}
            role="img"
            aria-label="A lighthouse on a rock in a storm, shooting at shades coming from every side. Tap to use your first ability when it's charged."
          />
          {phase === 'ready' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              {r.level && (
                <p className="font-heading rounded-lg bg-black/60 px-3 py-1 text-xl font-bold text-white">
                  {r.level.n}. {r.level.name}
                </p>
              )}
              <Button size="lg" className="h-14 px-8 text-lg" onClick={begin}>
                <Flame /> Light it
              </Button>
              <p className="max-w-72 rounded-lg bg-black/60 px-3 py-2 text-sm text-white">
                The light shoots on its own. Use your abilities with the buttons below{r.abilities.length > 1 ? ', or keys 1 to ' + r.abilities.length : ''}. Tapping the sea uses the first one.
              </p>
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
          {phase === 'over' && ending && <RunOver ending={ending} save={save} level={level} waves={waves} onAgain={again} />}
        </Fit>

        <div className="mx-auto flex w-full max-w-xl items-center gap-2">
          <Button variant="outline" size="icon" aria-label={phase === 'paused' ? 'Carry on' : 'Pause'} disabled={phase !== 'playing' && phase !== 'paused'} onClick={togglePause}>
            {phase === 'paused' ? <Play /> : <Pause />}
          </Button>
          <Button variant="outline" className="w-14 tabular-nums" aria-label={`Game speed ${save.speed} times; change it`} onClick={nextSpeed}>
            {save.speed}×
          </Button>
          {abilityButtons('hidden flex-1 sm:flex')}
          <span className="flex-1 sm:hidden" />
          <Button variant="outline" size="icon" aria-label={save.sound ? 'Turn sound off' : 'Turn sound on'} aria-pressed={save.sound} onClick={() => setSetting({ sound: !save.sound })}>
            {save.sound ? <Volume2 /> : <VolumeX />}
          </Button>
          <FullScreenButton play={play} variant="outline" />
        </div>
        {abilityButtons('mx-auto flex w-full max-w-xl sm:hidden')}
      </PlayFrame>
    </div>
  );
}

function RunOver({ ending, save, level, waves, onAgain }: { ending: Ending; save: Save; level?: number; waves: number | null; onAgain: () => void }) {
  const ready = affordable(save);
  const total = ending.earned + ending.bonus;
  const nextLevel = level && level < LEVELS.length && levelOpen(level + 1, save.stars) ? level + 1 : null;

  const sparksBox = (
    <div className="bg-muted/60 my-1 w-full rounded-xl p-3">
      <p className="font-heading text-2xl font-bold tabular-nums">
        +{fmt(total)} <Spark />
      </p>
      {ending.bonus > 0 && <p className="text-muted-foreground text-xs">including {fmt(ending.bonus)} for {level ? 'new stars' : 'new waves'}</p>}
      <p className="text-muted-foreground mt-1 text-sm">
        You have <Spark /> {fmt(save.sparks)}
        {ready ? `: ${ready} thing${ready === 1 ? '' : 's'} ready to buy` : ''}
      </p>
    </div>
  );
  const spend = (
    <div className="grid w-full grid-cols-2 gap-2">
      <Button variant="outline" onClick={() => navigate('/beacon/armory')}>
        <Backpack /> Armory
      </Button>
      <Button variant="outline" onClick={() => navigate('/beacon/workshop')}>
        <Gauge /> Workshop
      </Button>
    </div>
  );

  let body;
  if (level && ending.won) {
    body = (
      <>
        <p className="text-muted-foreground text-sm">Level {level} cleared</p>
        <Stars n={ending.stars} className="[&>svg]:size-9" />
        <p className="text-sm font-semibold text-amber-600 dark:text-amber-400">
          {ending.stars > ending.starsBefore ? (ending.starsBefore ? `New best: ${ending.stars} stars` : `${ending.stars} star${ending.stars === 1 ? '' : 's'}!`) : ending.stars === 3 ? 'All three stars' : `Your best is ${ending.starsBefore} stars`}
        </p>
        {sparksBox}
        {nextLevel ? (
          <Button size="lg" className="w-full" onClick={() => navigate(`/beacon/level/${nextLevel}`)}>
            Level {nextLevel} <ChevronRight />
          </Button>
        ) : (
          <Button size="lg" className="w-full" onClick={() => navigate('/beacon/campaign')}>
            <MapIcon /> Campaign
          </Button>
        )}
        {spend}
        {ending.stars < 3 && (
          <Button variant="ghost" className="w-full" onClick={onAgain}>
            <RotateCcw /> Try for more stars
          </Button>
        )}
      </>
    );
  } else if (level) {
    body = (
      <>
        <p className="text-muted-foreground text-sm">The light went out on</p>
        <p className="font-heading text-4xl leading-none font-bold">
          Wave {ending.stage} of {waves}
        </p>
        <p className="text-muted-foreground text-sm">A different loadout, or a few upgrades, may get you through.</p>
        {sparksBox}
        <Button size="lg" className="w-full" onClick={onAgain}>
          <RotateCcw /> Try again
        </Button>
        {spend}
      </>
    );
  } else {
    const newBest = ending.wave > ending.bestBefore;
    body = (
      <>
        <p className="text-muted-foreground text-sm">The light went out at</p>
        <p className="font-heading text-5xl leading-none font-bold">Wave {ending.wave}</p>
        <p className={cn('text-sm font-semibold', newBest ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground')}>{newBest ? (ending.bestBefore ? `New best! (was wave ${ending.bestBefore})` : 'Your first run!') : `Best: wave ${save.bestWave}`}</p>
        {sparksBox}
        <Button size="lg" className="w-full" onClick={onAgain}>
          <RotateCcw /> Light it again
        </Button>
        {spend}
      </>
    );
  }

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-black/45 p-3">
      <div className="bg-card/95 shadow-card pop flex w-full max-w-xs flex-col items-center gap-2 rounded-2xl border p-5 text-center backdrop-blur" role="dialog" aria-label={ending.won ? 'Level cleared' : 'The light went out'}>
        {body}
      </div>
    </div>
  );
}
