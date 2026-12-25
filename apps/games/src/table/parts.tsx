/**
 * What every table game's pages share (shared/table/): the page frame, the lobby (who's
 * sitting, the code and link to invite people, computer players, the host's settings and
 * Start), the end of a game, passing the phone, opening a table, and on a game's front
 * page your unfinished tables and your record.
 *
 * Each game brings its own board and look; these use only the color tokens, so they wear
 * the game's theme.
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Avatar, Button, Container, NativeSelect, cn } from '@webecke/ui';
import { ArrowLeft, ArrowRight, Bot, Check, ChevronRight, Copy, Crown, Eye, Flag, LoaderCircle, LogIn, LogOut, Play, RotateCcw, Share2, Trophy, UserX, Users, WifiOff, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { type ClientMessage, type SeatView, type TableRecord, type TableView, type YourTable } from '../../shared/table/online';
import type { TableGameId } from '../../shared/table/games';
import type { BotLevel } from '../../shared/table/rules';
import { ApiError, api } from '../api';
import { LastEmote } from '../emotes/Emotes';
import { Link, navigate } from '../router';
import { CopyCode } from '../components/CopyCode';
import { TurnPings, useAskForTurns } from '../components/TurnPings';
import { othersAt } from './names';

export const LEVEL_NAMES: Record<BotLevel, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

/** A clock setting in a few words, from its seconds (0 for none): "30s clock". */
export const clockBrief = (seconds: number) => (seconds === 0 ? 'No clock' : seconds < 120 ? `${seconds}s clock` : seconds < 86_400 ? `${seconds / 60} min clock` : `${seconds / 86_400} day clock`);

/** A table game's page: a back link, a title, and the page, wide on a desktop. */
export function TablePage({ title, back, backLabel, action, children }: { title: ReactNode; back: string; backLabel: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link href={back} aria-label={backLabel} className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </Container>
  );
}

