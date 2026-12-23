/**
 * Tuned In's pages (they load lazily, from src/App.tsx):
 *
 * - /tuned          the front page: host a station, join one with its code, how it plays.
 * - /tuned/<CODE>   a game, live over a WebSocket: the lobby, then round after round, on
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
  OctagonX,
  Play,
  Radio,
  RefreshCw,
  Satellite,
  Share2,
  SkipForward,
  Timer,
  Trophy,
  Tv,
  UserPlus,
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
  type ClientMessage,
  type GameView,
  type NeedleResult,
  type PlayerView,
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
import { BAND_COLORS, Dial, NEEDLE_COLORS, NeedleKey } from './Dial';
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

/** The phase's clock, counting down from when the game's answer arrived. */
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

export function Countdown({ timeLeft, stamp, className }: { timeLeft: number | null; stamp: number; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  const got = useRef({ stamp, at: Date.now() });
  if (got.current.stamp !== stamp) got.current = { stamp, at: Date.now() };
  useEffect(() => {
    if (timeLeft === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [timeLeft, stamp]);
  if (timeLeft === null) return null;
  const secs = Math.max(0, Math.ceil((got.current.at + timeLeft - now) / 1000));
  return (
    <span
      className={cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', secs <= 10 && 'text-destructive', className)}
      role="timer"
      aria-label={`${secs} seconds left`}
    >
      <Timer className="size-4" aria-hidden />
      {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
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
        One of you picks up a signal and gives a clue. Everyone else tunes their dial to where they think it is. {MIN_PLAYERS} to {MAX_PLAYERS} players, each on their own phone, in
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
          <Step n={1} title="On the mic">
            Each round, one of you sees a channel (like Cozy to Fancy) and where the signal is on it. Nobody else can see it.
          </Step>
          <Step n={2} title="Give a clue">
            Type a word or a short phrase that sits right there on the scale. No numbers. Switch channels if this one’s too hard.
          </Step>
          <Step n={3} title="Everyone tunes">
            Everyone else drags their own needle to where they think the signal is, and locks it in. Argue out loud all you like.
          </Step>
          <Step n={4} title="The reveal">
            The signal shows, and every needle with it. The mic goes round until everyone has given their clues.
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
              The dial has 100 notches. Right on the signal, or one notch off, scores {TOP_POINTS}. Then each band is five notches wider on each side: 3, 2, then 1. The one on the
              mic scores the middle of everyone’s points (the median), so one needle way off can’t sink a good clue. With two of you, you score together.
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
  const counts = !!g?.you && (g.phase === 'clue' || g.phase === 'guess' || g.phase === 'reveal');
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
          {players} {players === 1 ? 'player' : 'players'} × {settings.cluesEach} = {Math.min(MAX_ROUNDS, players * settings.cluesEach)} rounds. People who join later get their
          turns too.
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

/** A round: someone on the mic giving a clue, then everyone tuning. */
function Round({ g, send, disabled }: StageProps) {
  const r = g.round!;
  const you = g.you;
  const [needle, setNeedle] = useState(DIAL_MAX / 2);
  const [clue, setClue] = useState('');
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
          signal={r.signal}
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
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              const text = tidyClue(clue);
              if (text) send({ t: 'clue', text });
            }}
          >
            <Input
              value={clue}
              onChange={(e) => setClue(e.target.value)}
              maxLength={CLUE_MAX}
              placeholder="A word or a short phrase"
              aria-label="Your clue"
              enterKeyHint="send"
              autoComplete="off"
            />
            <Button type="submit" size="lg" disabled={disabled || !tidyClue(clue) || /\d/.test(clue)}>
              <Radio /> Send it
            </Button>
          </form>
          {/\d/.test(clue) && <p className="text-destructive text-sm">No numbers in a clue: that’s too easy.</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => send({ t: 'switch' })} disabled={disabled || !r.switchesLeft}>
              <RefreshCw /> Switch channel ({r.switchesLeft ?? 0} left)
            </Button>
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
            {you?.onMic ? 'Your clue is out. Keep a straight face…' : you ? 'You joined mid-round: you’ll tune from the next one.' : 'Everyone’s tuning.'}{' '}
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
        <NeedleKey needles={needles} />
        <p className="bg-muted/60 flex min-h-11 items-center gap-2 rounded-xl px-3 py-1.5">
          <Mic className="size-4 shrink-0" />
          <span className="flex-1">
            <strong>{r.giverName}</strong> on the mic
            {two || needles.length < 2 ? '' : ', the middle score'}
          </span>
          <span className="font-heading text-lg font-bold tabular-nums" style={{ color: BAND_COLORS[r.giverPoints ?? 0] }}>
            +{r.giverPoints ?? 0}
          </span>
        </p>
      </Panel>
      <Panel>
        {g.canNext ? (
          <Button size="lg" onClick={() => send({ t: 'next' })} disabled={disabled}>
            {g.next ? (
              <>
                <ArrowRight /> Next round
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
            {g.next ? `Up next on the mic: ${next?.name ?? 'someone'}. They (or the host) start the next round.` : `That was the last round. ${g.hostName} will show the results.`}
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
                  {best ? `Closest: ${best.name}, +${best.points}` : 'Nobody locked in'} · on the mic +{r.giverPoints}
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
  const playing = g.phase === 'clue' || g.phase === 'guess' || g.phase === 'reveal';
  const status = (p: PlayerView): ReactNode => {
    if (g.round && p.key === g.round.giver && (g.phase === 'clue' || g.phase === 'guess'))
      return (
        <span className="text-(--brand-accent) flex items-center gap-1 text-sm">
          <Mic className="size-3.5" /> On the mic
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

/** What the host can do: skip a quiet mic, reveal early, end the game. */
function HostTools({ g, send, disabled }: StageProps) {
  if (g.phase === 'over' || g.phase === 'cancelled') return null;
  const onMic = !!g.you?.onMic;
  return (
    <Panel title="Host" icon={<Crown className="text-(--brand-accent) size-5" />}>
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
        <OctagonX /> End the game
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
  const ranked = [...g.players].sort((a, b) => b.score - a.score);
  const needles = g.phase === 'reveal' ? revealNeedles(g) : [];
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
        {r && (g.phase === 'clue' || g.phase === 'guess' || g.phase === 'reveal') && (
          <>
            <p className="flex items-center gap-4 text-2xl text-white/75">
              Round {r.n} of {g.rounds} · <Mic className="size-6" /> {r.giverName}
              <Countdown timeLeft={g.timeLeft} stamp={stamp} className="text-2xl" />
            </p>
            <p className={cn('font-heading font-bold', g.phase === 'reveal' ? 'text-5xl' : 'min-h-20 text-6xl')}>
              {r.clue !== null ? `“${r.clue}”` : <span className="text-white/60">{r.giverName} is picking up the signal…</span>}
            </p>
            <Dial
              signal={r.signal}
              needle={null}
              needles={needles}
              left={r.left}
              right={r.right}
              big
              className={cn('w-full', g.phase === 'reveal' ? 'tuned-reveal max-w-[calc((100svh-32rem)*1.5)]' : 'max-w-[min(56rem,calc((100svh-18rem)*1.5))]')}
            />
            {g.phase === 'guess' && <p className="text-2xl text-white/80">{g.waiting > 0 ? `${g.waiting} still tuning…` : 'Everyone’s locked in.'}</p>}
            {g.phase === 'reveal' && (
              <div className="w-full max-w-4xl">
                <NeedleKey needles={needles} big />
              </div>
            )}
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
              <p className="font-heading text-7xl font-bold">{ranked[0]?.name} wins</p>
            )}
          </>
        )}
        {g.phase === 'cancelled' && <p className="text-4xl">{g.hostName} ended the game.</p>}
      </section>
      <aside className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          {corner ?? <span className="font-heading text-(--brand-accent) text-3xl font-bold tracking-[0.2em]">{g.code}</span>}
          {full.can && (
            <Button variant="ghost" size="icon" aria-label={full.on ? 'Leave full screen' : 'Full screen'} onClick={full.toggle} className="text-white">
              <Maximize />
            </Button>
          )}
        </div>
        <ol className="flex flex-col gap-2">
          {(g.phase === 'lobby' ? g.players : ranked).map((p) => (
            <li key={p.key} className={cn('flex items-center gap-3 rounded-2xl bg-white/8 px-4 py-2 text-xl', p.locked && 'ring-(--brand-accent) ring-2')}>
              <Avatar name={p.name} src={p.picture} className="size-10" />
              <span className="flex-1 truncate font-semibold">{p.name}</span>
              {g.round && p.key === g.round.giver && (g.phase === 'clue' || g.phase === 'guess') && <Mic className="text-(--brand-accent) size-6" aria-label="On the mic" />}
              {p.locked && <Lock className="size-5" aria-label="Locked in" />}
              {g.phase !== 'lobby' && <span className="font-heading text-2xl font-bold tabular-nums">{p.score}</span>}
            </li>
          ))}
        </ol>
        {!connected && (
          <p className="flex items-center gap-2 text-white/70">
            <WifiOff className="size-5" /> Reconnecting…
          </p>
        )}
      </aside>
    </main>
  );
}
