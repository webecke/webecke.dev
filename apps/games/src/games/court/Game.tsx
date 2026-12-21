/**
 * One Kangaroo Court game on a phone (/court/<CODE>), live over a WebSocket. Signed in,
 * you play as yourself; otherwise as this phone (a made-up id it keeps, storage.ts) under
 * a name you give. The host's phone also runs the game: the setup, Start, skipping ahead
 * and ending it. On a desktop the people in court sit beside the game. For the room, open
 * the courtroom on a TV (`/court/<CODE>/tv`, Tv.tsx).
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button, ButtonLink, Checkbox, Input, Label, Textarea, cn } from '@webecke/ui';
import { Check, Eye, FastForward, Gavel, LoaderCircle, LogOut, Pencil, RotateCcw, Share2, Square, Tv, UserPlus, UserX, WifiOff, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { startProblem } from '../../../shared/court/game';
import {
  ANSWER_MAX,
  HOUSE_MAX,
  NAME_MAX,
  PACES,
  PACE_NAMES,
  PROMPT_MAX,
  ROUNDS,
  parseHouse,
  promptsNeeded,
  type ClientMessage,
  type GameView,
  type PlayerView,
  type Task,
} from '../../../shared/court/online';
import { useLiveSocket } from '../../useLiveSocket';
import { JudgeRoo, type RooMood } from './art';
import { CaseBoard, ClosingResults, ClosingVote, Standings, type Who } from './Bench';
import { Countdown, CourtPage, Face, Panel, pts } from './parts';
import { forgetLastGame, guestId, saveLastGame, saveName, savedName } from './storage';

type Send = (m: ClientMessage) => void;
interface Props {
  g: GameView;
  send: Send;
  connected: boolean;
  who: Who;
  stamp: number;
}

export function CourtGame({ code }: { code: string }) {
  const { user, loading } = useUser();
  const [guest] = useState(guestId);
  const path = `/api/court/games/${code}/socket${user ? '' : `?guest=${guest}`}`;
  const sock = useLiveSocket<GameView, ClientMessage>(path, loading ? undefined : (user?.id ?? ''));
  const g = sock.game;
  const stamp = useMemo(() => (g ? Date.now() : 0), [g]);
  const byKey = useMemo(() => new Map((g?.players ?? []).map((p) => [p.key, p])), [g]);
  const who = useCallback<Who>((key) => byKey.get(key), [byKey]);

  useEffect(() => {
    if (g?.you && g.phase !== 'over' && g.phase !== 'cancelled') saveLastGame(code);
    if (g?.phase === 'cancelled') forgetLastGame(code);
  }, [g?.you, g?.phase, code]);

  if (sock.gone)
    return (
      <CourtPage title="Kangaroo Court">
        <p className="py-8 text-center text-lg">There’s no game with the code {code}. Games nobody uses for two days are cleared away.</p>
        <ButtonLink href="/court" className="self-center">
          Back to Kangaroo Court
        </ButtonLink>
      </CourtPage>
    );
  if (!g)
    return (
      <CourtPage title={`Kangaroo Court · ${code}`}>
        <p className="text-muted-foreground flex items-center gap-2 py-10">
          <LoaderCircle className="size-5 animate-spin" /> Finding the courtroom…
        </p>
      </CourtPage>
    );

  const props: Props = { g, send: sock.send, connected: sock.connected, who, stamp };
  return (
    <CourtPage
      title={
        <span className="flex items-baseline gap-2">
          <span className="hidden sm:inline">Kangaroo Court</span>
          <span className="sm:hidden">Court</span> <span className="font-heading text-(--brass) tracking-[0.2em]">{g.code}</span>
        </span>
      }
      action={
        <span className="flex items-center">
          {g.watching > 0 && (
            <span className="text-muted-foreground mr-1 flex items-center gap-1 text-sm" aria-label={`${g.watching} watching`}>
              <Eye className="size-4" /> {g.watching}
            </span>
          )}
          <ButtonLink href={`/court/${g.code}/tv`} target="_blank" variant="ghost" size="icon" aria-label="Open the courtroom for a TV, in a new tab" title="Courtroom for a TV">
            <Tv />
          </ButtonLink>
        </span>
      }
    >
      <Banner g={g} stamp={stamp} />
      {!sock.connected && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <WifiOff className="size-4" /> Reconnecting…
        </p>
      )}
      {sock.error && (
        <Alert variant="destructive">
          <AlertDescription>{sock.error}</AlertDescription>
        </Alert>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Main {...props} />
        </div>
        <aside className="flex flex-col gap-4">
          <People {...props} />
          {g.host && <HostTools {...props} />}
        </aside>
      </div>
    </CourtPage>
  );
}

/** Judge Roo over what's happening now, the clock, and who we're waiting on. */
function Banner({ g, stamp }: { g: GameView; stamp: number }) {
  const round = ROUNDS[g.round - 1];
  const [title, sub, mood]: [string, string, RooMood] =
    g.phase === 'lobby'
      ? ['Court is about to be in session', `${g.players.length} on the stand, ${g.hostName} presiding`, 'calm']
      : g.phase === 'write'
        ? [round!.name, g.waiting ? `${g.waiting} still writing` : 'Everyone’s done', 'calm']
        : g.phase === 'vote'
          ? [round!.name, g.waiting ? `The jury is out: ${g.waiting} still to vote` : 'All votes in', 'gasp']
          : g.phase === 'reveal'
            ? [round!.name, 'The verdict', 'gavel']
            : g.phase === 'scores'
              ? [`After ${round!.name}`, g.round < 3 ? `Next: ${ROUNDS[g.round]!.name}` : '', 'calm']
              : g.phase === 'over'
                ? ['Court is adjourned', 'The final verdict', 'gavel']
                : ['Case dismissed', `${g.hostName} ended this game`, 'calm'];
  return (
    <section className="court-bench flex items-center gap-3 rounded-2xl border p-3 sm:gap-4 sm:p-4">
      <JudgeRoo mood={mood} className="size-16 shrink-0 sm:size-20" />
      <div className="min-w-0 flex-1">
        {round && g.phase !== 'over' && g.phase !== 'cancelled' && <p className="text-(--brass) text-xs font-semibold tracking-[0.2em] uppercase">{round.short}</p>}
        <p className="font-heading text-xl leading-tight font-bold sm:text-2xl">{title}</p>
        {sub && <p className="text-muted-foreground text-sm">{sub}</p>}
      </div>
      <Countdown timeLeft={g.timeLeft} stamp={stamp} className="text-xl" />
    </section>
  );
}

