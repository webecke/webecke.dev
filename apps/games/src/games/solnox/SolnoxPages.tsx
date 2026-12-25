/**
 * Sol & Nox's pages (they load lazily):
 *
 * - /solnox: the front page: start a party with Sol & Nox picked, the levels on one
 *   keyboard (or alone on a phone), how to play.
 * - /solnox/play/<n>: level n, two people on one keyboard (WASD is Sol, the arrows Nox), or
 *   on a phone one person playing both, switching between them (touch.tsx).
 *
 * Online is a party room (SolnoxParty.tsx). The rules are shared/solnox/; the canvas and
 * loop are Stage.tsx.
 */
import { Alert, AlertDescription, Button, ButtonLink, Container, cn } from '@webecke/ui';
import { ArrowLeft, Gem, Globe, LoaderCircle, LogIn, PartyPopper, Pause, Play, RotateCcw, Skull, Timer, Trophy, Users } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { LEVELS, levelAt } from '../../../shared/solnox/levels';
import type { Level } from '../../../shared/solnox/level';
import { FullScreenButton, PlayFrame, useFullScreenPlay, useQuietFocus } from '../../components/PlayFrame';
import { usePlayStart } from '../../plays';
import { Link } from '../../router';
import { useOpenParty } from '../../party/open';
import { SolnoxIcon } from './art';
import { LocalSession } from './engine';
import { Stage, type Hud } from './Stage';
import { useTouch } from './touch';

const NAME = 'Sol & Nox';

// ---------- the front page ----------

