/**
 * Tuned In's pages (they load lazily, from src/App.tsx):
 *
 * - /tuned          the front page: host a station, join one with its code, how it plays.
 * - /tuned/<CODE>   a game, live over a WebSocket: the lobby, everyone writing their clues
 *                   (three or more), then round after round, on
 *                   each person's own phone. The dial is on top, what you do now under
 *                   it, and the room beside it on a desktop.
 * - /tuned/<CODE>/tv  the game on a TV: connected as nobody, so it never sees where the
 *                   signal is before the reveal, even on a laptop someone is signed in on.
 *
 * Needles move only on each phone; a needle reaches the game when it's locked in.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Avatar, Button, ButtonLink, Container, Input, cn } from '@webecke/ui';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Crown,
  Eye,
  FastForward,
  LoaderCircle,
  Lock,
  LockOpen,
  LogIn,
  LogOut,
  Maximize,
  Mic,
  Play,
  Radio,
  RefreshCw,
  Satellite,
  Share2,
  SkipForward,
  Square,
  Timer,
  Trophy,
  Tv,
  UserPlus,
  Volume2,
  VolumeX,
  UserX,
  Users,
  WifiOff,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  BANDS,
  CLUES_EACH,
  CLUE_MAX,
  DIAL_MAX,
  MAX_PLAYERS,
  MIN_PLAYERS,
  TIMER_MS,
  TOP_POINTS,
  rating,
  tidyClue,
  WRITE_TOGETHER,
  type ClientMessage,
  type GameView,
  type NeedleResult,
  type PlayerView,
  type PromptView,
  type Settings,
  type Timer as TimerSetting,
} from '../../../shared/tuned/online';
import { MAX_ROUNDS } from '../../../shared/tuned/game';
import { ApiError, api } from '../../api';
import { CodeJoin } from '../../components/CodeJoin';
import { trackPlay } from '../../plays';
import { Link, navigate } from '../../router';
import { useFullscreen, useTvScreen } from '../../tv';
import { useLiveSocket } from '../../useLiveSocket';
import { BAND_COLORS, Dial, NEEDLE_COLORS, NeedleKey, useTuningIn } from './Dial';
import { cuesBetween, type Cue } from './cues';
import { useSound } from './sound';
import { forgetLastGame, lastGame, saveLastGame } from './storage';
import { CopyCode } from '../../components/CopyCode';

type Send = (m: ClientMessage) => void;

// ---------- Pieces every page shares ----------

function TunedPage({
  title,
  action,
  children,
  back = '/tuned',
  backLabel = 'Back to Tuned In',
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  back?: string;
  backLabel?: string;
}) {
  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link
          href={back}
          aria-label={backLabel}
          className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </Container>
  );
}

function Panel({ title, icon, children, className }: { title?: ReactNode; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4 sm:p-5', className)}>
      {title && (
        <h3 className="flex items-center gap-2 text-lg font-bold">
          {icon}
          {title}
        </h3>
      )}
      {children}
    </section>
  );
}

/** A row of buttons where one is picked. */
function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label={label}>
      {options.map((o) => (
        <Button
          key={o.value}
          className="min-w-0 flex-1 px-2"
          disabled={disabled}
          variant={value === o.value ? 'default' : 'ghost'}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </Button>
      ))}
    </div>
  );
}

/** Tuned In's banner: its front page, and a Webecke Party room asking who's in. `tv` is the big-screen size. */
export function TunedBanner({ tv = false, children }: { tv?: boolean; children?: ReactNode }) {
  return (
    <div className={cn('tuned-sky overflow-hidden border', tv ? 'rounded-[2rem]' : 'rounded-3xl')}>
      <div className={cn('grid items-center', tv ? 'grid-cols-2 gap-8 p-10' : 'gap-4 p-5 sm:p-8 md:grid-cols-[1fr_20rem]')}>
        <div className="flex flex-col gap-2">
          <p className={cn('text-(--brand-accent) font-semibold tracking-[0.3em] uppercase', tv ? 'text-xl' : 'text-sm')}>A space radio party game</p>
          <h1 className={cn('font-heading leading-none font-bold text-white', tv ? 'text-8xl whitespace-nowrap' : 'text-5xl sm:text-7xl')}>Tuned In</h1>
          {children && <div className={cn('max-w-md text-white/85', tv ? 'max-w-2xl text-3xl' : 'sm:text-lg')}>{children}</div>}
        </div>
        <Dial signal={72} needle={64} left="Cozy" right="Fancy" className={cn('mx-auto w-full text-white', tv ? 'max-w-md' : 'max-w-80')} />
      </div>
    </div>
  );
}