function Main(props: Props) {
  const { g, send, connected, who } = props;
  switch (g.phase) {
    case 'lobby':
      return <Lobby {...props} />;
    case 'write':
      return g.tasks ? <Writing tasks={g.tasks} round={g.round} send={send} connected={connected} waiting={g.waiting} /> : <Onlooker g={g} />;
    case 'vote':
      if (g.case)
        return (
          <Panel>
            <CaseBoard c={g.case} who={who} onVote={g.case.canVote && connected ? (pick) => send({ t: 'vote', pick }) : undefined} />
            <p className="text-muted-foreground text-sm">
              {g.case.yours !== null
                ? 'This is your case. Sit tight while the jury decides.'
                : g.case.canVote
                  ? g.case.vote === null
                    ? 'Tap the funnier answer. You can change your mind until the vote closes.'
                    : 'Vote in. You can still change it.'
                  : 'The jury is voting.'}
            </p>
          </Panel>
        );
      if (g.closing)
        return (
          <Panel>
            <ClosingVote c={g.closing} onVotes={g.closing.canVote && connected ? (votes) => send({ t: 'votes', votes }) : undefined} />
          </Panel>
        );
      return null;
    case 'reveal':
      return <Panel>{g.case ? <CaseBoard c={g.case} who={who} /> : g.closing ? <ClosingResults c={g.closing} who={who} /> : null}</Panel>;
    case 'scores':
      return (
        <Panel title="The standings">
          <Standings players={g.players} you={g.you} />
        </Panel>
      );
    case 'over':
      return <Over {...props} />;
    case 'cancelled':
      return (
        <Panel>
          <p className="text-lg">{g.hostName} ended this game.</p>
          {g.host ? (
            <Button onClick={() => send({ t: 'again' })} disabled={!connected} className="sm:self-start">
              <RotateCcw /> Back to the lobby for another
            </Button>
          ) : (
            <ButtonLink href="/court" className="sm:self-start">
              Back to Kangaroo Court
            </ButtonLink>
          )}
        </Panel>
      );
  }
}

// ---------- The lobby ----------

