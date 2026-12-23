/**
 * A game in play, phase by phase: reading your role card, the night (your move, the
 * Mafia's whispers), the day (the news and the vote), the Hunter's last shot, and the
 * end, with every role turned over and the whole story of what really happened.
 */
import { Avatar, Button, ButtonLink, Dialog, Input, cn } from '@webecke/ui';
import { Check, Eye, EyeOff, Ghost, Landmark, LoaderCircle, Lock, MessagesSquare, Moon, RotateCcw, Send, ShieldCheck, Skull, Sun, Trophy, Wine } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CHAT_MAX, type ClientMessage, type GameView, type NewsItem, type PlayerView, type StoryLine } from '../../../shared/mafia/online';
import { ROLES } from '../../../shared/mafia/roles';
import { RoleBadge, RoleIcon, TEAM_NAMES } from './art';
import { Countdown, Face, Panel, TargetGrid } from './parts';
import { ACTION_WORDS, FINDING_WORDS, WINNER_WORDS, newsLine, noteLine, whoTheyWere } from './words';
import { buzz, cue } from './sound';

type Send = (m: ClientMessage) => void;
export interface PlayProps {
  g: GameView;
  send: Send;
  connected: boolean;
  /** Looks a player up by key. */
  who: (key: string) => PlayerView | undefined;
  /** When the latest state arrived, for the clock. */
  stamp: number;
  /** In a Webecke Party room, which has its own way back to the lobby. */
  inRoom?: boolean;
}
const nameOf = (who: PlayProps['who']) => (key: string) => who(key)?.name ?? 'Someone';

// ---------- Roles ----------