/** Seconds left on the phase's clock, counting down from when the game's answer arrived, or null for no clock. */
function useSecondsLeft(timeLeft: number | null, stamp: number): number | null {
  const [now, setNow] = useState(() => Date.now());
  const got = useRef({ stamp, at: Date.now() });
  if (got.current.stamp !== stamp) got.current = { stamp, at: Date.now() };
  useEffect(() => {
    if (timeLeft === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [timeLeft, stamp]);
  return timeLeft === null ? null : Math.max(0, Math.ceil((got.current.at + timeLeft - Math.max(now, got.current.at)) / 1000));
}

const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

export function Countdown({ timeLeft, stamp, className }: { timeLeft: number | null; stamp: number; className?: string }) {
  const secs = useSecondsLeft(timeLeft, stamp);
  if (secs === null) return null;
  return (
    <span
      className={cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', secs <= 10 && 'text-destructive', className)}
      role="timer"
      aria-label={`${secs} seconds left`}
    >
      <Timer className="size-4" aria-hidden />
      {clock(secs)}
    </span>
  );
}

const TIMER_NAMES: Record<TimerSetting, string> = {
  off: 'No timer',
  relaxed: 'Relaxed',
  quick: 'Quick',
};
const timerLine = (t: TimerSetting) =>
  t === 'off' ? 'No timer: take as long as you like.' : `${TIMER_MS[t].clue / 1000} seconds for a clue, ${TIMER_MS[t].guess / 1000} to tune.`;

/** Everyone's needles at the reveal, each in its person's color. */
function revealNeedles(g: GameView): (NeedleResult & { color: string; picture: string | null })[] {
  const at = new Map(g.players.map((p, i) => [p.key, i]));
  return (g.round?.needles ?? []).map((n, i) => ({
    ...n,
    color: NEEDLE_COLORS[(at.get(n.key) ?? g.players.length + i) % NEEDLE_COLORS.length]!,
    picture: g.players.find((p) => p.key === n.key)?.picture ?? null,
  }));
}

// ---------- The front page ----------

export function TunedHome() {
  const { user, loading, login } = useUser();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recent = lastGame();

  async function host() {
    if (!user) return login();
    setBusy(true);
    setError(null);
    try {
      const { code } = await api<{ code: string }>('/api/tuned/games', {
        method: 'POST',
      });
      navigate(`/tuned/${code}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return login();
      setError(e instanceof ApiError && e.status !== 0 ? e.message : 'Couldn’t start a game. Check your connection and try again.');
      setBusy(false);
    }
  }

  return (
    <TunedPage title="Tuned In" back="/" backLabel="All games">
      <TunedBanner>
        You each pick up a signal and write a clue for it. Everyone else tunes their dial to where they think it is. {MIN_PLAYERS} to {MAX_PLAYERS} players, each on their own phone, in
        a room or on a call.
      </TunedBanner>

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Host a station" icon={<Radio className="text-(--brand-accent) size-5" />}>
          <p className="text-muted-foreground">Start a game and get a code. Everyone joins on their own phone.</p>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button size="lg" onClick={host} disabled={busy || loading}>
            {busy ? <LoaderCircle className="animate-spin" /> : user || loading ? <Satellite /> : <LogIn />}
            {user || loading ? 'Host a game' : 'Sign in to host'}
          </Button>
          {recent && (
            <Button variant="outline" onClick={() => navigate(`/tuned/${recent}`)}>
              Back to game {recent} <ArrowRight />
            </Button>
          )}
        </Panel>
        <Panel title="Join a game" icon={<ArrowRight className="text-(--brand-accent) size-5" />}>
          <p className="text-muted-foreground">Got a code from the host? Type it here.</p>
          <CodeJoin notFound="There’s no game with that code. Check it with the host." />
        </Panel>
      </div>

      <Panel title="How it plays" icon={<Mic className="text-(--brand-accent) size-5" />}>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Step n={1} title="Pick up a signal">
            Your phone shows a channel (like Cozy to Fancy) and where the signal is on it. Nobody else can see it.
          </Step>
          <Step n={2} title="Write a clue">
            Type a word or a short phrase that sits right there on the scale. No numbers. Swap the prompt if it’s too hard. With {WRITE_TOGETHER} or more, you all write at once.
          </Step>
          <Step n={3} title="Everyone tunes">
            The clues come up one by one. Everyone else drags their own needle to where they think the signal is, and locks it in.
          </Step>
          <Step n={4} title="The reveal">
            The signal shows, and every needle with it. Then the next clue, until everyone’s have been played.
          </Step>
        </ol>
      </Panel>

      <Panel title="Scoring" icon={<Trophy className="text-(--brand-accent) size-5" />}>
        <div className="grid items-center gap-4 md:grid-cols-[18rem_1fr]">
          <Dial signal={50} needle={null} left="" right="" ends={false} className="mx-auto w-full max-w-72" />
          <div className="flex flex-col gap-3">
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {BANDS.map((b) => (
                <li key={b.points} className="bg-muted/60 flex items-center gap-2 rounded-xl px-3 py-2">
                  <span className="size-3 rounded-full" style={{ background: BAND_COLORS[b.points] }} aria-hidden />
                  <span className="flex-1 text-sm">{b.name}</span>
                  <span className="font-heading text-lg font-bold">{b.points}</span>
                </li>
              ))}
            </ul>
            <p className="text-muted-foreground text-sm">
              The dial has 100 notches. Right on the signal, or one notch off, scores {TOP_POINTS}. Then each band is five notches wider on each side: 3, 2, then 1. Whoever
              gave the clue scores the middle of everyone’s points (the median), so one needle way off can’t sink a good clue. With two of you, you score together.
            </p>
          </div>
        </div>
      </Panel>
    </TunedPage>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-1">
      <span className="bg-(--brand-accent)/15 text-(--brand-accent) flex size-8 items-center justify-center rounded-full text-sm font-semibold">{n}</span>
      <span className="font-bold">{title}</span>
      <span className="text-muted-foreground text-sm">{children}</span>
    </li>
  );
}

// ---------- A game ----------

export function TunedGame({ code }: { code: string }) {
  const { user, loading } = useUser();
  const sock = useLiveSocket<GameView, ClientMessage>(`/api/tuned/games/${code}/socket`, loading ? undefined : (user?.id ?? ''));
  const g = sock.game;
  const stamp = useMemo(() => (g ? Date.now() : 0), [g]);

  useEffect(() => {
    if (g?.you && g.phase !== 'over' && g.phase !== 'cancelled') saveLastGame(code);
    if (g?.phase === 'cancelled') forgetLastGame(code);
  }, [g?.you, g?.phase, code]);
  // A go for each player once the game starts; the game number goes up with each new game at the same code.
  const counts = !!g?.you && (g.phase === 'write' || g.phase === 'clue' || g.phase === 'guess' || g.phase === 'reveal');
  const game = g?.game;
  useEffect(() => {
    if (counts) trackPlay('tuned', `${code}:${game}`);
  }, [counts, code, game]);

  if (sock.gone)
    return (
      <TunedPage title="Tuned In">
        <p className="py-8 text-center text-lg">There’s no game with the code {code}. Games nobody opens for two days are cleared away.</p>
        <ButtonLink href="/tuned">Back to Tuned In</ButtonLink>
      </TunedPage>
    );
  if (!g)
    return (
      <TunedPage title={`Tuned In · ${code}`}>
        <p className="text-muted-foreground flex items-center gap-2 py-10">
          <LoaderCircle className="size-5 animate-spin" /> Tuning in…
        </p>
      </TunedPage>
    );

  const disabled = !sock.connected;
  return (
    <TunedPage
      title={
        <span className="flex items-baseline gap-2">
          <span className="hidden sm:inline">Tuned In</span>
          <CopyCode code={g.code} className="font-heading text-(--brand-accent) -mx-1 px-1 tracking-[0.2em]" />
        </span>
      }
      action={
        <span className="flex items-center gap-1">
          <Countdown timeLeft={g.timeLeft} stamp={stamp} className="mr-1" />
          {g.watching > 0 && (
            <span className="text-muted-foreground mr-1 hidden items-center gap-1 text-sm sm:flex" aria-label={`${g.watching} watching`}>
              <Eye className="size-4" /> {g.watching}
            </span>
          )}
          <ButtonLink href={`/tuned/${g.code}/tv`} variant="ghost" size="icon" aria-label="TV mode: show the game on a TV" title="TV mode">
            <Tv />
          </ButtonLink>
        </span>
      }
    >
      {disabled && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <WifiOff className="size-4" /> Reconnecting…
        </p>
      )}
      {sock.error && (
        <Alert variant="destructive">
          <AlertDescription>{sock.error}</AlertDescription>
        </Alert>
      )}
      <TunedPlay g={g} send={sock.send} disabled={disabled}>
        {g.you && !g.host && g.phase !== 'cancelled' && (
          <Button
            variant="ghost"
            onClick={() => {
              if (g.phase === 'lobby' || confirm('Leave this game? Your score goes with you.')) {
                sock.send({ t: 'leave' });
                forgetLastGame(g.code);
                if (g.phase !== 'lobby') navigate('/tuned');
              }
            }}
            disabled={disabled}
          >
            <LogOut /> Leave the game
          </Button>
        )}
      </TunedPlay>
    </TunedPage>
  );
}

/**
 * A game's screens on a phone, whatever its phase: the stage, then the room and the host's
 * tools beside it on a desktop (`children` go under them). A Webecke Party room shows its
 * games of Tuned In with this too (src/party/), passing its own `send`.
 */
/** `again: false` leaves out the host's Play again at the end, for a party room, which asks What next? itself. */
export function TunedPlay({ g, send, disabled, children, again = true }: StageProps & { children?: ReactNode; again?: boolean }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {g.phase === 'lobby' && <Lobby g={g} send={send} disabled={disabled} />}
        {g.phase === 'write' && <Writing g={g} send={send} disabled={disabled} />}
        {(g.phase === 'clue' || g.phase === 'guess') && <Round key={g.round?.n} g={g} send={send} disabled={disabled} />}
        {g.phase === 'reveal' && <Reveal g={g} send={send} disabled={disabled} />}
        {g.phase === 'over' && <Over g={g} send={send} disabled={disabled} again={again} />}
        {g.phase === 'cancelled' && <Cancelled g={g} send={send} disabled={disabled} />}
      </div>
      <aside className="flex flex-col gap-4">
        <Room g={g} send={send} disabled={disabled} />
        {g.host && <HostTools g={g} send={send} disabled={disabled} />}
        {children}
      </aside>
    </div>
  );
}

export interface StageProps {
  g: GameView;
  send: Send;
  disabled: boolean;
}

/** The lobby: the code, joining, and the setup. */
function Lobby({ g, send, disabled }: StageProps) {
  const { user, login } = useUser();
  return (
    <>
      <CodeCard code={g.code} />
      {!g.you && (
        <Panel>
          {user ? (
            <Button size="lg" onClick={() => send({ t: 'join' })} disabled={disabled}>
              <UserPlus /> Join the game
            </Button>
          ) : (
            <Button size="lg" onClick={() => login()}>
              <LogIn /> Sign in to play
            </Button>
          )}
          <p className="text-muted-foreground text-center text-sm">Or stay to watch.</p>
        </Panel>
      )}
      {g.you && !g.host && (
        <Panel>
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Check className="text-(--brand-accent)" /> You’re in. Waiting for {g.hostName} to start.
          </p>
        </Panel>
      )}
      <Panel title="Setup" icon={<Radio className="text-(--brand-accent) size-5" />}>
        {g.host ? (
          <div className="flex flex-col gap-4">
            <TunedSettings settings={g.settings} players={g.players.length} onChange={(settings) => send({ t: 'settings', settings })} disabled={disabled} />
            <Button size="lg" onClick={() => send({ t: 'start' })} disabled={disabled || g.players.length < MIN_PLAYERS}>
              <Play /> Start
            </Button>
            {g.players.length < MIN_PLAYERS && <p className="text-muted-foreground text-sm">Waiting for one more person to join.</p>}
          </div>
        ) : (
          <p className="text-muted-foreground">
            {g.settings.cluesEach} {g.settings.cluesEach === 1 ? 'clue' : 'clues'} each. {timerLine(g.settings.timer)}
          </p>
        )}
      </Panel>
    </>
  );
}

/** The setup: clues each (with how many rounds that makes for this many players) and the timer. */
export function TunedSettings({ settings, players, onChange, disabled }: { settings: Settings; players: number; onChange: (s: Settings) => void; disabled?: boolean }) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Clues each</span>
        <Segmented
          label="Clues each"
          value={settings.cluesEach}
          options={CLUES_EACH.map((n) => ({ value: n, label: String(n) }))}
          onChange={(cluesEach) => onChange({ ...settings, cluesEach })}
          disabled={disabled}
        />
        <span className="text-muted-foreground text-sm">
          {players} {players === 1 ? 'player' : 'players'} × {settings.cluesEach} = {Math.min(MAX_ROUNDS, players * settings.cluesEach)} rounds.
          {players >= WRITE_TOGETHER ? ' Everyone writes theirs at once, then they play one by one.' : ' With three or more, everyone writes at once.'}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Timer</span>
        <Segmented
          label="Timer"
          value={settings.timer}
          options={(['off', 'relaxed', 'quick'] as const).map((t) => ({
            value: t,
            label: TIMER_NAMES[t],
          }))}
          onChange={(timer) => onChange({ ...settings, timer })}
          disabled={disabled}
        />
        <span className="text-muted-foreground text-sm">{timerLine(settings.timer)}</span>
      </div>
    </>
  );
}

/** The code, big enough to read across the room, and a way to send it. */
function CodeCard({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = location.href;
    if (navigator.share) {
      await navigator
        .share({
          title: 'Play Tuned In with us',
          text: `Join with code ${code}`,
          url,
        })
        .catch(() => {});
      return;
    }
    await navigator.clipboard?.writeText(url).then(
      () => setCopied(true),
      () => {},
    );
  }
  return (
    <div className="tuned-sky flex flex-col items-center gap-2 rounded-2xl border p-5 text-center text-white">
      <span className="text-sm tracking-[0.25em] text-white/75 uppercase">Station code</span>
      <CopyCode code={code} className="font-heading text-(--brand-accent) px-2 text-5xl font-bold tracking-[0.2em] sm:text-7xl" />
      <span className="text-white/75">Join at {location.host} with this code.</span>
      <Button variant="outline" onClick={share} className="border-white/30 bg-white/10 text-white hover:bg-white/20">
        <Share2 /> {copied ? 'Link copied' : 'Send the link'}
      </Button>
    </div>
  );
}

/** Three or more: everyone writes a clue for each of their own prompts, at the same time. */
function Writing({ g, send, disabled }: StageProps) {
  const prompts = g.you?.prompts ?? [];
  const done = prompts.filter((p) => p.text !== null).length;
  const waiting = g.players.filter((p) => p.written < p.toWrite && p.key !== g.you?.key);
  if (!prompts.length)
    return (
      <Panel>
        <p className="text-lg">Everyone’s writing their clues{g.waiting > 0 ? `. ${g.waiting} still to finish.` : '.'}</p>
      </Panel>
    );
  return (
    <>
      <Panel title={done === prompts.length ? 'Your clues are in' : prompts.length === 1 ? 'Write your clue' : `Write your ${prompts.length} clues`} icon={<Mic className="text-(--brand-accent) size-5" />}>
        <p className="text-muted-foreground" role="status">
          {done === prompts.length
            ? `Waiting for ${waiting.length === 1 ? waiting[0]!.name : `${waiting.length} others`}. You can still change yours.`
            : `Only you can see your signals. Give a clue that sits right at each one.${prompts.length > 1 ? ` ${done} of ${prompts.length} locked in.` : ''}`}
        </p>
      </Panel>
      {prompts.map((p, i) => (
        <PromptCard key={i} prompt={p} label={prompts.length > 1 ? `Clue ${i + 1} of ${prompts.length}` : 'Your clue'} index={i} send={send} disabled={disabled} />
      ))}
    </>
  );
}

function PromptCard({ prompt, label, index, send, disabled }: { prompt: PromptView; label: string; index: number; send: Send; disabled: boolean }) {
  const [editing, setEditing] = useState(false);
  const signal = useTuningIn(prompt.signal, prompt.switchesLeft);
  const locked = prompt.text !== null && !editing;
  return (
    <Panel className={cn('tuned-panel', locked && 'border-(--brand-accent)')}>
      <p className="text-muted-foreground flex items-center justify-between text-sm">
        <span>{label}</span>
        {locked && (
          <span className="text-(--brand-accent) flex items-center gap-1 font-semibold">
            <Lock className="size-4" /> Locked in
          </span>
        )}
      </p>
      <Dial signal={signal} bands={false} needle={null} left={prompt.left} right={prompt.right} className="mx-auto w-full max-w-md" />
      {locked ? (
        <div className="flex items-center gap-3">
          <span className="font-heading min-w-0 flex-1 text-2xl font-bold break-words">“{prompt.text}”</span>
          <Button variant="outline" onClick={() => setEditing(true)} disabled={disabled} aria-label={`Change “${prompt.text}”`}>
            Change
          </Button>
        </div>
      ) : (
        <ClueForm
          start={prompt.text ?? ''}
          label={label}
          disabled={disabled}
          onClue={(text) => {
            send({ t: 'clue', i: index, text });
            setEditing(false);
          }}
        />
      )}
      {prompt.text === null && <SwapButton left={prompt.switchesLeft} onClick={() => send({ t: 'switch', i: index })} disabled={disabled} />}
    </Panel>
  );
}

/** Where a clue is typed. */
function ClueForm({ start = '', label, disabled, onClue }: { start?: string; label: string; disabled: boolean; onClue: (text: string) => void }) {
  const [clue, setClue] = useState(start);
  const number = /\d/.test(clue);
  return (
    <>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          const text = tidyClue(clue);
          if (text && !number && !disabled) onClue(text);
        }}
      >
        <Input
          value={clue}
          onChange={(e) => setClue(e.target.value)}
          maxLength={CLUE_MAX}
          placeholder="A word or a short phrase"
          aria-label={label}
          enterKeyHint="send"
          autoComplete="off"
        />
        <Button type="submit" size="lg" disabled={disabled || !tidyClue(clue) || number}>
          <Lock /> Lock it in
        </Button>
      </form>
      {number && <p className="text-destructive text-sm">No numbers in a clue: that’s too easy.</p>}
    </>
  );
}

function SwapButton({ left, onClick, disabled }: { left: number; onClick: () => void; disabled: boolean }) {
  return (
    <Button variant="outline" className="self-start" onClick={onClick} disabled={disabled || !left}>
      <RefreshCw /> Different prompt ({left} left)
    </Button>
  );
}

/** A round: someone on the mic giving a clue (with two), then everyone tuning. */
function Round({ g, send, disabled }: StageProps) {
  const r = g.round!;
  const you = g.you;
  const [needle, setNeedle] = useState(DIAL_MAX / 2);
  const signal = useTuningIn(r.signal ?? 0, r.switchesLeft ?? 0);
  const locked = you?.needle ?? null;
  const giver = g.players.find((p) => p.key === r.giver);

  return (
    <>
      <RoundLine g={g} />
      <Panel className="tuned-panel">
        {r.clue !== null && (
          <p className="text-center">
            <span className="text-muted-foreground block text-sm">{you?.onMic ? 'Your clue' : `${r.giverName}’s clue`}</span>
            <span className="font-heading text-3xl font-bold sm:text-4xl">“{r.clue}”</span>
          </p>
        )}
        <Dial
          signal={r.signal === null ? null : signal}
          bands={false}
          needle={you?.tuning ? (locked ?? needle) : null}
          onTune={you?.tuning && locked === null ? setNeedle : undefined}
          left={r.left}
          right={r.right}
          className="mx-auto w-full max-w-lg"
        />
      </Panel>

      {g.phase === 'clue' && you?.onMic && (
        <Panel title="You’re on the mic" icon={<Mic className="text-(--brand-accent) size-5" />}>
          <p className="text-muted-foreground">
            Only you can see the signal. Give a clue that sits right there between {r.left.toLowerCase()} and {r.right.toLowerCase()}.
          </p>
          <ClueForm label="Your clue" disabled={disabled} onClue={(text) => send({ t: 'clue', text })} />
          <div className="flex flex-wrap gap-2">
            <SwapButton left={r.switchesLeft ?? 0} onClick={() => send({ t: 'switch' })} disabled={disabled} />
            <Button variant="ghost" onClick={() => confirm('Pass your turn on the mic?') && send({ t: 'pass' })} disabled={disabled}>
              <SkipForward /> Pass
            </Button>
          </div>
        </Panel>
      )}

      {g.phase === 'clue' && !you?.onMic && (
        <Panel>
          <p className="flex items-center gap-3 text-lg">
            {giver && <Avatar name={giver.name} src={giver.picture} className="size-10" />}
            <span>
              <strong>{r.giverName}</strong> is on the mic, picking up the signal
              <span className="tuned-dots" aria-hidden>
                …
              </span>
            </span>
          </p>
          {you && <p className="text-muted-foreground text-sm">Get ready to tune. Their clue will show here.</p>}
        </Panel>
      )}

      {g.phase === 'guess' && you?.tuning && (
        <Panel>
          {locked === null ? (
            <>
              <p className="text-muted-foreground">Drag the needle, or use ‹ › for the last notch. Then lock it in.</p>
              <Button size="lg" onClick={() => send({ t: 'tune', at: needle })} disabled={disabled}>
                <Lock /> Lock it in
              </Button>
            </>
          ) : (
            <>
              <p className="flex items-center gap-2 text-lg font-semibold">
                <Check className="text-(--brand-accent)" /> Locked in. {g.waiting > 0 ? `Waiting for ${g.waiting} more.` : ''}
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setNeedle(locked);
                  send({ t: 'unlock' });
                }}
                disabled={disabled}
              >
                <LockOpen /> Unlock to move it
              </Button>
            </>
          )}
        </Panel>
      )}

      {g.phase === 'guess' && !you?.tuning && (
        <Panel>
          <p className="text-lg">
            {you?.onMic ? 'Your clue is up. Keep a straight face…' : you ? 'You joined mid-round: you’ll tune from the next one.' : 'Everyone’s tuning.'}{' '}
            <span className="text-muted-foreground">{g.waiting > 0 ? `${g.waiting} still to lock in.` : ''}</span>
          </p>
          {you?.onMic && (
            <Button variant="outline" onClick={() => send({ t: 'reveal' })} disabled={disabled}>
              <FastForward /> Reveal now
            </Button>
          )}
        </Panel>
      )}
    </>
  );
}

function RoundLine({ g }: { g: GameView }) {
  const r = g.round!;
  return (
    <p className="text-muted-foreground flex items-center justify-between text-sm">
      <span>
        Round {r.n} of {g.rounds}
      </span>
      <span className="flex items-center gap-1">
        <Mic className="size-4" /> {r.giverName}
      </span>
    </p>
  );
}

/** The reveal: the signal, every needle, and what each scored. */
function Reveal({ g, send, disabled }: StageProps) {
  const r = g.round!;
  const needles = revealNeedles(g);
  const next = g.players.find((p) => p.key === g.next);
  const two = g.players.length === 2;
  return (
    <>
      <RoundLine g={g} />
      <Panel className="tuned-panel">
        <p className="text-center">
          <span className="text-muted-foreground block text-sm">{r.giverName}’s clue</span>
          <span className="font-heading text-3xl font-bold sm:text-4xl">“{r.clue ?? '…'}”</span>
        </p>
        <Dial signal={r.signal} needle={null} needles={needles} left={r.left} right={r.right} className="tuned-reveal mx-auto w-full max-w-lg" />
        <div className="tuned-after flex flex-col gap-3">
        <NeedleKey needles={needles} />
        <p className="bg-muted/60 flex min-h-11 items-center gap-2 rounded-xl px-3 py-1.5">
          <Mic className="size-4 shrink-0" />
          <span className="flex-1">
            <strong>{r.giverName}</strong>, for the clue
            {two || needles.length < 2 ? '' : ', the middle score'}
          </span>
          <span className="font-heading text-lg font-bold tabular-nums" style={{ color: BAND_COLORS[r.giverPoints ?? 0] }}>
            +{r.giverPoints ?? 0}
          </span>
        </p>
        </div>
      </Panel>
      <Panel>
        {g.canNext ? (
          <Button size="lg" onClick={() => send({ t: 'next' })} disabled={disabled}>
            {g.more ? (
              <>
                <ArrowRight /> {g.next ? 'Next round' : 'Next clue'}
                {next ? `: ${next.key === g.you?.key ? 'you’re' : `${next.name}’s`} on the mic` : ''}
              </>
            ) : (
              <>
                <Trophy /> See how it went
              </>
            )}
          </Button>
        ) : (
          <p className="text-muted-foreground">
            {g.next
              ? `Up next on the mic: ${next?.name ?? 'someone'}. They (or the host) start the next round.`
              : g.more
                ? `${r.giverName} or ${g.hostName} brings up the next clue.`
                : `That was the last round. ${g.hostName} will show the results.`}
          </p>
        )}
      </Panel>
    </>
  );
}

/** The end: how the two of you did together, or the scoreboard, and every round. */
function Over({ g, send, disabled, again }: StageProps & { again: boolean }) {
  const history = g.history ?? [];
  const two = g.players.length === 2;
  const together = history.reduce((n, r) => n + r.giverPoints, 0);
  const ranked = [...g.players].sort((a, b) => b.score - a.score);
  const place = (p: PlayerView) => 1 + ranked.filter((q) => q.score > p.score).length;
  return (
    <>
      <div className="tuned-sky flex flex-col items-center gap-2 rounded-2xl border p-6 text-center text-white">
        {two ? (
          <>
            <span className="text-sm tracking-[0.25em] text-white/75 uppercase">Together</span>
            <span className="font-heading text-6xl font-bold">
              {together}
              <span className="text-2xl text-white/60"> / {history.length * TOP_POINTS}</span>
            </span>
            <span className="text-(--brand-accent) text-2xl font-bold">{rating(together, history.length)}</span>
          </>
        ) : (
          <>
            <span className="text-sm tracking-[0.25em] text-white/75 uppercase">Signing off</span>
            <span className="font-heading text-4xl font-bold">
              {ranked[0]
                ? `${ranked
                    .filter((p) => p.score === ranked[0]!.score)
                    .map((p) => p.name)
                    .join(' & ')} ${ranked.filter((p) => p.score === ranked[0]!.score).length > 1 ? 'tie' : 'wins'}`
                : 'Game over'}
            </span>
          </>
        )}
      </div>
      {!two && (
        <Panel title="Scores" icon={<Trophy className="text-(--brand-accent) size-5" />}>
          <ol className="flex flex-col gap-2">
            {ranked.map((p) => (
              <li key={p.key} className={cn('flex min-h-12 items-center gap-3 rounded-xl px-3 py-1.5', place(p) === 1 ? 'bg-(--brand-accent)/15' : 'bg-muted/60')}>
                <span className="font-heading w-6 text-center text-lg font-bold">{place(p)}</span>
                <Avatar name={p.name} src={p.picture} className="size-8" />
                <span className="flex-1 font-semibold">
                  {p.name}
                  {p.key === g.you?.key && <span className="text-muted-foreground text-sm font-normal"> (you)</span>}
                </span>
                <span className="font-heading text-xl font-bold tabular-nums">{p.score}</span>
              </li>
            ))}
          </ol>
        </Panel>
      )}
      {g.host && again && (
        <Button size="lg" onClick={() => send({ t: 'again' })} disabled={disabled}>
          <RefreshCw /> Play again
        </Button>
      )}
      <Panel title="Every round" icon={<Radio className="text-(--brand-accent) size-5" />}>
        <ul className="flex flex-col gap-2">
          {history.map((r) => {
            const best = [...r.needles].sort((a, b) => b.points - a.points)[0];
            return (
              <li key={r.n} className="bg-muted/50 flex flex-col gap-0.5 rounded-xl px-3 py-2">
                <span className="text-muted-foreground text-xs">
                  {r.left} ↔ {r.right}
                </span>
                <span>
                  <strong>{r.giverName}</strong>: “{r.clue ?? '…'}”
                </span>
                <span className="text-muted-foreground text-sm">
                  {best ? `Closest: ${best.name}, +${best.points}` : 'Nobody locked in'} · {r.giverName} +{r.giverPoints}
                </span>
              </li>
            );
          })}
        </ul>
      </Panel>
    </>
  );
}

function Cancelled({ g, send, disabled }: StageProps) {
  return (
    <Panel>
      <p className="text-lg">{g.hostName} ended the game.</p>
      {g.host ? (
        <Button size="lg" onClick={() => send({ t: 'again' })} disabled={disabled}>
          <RefreshCw /> Start another
        </Button>
      ) : (
        <ButtonLink href="/tuned">Back to Tuned In</ButtonLink>
      )}
    </Panel>
  );
}

/** Everyone here, their scores, and what they're doing now. */
function Room({ g, send, disabled }: StageProps) {
  const playing = g.phase === 'write' || g.phase === 'clue' || g.phase === 'guess' || g.phase === 'reveal';
  const status = (p: PlayerView): ReactNode => {
    if (g.phase === 'write')
      return p.toWrite > 0 && p.written === p.toWrite ? (
        <span className="flex items-center gap-1 text-sm">
          <Check className="size-3.5" /> All in
        </span>
      ) : (
        <span className="text-muted-foreground text-sm">
          Writing… {p.written} of {p.toWrite}
        </span>
      );
    if (g.round && p.key === g.round.giver && (g.phase === 'clue' || g.phase === 'guess'))
      return (
        <span className="text-(--brand-accent) flex items-center gap-1 text-sm">
          <Mic className="size-3.5" /> {g.phase === 'guess' ? 'Their clue' : 'On the mic'}
        </span>
      );
    if (g.phase === 'guess')
      return p.locked ? (
        <span className="flex items-center gap-1 text-sm">
          <Lock className="size-3.5" /> Locked in
        </span>
      ) : p.tuning ? (
        <span className="text-muted-foreground text-sm">Tuning…</span>
      ) : (
        <span className="text-muted-foreground text-sm">Next round</span>
      );
    return null;
  };
  return (
    <Panel title={`The room (${g.players.length})`} icon={<Users className="text-(--brand-accent) size-5" />}>
      <ul className="-mx-2 flex flex-col">
        {g.players.map((p) => (
          <li key={p.key} className="flex min-h-14 items-center gap-3 px-2 py-1.5">
            <span className="relative">
              <Avatar name={p.name} src={p.picture} className="size-10" />
              <span
                className={cn('border-card absolute -top-0.5 -left-0.5 size-3 rounded-full border-2', p.online ? 'bg-emerald-400' : 'bg-muted-foreground/40')}
                aria-label={p.online ? 'Online' : 'Offline'}
              />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex items-center gap-1.5 font-semibold">
                <span className="truncate">{p.name}</span>
                {p.key === g.you?.key && <span className="text-muted-foreground text-xs font-normal">(you)</span>}
                {p.host && <Crown className="text-(--brand-accent) size-3.5 shrink-0" aria-label="Host" />}
              </span>
              {status(p)}
            </span>
            {playing || g.phase === 'over' ? <span className="font-heading text-xl font-bold tabular-nums">{p.score}</span> : null}
            {g.host && !p.host && g.phase !== 'over' && g.phase !== 'cancelled' && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${p.name}`}
                disabled={disabled}
                onClick={() => confirm(`Remove ${p.name} from the game?`) && send({ t: 'kick', key: p.key })}
              >
                <UserX />
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** What the host can do: play the clues that are in, skip a quiet mic, reveal early, end the game. */
function HostTools({ g, send, disabled }: StageProps) {
  if (g.phase === 'over' || g.phase === 'cancelled') return null;
  const onMic = !!g.you?.onMic;
  return (
    <Panel title="Host" icon={<Crown className="text-(--brand-accent) size-5" />}>
      {g.phase === 'write' && (
        <Button
          variant="outline"
          onClick={() => confirm('Start with the clues that are in? Any not locked in are left out.') && send({ t: 'play' })}
          disabled={disabled || !g.players.some((p) => p.written > 0)}
        >
          <FastForward /> Start with what we have
        </Button>
      )}
      {g.phase === 'clue' && !onMic && (
        <Button variant="outline" onClick={() => confirm(`Skip ${g.round?.giverName}’s turn on the mic?`) && send({ t: 'pass' })} disabled={disabled}>
          <SkipForward /> Skip {g.round?.giverName}
        </Button>
      )}
      {g.phase === 'guess' && !onMic && (
        <Button variant="outline" onClick={() => send({ t: 'reveal' })} disabled={disabled}>
          <FastForward /> Reveal now
        </Button>
      )}
      <Button variant="ghost" onClick={() => confirm('End the game for everyone?') && send({ t: 'cancel' })} disabled={disabled}>
        <Square /> End the game
      </Button>
    </Panel>
  );
}

// ---------- On a TV ----------

/** The game on a big screen: the code, the dial, the clue, the reveal and the scores, and nobody's secrets. */
export function TunedTv({ code }: { code: string }) {
  useTvScreen();
  const sock = useLiveSocket<GameView, ClientMessage>(`/api/tuned/games/${code}/socket?tv=1`, '');
  const g = sock.game;

  if (sock.gone)
    return (
      <main className="tuned-sky flex min-h-svh flex-col items-center justify-center gap-4 p-8 text-center text-white">
        <p className="text-2xl">There’s no game with the code {code}.</p>
        <ButtonLink href="/tuned">Back to Tuned In</ButtonLink>
      </main>
    );
  if (!g)
    return (
      <main className="tuned-sky flex min-h-svh items-center justify-center gap-3 text-2xl text-white">
        <LoaderCircle className="size-8 animate-spin" /> Tuning in…
      </main>
    );

  return <TunedTvScreen g={g} connected={sock.connected} />;
}

/**
 * The game on a big screen, whatever its phase. A Webecke Party room's TV shows its games
 * of Tuned In with this too (src/party/), with its own `corner` (its code and wins).
 */
export function TunedTvScreen({ g, connected, corner }: { g: GameView; connected: boolean; corner?: ReactNode }) {
  const full = useFullscreen();
  const stamp = useMemo(() => (g ? Date.now() : 0), [g]);
  const r = g.round;
  const needles = g.phase === 'reveal' ? revealNeedles(g) : [];
  const gained = new Map(needles.map((n) => [n.key, n.points]));
  if (g.phase === 'reveal' && r) gained.set(r.giver, r.giverPoints ?? 0);
  // At a reveal the order stays as it was, so the list doesn't give away the points before the dial does.
  const was = (p: PlayerView) => p.score - (gained.get(p.key) ?? 0);
  const ranked = [...g.players].sort((a, b) => was(b) - was(a));
  const sound = useSound();
  const { play } = sound;
  const before = useRef<GameView | null>(null);
  useEffect(() => {
    cuesBetween(before.current, g).forEach(play);
    before.current = g;
  }, [g, play]);
  const top = ranked[0]?.score ?? 0;
  const winners = top > 0 ? ranked.filter((p) => p.score === top).map((p) => p.name) : [];
  const crowd = g.players.length > 9;
  return (
    <main className="tuned-sky grid min-h-svh grid-cols-[minmax(0,1fr)_22rem] gap-8 p-8 text-white">
      <section className="flex min-w-0 flex-col items-center justify-center gap-4 text-center">
        {g.phase === 'lobby' && (
          <>
            <p className="text-2xl tracking-[0.3em] text-white/70 uppercase">Tuned In · join at {location.host}</p>
            <p className="font-heading text-(--brand-accent) text-[min(10rem,10vw)] leading-none font-bold tracking-[0.2em]">{g.code}</p>
            <p className="text-2xl text-white/80">
              {g.players.length} in the room. {g.hostName} starts when everyone’s here.
            </p>
          </>
        )}
        {g.phase === 'write' && <Climb g={g} />}
        {r && (g.phase === 'clue' || g.phase === 'guess' || g.phase === 'reveal') && (
          <>
            <p className="flex items-center gap-4 text-2xl text-white/75">
              Round {r.n} of {g.rounds}
            </p>
            {r.clue !== null && (
              <p className="flex items-center gap-3 text-3xl font-semibold">
                <Avatar name={r.giverName} src={g.players.find((p) => p.key === r.giver)?.picture ?? null} className="size-14" /> {r.giverName}’s clue
              </p>
            )}
            <p className={cn('font-heading font-bold', r.clue !== null && r.clue.length > 24 ? 'text-5xl' : 'min-h-20 text-6xl')}>
              {r.clue !== null ? `“${r.clue}”` : <span className="text-white/60">{r.giverName} is picking up the signal…</span>}
            </p>
            <Dial
              signal={r.signal}
              needle={null}
              needles={needles}
              left={r.left}
              right={r.right}
              big
              className={cn('w-full', 'max-w-[min(64rem,calc((100svh-24rem)*1.75))]', g.phase === 'reveal' && 'tuned-reveal')}
            />
            {g.phase === 'guess' && <p className="text-2xl text-white/80">{g.waiting > 0 ? `${g.waiting} still tuning…` : 'Everyone’s locked in.'}</p>}
            {g.phase === 'reveal' && <p className="text-2xl text-white/80">{needles.length ? `${r.giverName} gets the middle score.` : 'Nobody locked in a needle.'}</p>}
          </>
        )}
        {g.phase === 'over' && (
          <>
            <p className="text-3xl tracking-[0.3em] text-white/70 uppercase">Signing off</p>
            {g.players.length === 2 ? (
              <p className="font-heading text-8xl font-bold">
                {(g.history ?? []).reduce((n, h) => n + h.giverPoints, 0)}
                <span className="text-4xl text-white/60"> / {(g.history ?? []).length * TOP_POINTS}</span>
              </p>
            ) : (
              <p className="font-heading text-7xl font-bold">{winners.length ? `${winners.join(' & ')} ${winners.length > 1 ? 'tie' : 'wins'}` : 'Game over'}</p>
            )}
          </>
        )}
        {g.phase === 'cancelled' && <p className="text-4xl">{g.hostName} ended the game.</p>}
      </section>
      <aside className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          {corner ?? <span className="font-heading text-(--brand-accent) text-3xl font-bold tracking-[0.2em]">{g.code}</span>}
          <span className="flex items-center">
          <Button
            variant="ghost"
            size={sound.blocked ? 'default' : 'icon'}
            aria-label={sound.on && !sound.blocked ? 'Turn sound off' : 'Turn sound on'}
            onClick={sound.toggle}
            className={sound.blocked ? 'text-(--brand-accent)' : 'text-white'}
          >
            {sound.on && !sound.blocked ? <Volume2 /> : <VolumeX />}
            {sound.blocked && 'Turn on sound'}
          </Button>
          {full.can && (
            <Button variant="ghost" size="icon" aria-label={full.on ? 'Leave full screen' : 'Full screen'} onClick={full.toggle} className="text-white">
              <Maximize />
            </Button>
          )}
          </span>
        </div>
        <BigCountdown key={`${g.game}-${g.phase}-${r?.n ?? 0}`} timeLeft={g.timeLeft} stamp={stamp} play={play} />
        {g.phase !== 'write' && (
        <ol className={cn('grid gap-2', crowd && 'grid-cols-2')}>
          {(g.phase === 'lobby' ? g.players : ranked).map((p) => (
            <li key={p.key} className={cn('flex min-w-0 items-center rounded-2xl bg-white/8', crowd ? 'gap-2 px-2 py-1 text-lg' : 'gap-3 px-4 py-2 text-xl', p.locked && 'ring-(--brand-accent) ring-2')}>
              <Avatar name={p.name} src={p.picture} className={crowd ? 'size-8' : 'size-10'} />
              <span className="flex-1 truncate font-semibold">{p.name}</span>
              {g.round && p.key === g.round.giver && (g.phase === 'clue' || g.phase === 'guess') && <Mic className="text-(--brand-accent) size-6" aria-label="On the mic" />}
              {p.locked && <Lock className="size-5" aria-label="Locked in" />}
              {gained.has(p.key) && (
                <span className="tuned-after font-heading font-bold tabular-nums" style={{ color: BAND_COLORS[gained.get(p.key)!] }}>
                  +{gained.get(p.key)}
                </span>
              )}
              {g.phase !== 'lobby' && (
                <span key={g.phase} className={cn('font-heading font-bold tabular-nums', !crowd && 'text-2xl', g.phase === 'reveal' && 'tuned-after')}>
                  {p.score}
                </span>
              )}
            </li>
          ))}
        </ol>
        )}
        {!connected && (
          <p className="flex items-center gap-2 text-white/70">
            <WifiOff className="size-5" /> Reconnecting…
          </p>
        )}
      </aside>
    </main>
  );
}

/** The clock, big enough for the whole room, ticking out loud for its last ten seconds. */
function BigCountdown({ timeLeft, stamp, play }: { timeLeft: number | null; stamp: number; play: (cue: Cue) => void }) {
  const secs = useSecondsLeft(timeLeft, stamp);
  // Each second ticks once, even if a new answer from the game nudges the clock back over it.
  const ticked = useRef(11);
  useEffect(() => {
    if (secs === null || secs === 0 || secs >= ticked.current) return;
    ticked.current = secs;
    play({ name: secs <= 3 ? 'tock' : 'tick' });
  }, [secs, play]);
  if (secs === null) return null;
  const last = secs <= 10;
  return (
    <div role="timer" aria-label={`${secs} seconds left`} className={cn('rounded-3xl bg-white/8 py-3 text-center', last && 'bg-destructive/25')}>
      <span key={last ? secs : 'clock'} className={cn('font-heading block text-9xl leading-none font-bold tabular-nums', last && 'tuned-last text-destructive')}>
        {last ? secs : clock(secs)}
      </span>
    </div>
  );
}

/** Everyone writing, on the TV: each person's picture climbs a step for every clue they lock in, up to the satellite. */
function Climb({ g }: { g: GameView }) {
  const steps = Math.max(1, ...g.players.map((p) => p.toWrite));
  const done = g.players.filter((p) => p.toWrite > 0 && p.written === p.toWrite).length;
  return (
    <div className="flex w-full flex-1 flex-col items-center gap-4">
      <p className="font-heading text-5xl font-bold">Everyone’s writing clues</p>
      <p className="text-2xl text-white/80">
        {g.settings.cluesEach === 1 ? 'One clue' : `${g.settings.cluesEach} clues`} each, on your phone. {done} of {g.players.length} finished.
      </p>
      <div className="relative w-full flex-1">
        <Satellite className="text-(--brand-accent) absolute top-0 left-1/2 size-14 -translate-x-1/2" aria-hidden />
        {/* The track: from the ground (0%) to the top step (100%), with half a face of room at each end. */}
        <div className="absolute inset-x-0 top-28 bottom-24">
          {Array.from({ length: steps + 1 }, (_, i) => (
            <div key={i} className={cn('absolute inset-x-0 border-t-2 border-dashed', i === steps ? 'border-(--brand-accent)' : 'border-white/15')} style={{ bottom: `${(i / steps) * 100}%` }} />
          ))}
          <ul className="absolute inset-0 flex justify-around">
            {g.players.map((p) => {
              const share = p.toWrite ? p.written / p.toWrite : 0;
              return (
                <li key={p.key} className="relative min-w-0 flex-1" aria-label={`${p.name}: ${p.written} of ${p.toWrite}`}>
                  <span className="tuned-climber absolute left-1/2 w-[min(6rem,92%)]" style={{ bottom: `${share * 100}%` }}>
                    <Avatar name={p.name} src={p.picture} className={cn('aspect-square h-auto w-full ring-4', share === 1 ? 'ring-(--brand-accent)' : 'ring-white/30')} />
                  </span>
                  <span className="absolute inset-x-0 -bottom-22 truncate px-1 text-xl font-semibold">{p.name}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
