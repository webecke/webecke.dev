/**
 * Night Shift's pages (they load lazily):
 *
 * - /nightshift: play, your best score and furthest tower, and how to play.
 * - /nightshift/play: a run. A new tower each time, made from a seed: taller, with more
 *   blueprints and quicker watchbots, until the last life goes. Escape or P pauses.
 *
 * The rules are shared/nightshift/; the canvas is PlayField.tsx and draw.ts. The best score
 * and furthest tower are an account save (storage.ts).
 */
import { Button, ButtonLink, Container, cn } from '@webecke/ui';
import { ArrowLeft, Building2, FileText, Heart, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { IDLE, START_LIVES, type Input } from '../../../shared/nightshift/game';
import { finishRun, type Record } from '../../../shared/nightshift/save';
import { filesFor, floorsFor, makeTower } from '../../../shared/nightshift/tower';
import { Fit, FullScreenButton, PlayFrame, useFullScreenPlay, useQuietFocus } from '../../components/PlayFrame';
import { Link } from '../../router';
import { NightShiftIcon } from './art';
import { Pad, PlayField, type Hud } from './PlayField';
import { loadRecord, saveRecord } from './storage';

const NAME = 'Night Shift';
/** The tower's window on screen: a little taller than wide. */
const RATIO = 3 / 4;

export function NightShiftHome() {
  const [record] = useState(loadRecord);
  return (
    <Container wide className="flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <section className="nightshift-sky relative overflow-hidden rounded-3xl p-5 text-white sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <NightShiftIcon className="size-20 shrink-0 shadow-md sm:size-32" />
          <div className="flex flex-col gap-2">
            <h2 className="text-4xl leading-none font-bold sm:text-5xl">{NAME}</h2>
            <p className="max-w-lg opacity-90 sm:text-lg">
              A fox burglar drops onto the roof. Ride the elevators down, slip into every lit door for its blueprint, dodge the watchbots, and make it out the street door. Then a taller tower.
            </p>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:items-start">
        <div className="flex flex-col gap-5">
          <ButtonLink href="/nightshift/play" size="lg" className="w-full sm:w-auto sm:self-start">
            <Play /> {record.runs ? 'Play again' : 'Play'}
          </ButtonLink>
          <section className="flex flex-col gap-2" aria-label="How to play">
            <h3 className="text-lg font-bold">How to play</h3>
            <HowTo />
          </section>
        </div>

        <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="Your record">
          <h3 className="text-lg font-bold">Your record</h3>
          <dl className="grid grid-cols-2 gap-3">
            <Stat icon={<Trophy className="size-4 text-[#d9822b]" aria-hidden />} label="Best score" value={record.best.toLocaleString()} />
            <Stat icon={<Building2 className="size-4 text-[#5b6bd6]" aria-hidden />} label="Furthest tower" value={record.tower ? String(record.tower) : '–'} />
          </dl>
          <p className="text-muted-foreground text-sm">Every tower is new, made up as you reach it. Each one is taller, with more blueprints and quicker watchbots.</p>
        </section>
      </div>
    </Container>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="bg-muted/50 flex flex-col gap-0.5 rounded-xl p-3">
      <dt className="text-muted-foreground flex items-center gap-1.5 text-sm">
        {icon}
        {label}
      </dt>
      <dd className="text-2xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function HowTo() {
  return (
    <ul className="text-muted-foreground flex list-disc flex-col gap-1.5 pl-5 text-sm [&_b]:text-foreground">
      <li>
        <b>Walk</b> with ← → (or A D, or the pad on a phone). Stand by an <b>elevator</b> and it comes to your floor; walk in and hold <b>↑ ↓</b> to ride.
      </li>
      <li>
        Doors that glow <b>teal</b> hide a <b>blueprint</b>. Stand at one and press <b>↑</b> to slip in and grab it. The map on the right shows the floors that still have one.
      </li>
      <li>
        <b>Watchbots</b> step out of the other doors and shoot. <b>Duck (↓)</b> under high shots, <b>jump (↑)</b> over low ones. <b>Space</b> (or the orange button) shoots back; ducking shoots low, under a bot that ducks.
      </li>
      <li>
        <b>Jump and shoot a lamp</b> to drop it on a bot below, and put the lights out for a while: bots slow down and miss more.
      </li>
      <li>
        With every blueprint, the <b>street door</b> at the bottom opens. Get out quickly for a bigger bonus. <b>Esc</b> or <b>P</b> pauses.
      </li>
    </ul>
  );
}

type Over = { kind: 'cleared'; bonus: number } | { kind: 'over'; best: boolean; record: Record };

export function NightShiftPlay() {
  const [runSeed, setRunSeed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const [tower, setTower] = useState(1);
  const [carry, setCarry] = useState({ score: 0, lives: START_LIVES });
  const [hud, setHud] = useState<Hud>({ score: 0, lives: START_LIVES, files: filesFor(1), started: false });
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState<Over | null>(null);
  const pad = useRef<Input>({ ...IDLE });
  const play = useFullScreenPlay({ touchDefault: true });
  const plan = useMemo(() => makeTower(tower, runSeed), [tower, runSeed]);

  const onCleared = useCallback((end: { score: number; lives: number; bonus: number }) => {
    setCarry({ score: end.score, lives: end.lives });
    setOver({ kind: 'cleared', bonus: end.bonus });
  }, []);

  const onOver = useCallback(
    (end: { score: number }) => {
      const before = loadRecord();
      const record = saveRecord(finishRun(before, { score: end.score, tower }));
      setOver({ kind: 'over', best: end.score > before.best && end.score > 0, record });
    },
    [tower],
  );

  const next = () => {
    setTower((t) => t + 1);
    setOver(null);
    setPaused(false);
  };

  const again = () => {
    setRunSeed(Math.floor(Math.random() * 2 ** 31));
    setTower(1);
    setCarry({ score: 0, lives: START_LIVES });
    setOver(null);
    setPaused(false);
  };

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

  // A run left part way still counts toward the record: the furthest tower, and the score so far.
  const live = useRef({ score: 0, tower: 1, done: false });
  live.current = { score: hud.score, tower, done: over?.kind === 'over' };
  useEffect(
    () => () => {
      const r = live.current;
      if (!r.done && r.score > 0) saveRecord(finishRun(loadRecord(), r));
    },
    [],
  );

  const status = (
    <div className="flex items-center gap-3">
      <span className="flex items-center gap-1 text-lg font-bold tabular-nums" aria-label={`${hud.lives} lives`}>
        <Heart className="size-5 fill-[#ef4444] text-[#ef4444]" aria-hidden />
        {hud.lives}
      </span>
      <span className="flex items-center gap-1 font-bold tabular-nums" aria-label={`${hud.files} blueprints left`}>
        <FileText className="size-4 text-[#1fb5a0]" aria-hidden />
        {hud.files}
      </span>
      <span className="ml-auto flex items-baseline gap-2">
        <span className="text-muted-foreground text-sm">Tower {tower}</span>
        <span className="text-xl font-bold tabular-nums">{hud.score.toLocaleString()}</span>
      </span>
      <Button variant="outline" size="icon" aria-label={paused ? 'Carry on' : 'Pause'} aria-pressed={paused} disabled={!!over} onClick={() => setPaused((p) => !p)}>
        {paused ? <Play /> : <Pause />}
      </Button>
    </div>
  );

  return (
    <Container className="flex flex-1 flex-col gap-3 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link href="/nightshift" aria-label={`Back to ${NAME}`} className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">
          {NAME} · tower {tower}
        </h2>
        <FullScreenButton play={play} className="-mr-2 shrink-0" />
      </div>
      <PlayFrame
        play={play}
        bar={
          <>
            <FullScreenButton play={play} className="-ml-2 shrink-0" />
            <span className="min-w-0 flex-1 truncate font-bold">
              {NAME} · tower {tower}
            </span>
          </>
        }
        className={cn('mx-auto w-full max-w-md', play.on && 'max-w-none [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-xl')}
      >
        {status}
        <Fit ratio={RATIO} reserve="22rem" minWidth="16rem">
          <PlayField
            key={`${runSeed}:${tower}`}
            plan={plan}
            score={carry.score}
            lives={carry.lives}
            first={tower === 1}
            paused={paused || !!over}
            pad={pad}
            onHud={setHud}
            onCleared={onCleared}
            onOver={onOver}
          />
          {paused && !over && (
            <Card>
              <p className="text-2xl font-bold">Paused</p>
              <p className="opacity-80">The watchbots will wait.</p>
              <CardButtons>
                <FocusedButton onClick={() => setPaused(false)}>
                  <Play /> Carry on
                </FocusedButton>
                <ButtonLink href="/nightshift" variant="outline" className="text-foreground">
                  Leave the run
                </ButtonLink>
              </CardButtons>
            </Card>
          )}
          {over?.kind === 'cleared' && (
            <Card>
              <p className="text-2xl font-bold">Tower {tower} cleared!</p>
              <p className="opacity-90">Out the street door with every blueprint.</p>
              <p className="font-semibold text-[#ffd166]">+{over.bonus.toLocaleString()} bonus</p>
              <p className="text-sm opacity-80">
                Next: {floorsFor(tower + 1)} floors, {filesFor(tower + 1)} blueprints.
              </p>
              <CardButtons>
                <FocusedButton onClick={next}>
                  <Play /> Tower {tower + 1}
                </FocusedButton>
              </CardButtons>
            </Card>
          )}
          {over?.kind === 'over' && (
            <Card>
              <p className="text-2xl font-bold">Caught!</p>
              <p className="text-3xl font-bold tabular-nums">{hud.score.toLocaleString()}</p>
              <p className="opacity-90">{over.best ? 'A new best score!' : `Best: ${over.record.best.toLocaleString()}`}</p>
              <p className="text-sm opacity-80">You reached tower {tower}.</p>
              <CardButtons>
                <FocusedButton onClick={again}>
                  <RotateCcw /> Play again
                </FocusedButton>
                <ButtonLink href="/nightshift" variant="outline" className="text-foreground">
                  {NAME}
                </ButtonLink>
              </CardButtons>
            </Card>
          )}
        </Fit>
        <Pad pad={pad} className="mx-auto w-full max-w-md" />
      </PlayFrame>
      {!play.on && <p className="text-muted-foreground hidden text-center text-sm sm:block">← → walk · ↑ jump, go in, ride up · ↓ duck, ride down · Space shoots · Esc pauses</p>}
    </Container>
  );
}

/** A card over the tower: paused, cleared, or caught. */
function Card({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto rounded-2xl bg-[#0b0e22]/80 p-4 text-center text-white" role="dialog" aria-modal="false">
      <div className="flex w-full max-w-xs flex-col items-center gap-2">{children}</div>
    </div>
  );
}

function CardButtons({ children }: { children: ReactNode }) {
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