export function RolesPanel({ g, send, connected, who }: PlayProps) {
  const you = g.you;
  const [shown, setShown] = useState(false);
  if (!you?.role) return <SleepingTown g={g} />;
  const role = ROLES[you.role];
  const mates = role.team === 'mafia' ? g.players.filter((p) => p.key !== you.key && p.role && ROLES[p.role].team === 'mafia') : [];
  const me = who(you.key);
  return (
    <div className="flex flex-col items-center gap-4">
      <p className="text-muted-foreground text-center">Keep your phone close. Nobody else may see this.</p>
      <button
        type="button"
        onClick={() => {
          if (!shown) {
            cue('reveal');
            buzz(40);
          }
          setShown(!shown);
        }}
        className={cn('flip-card focus-visible:ring-ring aspect-[5/7] w-full max-w-72 rounded-2xl focus-visible:ring-2 focus-visible:outline-none', shown && 'flipped')}
        aria-label={shown ? 'Hide your role' : 'Show your role'}
      >
        <span className="flip-inner block size-full">
          <span className="flip-face card-back flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-(--gold)/50 shadow-xl">
            <Eye className="size-10 text-(--gold)" />
            <span className="font-heading text-xl font-bold text-(--gold)">Tap to see your role</span>
          </span>
          <span className={`flip-face flip-back team-${role.team} bg-card flex flex-col items-center gap-3 rounded-2xl border-2 border-(--team) p-5 text-center shadow-xl`}>
            <span className="text-xs font-bold tracking-[0.3em] text-(--team) uppercase">{TEAM_NAMES[role.team]}</span>
            <span className="flex size-20 items-center justify-center rounded-full bg-(--team)/15">
              <RoleIcon role={role.id} className="size-11" />
            </span>
            <span className="font-heading text-3xl font-bold">{role.name}</span>
            <span className="text-muted-foreground text-sm">{role.card}</span>
            {me?.alive === false && <span className="text-(--mafia) font-semibold">You’re dead.</span>}
          </span>
        </span>
      </button>
      {shown && mates.length > 0 && (
        <Panel className="team-mafia w-full max-w-md border-(--mafia)/40">
          <p className="font-semibold text-(--mafia)">Your family</p>
          <ul className="flex flex-col gap-2">
            {mates.map((m) => (
              <li key={m.key} className="flex items-center gap-2">
                <Face p={m} className="size-8" /> {m.name} {m.role && <RoleBadge role={m.role} />}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Button variant="ghost" onClick={() => setShown(!shown)}>
        {shown ? <EyeOff /> : <Eye />} {shown ? 'Hide it' : 'Show it'}
      </Button>
      {me?.ready ? (
        <p className="text-muted-foreground flex items-center gap-2">
          <LoaderCircle className="size-4 animate-spin" /> Waiting for {g.waiting} more…
        </p>
      ) : (
        <Button size="lg" className="w-full max-w-md" onClick={() => send({ t: 'ready' })} disabled={!connected}>
          <Moon /> I’m ready for the night
        </Button>
      )}
    </div>
  );
}

// ---------- The news ----------

/** What the town heard, a line at a time; deaths land with a jolt. Replays for each new batch. */
export function NewsReel({ g, who, className }: { g: GameView; who: PlayProps['who']; className?: string }) {
  const name = nameOf(who);
  const items = g.news.filter((n) => n.k !== 'dusk' || g.phase === 'night');
  if (!items.length) return null;
  return (
    <ul key={g.newsId} className={cn('flex flex-col gap-2', className)} aria-live="polite">
      {items.map((item, i) => (
        <NewsCard key={i} item={item} g={g} name={name} who={who} delay={i * 0.45} />
      ))}
    </ul>
  );
}

function NewsCard({ item, g, name, who, delay }: { item: NewsItem; g: GameView; name: (k: string) => string; who: PlayProps['who']; delay: number }) {
  const line = newsLine(item, g, name);
  if (item.k === 'died') {
    const p = who(item.who);
    return (
      <li className="team-mafia jolt bg-card flex items-center gap-3 rounded-2xl border border-(--mafia)/50 p-3 shadow-lg" style={{ animationDelay: `${delay}s` }}>
        {p && <Face p={p} className="size-12" />}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-heading text-lg leading-snug font-bold">{line}</span>
          <span className="text-muted-foreground text-sm">{whoTheyWere(item, name(item.who))}</span>
        </span>
        <Skull className="size-6 shrink-0 text-(--mafia)" aria-hidden />
      </li>
    );
  }
  if (item.k === 'survived' && item.who?.length) {
    const saved = item.who.map(who).filter((p) => !!p);
    return (
      <li className="team-town reveal bg-card flex items-center gap-3 rounded-2xl border border-(--town)/50 p-3 shadow-lg" style={{ animationDelay: `${delay}s` }}>
        {saved.length > 0 && (
          <span className="flex shrink-0 -space-x-3">
            {saved.map((p) => (
              <Face key={p.key} p={p} className="ring-card size-12 rounded-full ring-2" />
            ))}
          </span>
        )}
        <span className="font-heading min-w-0 flex-1 text-lg leading-snug font-bold">{line}</span>
        <ShieldCheck className="size-6 shrink-0 text-(--town)" aria-hidden />
      </li>
    );
  }
  const Icon = item.k === 'dawn' ? Sun : item.k === 'dusk' ? Moon : item.k === 'mayor' ? Landmark : item.k === 'drink' ? Wine : null;
  return (
    <li className="reveal font-heading flex items-center gap-2 text-lg" style={{ animationDelay: `${delay}s` }}>
      {Icon && <Icon className="size-5 shrink-0 text-(--gold)" aria-hidden />}
      <span>{line}</span>
    </li>
  );
}

/** Your private messages: what you found, who you saved. */
function Notes({ g, who }: { g: GameView; who: PlayProps['who'] }) {
  const notes = g.you?.notes ?? [];
  if (!notes.length) return null;
  const name = nameOf(who);
  const latest = notes.filter((n) => n.day === Math.max(...notes.map((x) => x.day)));
  const older = notes.filter((n) => !latest.includes(n));
  return (
    <Panel title="Only you can see this" icon={<Lock className="size-5 text-(--gold)" />} className="border-(--gold)/40">
      <ul className="flex flex-col gap-2">
        {latest.map((n, i) => (
          <li key={i} className="reveal font-heading text-lg">
            {noteLine(n, name)}
          </li>
        ))}
      </ul>
      {older.length > 0 && (
        <details className="text-sm">
          <summary className="text-muted-foreground cursor-pointer py-2">Earlier nights</summary>
          <ul className="flex flex-col gap-1">
            {older.map((n, i) => (
              <li key={i}>
                <span className="text-muted-foreground">Night {n.day}:</span> {noteLine(n, name)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  );
}

// ---------- Night ----------

export function NightPanel(props: PlayProps) {
  const { g, send, connected, who } = props;
  const you = g.you;
  const move = you?.night;
  const isMafia = !!you?.chat;
  return (
    <div className="flex flex-col gap-4">
      <NewsReel g={g} who={who} />
      {move ? (
        <ActionCard g={g} send={send} connected={connected} />
      ) : you && !you.alive ? (
        <Panel>
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Ghost className="text-muted-foreground" /> You’re dead.
          </p>
          <p className="text-muted-foreground">Watch the rest in silence: no hints, no faces, no ghostly moaning.</p>
        </Panel>
      ) : (
        <SleepingTown g={g} />
      )}
      {g.narrator && <NarratorMoves g={g} who={who} />}
      {isMafia && <MafiaChat g={g} send={send} connected={connected} who={who} />}
      <Notes g={g} who={who} />
    </div>
  );
}

function SleepingTown({ g }: { g: GameView }) {
  return (
    <Panel>
      <p className="font-heading flex items-center gap-2 text-xl">
        <Moon className="text-(--gold)" /> {g.phase === 'roles' ? 'Everyone is reading their role…' : 'The town sleeps…'}
      </p>
      <p className="text-muted-foreground">{g.waiting === 1 ? '1 player is' : `${g.waiting} players are`} still deciding.</p>
    </Panel>
  );
}

function ActionCard({ g, send, connected }: { g: GameView; send: Send; connected: boolean }) {
  const you = g.you!;
  const move = you.night!;
  const words = ACTION_WORDS[move.action];
  const mafia = move.action === 'mafia';
  // The rest of the family's picks, as faces on the tiles.
  const marks: Record<string, PlayerView[]> = {};
  if (mafia)
    for (const v of you.mafiaVotes ?? []) {
      const voter = g.players.find((p) => p.key === v.voter);
      if (v.target && voter && v.voter !== you.key) (marks[v.target] ??= []).push(voter);
    }
  const chosenName = move.choice ? g.players.find((p) => p.key === move.choice)?.name : null;
  return (
    <Panel
      title={words.ask}
      icon={you.role ? <RoleIcon role={you.role} className="size-6" /> : undefined}
      className={mafia || move.action === 'kill' ? 'border-(--mafia)/40' : undefined}
    >
      <p className="text-muted-foreground -mt-1 text-sm">
        {words.hint}
        {you.bullets !== null && move.action === 'shoot' && ` ${you.bullets === 1 ? '1 bullet' : `${you.bullets} bullets`} left.`}
      </p>
      <TargetGrid
        players={g.players}
        targets={move.targets}
        choice={move.chosen ? move.choice : undefined}
        onPick={(key) => {
          buzz(15);
          send({ t: 'act', target: key });
        }}
        disabled={!connected}
        marks={marks}
        tone={mafia || move.action === 'kill' || move.action === 'shoot' ? 'blood' : 'gold'}
      />
      <Button variant={move.chosen && move.choice === null ? 'secondary' : 'outline'} onClick={() => send({ t: 'act', target: null })} disabled={!connected} aria-pressed={move.chosen && move.choice === null}>
        {move.chosen && move.choice === null && <Check />} {words.pass}
      </Button>
      <p className={cn('text-sm', move.chosen ? 'text-(--town)' : 'text-muted-foreground')} aria-live="polite">
        {move.chosen
          ? `${chosenName ? `Locked in: ${chosenName}.` : `Locked in: ${words.pass.toLowerCase()}.`} You can change it until the night ends.`
          : 'Make your move. The night ends once everyone has.'}
      </p>
      {mafia && (you.mafiaVotes?.length ?? 0) > 1 && (
        <p className="text-muted-foreground text-sm">
          {(you.mafiaVotes ?? []).filter((v) => v.chosen).length} of {you.mafiaVotes!.length} in the family have picked.
          {g.players.some((p) => p.role === 'godfather' && p.alive) && ' The Godfather’s pick is final.'}
        </p>
      )}
    </Panel>
  );
}

/** The Mafia's whispers: only the Mafia (and a narrating host) see them. */
function MafiaChat({ g, send, connected, who }: Pick<PlayProps, 'g' | 'send' | 'connected' | 'who'>) {
  const lines = (g.narrator ? g.secrets?.chat : g.you?.chat) ?? [];
  const [text, setText] = useState('');
  const end = useRef<HTMLUListElement>(null);
  useEffect(() => {
    end.current?.scrollTo({ top: end.current.scrollHeight });
  }, [lines.length]);
  const canWrite = !g.narrator && !!g.you?.alive;
  function submit(e: FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    send({ t: 'chat', text: t });
    setText('');
  }
  return (
    <Panel title="The family whispers" icon={<MessagesSquare className="size-5 text-(--mafia)" />} className="team-mafia border-(--mafia)/30">
      <ul ref={end} className="flex max-h-60 flex-col gap-1.5 overflow-y-auto">
        {lines.length === 0 && <li className="text-muted-foreground text-sm">Only the Mafia can read this. Plan your next move.</li>}
        {lines.map((l, i) => {
          const p = who(l.from);
          const mine = l.from === g.you?.key;
          return (
            <li key={i} className={cn('flex items-end gap-2', mine && 'flex-row-reverse')}>
              {p && <Avatar name={p.name} src={p.picture} className="size-6" />}
              <span className={cn('max-w-[80%] rounded-2xl px-3 py-1.5', mine ? 'bg-(--mafia)/25' : 'bg-muted')}>
                {!mine && <span className="block text-xs font-semibold text-(--mafia)">{p?.name ?? 'Someone'}</span>}
                {l.text}
              </span>
            </li>
          );
        })}
      </ul>
      {canWrite && (
        <form onSubmit={submit} className="flex gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value.slice(0, CHAT_MAX))} placeholder="Whisper to the family…" aria-label="Whisper to the family" className="flex-1" />
          <Button type="submit" size="icon" disabled={!connected || !text.trim()} aria-label="Send">
            <Send />
          </Button>
        </form>
      )}
    </Panel>
  );
}

/** Every move tonight, for a narrating host. */
function NarratorMoves({ g, who }: { g: GameView; who: PlayProps['who'] }) {
  const moves = g.secrets?.moves ?? [];
  if (!moves.length) return null;
  return (
    <Panel title="Tonight’s moves" icon={<Eye className="size-5 text-(--gold)" />}>
      <p className="text-muted-foreground -mt-1 text-sm">Only you see this. Keep a straight face.</p>
      <ul className="flex flex-col divide-y">
        {moves.map((m) => {
          const p = who(m.actor);
          const t = m.target ? who(m.target) : null;
          return (
            <li key={m.actor} className="flex min-h-11 flex-wrap items-center gap-2 py-1.5">
              <span className="font-semibold">{p?.name}</span>
              {p?.role && <RoleBadge role={p.role} />}
              <span className="text-muted-foreground">
                {!m.chosen ? 'is deciding…' : t ? `${ACTION_WORDS[m.action].verb} ${t.name}` : ACTION_WORDS[m.action].pass.toLowerCase()}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

// ---------- Day ----------

export function DayPanel(props: PlayProps) {
  const { g, send, connected, who, stamp } = props;
  const [revealing, setRevealing] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <NewsReel g={g} who={who} />
      <Notes g={g} who={who} />
      {g.closing && (
        <div className="bg-highlight text-highlight-foreground flex items-center justify-between gap-3 rounded-2xl p-3" role="status">
          <span className="font-semibold">
            {g.waiting === 0 ? 'All the votes are in. Last chance to change yours…' : `${g.hostName} is closing the vote. Last chance to vote or switch…`}
          </span>
          <Countdown timeLeft={g.timeLeft} stamp={stamp} urgentAt={10} />
        </div>
      )}
      <VoteBoard {...props} />
      {g.you?.canReveal && (
        <Button variant="secondary" size="lg" onClick={() => setRevealing(true)}>
          <Landmark /> Reveal that you’re the Mayor
        </Button>
      )}
      {g.you?.chat && <MafiaChat g={g} send={send} connected={connected} who={who} />}
      <Dialog
        open={revealing}
        onClose={() => setRevealing(false)}
        title="Reveal yourself as the Mayor?"
        description="Your vote will count twice from now on, but everyone, the Mafia included, will know who you are."
        footer={
          <>
            <Button variant="outline" onClick={() => setRevealing(false)}>
              Stay hidden
            </Button>
            <Button
              onClick={() => {
                send({ t: 'reveal' });
                setRevealing(false);
              }}
            >
              <Landmark /> Reveal
            </Button>
          </>
        }
      />
    </div>
  );
}

/** The town meeting: who's voting for whom, out in the open. */
function VoteBoard({ g, send, connected }: PlayProps) {
  const living = g.players.filter((p) => p.alive);
  const weight = (p: PlayerView) => (p.key === g.mayor ? 2 : 1);
  const tally = new Map<string, { n: number; voters: PlayerView[] }>();
  for (const p of living) {
    if (!p.vote) continue;
    const t = tally.get(p.vote) ?? { n: 0, voters: [] };
    t.n += weight(p);
    t.voters.push(p);
    tally.set(p.vote, t);
  }
  const total = living.reduce((s, p) => s + weight(p), 0);
  const need = Math.floor(total / 2) + 1;
  const canVote = !!g.you?.alive && connected;
  const mine = g.you?.vote ?? null;
  const castVote = (target: string) => {
    if (target === mine) return;
    cue('vote');
    buzz(15);
    send({ t: 'vote', target });
  };
  const row = (key: string, label: ReactNode, face: ReactNode, disabled: boolean) => {
    const t = tally.get(key);
    const share = t ? Math.min(1, t.n / (g.settings.vote === 'majority' ? need : Math.max(1, total))) : 0;
    const picked = mine === key;
    return (
      <li key={key}>
        <button
          type="button"
          onClick={() => castVote(key)}
          disabled={disabled}
          aria-pressed={picked}
          className={cn(
            'bg-card focus-visible:ring-ring relative flex min-h-14 w-full items-center gap-3 overflow-hidden rounded-xl border p-2 text-left focus-visible:ring-2 focus-visible:outline-none',
            picked && 'border-(--gold) ring-2 ring-(--gold)',
            disabled && 'cursor-default',
          )}
        >
          <span className="absolute inset-y-0 left-0 bg-(--mafia)/18 transition-[width] duration-500" style={{ width: `${share * 100}%` }} aria-hidden />
          <span className="relative flex min-w-0 flex-1 items-center gap-3">
            {face}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{label}</span>
              {t && (
                <span className="mt-0.5 flex flex-wrap -space-x-1.5">
                  {t.voters.map((v) => (
                    <Avatar key={v.key} name={v.name} src={v.picture} className="ring-card size-5 ring-2" />
                  ))}
                </span>
              )}
            </span>
            <span className="font-heading text-2xl font-bold tabular-nums">{t?.n ?? 0}</span>
            {picked && <Check className="size-5 text-(--gold)" aria-label="Your vote" />}
          </span>
        </button>
      </li>
    );
  };
  return (
    <Panel
      title="Who leaves town?"
      action={<span className="text-muted-foreground text-sm">{g.settings.vote === 'majority' ? `${need} to go` : 'Most votes goes'}</span>}
    >
      {!g.you && <p className="text-muted-foreground -mt-1 text-sm">The town is voting.</p>}
      {g.you && !g.you.alive && <p className="text-muted-foreground -mt-1 text-sm">The dead don’t vote.</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {living.map((p) => row(p.key, p.name, <Face p={p} className="size-10" />, !canVote || p.key === g.you?.key))}
      </ul>
      <ul>{row('skip', 'Nobody today', <span className="bg-muted flex size-10 items-center justify-center rounded-full">–</span>, !canVote)}</ul>
    </Panel>
  );
}

// ---------- The Hunter ----------

export function HunterPanel({ g, send, connected, who, stamp }: PlayProps) {
  const aim = g.you?.aim;
  const hunter = g.news.find((n): n is Extract<NewsItem, { k: 'aim' }> => n.k === 'aim');
  return (
    <div className="flex flex-col gap-4">
      <NewsReel g={g} who={who} />
      {aim ? (
        <Panel title="Your last shot" icon={<RoleIcon role="hunter" className="size-6" />} className="border-(--mafia)/40" action={<Countdown timeLeft={g.timeLeft} stamp={stamp} />}>
          <p className="text-muted-foreground -mt-1 text-sm">You’re going down. Who are you taking with you?</p>
          <TargetGrid players={g.players} targets={aim} choice={undefined} onPick={(key) => send({ t: 'shoot', target: key })} disabled={!connected} tone="blood" />
          <Button variant="outline" onClick={() => send({ t: 'shoot', target: null })} disabled={!connected}>
            Hold your fire
          </Button>
        </Panel>
      ) : (
        <Panel>
          <p className="font-heading text-xl">{hunter ? `${who(hunter.who)?.name ?? 'The Hunter'} takes aim…` : 'The Hunter takes aim…'}</p>
          <p className="text-muted-foreground">Everyone hold very still.</p>
        </Panel>
      )}
    </div>
  );
}

// ---------- The end ----------

export function OverPanel({ g, send, connected, who, inRoom }: PlayProps) {
  const w = g.winner!;
  const words = WINNER_WORDS[w.side];
  const won = new Set(w.keys);
  const youWon = g.you ? won.has(g.you.key) : null;
  const played = useRef(false);
  useEffect(() => {
    if (played.current) return;
    played.current = true;
    cue('win');
    if (youWon) buzz([30, 60, 30, 60, 140]);
  }, [youWon]);
  return (
    <div className="flex flex-col gap-4">
      <NewsReel g={g} who={who} />
      <section className={`team-${words.team} glow bg-card flex flex-col items-center gap-2 rounded-2xl border-2 border-(--team) p-6 text-center`}>
        <Trophy className="size-10 text-(--team)" aria-hidden />
        <h3 className="font-heading text-3xl font-bold sm:text-4xl">{words.title}</h3>
        <p className="text-muted-foreground max-w-md">{words.line}</p>
        {youWon !== null && <p className={cn('text-xl font-bold', youWon ? 'text-(--town)' : 'text-(--mafia)')}>{youWon ? 'You won!' : 'You lost.'}</p>}
      </section>

      <Panel title="Who everyone really was">
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {g.players.map((p) => (
            <li key={p.key} className={cn('flex items-center gap-3 rounded-xl border p-2', won.has(p.key) && 'border-(--gold) bg-(--gold)/8')}>
              <Face p={p} className="size-10" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{p.name}</span>
                {p.role && <RoleBadge role={p.role} className="w-fit" />}
              </span>
              {won.has(p.key) && <Trophy className="size-4 shrink-0 text-(--gold)" aria-label="Won" />}
            </li>
          ))}
        </ul>
      </Panel>

      {g.story && <Story story={g.story} who={who} />}

      <div className="flex flex-col gap-2 sm:flex-row">
        {g.host && (
          <Button size="lg" className={inRoom ? undefined : 'sm:flex-1'} onClick={() => send({ t: 'again' })} disabled={!connected}>
            <RotateCcw /> Play again with this crew
          </Button>
        )}
        {!inRoom && (
          <ButtonLink href="/mafia" variant="outline" size="lg" className="sm:flex-1">
            Back to Mafia
          </ButtonLink>
        )}
      </div>
      {!g.host && !inRoom && <p className="text-muted-foreground text-center text-sm">Stay on this page: if {g.hostName} starts another game, you’ll be back in the lobby.</p>}
    </div>
  );
}

/** The whole story, night by night, with every secret out. */
export function Story({ story, who }: { story: StoryLine[]; who: PlayProps['who'] }) {
  const name = nameOf(who);
  const chapters: { day: number; time: 'night' | 'day'; lines: StoryLine[] }[] = [];
  for (const l of story) {
    const last = chapters.at(-1);
    if (last && last.day === l.day && last.time === l.time) last.lines.push(l);
    else chapters.push({ day: l.day, time: l.time, lines: [l] });
  }
  const text = (l: StoryLine): string | null => {
    const a = l.actor ? name(l.actor) : '';
    const t = l.target ? name(l.target) : '';
    switch (l.k) {
      case 'mafia':
        return `The Mafia went after ${t}.`;
      case 'protect':
        return `${a} protected ${t}.`;
      case 'investigate':
        return `${a} investigated ${t}: ${l.result ? FINDING_WORDS[l.result].replace(/!$/, '.') : ''}`;
      case 'block':
        return `${a} poured ${t} a drink.`;
      case 'shoot':
        return `${a} fired at ${t}.`;
      case 'kill':
        return `${a} stalked ${t}.`;
      case 'saved':
        return `${t} was saved.`;
      case 'died':
        // A vote or the Hunter's shot has its own line already.
        return l.how === 'left' ? `${t} left the game.` : l.how === 'night' ? `${t} died.` : null;
      case 'voted':
        return `The town voted ${t} out (${l.votes} ${l.votes === 1 ? 'vote' : 'votes'}).`;
      case 'spared':
        return 'Nobody was voted out.';
      case 'hunter':
        return `${a} took ${t} with them.`;
      case 'mayor':
        return `${a} revealed they were the Mayor.`;
    }
  };
  return (
    <Panel title="What really happened">
      <ol className="flex flex-col gap-4">
        {chapters.map((c, i) => (
          <li key={i} className="flex gap-3">
            <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', c.time === 'night' ? 'bg-[#1b1840] text-(--gold)' : 'bg-(--gold)/20 text-(--gold)')}>
              {c.time === 'night' ? <Moon className="size-5" /> : <Sun className="size-5" />}
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <span className="font-bold">{c.time === 'night' ? `Night ${c.day}` : `Day ${c.day}`}</span>
              <ul className="text-muted-foreground flex flex-col gap-0.5">
                {c.lines.map((l, j) => {
                  const t = text(l);
                  return t === null ? null : (
                    <li key={j} className={cn(l.k === 'died' || l.k === 'voted' || l.k === 'hunter' ? 'text-foreground font-semibold' : '')}>
                      {t}
                    </li>
                  );
                })}
              </ul>
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