function Lobby({ g, send, connected }: Props) {
  const { user } = useUser();
  const [name, setName] = useState(savedName);
  const problem = startProblem(g.players.length, g.settings);

  function join(e: FormEvent) {
    e.preventDefault();
    const n = name.replace(/\s+/g, ' ').trim();
    if (!user) saveName(n);
    send({ t: 'join', name: user ? null : n });
  }

  return (
    <div className="flex flex-col gap-4">
      <CodeCard code={g.code} />
      {!g.you && (
        <Panel>
          {g.gallery ? (
            <form onSubmit={join} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              {!user && (
                <div className="flex flex-1 flex-col gap-1.5">
                  <Label htmlFor="court-name">Your name</Label>
                  <Input id="court-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} autoComplete="given-name" enterKeyHint="go" required />
                </div>
              )}
              <Button type="submit" size="lg" disabled={!connected || (!user && !name.trim())}>
                <UserPlus /> Take the stand
              </Button>
            </form>
          ) : (
            <p className="text-muted-foreground">This screen is watching. Open the game on your own phone to play.</p>
          )}
          <p className="text-muted-foreground text-sm">Or just watch: anyone not playing can vote from the gallery once court is in session.</p>
        </Panel>
      )}
      {g.you && !g.host && (
        <Panel>
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Check className="text-(--brass)" /> You’re on the stand. Waiting for {g.hostName} to start.
          </p>
          <Button variant="ghost" onClick={() => send({ t: 'leave' })} disabled={!connected} className="sm:self-start">
            <LogOut /> Leave
          </Button>
        </Panel>
      )}
      {g.host ? <Setup g={g} send={send} connected={connected} /> : <SetupSummary g={g} />}
      {g.host && (
        <div className="flex flex-col gap-2">
          {problem && (
            <Alert>
              <AlertDescription>{problem}</AlertDescription>
            </Alert>
          )}
          <Button size="lg" onClick={() => send({ t: 'start' })} disabled={!connected || !!problem} className="sm:self-start">
            <Gavel /> Call court to order
          </Button>
        </div>
      )}
    </div>
  );
}

/** The code, big enough to read across the room, and a way to share the link. */
function CodeCard({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = `${location.origin}/court/${code}`;
    if (navigator.share) {
      await navigator.share({ title: 'Kangaroo Court', text: `Join with code ${code}`, url }).catch(() => {});
      return;
    }
    await navigator.clipboard?.writeText(url).then(
      () => setCopied(true),
      () => {},
    );
  }
  return (
    <Panel className="items-center text-center sm:flex-row sm:text-left">
      <div className="flex-1">
        <p className="text-muted-foreground text-sm">Join at {location.host} with the code</p>
        <p className="font-heading text-(--brass) text-5xl font-bold tracking-[0.25em]">{code}</p>
      </div>
      <Button variant="outline" onClick={share}>
        <Share2 /> {copied ? 'Link copied' : 'Share the link'}
      </Button>
    </Panel>
  );
}

