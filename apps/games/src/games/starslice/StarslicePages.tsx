/**
 * Star Slice's pages (they load lazily):
 *
 * - /starslice: the front page: play the next level, the levels so far, how to play, and the
 *   leaderboard. Levels keep coming; there is no last one.
 * - /starslice/<n>: level n. Stars are tossed up into the night sky; drag across them (or
 *   tap them) to slice them. Slicing a grumpy rock, or letting a star fall, costs a heart.
 *   Escape or P pauses.
 * - /starslice/leaderboard: how many levels each person has finished.
 *
 * The rules are shared/starslice/; the canvas is PlayField.tsx. Levels finished stay on
 * the phone (storage.ts) and, signed in, go up to the leaderboard. A level done opens a
 * drawer with the leaderboard's top 3 and you, as every game with a leaderboard ends a round.
 */
import { useUser } from '@webecke/sdk/react';
import { Button, ButtonLink, Container, Dialog, cn } from '@webecke/ui';
import { ArrowLeft, Check, Infinity as InfinityIcon, Lock, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { STARSLICE_BOARD, type StarsliceBoard, type StarsliceEntry } from '../../../shared/starslice/board';
import { FIELD_H, FIELD_W } from '../../../shared/starslice/game';
import { HEARTS, levelConfig, levelsListed } from '../../../shared/starslice/levels';
import { api } from '../../api';
import { BoardList, DRAWER_TOP, DrawerLeaderboard, EmptyBoard, LeaderboardHeader, LeaderboardSection, SignInPrompt, SignedIn } from '../../components/Leaderboard';
import { Fit, FullScreenButton, PlayFrame, useFullScreenPlay, useQuietFocus } from '../../components/PlayFrame';
import { Link, navigate } from '../../router';
import { Hearts } from '../arcade/Arcade';
import { StarsliceIcon } from './art';
import { PlayField } from './PlayField';
import { loadDone, nextLevel, saveDone, shareDone } from './storage';
import { usePlayStart } from '../../plays';

const NAME = 'Star Slice';
const SIGN_IN = 'Sign in to see the leaderboard, and to get on it yourself. Levels you finish signed out count once you sign in.';

/** Levels finished on this phone, shared with the account once someone's signed in. */
function useDone(): number {
  const { user } = useUser();
  const [done, setDone] = useState(loadDone);
  useEffect(() => {
    if (!user) return;
    let live = true;
    shareDone().then(
      (n) => live && setDone(n),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [user]);
  return done;
}

export function StarsliceHome() {
  const done = useDone();
  const next = nextLevel(done);
  const last = levelsListed(next);
  return (
    <Container wide className="flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <section className="starslice-sky relative overflow-hidden rounded-3xl p-5 text-white sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <StarsliceIcon className="size-20 shrink-0 sm:size-32" />
          <div className="flex flex-col gap-2">
            <h2 className="text-4xl leading-none font-bold sm:text-5xl">{NAME}</h2>
            <p className="max-w-lg text-indigo-100 sm:text-lg">
              Stars fly up into the night sky. Slice them before they fall, and leave the grumpy rocks alone. Levels keep coming, each a little faster.
            </p>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:items-start">
        <div className="flex flex-col gap-5">
          <Button size="lg" className="w-full sm:w-auto sm:self-start" onClick={() => navigate(`/starslice/${next}`)}>
            <Play /> {done === 0 ? 'Play level 1' : `Play level ${next}`}
          </Button>

          <section className="flex flex-col gap-3" aria-label="Levels">
            <div className="flex flex-wrap items-baseline gap-3">
              <h3 className="text-lg font-bold">Levels</h3>
              <span className="bg-primary/10 text-primary inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold">
                <InfinityIcon className="size-4" aria-hidden /> Endless
              </span>
            </div>
            <ol className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {Array.from({ length: last }, (_, i) => i + 1).map((level) => {
                const cleared = level <= done;
                const open = level <= done + 1;
                return (
                  <li key={level}>
                    {open ? (
                      <Link
                        href={`/starslice/${level}`}
                        aria-label={`Level ${level}${cleared ? ', finished' : ''}`}
                        className={cn(
                          'focus-visible:ring-ring flex h-16 flex-col items-center justify-center rounded-xl border text-lg font-bold tabular-nums focus-visible:ring-2 focus-visible:outline-none',
                          cleared ? 'bg-card shadow-card' : 'bg-primary text-primary-foreground shadow-card border-transparent',
                        )}
                      >
                        {level}
                        {cleared && <Check className="text-primary size-4" aria-hidden />}
                      </Link>
                    ) : (
                      <span aria-label={`Level ${level}, locked`} className="bg-muted text-muted-foreground flex h-16 flex-col items-center justify-center rounded-xl text-lg font-bold tabular-nums">
                        {level}
                        <Lock className="size-4" aria-hidden />
                      </span>
                    )}
                  </li>
                );
              })}
              <li aria-label={`More levels after level ${last}, and on without end`}>
                <span
                  aria-hidden
                  className="border-muted-foreground/40 text-muted-foreground flex h-16 flex-col items-center justify-center rounded-xl border-2 border-dashed text-lg font-bold"
                >
                  <span>…</span>
                  <InfinityIcon className="size-3.5" />
                </span>
              </li>
            </ol>
            <p className="text-muted-foreground text-sm">
              Finish a level to open the next. There’s no last level: {last + 1}, {last + 2}, {last + 3} and more keep coming.
              {done > 0 ? ` ${done} finished.` : ''}
            </p>
          </section>

          <section className="flex flex-col gap-2" aria-label="How to play">
            <h3 className="text-lg font-bold">How to play</h3>
            <HowTo />
          </section>
        </div>
        <LeaderboardSection title="Leaderboard" href="/starslice/leaderboard" linkLabel="See all" signIn={SIGN_IN}>
          <StarsliceBoardList limit={5} />
        </LeaderboardSection>
      </div>
    </Container>
  );
}

function HowTo() {
  return (
    <ul className="text-muted-foreground flex list-disc flex-col gap-1.5 pl-5 text-sm [&_b]:text-foreground">
      <li>
        <b>Drag</b> across stars to slice them, or <b>tap</b> one. A mouse works the same way.
      </li>
      <li>
        A <b>comet</b> counts 2 and a smiling <b>moon</b> 3.
      </li>
      <li>
        You have {HEARTS} hearts. Slicing a grumpy <b>rock</b> costs one, and so does a star that falls off the bottom.
      </li>
      <li>
        <b>Esc</b> or <b>P</b> pauses.
      </li>
    </ul>
  );
}

type End = { outcome: 'won' | 'lost'; sliced: number };

export function StarslicePlay({ level }: { level: number }) {
  const cfg = levelConfig(level);
  const { user } = useUser();
  const [done, setDone] = useState(loadDone);
  const [seed, setSeed] = useState(rollSeed);
  // A go starts when an open level opens, and with each Play again or Try again (a new sky).
  usePlayStart('starslice', cfg && level <= done + 1 ? seed : null);
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState({ hearts: HEARTS, sliced: 0 });
  const [end, setEnd] = useState<End | null>(null);
  // The drawer when a level is done; closing it leaves the end card over the sky.
  const [drawer, setDrawer] = useState(false);
  const play = useFullScreenPlay({ touchDefault: true });

  const again = useCallback(() => {
    setDrawer(false);
    setSeed(rollSeed());
    setHud({ hearts: HEARTS, sliced: 0 });
    setEnd(null);
    setPaused(false);
  }, []);

  const onEnd = useCallback(
    (outcome: 'won' | 'lost', sliced: number) => {
      setEnd({ outcome, sliced });
      if (outcome !== 'won') return;
      setDrawer(true);
      setDone(saveDone(level));
      if (user) shareDone().then(setDone, () => {});
    },
    [level, user],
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

  if (!cfg) return <Missing text={`There’s no level ${level}.`} />;
  if (level > done + 1) return <Missing text={`Level ${level} opens once you finish level ${level - 1}.`} level={nextLevel(done)} />;

  const status = (
    <div className="flex items-center gap-3">
      <Hearts hearts={hud.hearts} max={HEARTS} />
      <span className="ml-auto flex items-baseline gap-2">
        <span className="text-muted-foreground text-sm">Level {level}</span>
        <span className="text-xl font-bold tabular-nums" aria-label={`${hud.sliced} of ${cfg.target} stars`}>
          {Math.min(hud.sliced, cfg.target)}/{cfg.target}
        </span>
      </span>
      <Button variant="outline" size="icon" aria-label={paused ? 'Carry on' : 'Pause'} aria-pressed={paused} disabled={!!end} onClick={() => setPaused((p) => !p)}>
        {paused ? <Play /> : <Pause />}
      </Button>
    </div>
  );

  return (
    <Container className="flex flex-1 flex-col gap-4 py-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link href="/starslice" aria-label={`Back to ${NAME}`} className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">
          {NAME} · level {level}
        </h2>
        <FullScreenButton play={play} className="shrink-0" />
        <Link
          href="/starslice/leaderboard"
          aria-label="Leaderboard"
          className="hover:bg-muted focus-visible:ring-ring -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        >
          <Trophy className="size-5 text-[#f59e0b]" />
        </Link>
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
        <Fit ratio={FIELD_W / FIELD_H} reserve="13rem" minWidth="15rem">
          <PlayField key={seed} level={level} seed={seed} paused={paused || !!end} onHud={setHud} onEnd={onEnd} />
          {paused && !end && (
            <Over>
              <p className="text-2xl font-bold">Paused</p>
              <p className="text-indigo-100">The stars will wait.</p>
              <OverButtons>
                <FocusedButton onClick={() => setPaused(false)}>
                  <Play /> Carry on
                </FocusedButton>
                <ButtonLink href="/starslice" variant="outline">
                  All levels
                </ButtonLink>
              </OverButtons>
            </Over>
          )}
          {end && <EndCard level={level} end={end} target={cfg.target} signedIn={!!user} onAgain={again} />}
        </Fit>
      </PlayFrame>
      {!play.on && <p className="text-muted-foreground text-center text-sm">Drag across the stars, or tap them. Leave the rocks alone.</p>}
      <Dialog
        open={drawer && end?.outcome === 'won'}
        onClose={() => setDrawer(false)}
        title={`Level ${level} done!`}
        description={end ? `You sliced ${end.sliced} of ${cfg.target}.` : undefined}
        footer={
          // Only once a level's done, so the main button takes focus (Enter) then.
          end?.outcome === 'won' && (
            <>
              <Button variant="outline" onClick={() => setDrawer(false)}>
                Look at it
              </Button>
              <FocusedButton onClick={() => navigate(`/starslice/${level + 1}`)}>
                <Play /> Level {level + 1}
              </FocusedButton>
            </>
          )
        }
      >
        {end?.outcome === 'won' && (
          <>
            <div className="starslice-sky mb-4 flex h-28 items-center justify-center rounded-2xl" aria-hidden>
              <StarsliceIcon className="size-20" />
            </div>
            <DrawerLeaderboard title={`${NAME} leaderboard`} note="Levels finished" href="/starslice/leaderboard" signIn={SIGN_IN}>
              <StarsliceBoardList limit={DRAWER_TOP} dense />
            </DrawerLeaderboard>
          </>
        )}
      </Dialog>
    </Container>
  );
}

function EndCard({ level, end, target, signedIn, onAgain }: { level: number; end: End; target: number; signedIn: boolean; onAgain: () => void }) {
  const won = end.outcome === 'won';
  return (
    <Over>
      <p className="text-2xl font-bold">{won ? `Level ${level} done!` : 'Out of hearts'}</p>
      <p className="text-indigo-100">
        {won
          ? `You sliced ${end.sliced} of ${target}.${signedIn ? ' It’s on the leaderboard.' : ''}`
          : `You sliced ${end.sliced} of ${target}. A star fell, or a rock got sliced.`}
      </p>
      <OverButtons>
        {won ? (
          <FocusedButton onClick={() => navigate(`/starslice/${level + 1}`)}>
            <Play /> Level {level + 1}
          </FocusedButton>
        ) : (
          <FocusedButton onClick={onAgain}>
            <RotateCcw /> Try again
          </FocusedButton>
        )}
        {won && (
          <Button variant="outline" onClick={onAgain}>
            <RotateCcw /> Play again
          </Button>
        )}
        <ButtonLink href="/starslice" variant="outline">
          All levels
        </ButtonLink>
      </OverButtons>
    </Over>
  );
}

/** A card over the sky: paused, or how the level went. */
function Over({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-[#07091f]/75 p-4 text-center text-white" role="dialog" aria-modal="false">
      <div className="flex w-full max-w-xs flex-col items-center gap-2">{children}</div>
    </div>
  );
}

function OverButtons({ children }: { children: ReactNode }) {
  return <div className="mt-2 flex w-full flex-col gap-2 text-left [&>*]:w-full">{children}</div>;
}

/** The card's main button, focused for the keyboard (Enter) without scrolling the page. */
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
      {level !== undefined && <ButtonLink href={`/starslice/${level}`}>Play level {level}</ButtonLink>}
      <Link href="/starslice" className="text-muted-foreground text-sm underline">
        All levels
      </Link>
    </Container>
  );
}

/** A fresh sky each go: a random nonzero 32-bit seed. */
function rollSeed(): number {
  const n = Math.floor(Math.random() * 0x100000000);
  return n === 0 ? 1 : n;
}

export function StarsliceLeaderboardPage() {
  return (
    <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <LeaderboardHeader title={`${NAME} leaderboard`} back="/starslice" backLabel={`Back to ${NAME}`} />
      <p className="text-muted-foreground text-sm">How many levels each person has finished. A tie goes to whoever got there first.</p>
      <SignedIn prompt={<SignInPrompt art={<StarsliceIcon className="size-24" />}>{SIGN_IN}</SignInPrompt>}>
        <StarsliceBoardList />
      </SignedIn>
    </Container>
  );
}

function StarsliceBoardList({ limit, dense }: { limit?: number; dense?: boolean }) {
  return (
    <BoardList<StarsliceEntry>
      board={`starslice:${STARSLICE_BOARD}`}
      // Shares this phone's levels first, so you're on it as far as you've got.
      load={() =>
        shareDone()
          .catch(() => {})
          .then(() => api<StarsliceBoard>(`/api/starslice/boards/${STARSLICE_BOARD}`))
      }
      limit={limit}
      compact={limit !== undefined && !dense}
      dense={dense}
      empty={<EmptyBoard>Nobody’s finished a level yet. Be the first!</EmptyBoard>}
      show={(row) => ({ value: String(row.done), detail: row.done === 1 ? 'level' : 'levels' })}
    />
  );
}