/** A card with a small heading. */
export function Panel({ title, icon, children, className, action }: { title?: ReactNode; icon?: ReactNode; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={cn('bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4', className)}>
      {title && (
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="flex-1 text-lg font-bold">{title}</h3>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** A seat's face: their goat, or a computer player's badge. */
export function SeatFace({ seat, className }: { seat: Pick<SeatView, 'name' | 'picture' | 'bot'>; className?: string }) {
  if (seat.bot)
    return (
      <span className={cn('bg-muted text-muted-foreground inline-flex shrink-0 items-center justify-center rounded-full border', className)} aria-hidden>
        <Bot className="size-[55%]" />
      </span>
    );
  return <Avatar name={seat.name} src={seat.picture} className={cn('shrink-0', className)} />;
}

/** A row of buttons where one is picked. */
export function Segmented<T extends string | number>({ label, value, options, onChange, disabled }: { label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label={label}>
      {options.map((o) => (
        <Button key={o.value} type="button" className="min-w-0 flex-1 px-2" disabled={disabled} variant={value === o.value ? 'default' : 'ghost'} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </Button>
      ))}
    </div>
  );
}

/** The link to a table (or a score's room), and the buttons to share or copy it. */
export function Invite({ game, code, title = 'Join my table' }: { game: string; code: string; title?: string }) {
  const url = `${location.origin}/${game}/${code}`;
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator.share === 'function';
  async function share() {
    if (canShare) {
      await navigator.share({ url, title }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground text-sm">Send the link, or have people type the code at {location.host}.</p>
      <div className="flex flex-wrap items-center gap-3">
        <CopyCode code={code} className="font-heading text-primary text-4xl font-bold tracking-[0.2em]" />
        <Button variant="outline" onClick={share} className="ml-auto">
          {copied ? <Check /> : canShare ? <Share2 /> : <Copy />}
          {copied ? 'Copied' : canShare ? 'Share link' : 'Copy link'}
        </Button>
      </div>
    </div>
  );
}

/** Who sits at the table. */
export function SeatList({ t, onRemove }: { t: TableView; onRemove?: (seat: number) => void }) {
  return (
    <ul className="divide-y rounded-xl border">
      {t.seats.map((s, i) => (
        <li key={i} className="flex min-h-14 items-center gap-3 px-3 py-2">
          <span className="relative">
            <SeatFace seat={s} className="size-10" />
            {!s.bot && <span className={cn('border-card absolute -top-0.5 -left-0.5 size-3 rounded-full border-2', s.online ? 'bg-emerald-500' : 'bg-muted-foreground/40')} aria-label={s.online ? 'Online' : 'Offline'} />}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex items-center gap-1.5 font-semibold">
              <span className="truncate">{s.name}</span>
              {t.you === i && <span className="text-muted-foreground text-xs font-normal">(you)</span>}
              {s.host && <Crown className="text-primary size-3.5 shrink-0" aria-label="Host" />}
            </span>
            <span className="text-muted-foreground text-sm">{s.bot ? `Computer · ${LEVEL_NAMES[s.bot]}` : s.online ? 'Here' : 'Away'}</span>
          </span>
          {onRemove && i > 0 && (
            <Button variant="ghost" size="icon" onClick={() => onRemove(i)} aria-label={`Remove ${s.name}`}>
              <UserX />
            </Button>
          )}
        </li>
      ))}
      {Array.from({ length: t.maxSeats - t.seats.length }, (_, i) => (
        <li key={`empty${i}`} className="text-muted-foreground flex min-h-14 items-center gap-3 px-3 py-2">
          <span className="size-10 rounded-full border-2 border-dashed" aria-hidden />
          <span>{t.fill ? 'Open seat: a computer player sits here if nobody joins' : t.seats.length + i < t.minSeats ? 'Waiting for a player…' : 'Open seat'}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The table before a game: invite people, add computer players, the host's settings
 * (`settings`, the game's own), and Start. Everyone else sees who's there and waits.
 */
export function Lobby({ t, send, game, settings, rules }: { t: TableView; send: (m: ClientMessage) => void; game: string; settings?: ReactNode; rules?: ReactNode }) {
  const { user, login } = useUser();
  const askForTurns = useAskForTurns();
  const [level, setLevel] = useState<BotLevel>('medium');
  const full = t.seats.length >= t.maxSeats;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-4">
        <Panel title="Invite people" icon={<Users className="text-primary size-5" />}>
          <Invite game={game} code={t.code} />
          {user && <TurnPings />}
        </Panel>
        <Panel title={`At the table (${t.seats.length} of ${t.maxSeats})`}>
          <SeatList t={t} onRemove={t.host ? (seat) => send({ t: 'remove', seat }) : undefined} />
          {t.host && !full && (
            <div className="flex flex-wrap items-center gap-2">
              <NativeSelect value={level} onChange={(e) => setLevel(e.target.value as BotLevel)} aria-label="Computer player’s level" className="w-auto">
                {(['easy', 'medium', 'hard'] as const).map((l) => (
                  <option key={l} value={l}>
                    {LEVEL_NAMES[l]}
                  </option>
                ))}
              </NativeSelect>
              <Button variant="outline" onClick={() => send({ t: 'bot', level })}>
                <Bot /> Add a computer player
              </Button>
            </div>
          )}
          {t.canJoin && (user ? (
            <Button size="lg" onClick={() => (askForTurns(), send({ t: 'join' }))}>
              <Check /> Take a seat
            </Button>
          ) : (
            <Button size="lg" onClick={() => login()}>
              <LogIn /> Sign in to play
            </Button>
          ))}
        </Panel>
      </div>
      <div className="flex flex-col gap-4">
        {(settings || t.host) && (
          <Panel title="Settings">
            {settings}
            {t.host ? (
              <Button size="lg" onClick={() => send({ t: 'start' })} disabled={t.seats.length < t.minSeats && !t.fill}>
                <Play /> Start the game
              </Button>
            ) : (
              <p className="text-muted-foreground">{t.hostName} starts the game when everyone’s here.</p>
            )}
            {t.seats.length < t.minSeats && !t.fill && t.host && <p className="text-muted-foreground text-sm">Waiting for a player. Or add a computer player.</p>}
          </Panel>
        )}
        {rules}
        <div className="flex flex-wrap gap-2">
          {t.you !== null && !t.host && (
            <Button variant="ghost" onClick={() => send({ t: 'leave' })}>
              <LogOut /> Leave the table
            </Button>
          )}
          {t.host && (
            <Button variant="ghost" onClick={() => send({ t: 'cancel' })}>
              <X /> Close the table
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

const PLACE = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
export const placeName = (p: number) => PLACE[p - 1] ?? `${p}th`;

/** The end of a game: who won, and another game (everyone at the table has to ask). */
export function GameOver({ t, send, onAgain, headline, emotes }: { t: TableView; send?: (m: ClientMessage) => void; onAgain?: () => void; headline?: ReactNode; /** The reactions, at a table online, in a row with these buttons. */ emotes?: (buttons: ReactNode) => ReactNode }) {
  const order = t.seats.map((s, i) => ({ s, i })).sort((a, b) => (a.s.place ?? 9) - (b.s.place ?? 9));
  const winners = order.filter((x) => x.s.place === 1);
  const youWon = t.you !== null && t.seats[t.you]?.place === 1;
  const asked = t.you !== null && !!t.seats[t.you]?.again;
  const buttons = (
    <>
      {onAgain ? (
        <Button size="lg" onClick={onAgain}>
          <RotateCcw /> Play again
        </Button>
      ) : (
        send &&
        t.you !== null && (
          <Button size="lg" onClick={() => send({ t: 'again' })} disabled={asked}>
            {asked ? <LoaderCircle className="animate-spin" /> : <RotateCcw />} {asked ? 'Waiting…' : 'Play again'}
          </Button>
        )
      )}
      {/* With only two seats, someone else means a new game. */}
      {send && t.host && t.maxSeats > 2 && (
        <Button variant="outline" size="lg" onClick={() => send({ t: 'lobby' })}>
          <Users /> Change who’s playing
        </Button>
      )}
    </>
  );
  return (
    <Panel className="pop">
      <div className="flex items-center gap-3">
        <Trophy className="text-primary size-8 shrink-0" />
        <div className="min-w-0">
          <p className="font-heading text-2xl font-bold">
            {headline ?? (youWon ? (winners.length > 1 ? 'A shared win!' : 'You win!') : winners.length > 1 ? `${winners.map((w) => w.s.name).join(' and ')} share the win` : `${winners[0]?.s.name ?? 'Nobody'} wins`)}
          </p>
        </div>
      </div>
      <ol className="divide-y rounded-xl border">
        {order.map(({ s, i }) => (
          <li key={i} className="flex min-h-12 items-center gap-3 px-3 py-1.5">
            <span className={cn('w-10 font-bold tabular-nums', s.place === 1 && 'text-primary')}>{s.place ? placeName(s.place) : ''}</span>
            <SeatFace seat={s} className="size-8" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {s.name}
                {t.you === i && <span className="text-muted-foreground text-xs font-normal"> (you)</span>}
              </span>
              {/* Under the name, so a phone has room for both. */}
              {(s.resigned || s.again) && (
                <span className="text-muted-foreground block text-sm leading-tight">
                  {s.resigned && 'gave up'}
                  {s.resigned && s.again && ' · '}
                  {s.again && <span className="text-primary font-semibold">wants another</span>}
                </span>
              )}
            </span>
            {s.emote && <LastEmote emote={s.emote} />}
          </li>
        ))}
      </ol>
      {emotes ? emotes(buttons) : <div className="flex flex-wrap gap-2">{buttons}</div>}
    </Panel>
  );
}

/** Between turns on one phone: hide the last player's secrets until the next one is holding it. */
export function Curtain({ name, onReady, children }: { name: string; onReady: () => void; children?: ReactNode }) {
  return (
    <div className="bg-card shadow-card flex min-h-80 flex-col items-center justify-center gap-4 rounded-2xl border p-6 text-center">
      <Eye className="text-primary size-10" />
      <p className="font-heading text-3xl font-bold">Pass to {name}</p>
      <p className="text-muted-foreground max-w-sm">No peeking: what’s on the next screen is for {name} only.</p>
      {children}
      <Button size="lg" onClick={onReady} autoFocus>
        I’m {name}. Show me
      </Button>
    </div>
  );
}

/** How long Give up waits for its second tap, and how soon that tap counts (so a double tap doesn't give up). */
const CONFIRM_MS = 4000;
const DOUBLE_TAP_MS = 500;

/** Give up: a flag and plain words. The first tap asks, a second one gives up; left alone, it goes back. */
function GiveUp({ onGiveUp }: { onGiveUp: () => void }) {
  const [askedAt, setAskedAt] = useState<number | null>(null);
  useEffect(() => {
    if (askedAt === null) return;
    const timer = setTimeout(() => setAskedAt(null), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [askedAt]);
  function tap() {
    if (askedAt === null) setAskedAt(Date.now());
    else if (Date.now() - askedAt >= DOUBLE_TAP_MS) {
      setAskedAt(null);
      onGiveUp();
    }
  }
  return (
    <Button variant="ghost" size="sm" onClick={tap} onBlur={() => setAskedAt(null)} className={cn(askedAt !== null && 'text-destructive hover:text-destructive')}>
      <Flag /> <span aria-live="polite">{askedAt === null ? 'Give up' : 'Tap again to give up'}</span>
    </Button>
  );
}

/** At the end of a game's title line: the connection when it's lost, and Give up. */
export function TableActions({ t, connected, send }: { t: TableView; connected: boolean; send: (m: ClientMessage) => void }) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      {!connected && (
        <span className="text-destructive inline-flex items-center gap-1 text-sm">
          <WifiOff className="size-4" aria-hidden /> <span className="sr-only sm:not-sr-only">Reconnecting…</span>
        </span>
      )}
      {t.phase === 'playing' && t.you !== null && !t.seats[t.you]?.resigned && <GiveUp onGiveUp={() => send({ t: 'resign' })} />}
    </div>
  );
}

/** The line over a game: who's watching, and the page's own note. Nothing to say, no line. */
export function TableBar({ t, children }: { t: TableView; children?: ReactNode }) {
  if (t.you !== null && !t.watching && !children) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {t.you === null && (
        <span className="text-muted-foreground inline-flex items-center gap-1 text-sm">
          <Eye className="size-4" /> Watching
        </span>
      )}
      {t.watching > 0 && <span className="text-muted-foreground text-sm">{t.watching} watching</span>}
      {children}
    </div>
  );
}

/** At the bottom of a game: the table's code, for getting back in or letting someone watch. A tap copies it. */
export function TableCode({ code }: { code: string }) {
  return (
    <p className="text-muted-foreground flex items-center justify-center gap-1 text-sm">
      Table code
      <CopyCode code={code} className="min-h-11 px-2 font-semibold tracking-[0.15em]" />
    </p>
  );
}

// ---------------------------------------------------------------------------------------
// A game's front page.

/** Open a table online and go to it. */
export function HostButton({ game, label = 'Open a table' }: { game: TableGameId; label?: string }) {
  const { user, loading, login } = useUser();
  const askForTurns = useAskForTurns();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function host() {
    if (!user) return login();
    askForTurns();
    setBusy(true);
    setError(null);
    try {
      const { code } = await api<{ code: string }>(`/api/${game}/tables`, { method: 'POST' });
      navigate(`/${game}/${code}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return login();
      setError(e instanceof ApiError && e.status !== 0 ? e.message : 'Couldn’t open a table. Check your connection and try again.');
      setBusy(false);
    }
  }
  return (
    <>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <Button size="lg" onClick={host} disabled={busy || loading}>
        {busy ? <LoaderCircle className="animate-spin" /> : user || loading ? <Users /> : <LogIn />}
        {user || loading ? label : 'Sign in to play online'}
      </Button>
    </>
  );
}

/** Your unfinished tables and who else is at each, your move first; nothing for someone not signed in. */
export function YourTables({ game }: { game: TableGameId }) {
  const { user } = useUser();
  const [tables, setTables] = useState<YourTable[] | null>(null);
  useEffect(() => {
    if (!user) return;
    api<YourTable[]>(`/api/${game}/mine`).then(setTables, () => {});
  }, [user, game]);
  const { people, loading } = usePeople((tables ?? []).flatMap((t) => t.others));
  if (!tables?.length) return null;
  const who = (t: YourTable) => othersAt(t.others.map((id) => people[id]?.name.split(' ')[0] ?? (loading ? '…' : 'Someone')), t.players - t.others.length - 1);
  return (
    <Panel title="Your tables" icon={<ArrowRight className="text-primary size-5" />}>
      <ul className="grid gap-2 sm:grid-cols-2">
        {tables.map((t) => (
          <li key={t.code}>
            <Link
              href={`/${game}/${t.code}`}
              className="bg-muted/50 hover:bg-muted focus-visible:ring-ring flex min-h-14 items-center gap-3 rounded-xl border px-3 py-2 focus-visible:ring-2 focus-visible:outline-none"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="leading-tight font-semibold break-words">{who(t) || 'Just you so far'}</span>
                <span className="text-muted-foreground text-sm">
                  <span className="tracking-wider">{t.code}</span>
                  {t.phase === 'lobby' && ' · Not started'}
                </span>
              </span>
              {t.yourMove && <span className="bg-primary text-primary-foreground shrink-0 rounded-full px-2 py-0.5 text-xs font-bold">Your move</span>}
              <ChevronRight className="text-muted-foreground size-5 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Your record at this game, online; nothing until you've finished one. */
export function RecordCard({ game }: { game: TableGameId }) {
  const { user } = useUser();
  const [record, setRecord] = useState<TableRecord | null>(null);
  useEffect(() => {
    if (!user) return;
    api<TableRecord>(`/api/${game}/records`).then(setRecord, () => {});
  }, [user, game]);
  if (!record?.played) return null;
  const pct = (won: number, played: number) => (played ? `${Math.round((won / played) * 100)}%` : '–');
  return (
    <Panel title="Your record online" icon={<Trophy className="text-primary size-5" />}>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat label="Games" value={record.played} />
        <Stat label="Won" value={record.won} />
        <Stat label="Against people" value={pct(record.people.won, record.people.played)} />
      </div>
      {record.bySeats.length > 1 && (
        <ul className="flex flex-wrap gap-2 text-sm">
          {record.bySeats.map((r) => (
            <li key={r.seats} className="bg-muted rounded-full px-3 py-1">
              {r.seats} players: {r.won} of {r.played} won
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-muted rounded-lg p-2">
      <div className="font-heading text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-muted-foreground text-sm">{label}</div>
    </div>
  );
}

/** A table's online page when it can't be shown: there's no such table, or it's loading. */
export function TableMissing({ gone, code, home, name }: { gone: boolean; code: string; home: string; name: string }) {
  return (
    <TablePage title={name} back={home} backLabel={`Back to ${name}`}>
      {gone ? (
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <p className="text-lg">There’s no table with the code {code}. Tables nobody opens for a month are cleared away.</p>
          <Button onClick={() => navigate(home)}>Back to {name}</Button>
        </div>
      ) : (
        <p className="text-muted-foreground flex items-center gap-2 py-10">
          <LoaderCircle className="size-5 animate-spin" /> Finding the table…
        </p>
      )}
    </TablePage>
  );
}