function Setup({ g, send, connected }: { g: GameView; send: Send; connected: boolean }) {
  const s = g.settings;
  const [text, setText] = useState(() => s.house.join('\n'));
  const typed = parseHouse(text);
  const unsaved = typed.join('\n') !== s.house.join('\n');
  const need = promptsNeeded(Math.max(g.players.length, 3));
  return (
    <Panel title="Setup" icon={<Pencil className="text-(--brass) size-5" />}>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Pace</span>
        <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label="Pace">
          {PACES.map((p) => (
            <Button key={p} className="min-w-0 flex-1 px-2" disabled={!connected} variant={s.pace === p ? 'default' : 'ghost'} aria-pressed={s.pace === p} onClick={() => send({ t: 'settings', settings: { ...s, pace: p } })}>
              {PACE_NAMES[p]}
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="court-house">Your own prompts (optional), one a line</Label>
        <Textarea
          id="court-house"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => unsaved && send({ t: 'settings', settings: { ...s, house: typed } })}
          rows={4}
          placeholder={'Things Grandpa says at dinner\nThe real reason the minivan smells'}
        />
        <p className="text-muted-foreground text-sm">
          Inside jokes welcome. Up to {HOUSE_MAX}, each under {PROMPT_MAX} characters. They’re mixed in with Judge Roo’s.
          {typed.length > 0 && ` ${typed.length} ready.`}
        </p>
        {unsaved && (
          <Button variant="outline" onClick={() => send({ t: 'settings', settings: { ...s, house: typed } })} disabled={!connected} className="sm:self-start">
            Save prompts
          </Button>
        )}
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <Checkbox checked={s.houseOnly} disabled={!connected} onChange={(e) => send({ t: 'settings', settings: { ...s, houseOnly: e.target.checked } })} />
        <span>
          Only my prompts <span className="text-muted-foreground text-sm">({need} needed for {Math.max(g.players.length, 3)} players)</span>
        </span>
      </label>
    </Panel>
  );
}

function SetupSummary({ g }: { g: GameView }) {
  const s = g.settings;
  return (
    <Panel title="The docket">
      <ul className="text-muted-foreground flex flex-col gap-1">
        <li>
          {PACE_NAMES[s.pace]} pace. {ROUNDS.map((r) => r.name).join(', then ')}.
        </li>
        {s.house.length > 0 && <li>{s.houseOnly ? `Only ${g.hostName}’s ${s.house.length} prompts.` : `${s.house.length} of ${g.hostName}’s own prompts mixed in.`}</li>}
      </ul>
    </Panel>
  );
}

// ---------- Writing ----------

function Writing({ tasks, round, send, connected, waiting }: { tasks: Task[]; round: number; send: Send; connected: boolean; waiting: number }) {
  const done = tasks.every((t) => t.answer !== null);
  return (
    <div className="flex flex-col gap-4">
      {done && (
        <Panel>
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Check className="text-(--brass)" /> Your {tasks.length === 1 ? 'answer is' : 'answers are'} in.
          </p>
          <p className="text-muted-foreground">{waiting > 0 ? `Waiting on ${waiting} more. You can still change yours.` : 'On to the jury…'}</p>
        </Panel>
      )}
      {tasks.map((t, i) => (
        <TaskCard key={t.id} task={t} n={i + 1} of={tasks.length} round={round} send={send} connected={connected} />
      ))}
    </div>
  );
}

function TaskCard({ task, n, of, round, send, connected }: { task: Task; n: number; of: number; round: number; send: Send; connected: boolean }) {
  const [draft, setDraft] = useState(task.answer && !task.fifth ? task.answer : '');
  const [editing, setEditing] = useState(task.answer === null);
  // A new answer from the game (sent, or Judge Roo's) closes the box.
  useEffect(() => {
    if (task.answer !== null) setEditing(false);
  }, [task.answer]);
  const id = `court-answer-${task.id}`;

  function submit(e: FormEvent) {
    e.preventDefault();
    const text = draft.replace(/\s+/g, ' ').trim();
    if (text) send({ t: 'answer', task: task.id, text });
  }

  return (
    <Panel>
      <div className="flex flex-col gap-1">
        {of > 1 && <p className="text-muted-foreground text-sm font-semibold">Prompt {n} of {of}</p>}
        <label htmlFor={id} className="font-heading text-2xl leading-tight font-bold text-balance">
          {task.prompt}
        </label>
      </div>
      {editing ? (
        <form onSubmit={submit} className="flex flex-col gap-2">
          <Input id={id} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={ANSWER_MAX} autoComplete="off" enterKeyHint="send" autoFocus={n === 1} placeholder="Your answer" />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!connected || !draft.trim()}>
              <Check /> Submit
            </Button>
            {round < 3 && (
              <Button type="button" variant="ghost" onClick={() => send({ t: 'fifth', task: task.id })} disabled={!connected}>
                Plead the Fifth
              </Button>
            )}
            <span className="text-muted-foreground ml-auto text-sm tabular-nums">{ANSWER_MAX - draft.length}</span>
          </div>
        </form>
      ) : (
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 text-xl font-semibold break-words">
            {task.answer}
            {task.fifth && <span className="text-muted-foreground block text-sm font-normal">Judge Roo wrote this one: half points.</span>}
          </p>
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil /> Change
          </Button>
        </div>
      )}
    </Panel>
  );
}

/** Someone not writing (the gallery, a watcher) while everyone else writes. */
function Onlooker({ g }: { g: GameView }) {
  return (
    <Panel>
      <p className="text-lg font-semibold">The players are writing.</p>
      <p className="text-muted-foreground">{g.gallery ? 'You’re in the gallery: when the jury votes, you vote too.' : 'Watch the courtroom, or open the game on your own phone to vote from the gallery.'}</p>
    </Panel>
  );
}

// ---------- The end ----------

function Over({ g, send, connected, who }: Props) {
  const winners = (g.winners ?? []).map(who).filter((p): p is PlayerView => !!p);
  return (
    <div className="flex flex-col gap-4">
      <Panel className="items-center text-center">
        <JudgeRoo mood="gavel" className="size-24" />
        <p className="text-(--brass) text-sm font-semibold tracking-[0.2em] uppercase">The court finds</p>
        <p className="font-heading text-3xl font-bold text-balance">
          {winners.length === 1 ? `${winners[0]!.name} wins!` : `A tie: ${winners.map((p) => p.name).join(' and ')}`}
        </p>
        {winners[0] && <p className="text-muted-foreground">{pts(winners[0].score)} points</p>}
      </Panel>
      <Panel title="Final standings">
        <Standings players={g.players.map((p) => ({ ...p, gained: 0 }))} winners={g.winners} you={g.you} />
      </Panel>
      {g.closing?.verdict && (
        <Panel title="Closing arguments">
          <ClosingResults c={g.closing} who={who} />
        </Panel>
      )}
      {g.host ? (
        <Button size="lg" onClick={() => send({ t: 'again' })} disabled={!connected} className="sm:self-start">
          <RotateCcw /> Another game, same court
        </Button>
      ) : (
        <p className="text-muted-foreground">{g.hostName} can start another game with everyone here.</p>
      )}
    </div>
  );
}

// ---------- Beside the game ----------

function People({ g, send, connected }: Props) {
  return (
    <Panel title={`On the stand (${g.players.length})`}>
      <ul className="-mx-1 flex flex-col">
        {g.players.map((p) => (
          <li key={p.key} className="flex min-h-12 items-center gap-3 px-1 py-1">
            <span className="relative">
              <Face p={p} className="size-9" />
              <span className={cn('border-card absolute -top-0.5 -left-0.5 size-3 rounded-full border-2', p.online ? 'bg-(--brass)' : 'bg-muted-foreground/40')} aria-label={p.online ? 'Online' : 'Offline'} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {p.name}
                {p.key === g.you && <span className="text-muted-foreground ml-1 text-xs font-normal">(you)</span>}
              </span>
              <StatusLine p={p} />
            </span>
            {g.phase !== 'lobby' && <span className="font-heading font-bold tabular-nums">{pts(p.score)}</span>}
            {g.host && g.phase === 'lobby' && !p.host && (
              <Button variant="ghost" size="icon" onClick={() => send({ t: 'kick', key: p.key })} disabled={!connected} aria-label={`Remove ${p.name}`} title={`Remove ${p.name}`}>
                <UserX />
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function StatusLine({ p }: { p: PlayerView }) {
  const words: Record<NonNullable<PlayerView['status']>, ReactNode> = {
    writing: 'Writing…',
    done: (
      <>
        <Check className="inline size-3.5" /> Done
      </>
    ),
    voting: 'Voting…',
    voted: (
      <>
        <Check className="inline size-3.5" /> Voted
      </>
    ),
    up: 'On trial',
  };
  if (p.host && !p.status) return <span className="text-muted-foreground block text-xs">Host</span>;
  return p.status ? <span className={cn('block text-xs', p.status === 'done' || p.status === 'voted' ? 'text-(--brass)' : 'text-muted-foreground')}>{words[p.status]}</span> : null;
}

function HostTools({ g, send, connected }: Props) {
  const [ending, setEnding] = useState(false);
  const live = g.phase !== 'lobby' && g.phase !== 'over' && g.phase !== 'cancelled';
  if (!live) return null;
  const skip = g.phase === 'write' ? 'Stop the writing' : g.phase === 'vote' ? 'Close the vote' : 'Next';
  return (
    <Panel title="Host">
      <Button variant="outline" onClick={() => send({ t: 'advance' })} disabled={!connected}>
        {g.phase === 'vote' || g.phase === 'write' ? <Square /> : <FastForward />} {skip}
      </Button>
      {ending ? (
        <div className="flex gap-2">
          <Button variant="destructive" className="flex-1" onClick={() => send({ t: 'cancel' })} disabled={!connected}>
            End it for everyone
          </Button>
          <Button variant="ghost" onClick={() => setEnding(false)}>
            Keep playing
          </Button>
        </div>
      ) : (
        <Button variant="ghost" onClick={() => setEnding(true)}>
          <X /> End the game
        </Button>
      )}
    </Panel>
  );
}