export function SolnoxHome() {
  const touch = useTouch();
  return (
    <Container wide className="flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <section className="solnox-sky relative overflow-hidden rounded-3xl p-5 text-white sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <SolnoxIcon className="size-20 shrink-0 shadow-md sm:size-32" />
          <div className="flex flex-col gap-2">
            <h2 className="text-4xl leading-none font-bold sm:text-5xl">{NAME}</h2>
            <p className="max-w-xl opacity-90 sm:text-lg">
              A platformer for pairs. Sol walks through sunlight, Nox through shadow, and neither gets to the end alone. Hold plates for each other, pull levers, ride lifts, and
              get both of you to your doors.
            </p>
          </div>
        </div>
      </section>
      <div className="flex flex-col gap-4 md:grid md:grid-cols-2">
        <OnlineCard />
        <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="On this screen">
          <div className="flex items-center gap-2">
            <Users className="text-brand size-5" aria-hidden />
            <h3 className="flex-1 text-lg font-bold">{touch ? 'Both, on your own' : 'Two on one keyboard'}</h3>
          </div>
          <p className="text-muted-foreground text-sm">
            {touch ? (
              'Play Sol and Nox yourself, switching between them with a button. Pick a level below.'
            ) : (
              <>
                Sit side by side: Sol moves with <Kbd>W</Kbd> <Kbd>A</Kbd> <Kbd>S</Kbd> <Kbd>D</Kbd>, Nox with the arrow keys. Pick a level below.
              </>
            )}
          </p>
          <ol className="flex flex-col gap-2">
            {LEVELS.map((l, i) => (
              <li key={l.name}>
                <Link
                  href={`/solnox/play/${i + 1}`}
                  className="hover:bg-muted focus-visible:ring-ring flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2 focus-visible:ring-2 focus-visible:outline-none"
                >
                  <span className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold">{i + 1}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="font-semibold">{l.name}</span>
                    <span className="text-muted-foreground text-sm">{l.blurb}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <HowToPlay />
    </Container>
  );
}

/** Online: a party room with Sol & Nox picked. Everyone joins with its code, each on a phone or computer, and sits beside their partner. */
function OnlineCard() {
  const { open, busy, error, signedIn, loading } = useOpenParty('solnox');
  return (
    <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="Online">
      <div className="flex items-center gap-2">
        <Globe className="text-brand size-5" aria-hidden />
        <h3 className="flex-1 text-lg font-bold">Online, each on your own screen</h3>
      </div>
      <p className="text-muted-foreground text-sm">
        Start a party with {NAME} picked. Everyone joins at {location.host} with its code, on a phone or a computer. Up to four teams: sit beside the person you want as your
        partner, then every team plays the same level at once, to help each other or race to the doors.
      </p>
      <Button className="self-start" onClick={open} disabled={busy || loading}>
        {busy ? <LoaderCircle className="animate-spin" /> : signedIn || loading ? <PartyPopper /> : <LogIn />}
        {signedIn || loading ? 'Start a party' : 'Sign in to start a party'}
      </Button>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <p className="text-muted-foreground text-sm">
        Got a code? Type it in the Join the party bar on the{' '}
        <Link href="/" className="text-foreground font-medium underline underline-offset-2">
          front page
        </Link>
        . No need to sign in.
      </p>
    </section>
  );
}

function HowToPlay() {
  const touch = useTouch();
  const rows: [ReactNode, string][] = [
    [<Pools key="p" />, 'Sol is fine in sun pools and Nox in shadow pools. The other one’s pool is deadly, and brambles and thorn beetles are deadly to both.'],
    [<Bridges key="b" />, 'Light bridges hold Sol and shadow bridges hold Nox; the other falls right through. You can jump up through your own bridges and wooden ledges.'],
    [
      <span key="l" className="text-2xl" aria-hidden>
        ↓
      </span>,
      `${touch ? 'Tap Lever beside a lever' : 'Press down at a lever'} to pull it. Plates stay down only while someone stands on them. Two levers on one gate or lift work like a stairwell light: either one flips it.`,
    ],
    [
      <span key="f" className="text-2xl" aria-hidden>
        ⚑
      </span>,
      'Touch a flag and your team comes back there after a fall. Sun gems are Sol’s and moon gems are Nox’s.',
    ],
    [
      <span key="d" className="text-2xl" aria-hidden>
        🚪
      </span>,
      'A level is done when both of you stand in your doors: Sol’s has a sun on it, Nox’s a moon.',
    ],
  ];
  return (
    <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="How to play">
      <h3 className="text-lg font-bold">How to play</h3>
      <ul className="grid gap-3 md:grid-cols-2">
        {rows.map(([icon, text], i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center">{icon}</span>
            <span className="text-sm">{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Pools() {
  return (
    <svg viewBox="0 0 40 40" className="size-10" aria-hidden>
      <rect x="2" y="18" width="17" height="14" rx="3" fill="#ffb347" />
      <rect x="21" y="18" width="17" height="14" rx="3" fill="#3a2b8c" />
    </svg>
  );
}

function Bridges() {
  return (
    <svg viewBox="0 0 40 40" className="size-10" aria-hidden>
      <rect x="2" y="14" width="17" height="5" rx="2" fill="#ffd65a" />
      <rect x="21" y="22" width="17" height="5" rx="2" fill="#4c40be" />
    </svg>
  );
}

export const Kbd = ({ children }: { children: ReactNode }) => <kbd className="bg-muted rounded border px-1.5 py-0.5 font-mono text-xs">{children}</kbd>;

// ---------- a level on this page ----------

export function SolnoxLocal({ n }: { n: number }) {
  const level = levelAt(n);
  const [go, setGo] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState<Hud>({ gems: 0, deaths: 0, seconds: 0, done: false });
  const session = useMemo(() => (level ? new LocalSession(level) : null), [level, go]);
  const touch = useTouch();
  const play = useFullScreenPlay({ touchDefault: true });
  usePlayStart('solnox', level ? `${n}:${go}` : null);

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

  if (!level || !session) {
    return (
      <PageFrame title={NAME} back="/solnox">
        <p className="text-lg font-semibold">There’s no level {n}.</p>
        <ButtonLink href="/solnox" className="self-start">
          Back to {NAME}
        </ButtonLink>
      </PageFrame>
    );
  }
  const restart = () => {
    setGo((g) => g + 1);
    setPaused(false);
    setHud({ gems: 0, deaths: 0, seconds: 0, done: false });
  };
  const title = `Level ${n}: ${level.name}`;
  const next = levelAt(n + 1) ? n + 1 : null;
  // On a phone playing full screen, the numbers go in the top bar, to leave the level the room.
  const inBar = touch && play.on;
  const hudRow = (
    <HudRow hud={hud} level={level} inBar={inBar}>
      <Button variant="outline" size="icon" aria-label={paused ? 'Carry on' : 'Pause'} aria-pressed={paused} disabled={hud.done} onClick={() => setPaused((p) => !p)}>
        {paused ? <Play /> : <Pause />}
      </Button>
      <Button variant="outline" size="icon" aria-label="Start the level over" onClick={restart}>
        <RotateCcw />
      </Button>
    </HudRow>
  );
  return (
    <Container wide className="flex flex-1 flex-col gap-3 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-5">
      <TitleRow title={title} back="/solnox" play={play} />
      <PlayFrame play={play} bar={<BarTitle play={play} title={title} hud={inBar && hudRow} />} className={cn('w-full', play.on && 'max-w-none')}>
        {!inBar && hudRow}
        <StageBox full={play.on} touch={touch}>
          <Stage key={go} session={session} paused={paused || hud.done} onHud={setHud} touch={touch} label={`${title}. Sol and Nox on ${touch ? 'this phone' : 'one keyboard'}.`} />
          {paused && !hud.done && (
            <Overlay>
              <p className="text-2xl font-bold">Paused</p>
              <Buttons>
                <FocusedButton onClick={() => setPaused(false)}>
                  <Play /> Carry on
                </FocusedButton>
                <Button variant="outline" className="text-foreground" onClick={restart}>
                  <RotateCcw /> Start over
                </Button>
              </Buttons>
            </Overlay>
          )}
          {hud.done && (
            <Overlay>
              <Trophy className="size-10 text-[#ffd24a]" aria-hidden />
              <p className="text-2xl font-bold">Both through!</p>
              <Summary seconds={hud.seconds} gems={hud.gems} total={level.gems.length} deaths={hud.deaths} />
              <Buttons>
                {next ? (
                  <FocusedLink href={`/solnox/play/${next}`}>
                    <Play /> Level {next}
                  </FocusedLink>
                ) : (
                  <FocusedLink href="/solnox">
                    <Trophy /> Every level done
                  </FocusedLink>
                )}
                <Button variant="outline" className="text-foreground" onClick={restart}>
                  <RotateCcw /> Play it again
                </Button>
              </Buttons>
            </Overlay>
          )}
        </StageBox>
      </PlayFrame>
      {!play.on && !touch && (
        <p className="text-muted-foreground text-center text-sm">
          Sol: <Kbd>A</Kbd> <Kbd>D</Kbd> walk, <Kbd>W</Kbd> jump, <Kbd>S</Kbd> lever · Nox: <Kbd>←</Kbd> <Kbd>→</Kbd> walk, <Kbd>↑</Kbd> jump, <Kbd>↓</Kbd> lever · <Kbd>Esc</Kbd>{' '}
          pauses
        </p>
      )}
    </Container>
  );
}

// ---------- shared bits ----------

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** `inBar`: in the top bar in full screen play on a phone, so it's smaller and fills the row. */
export function HudRow({ hud, level, children, inBar = false }: { hud: Hud; level: Level; children?: ReactNode; inBar?: boolean }) {
  return (
    <div className={cn('flex items-center', inBar ? 'min-w-0 flex-1 gap-2.5 text-sm' : 'gap-4')}>
      <span className="flex items-center gap-1 font-bold tabular-nums" aria-label={`${hud.gems} of ${level.gems.length} gems`}>
        <Gem className="text-brand size-5" aria-hidden /> {hud.gems}/{level.gems.length}
      </span>
      <span className="flex items-center gap-1 font-bold tabular-nums" aria-label={`${hud.deaths} falls`}>
        <Skull className="text-muted-foreground size-5" aria-hidden /> {hud.deaths}
      </span>
      <span className={cn('flex items-center gap-1 font-bold tabular-nums', inBar && 'ml-auto')} aria-label={`${hud.seconds} seconds`}>
        <Timer className="text-muted-foreground size-5" aria-hidden /> {clock(hud.seconds)}
      </span>
      {children && <span className={cn('flex items-center gap-2', !inBar && 'ml-auto')}>{children}</span>}
    </div>
  );
}

function Summary({ seconds, gems, total, deaths }: { seconds: number; gems: number; total: number; deaths: number }) {
  return (
    <p className="text-lg">
      {clock(seconds)} · {gems}/{total} gems · {deaths === 0 ? 'no falls' : deaths === 1 ? '1 fall' : `${deaths} falls`}
    </p>
  );
}

export function StageBox({ full, touch = false, children }: { full: boolean; touch?: boolean; children: ReactNode }) {
  return <div className={cn('relative w-full', full ? 'min-h-0 flex-1' : touch ? 'h-[min(34rem,calc(100svh-13rem))] min-h-72' : 'aspect-[16/9] max-h-[calc(100svh-13rem)] min-h-72')}>{children}</div>;
}

function TitleRow({ title, back, play }: { title: string; back: string; play: ReturnType<typeof useFullScreenPlay> }) {
  return (
    <div className="flex items-center gap-2">
      <Link
        href={back}
        aria-label={`Back to ${NAME}`}
        className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
      >
        <ArrowLeft className="size-5" />
      </Link>
      <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
      <FullScreenButton play={play} className="-mr-2 shrink-0" />
    </div>
  );
}

export function BarTitle({ play, title, hud }: { play: ReturnType<typeof useFullScreenPlay>; title: string; hud?: ReactNode }) {
  return (
    <>
      <FullScreenButton play={play} className="-ml-2 shrink-0" />
      {hud || <span className="min-w-0 flex-1 truncate font-bold">{title}</span>}
    </>
  );
}

export function Overlay({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto rounded-2xl bg-[#0d0f2c]/80 p-4 text-center text-white" role="dialog" aria-modal="false">
      <div className="flex w-full max-w-sm flex-col items-center gap-3">{children}</div>
    </div>
  );
}

export const Buttons = ({ children }: { children: ReactNode }) => <div className="mt-1 flex flex-wrap justify-center gap-2">{children}</div>;

export function FocusedButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  const ref = useQuietFocus<HTMLButtonElement>(50);
  return (
    <Button ref={ref} onClick={onClick} disabled={disabled}>
      {children}
    </Button>
  );
}

function FocusedLink({ href, children }: { href: string; children: ReactNode }) {
  const ref = useQuietFocus<HTMLAnchorElement>(50);
  return (
    <ButtonLink ref={ref} href={href}>
      {children}
    </ButtonLink>
  );
}

function PageFrame({ title, back, children }: { title: string; back: string; children: ReactNode }) {
  return (
    <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link
          href={back}
          aria-label="Back"
          className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
      </div>
      {children}
    </Container>
  );
}
