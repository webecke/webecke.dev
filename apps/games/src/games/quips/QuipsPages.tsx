/**
 * Clash of Quips' pages (docs/quips.md). It's played only in a Webecke Party room, so:
 *
 * - /quips      how to play, and Start a party (it loads lazily, from src/App.tsx).
 * - In a room:  its banner, settings, phone and TV screens (src/party/activities.tsx).
 *
 * A phone shows what to do now: write your two answers, vote on each duel (or watch your
 * own), see each result, the scores, and the champions. The TV shows the same big, and
 * never anyone's prompts or answers before they're shown.
 */
import { PartyTvSound } from '../../components/TvSoundButton';
import { Avatar, Button, ButtonLink, Container, Input, cn } from '@webecke/ui';
import { ArrowLeft, ArrowRight, Ban, Check, Crown, Feather, Maximize, PartyPopper, OctagonX, ScrollText, Swords, Timer, Trophy, Undo2, Users, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  ANSWER_MAX,
  MAX_PLAYERS,
  MELEE_POINTS,
  MIN_PLAYERS,
  PACE_MS,
  PACES,
  UNHORSED_POINTS,
  VOTE_POINTS,
  tidyAnswer,
  type AnswerView,
  type BoutView,
  type ClientMessage,
  type GameView,
  type Pace,
  type PlayerView,
  type Settings,
} from '../../../shared/quips/online';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { Finale } from '../../party/Finale';
import { placesOf } from '../../party/beats';
import { useTimerBeeps } from '../../party/beeps';
import { screenNow, useScreenNow } from '../../party/clock';
import { trackPlay } from '../../plays';
import { Link } from '../../router';
import { useFullscreen } from '../../tv';
import { Crest } from './art';

type Send = (m: RoomMessage) => void;
const act = (send: Send, m: ClientMessage) => send({ t: 'act', m });

// ---------- Pieces ----------

function Panel({ title, icon, children, className }: { title?: ReactNode; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4 sm:p-5', className)}>
      {title && (
        <h3 className="font-heading flex items-center gap-2 text-lg font-bold">
          {icon}
          {title}
        </h3>
      )}
      {children}
    </section>
  );
}

/** The phase's clock, counting down from when the view arrived. */
function Countdown({ timeLeft, stamp, className }: { timeLeft: number | null; stamp: number; className?: string }) {
  // On the screens' clock: it holds while a party's host has the game paused.
  const got = useRef({ stamp, at: screenNow() });
  if (got.current.stamp !== stamp) got.current = { stamp, at: screenNow() };
  const now = useScreenNow(timeLeft !== null);
  if (timeLeft === null) return null;
  const secs = Math.max(0, Math.ceil((got.current.at + timeLeft - Math.max(now, got.current.at)) / 1000));
  return (
    <span
      className={cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', secs <= 5 && 'text-destructive', className)}
      role="timer"
      aria-label={`${secs} seconds left`}
    >
      <Timer className="size-[1em]" aria-hidden />
      {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
    </span>
  );
}

/** Which round this is, in its own words. */
const roundName = (g: { round: number; rounds: number; melee: boolean }) => (g.melee ? 'The Grand Melee' : `Round ${g.round} of ${g.rounds}`);

const ranked = (players: PlayerView[]) => [...players].sort((a, b) => b.score - a.score);
const placeOf = (players: PlayerView[], p: PlayerView) => 1 + players.filter((q) => q.score > p.score).length;

/** The prompt, on a parchment scroll. */
function Scroll({ children, big, className }: { children: ReactNode; big?: boolean; className?: string }) {
  return (
    <div
      className={cn(
        'quips-scroll font-heading rounded-lg text-center font-bold text-balance',
        big ? 'px-10 py-7 text-5xl leading-tight' : 'px-5 py-5 text-xl sm:text-2xl',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Clash of Quips' banner: its own page, and a Webecke Party room asking who's in. */
export function QuipsBanner({ tv = false, children }: { tv?: boolean; children?: ReactNode }) {
  return (
    <div className={cn('quips-crest-bg overflow-hidden border', tv ? 'rounded-[2rem]' : 'rounded-3xl')}>
      <div className={cn('grid items-center', tv ? 'grid-cols-[1fr_16rem] gap-8 p-10' : 'grid-cols-[1fr_5.5rem] gap-4 p-5 sm:grid-cols-[1fr_11rem] sm:p-8')}>
        <div className="flex min-w-0 flex-col gap-2">
          <p className={cn('text-(--brand-accent) font-semibold tracking-[0.25em] uppercase', tv ? 'text-xl' : 'text-xs sm:text-sm')}>A medieval duel of wits</p>
          <h1 className={cn('font-heading leading-none font-bold', tv ? 'text-8xl' : 'text-4xl sm:text-6xl')}>Clash of Quips</h1>
          {children && <div className={cn('max-w-xl opacity-90', tv ? 'text-3xl' : 'sm:text-lg')}>{children}</div>}
        </div>
        <Crest className="w-full drop-shadow-lg" />
      </div>
    </div>
  );
}

// ---------- /quips ----------

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-1">
      <span className="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-full text-sm font-semibold">{n}</span>
      <span className="font-bold">{title}</span>
      <span className="text-muted-foreground text-sm">{children}</span>
    </li>
  );
}

export function QuipsHome() {
  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link
          href="/"
          aria-label="All games"
          className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">Clash of Quips</h2>
      </div>
      <QuipsBanner>
        Two of you answer the same prompt. Everyone else votes for the better answer. {MIN_PLAYERS} to {MAX_PLAYERS} players, each on their own phone, with a TV if you have one.
      </QuipsBanner>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel title="How it plays" icon={<Swords className="text-primary size-5" />}>
          <ol className="grid gap-4 sm:grid-cols-2">
            <Step n={1} title="Write">
              Each round, you get two prompts on your phone, like “The worst thing to find in your helmet”. Write something funny for each, up to {ANSWER_MAX} characters.
            </Step>
            <Step n={2} title="Duel">
              Each prompt went to two players. Their answers face off on screen, with no names.
            </Step>
            <Step n={3} title="Vote">
              Everyone not in the duel votes for the better one, people watching included. Then the names come out.
            </Step>
            <Step n={4} title="The Grand Melee">
              At the end, everyone answers one last prompt, and everyone votes for their favorite.
            </Step>
          </ol>
        </Panel>
        <Panel title="Play it" icon={<PartyPopper className="text-primary size-5" />}>
          <p className="text-muted-foreground">Clash of Quips is played in a Webecke Party. Start one, get everyone in with the code, and pick Clash of Quips from the shelf.</p>
          <ButtonLink href="/party" size="lg">
            Start a party <ArrowRight />
          </ButtonLink>
        </Panel>
      </div>

      <Panel title="Scoring" icon={<Trophy className="text-primary size-5" />}>
        <ul className="grid gap-2 sm:grid-cols-3">
          <li className="bg-muted/60 rounded-xl px-3 py-2">
            <span className="font-semibold">Round 1</span>
            <span className="text-muted-foreground block text-sm">{VOTE_POINTS[0]} a vote</span>
          </li>
          <li className="bg-muted/60 rounded-xl px-3 py-2">
            <span className="font-semibold">Round 2</span>
            <span className="text-muted-foreground block text-sm">{VOTE_POINTS[1]} a vote</span>
          </li>
          <li className="bg-muted/60 rounded-xl px-3 py-2">
            <span className="font-semibold">The Grand Melee</span>
            <span className="text-muted-foreground block text-sm">{MELEE_POINTS} a vote</span>
          </li>
        </ul>
        <p className="text-muted-foreground text-sm">
          Take every vote in a duel (at least two) and your rival is <strong className="text-foreground">Unhorsed!</strong>: {UNHORSED_POINTS[0]} more in round 1,{' '}
          {UNHORSED_POINTS[1]} in round 2. The top score wins, and a tie shares the win. A missing answer becomes a blank scroll, and the host can strike any answer that isn’t
          right for the room.
        </p>
      </Panel>
    </Container>
  );
}

// ---------- Settings ----------

const PACE_NAMES: Record<Pace, string> = { relaxed: 'Relaxed', normal: 'Normal', quick: 'Quick' };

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

export function QuipsSettings({ settings, onChange, disabled }: { settings: Settings; players: number; onChange: (s: Settings) => void; disabled?: boolean }) {
  const ms = PACE_MS[settings.pace];
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Rounds of duels</span>
        <Segmented
          label="Rounds of duels"
          value={settings.rounds}
          options={[
            { value: 1, label: '1' },
            { value: 2, label: '2' },
          ]}
          onChange={(rounds) => onChange({ ...settings, rounds })}
          disabled={disabled}
        />
        <span className="text-muted-foreground text-sm">Then the Grand Melee: one prompt for everyone.</span>
      </div>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Pace</span>
        <Segmented
          label="Pace"
          value={settings.pace}
          options={PACES.map((p) => ({ value: p, label: PACE_NAMES[p] }))}
          onChange={(pace) => onChange({ ...settings, pace })}
          disabled={disabled}
        />
        <span className="text-muted-foreground text-sm">
          {ms.write / 1000} seconds to write two answers, {ms.vote / 1000} to vote on each duel.
        </span>
      </div>
    </>
  );
}

// ---------- On a phone ----------

export function QuipsPhone({ view, room, send, disabled }: { view: unknown; room: RoomView; send: Send; disabled: boolean }) {
  const g = view as GameView;
  const stamp = useMemo(() => Date.now(), [g]);
  // The room page counts this play too, with the same key, so it's counted once.
  const game = room.activity?.game;
  useEffect(() => {
    if (g.playing && game) trackPlay('quips', `party:${room.code}:${game}`);
  }, [g.playing, room.code, game]);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <p className="font-heading text-lg font-bold">{g.phase === 'over' ? 'The end' : roundName(g)}</p>
          {g.phase !== 'over' && <Countdown timeLeft={g.timeLeft} stamp={stamp} />}
        </div>
        {g.phase === 'write' && <Write g={g} send={send} disabled={disabled} />}
        {(g.phase === 'vote' || g.phase === 'tally') && g.bout && <Duel g={g} b={g.bout} room={room} send={send} disabled={disabled} />}
        {g.phase === 'scores' && <Scores g={g} room={room} send={send} disabled={disabled} />}
        {g.phase === 'over' && <Over g={g} room={room} />}
      </div>
      <aside className="flex flex-col gap-4">
        <Standings g={g} room={room} />
        {g.host && g.phase !== 'over' && <EndGame send={send} disabled={disabled} />}
      </aside>
    </div>
  );
}

function Write({ g, send, disabled }: { g: GameView; send: Send; disabled: boolean }) {
  const mine = g.mine;
  const next = mine?.findIndex((m) => m.answer === null) ?? -1;
  const writing = g.players.filter((p) => !p.gone && p.done < p.of);
  if (!mine)
    return (
      <Panel>
        <p className="text-lg">{g.audience ? 'The players are writing. You’ll vote on their answers.' : 'The players are writing.'}</p>
        <Writers g={g} />
      </Panel>
    );
  return (
    <>
      {next >= 0 ? (
        <AnswerForm key={next} prompt={mine[next]!.prompt} n={next + 1} of={mine.length} send={send} disabled={disabled} index={next} />
      ) : (
        <Panel>
          <p className="font-heading flex items-center gap-2 text-xl font-bold">
            <Check className="text-primary size-6" /> Your quills are down.
          </p>
          <p className="text-muted-foreground">{writing.length ? `Waiting for ${writing.map((p) => p.name).join(', ')}.` : 'Here come the duels.'}</p>
        </Panel>
      )}
      {mine.some((m) => m.answer !== null) && (
        <Panel title="Your answers" icon={<ScrollText className="text-primary size-5" />}>
          <ul className="flex flex-col gap-2">
            {mine.map((m, i) => (
              <li key={i} className="bg-muted/60 rounded-xl px-3 py-2">
                <span className="text-muted-foreground block text-sm">{m.prompt}</span>
                <span className="font-semibold">{m.answer ?? '…'}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

function AnswerForm({ prompt, n, of, index, send, disabled }: { prompt: string; n: number; of: number; index: number; send: Send; disabled: boolean }) {
  const [text, setText] = useState('');
  const left = ANSWER_MAX - [...text].length;
  const ok = tidyAnswer(text).length > 0;
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!ok || disabled) return;
    act(send, { t: 'answer', prompt: index, text });
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {of > 1 && (
        <p className="text-muted-foreground text-sm font-semibold tracking-widest uppercase">
          Prompt {n} of {of}
        </p>
      )}
      <Scroll>{prompt}</Scroll>
      <label htmlFor="quips-answer" className="sr-only">
        Your answer
      </label>
      <Input
        id="quips-answer"
        value={text}
        onChange={(e) => setText([...e.target.value].slice(0, ANSWER_MAX).join(''))}
        placeholder="Your answer"
        autoComplete="off"
        autoFocus
        enterKeyHint="send"
        maxLength={ANSWER_MAX * 2}
        className="h-12"
      />
      <div className="flex items-center justify-between gap-3">
        <span className={cn('text-muted-foreground text-sm tabular-nums', left <= 10 && 'text-destructive')}>{left} left</span>
        <Button type="submit" size="lg" disabled={!ok || disabled}>
          <Feather /> Send
        </Button>
      </div>
    </form>
  );
}

/** Who's still writing, and who's done. Never what. */
function Writers({ g, big }: { g: GameView; big?: boolean }) {
  return (
    <ul className={cn('grid gap-2', big ? 'grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4' : 'grid-cols-2 sm:grid-cols-3')}>
      {g.players
        .filter((p) => !p.gone)
        .map((p) => {
          const done = p.done >= p.of;
          return (
            <li
              key={p.key}
              className={cn(
                'flex min-w-0 items-center gap-2 rounded-xl border px-3',
                big ? 'border-white/15 bg-white/8 py-3 text-2xl' : 'bg-muted/50 py-1.5',
                done && (big ? 'ring-(--brand-accent) ring-2' : 'border-primary'),
              )}
            >
              <Avatar name={p.name} src={p.picture} className={big ? 'size-12' : 'size-7'} />
              <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
              {done ? (
                <Check className={cn('text-primary shrink-0', big ? 'text-(--brand-accent) size-7' : 'size-5')} aria-label="Done" />
              ) : (
                <Feather className={cn('shrink-0 opacity-60', big ? 'size-7' : 'size-5')} aria-label="Writing" />
              )}
            </li>
          );
        })}
    </ul>
  );
}

const sideClass = (b: BoutView, i: number) => (b.melee ? (i % 2 ? 'quips-side-b' : 'quips-side-a') : i === 0 ? 'quips-side-a' : 'quips-side-b');

function Duel({ g, b, room, send, disabled }: { g: GameView; b: BoutView; room: RoomView; send: Send; disabled: boolean }) {
  const reveal = g.phase === 'tally';
  const vote = (i: number) => act(send, { t: 'vote', i });
  let line: string;
  if (reveal) line = b.answers.some((a) => a.won) ? 'The votes are in.' : 'No votes this time.';
  else if (b.inIt) line = 'Your duel. Everyone else is voting.';
  else if (b.canVote) line = b.yourVote === null ? (b.melee ? 'Tap your favorite. Not your own!' : 'Tap the better answer.') : 'Your vote is in. You can still change it.';
  else line = room.you ? 'Watch the vote.' : 'Take a seat to vote.';
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground text-sm font-semibold tracking-widest uppercase">{b.melee ? 'Everyone’s answers' : `Duel ${b.n} of ${b.of}`}</p>
      <Scroll>{b.prompt}</Scroll>
      <p className="font-semibold" role="status">
        {line}
        {!reveal && <span className="text-muted-foreground font-normal"> · {b.voted} voted</span>}
      </p>
      <ul className={cn('grid gap-3', !b.melee && 'sm:grid-cols-2')}>
        {b.answers.map((a) => (
          <li key={a.i} className="flex flex-col gap-1">
            <AnswerCard
              a={a}
              b={b}
              room={room}
              reveal={reveal}
              side={sideClass(b, a.i)}
              onVote={b.canVote && !a.mine && !a.blank && !a.struck ? () => vote(a.i) : undefined}
              disabled={disabled}
            />
            {g.host && !a.blank && (
              <Button
                variant="ghost"
                className="text-muted-foreground self-start"
                onClick={() => act(send, { t: 'strike', i: a.i, on: !a.struck })}
                disabled={disabled}
                aria-label={a.struck ? `Restore answer ${a.i + 1}` : `Strike answer ${a.i + 1}`}
              >
                {a.struck ? <Undo2 /> : <Ban />} {a.struck ? 'Restore' : 'Strike'}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {reveal && g.host && (
        <Button size="lg" className="self-start" onClick={() => act(send, { t: 'next' })} disabled={disabled}>
          Next <ArrowRight />
        </Button>
      )}
    </div>
  );
}

/** One answer as a banner: a button to vote while voting, with its writer and votes once they're in. */
function AnswerCard({
  a,
  b,
  room,
  reveal,
  side,
  onVote,
  disabled,
  big,
}: {
  a: AnswerView;
  b: BoutView;
  room: RoomView;
  reveal: boolean;
  side: string;
  onVote?: () => void;
  disabled?: boolean;
  big?: boolean;
}) {
  const chosen = b.yourVote === a.i;
  const voterNames = (a.voters ?? []).map((k) => room.seats.find((s) => s.key === k)).filter((s) => !!s);
  const body = (
    <div className={cn('quips-banner flex flex-col gap-2 text-left', side, a.struck && 'quips-struck', big ? 'min-h-40 px-8 pt-6 text-4xl' : 'min-h-24 px-4 pt-3 text-lg')}>
      <div className="flex items-start gap-2">
        {b.melee && <span className={cn('font-heading shrink-0 font-bold opacity-70', big ? 'text-3xl' : 'text-base')}>{a.i + 1}.</span>}
        <span className={cn('quips-text min-w-0 flex-1 font-semibold break-words', a.blank && 'italic opacity-80')}>{a.text}</span>
        {a.mine && <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-xs font-semibold">Yours</span>}
        {chosen && !reveal && (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-black">
            <Check className="size-3.5" /> Your vote
          </span>
        )}
      </div>
      {a.struck && <span className={cn('font-semibold tracking-wide uppercase', big ? 'text-xl' : 'text-xs')}>Struck by the host</span>}
      {reveal && a.by && (
        <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', big ? 'text-2xl' : 'text-sm')}>
          <span className="flex items-center gap-2 font-semibold">
            <Avatar name={a.by.name} src={a.by.picture} className={big ? 'size-10' : 'size-6'} />
            {a.by.name}
          </span>
          <span className="opacity-90">
            {a.votes} {a.votes === 1 ? 'vote' : 'votes'} · +{a.points}
          </span>
          {a.won && <Trophy className={cn('text-(--brand-accent)', big ? 'size-7' : 'size-4')} aria-label="Won" />}
        </div>
      )}
      {reveal && voterNames.length > 0 && (
        <span className={cn('opacity-80', big ? 'text-xl' : 'text-xs')}>From {voterNames.map((s) => (s.key === room.you ? 'you' : s.name)).join(', ')}</span>
      )}
      {reveal && a.unhorsed && (
        <span
          className={cn(
            'quips-unhorsed bg-(--brand-accent) text-(--brand-accent-foreground) self-start rounded-md px-2 py-0.5 font-bold tracking-wide uppercase',
            big ? 'text-2xl' : 'text-sm',
          )}
        >
          Unhorsed!
        </span>
      )}
    </div>
  );
  const ring = cn('block w-full rounded-lg', chosen && !reveal && 'ring-(--brand-accent) ring-4 ring-offset-2 ring-offset-(--background)');
  if (!onVote) return <div className={ring}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onVote}
      disabled={disabled}
      aria-pressed={chosen}
      className={cn(ring, 'focus-visible:ring-ring cursor-pointer transition-transform focus-visible:ring-4 focus-visible:outline-none active:scale-[0.98]')}
    >
      {body}
    </button>
  );
}

function Scores({ g, send, disabled }: { g: GameView; room: RoomView; send: Send; disabled: boolean }) {
  return (
    <Panel title={`After round ${g.round}`} icon={<Trophy className="text-primary size-5" />}>
      <ScoreList players={g.players} />
      {g.host && (
        <Button size="lg" className="self-start" onClick={() => act(send, { t: 'next' })} disabled={disabled}>
          {g.round + 1 > g.rounds ? 'On to the Grand Melee' : 'Next round'} <ArrowRight />
        </Button>
      )}
    </Panel>
  );
}

function ScoreList({ players, you }: { players: PlayerView[]; you?: string | null }) {
  const list = ranked(players);
  return (
    <ol className="flex flex-col gap-2">
      {list.map((p) => (
        <li
          key={p.key}
          className={cn(
            'flex min-h-12 items-center gap-3 rounded-xl px-3 py-1.5',
            placeOf(list, p) === 1 && p.score > 0 ? 'bg-highlight text-highlight-foreground' : 'bg-muted/60',
            p.gone && 'opacity-60',
          )}
        >
          <span className="font-heading w-6 text-center text-lg font-bold">{placeOf(list, p)}</span>
          <Avatar name={p.name} src={p.picture} className="size-8" />
          <span className="min-w-0 flex-1 truncate font-semibold">
            {p.name}
            {p.key === you && <span className="font-normal opacity-70"> (you)</span>}
            {p.gone && <span className="font-normal opacity-70"> (left)</span>}
          </span>
          <span className="font-heading text-xl font-bold tabular-nums">{p.score}</span>
        </li>
      ))}
    </ol>
  );
}

const championLine = (g: GameView, you: string | null) => {
  if (g.ended) return 'Too few players were left. Nobody wins this one.';
  const list = ranked(g.players.filter((p) => !p.gone));
  const top = list[0];
  if (!top || top.score === 0) return 'Nobody scored, so nobody wins.';
  const champs = list.filter((p) => p.score === top.score).map((p) => (p.key === you ? 'You' : p.name));
  return champs.length > 1 ? `${champs.join(' & ')} share the crown` : `${champs[0]} ${champs[0] === 'You' ? 'take' : 'takes'} the crown`;
};

function Over({ g, room }: { g: GameView; room: RoomView }) {
  return (
    <>
      <div className="quips-crest-bg flex flex-col items-center gap-2 rounded-2xl border p-6 text-center">
        <Crown className="text-(--brand-accent) size-10" />
        <p className="font-heading text-3xl font-bold text-balance">{championLine(g, room.you)}</p>
      </div>
      {g.bout && (
        <Panel title="The Grand Melee" icon={<Swords className="text-primary size-5" />}>
          <Scroll>{g.bout.prompt}</Scroll>
          <ul className="flex flex-col gap-3">
            {g.bout.answers.map((a) => (
              <li key={a.i}>
                <AnswerCard a={a} b={g.bout!} room={room} reveal side={sideClass(g.bout!, a.i)} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

function Standings({ g, room }: { g: GameView; room: RoomView }) {
  return (
    <Panel title={g.phase === 'over' ? 'Final scores' : 'Scores'} icon={<Users className="text-primary size-5" />}>
      <ScoreList players={g.players} you={room.you} />
    </Panel>
  );
}

function EndGame({ send, disabled }: { send: Send; disabled: boolean }) {
  const [sure, setSure] = useState(false);
  return (
    <Button
      variant={sure ? 'destructive' : 'outline'}
      onClick={() => (sure ? send({ t: 'end' }) : setSure(true))}
      onBlur={() => setSure(false)}
      disabled={disabled}
      className="self-start"
    >
      <OctagonX /> {sure ? 'Tap again to end it' : 'End the game'}
    </Button>
  );
}

// ---------- On the TV ----------

export function QuipsTv({ view, room, connected, corner }: { view: unknown; room: RoomView; connected: boolean; corner: ReactNode }) {
  const g = view as GameView;
  const full = useFullscreen();
  const stamp = useMemo(() => Date.now(), [g]);
  const list = ranked(g.players);
  const crowded = g.players.length > 10;
  const b = g.bout;
  useTimerBeeps(g.phase === 'over' ? null : g.timeLeft, g, `${g.round}-${g.phase}-${b?.n ?? 0}`);
  const controls = (
    <span className="flex items-center">
      <PartyTvSound className="text-white hover:bg-white/10 hover:text-white" />
      {full.can && (
        <Button variant="ghost" size="icon" aria-label={full.on ? 'Leave full screen' : 'Full screen'} onClick={full.toggle} className="text-white hover:bg-white/10">
          <Maximize />
        </Button>
      )}
    </span>
  );
  if (g.phase === 'over')
    return (
      <main className="quips-hall relative h-svh">
        <QuipsFinale key={room.activity?.game} g={g} corner={corner} controls={controls} />
      </main>
    );
  return (
    <main className="quips-hall grid h-svh grid-cols-[minmax(0,1fr)_22rem] gap-8 overflow-hidden p-8">
      <section className="flex min-h-0 min-w-0 flex-col items-center justify-center gap-6 text-center">
        <p className="flex items-center gap-4 text-2xl tracking-[0.2em] uppercase opacity-80">
          {roundName(g)}
          {b && g.phase === 'vote' && !b.melee && (
            <span>
              · Duel {b.n} of {b.of}
            </span>
          )}
          <Countdown timeLeft={g.timeLeft} stamp={stamp} className="text-2xl tracking-normal" />
        </p>
        {g.phase === 'write' && (
          <>
            <p className="font-heading text-7xl font-bold">{g.melee ? 'One prompt for everyone' : 'Write your answers'}</p>
            <p className="text-3xl opacity-80">On your phone. Two prompts each, and you don’t know who has the same one.</p>
            <div className="w-full max-w-6xl">
              <Writers g={g} big />
            </div>
          </>
        )}
        {(g.phase === 'vote' || g.phase === 'tally') && b && (
          <>
            <Scroll big className={cn('w-full max-w-6xl', b.melee && 'py-5 text-4xl')}>
              {b.prompt}
            </Scroll>
            <ul className={cn('grid w-full gap-6', b.melee ? (b.answers.length > 9 ? 'grid-cols-4 gap-4' : 'grid-cols-3') : 'max-w-6xl grid-cols-2')}>
              {b.answers.map((a) => (
                <li key={a.i} className="min-w-0">
                  <AnswerCard
                    a={{ ...a, mine: false }}
                    b={{ ...b, yourVote: null }}
                    room={room}
                    reveal={g.phase === 'tally'}
                    side={sideClass(b, a.i)}
                    big={!b.melee || b.answers.length <= 6}
                  />
                </li>
              ))}
            </ul>
            {g.phase === 'vote' && <p className="text-3xl opacity-85">Vote on your phone · {b.voted} voted</p>}
          </>
        )}
        {g.phase === 'scores' && (
          <>
            <p className="font-heading text-7xl font-bold">After round {g.round}</p>
            <Podium players={list} />
            <p className="text-3xl opacity-80">{g.round + 1 > g.rounds ? 'Next: the Grand Melee' : `Next: round ${g.round + 1}`}</p>
          </>
        )}
      </section>
      <aside className="flex min-h-0 flex-col gap-4">
        <div className="flex items-center justify-between">
          {corner}
          {controls}
        </div>
        <ol className={cn('flex min-h-0 flex-1 flex-col overflow-hidden', crowded ? 'gap-1' : 'gap-2')}>
          {list.map((p) => (
            <li key={p.key} className={cn('flex shrink-0 items-center gap-3 rounded-2xl bg-white/8 px-4', crowded ? 'py-1 text-lg' : 'py-2 text-xl', p.gone && 'opacity-50')}>
              <Avatar name={p.name} src={p.picture} className={crowded ? 'size-8' : 'size-10'} />
              <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
              <span className={cn('font-heading font-bold tabular-nums', crowded ? 'text-xl' : 'text-2xl')}>{p.score}</span>
            </li>
          ))}
        </ol>
        {!connected && (
          <p className="flex items-center gap-2 opacity-75">
            <WifiOff className="size-5" /> Reconnecting…
          </p>
        )}
      </aside>
    </main>
  );
}

/** Who's in the finale: everyone still playing. Nobody wins a game that ended early, or where nobody scored. */
export function quipsFinal(g: GameView) {
  const players = g.players.filter((p) => !p.gone);
  return { players, places: placesOf(players.map((p) => p.score)), crowned: !g.ended && players.some((p) => p.score > 0) };
}

/** The end, on the TV: the podium, then the answer that won the Grand Melee. */
function QuipsFinale({ g, corner, controls }: { g: GameView; corner: ReactNode; controls: ReactNode }) {
  const { players, places, crowned } = quipsFinal(g);
  const best = crowned && g.bout?.melee ? g.bout.answers.filter((a) => a.won && a.by && !a.blank && !a.struck) : [];
  return (
    <Finale
      title="Clash of Quips"
      headline={championLine(g, null)}
      rows={players.map((p, i) => ({ key: p.key, name: p.name, picture: p.picture, score: p.score, place: places[i]! }))}
      crowned={crowned}
      awards={best.slice(0, 1).map((a) => ({ icon: <Swords />, title: best.length > 1 ? 'Tied for the Grand Melee' : 'Won the Grand Melee', name: a.by!.name, picture: a.by!.picture, detail: `“${a.text}”` }))}
      corner={corner}
      controls={controls}
    />
  );
}

/** The top three, with the most room for first. */
function Podium({ players }: { players: PlayerView[] }) {
  const top = players.slice(0, 3);
  return (
    <ol className="flex items-end justify-center gap-6">
      {top.map((p) => {
        const place = placeOf(players, p);
        return (
          <li key={p.key} className={cn('flex w-64 flex-col items-center gap-3 rounded-3xl border border-white/15 bg-white/8 p-6', place === 1 && 'ring-(--brand-accent) ring-4')}>
            <span className="font-heading text-(--brand-accent) text-4xl font-bold">{place}</span>
            <Avatar name={p.name} src={p.picture} className={place === 1 ? 'size-24' : 'size-16'} />
            <span className="w-full truncate text-3xl font-semibold">{p.name}</span>
            <span className="font-heading text-4xl font-bold tabular-nums">{p.score}</span>
          </li>
        );
      })}
    </ol>
  );
}
