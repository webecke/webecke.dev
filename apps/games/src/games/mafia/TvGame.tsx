/**
 * TV mode (/mafia/<CODE>/tv): the game for a big landscape screen the whole room can see.
 * It connects with `?tv=1`, so the Worker connects it as a watcher whoever is signed in
 * (worker/mafia/api.ts), and the game only ever sends it what everyone may know: who's
 * alive, the news, the open votes, revealed roles, the graveyard, and everything at the
 * end. Someone playing on their phone can put their laptop on the TV without giving their
 * role away.
 *
 * On a wide screen it fills the screen without scrolling: the town's skyline across the
 * top with the phase and its clock (the join code in the lobby), everyone as a card in
 * their own seat (the dead stay where they fell, votes pile up on the accused), and a
 * side column with what's happening now, the news, the graveyard and the rules. The roles
 * in play sit in the top bar, with which are still alive as far as the room may know.
 * Everything grows with the screen (`data-tv` on <html>, styles.css), the screen stays
 * awake, and it can go full screen. Sound and the narrator voice work here too. Each time
 * the game moves on, a full-screen card shows what just happened (`Curtain.tsx`).
 */
import { Avatar, Button, ButtonLink, cn } from '@webecke/ui';
import { Check, Crosshair, Crown, DoorOpen, Eye, Gavel, Ghost, Landmark, LoaderCircle, Maximize, Minimize, Moon, Skull, Trophy, Vote, WifiOff, X } from 'lucide-react';
import { useCallback, useMemo, type CSSProperties, type ReactNode } from 'react';
import type { ClientMessage, DeathCause, GameView, NewsItem, PlayerView } from '../../../shared/mafia/online';
import { ROLES, SPECIAL_ROLES, setupProblem, specialCount, type RoleId, type Team } from '../../../shared/mafia/roles';
import { useFullscreen, useTvScreen } from '../../tv';
import { useLiveSocket } from '../../useLiveSocket';
import { RoleBadge, RoleIcon, Scene, TEAM_NAMES, TeamBadge, type SceneTime } from './art';
import { Curtain, useMoments } from './Curtain';
import { SetupSummary } from './Lobby';
import { useAnnouncer, useAtmosphere } from './MafiaGame';
import { Countdown, Face, Panel, SoundSwitches } from './parts';
import { NewsReel, Story } from './Play';
import { WINNER_WORDS } from './words';

type Who = (key: string) => PlayerView | undefined;

export function TvGame({ code }: { code: string }) {
  // Always a watcher: the socket never says who's signed in, so it needn't wait to find out.
  const sock = useLiveSocket<GameView, ClientMessage>(`/api/mafia/games/${code}/socket?tv=1`, 'tv');
  useTvScreen();
  return <TvBoard g={sock.game} code={code} connected={sock.connected} gone={sock.gone} />;
}

/**
 * The game on the big screen, from what a watcher may see. A Webecke Party room shows it
 * too (PartyMafia.tsx), with its own `corner` (the room's code) in place of Mafia's
 * title and no way back to the game's page.
 */
export function TvBoard({ g, code, connected, gone = false, corner }: { g: GameView | null; code: string; connected: boolean; gone?: boolean; corner?: ReactNode }) {
  const stamp = useMemo(() => (g ? Date.now() : 0), [g]);
  const byKey = useMemo(() => new Map((g?.players ?? []).map((p) => [p.key, p])), [g]);
  const who = useCallback<Who>((key) => byKey.get(key), [byKey]);

  useAtmosphere(g?.phase);
  useAnnouncer(g, who);
  const moments = useMoments(g);

  return (
    <>
      <Curtain moment={moments.moment} next={moments.next} />
      <main className="flex flex-1 flex-col gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 lg:h-svh lg:flex-none lg:gap-5 lg:overflow-hidden">
        <TopBar code={code} g={g} connected={connected} corner={corner} />
        {gone ? (
          <p className="py-10 text-center text-2xl">There’s no game with the code {code}.</p>
        ) : !g ? (
          <p className="text-muted-foreground flex items-center justify-center gap-2 py-10 text-xl">
            <LoaderCircle className="size-6 animate-spin" /> Finding the town…
          </p>
        ) : (
          <>
            <Hero g={g} stamp={stamp} />
            <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,28%)] lg:grid-rows-[minmax(0,1fr)] lg:gap-5">
              <TownBoard g={g} />
              <aside className="flex flex-col gap-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
                <NowCard g={g} who={who} stamp={stamp} inRoom={!!corner} />
                {g.phase !== 'lobby' && g.news.length > 0 && <NewsReel g={g} who={who} />}
                {g.phase === 'over' && g.story && <Story story={g.story} who={who} />}
                {g.phase !== 'over' && <Graveyard g={g} />}
                {g.phase !== 'over' && <SetupSummary g={g} roles={false} />}
              </aside>
            </div>
          </>
        )}
      </main>
    </>
  );
}

/** The code, the round, the room's switches, full screen, and the way back to the game's page (not in a party room: `corner` stands in for the title). */
function TopBar({ code, g, connected, corner }: { code: string; g: GameView | null; connected: boolean; corner?: ReactNode }) {
  const full = useFullscreen();
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      {corner ? (
        <div className="min-w-0 flex-1 sm:flex-none">{corner}</div>
      ) : (
        <h1 className="flex min-w-0 flex-1 items-baseline gap-2 text-xl font-bold sm:flex-none">
          Mafia <span className="font-heading text-(--gold) tracking-[0.2em]">{code}</span>
          <span className="text-muted-foreground hidden text-sm font-normal sm:inline">
            TV mode{g && g.round > 1 ? ` · game ${g.round}` : ''}
          </span>
        </h1>
      )}
      {g && g.phase !== 'cancelled' && <RoleStrip g={g} />}
      {g && !connected && (
        <span className="text-muted-foreground flex items-center gap-1 text-sm">
          <WifiOff className="size-4" /> Reconnecting…
        </span>
      )}
      {g && g.watching > 0 && (
        <span className="text-muted-foreground mr-1 hidden items-center gap-1 text-sm sm:flex" aria-label={`${g.watching} watching`}>
          <Eye className="size-4" /> {g.watching}
        </span>
      )}
      <SoundSwitches />
      {full.can && (
        <Button variant="ghost" size="icon" onClick={full.toggle} aria-label={full.on ? 'Leave full screen' : 'Full screen'} title={full.on ? 'Leave full screen' : 'Full screen'}>
          {full.on ? <Minimize /> : <Maximize />}
        </Button>
      )}
      {!corner && (
        <ButtonLink href={`/mafia/${code}`} variant="ghost" size="icon" aria-label="Leave TV mode" title="Leave TV mode">
          <X />
        </ButtonLink>
      )}
    </div>
  );
}

// ---------- The roles in play, in the top bar ----------

/**
 * Every role in play, always in sight, with a dot for each copy: filled while it's alive,
 * hollow once it's dead. The TV only knows what the room may: with roles revealed (or at
 * the end) each role has its dots; with only sides revealed, each side has a count of
 * who's left instead (alive/all); with nothing revealed, just the roles.
 */
function RoleStrip({ g }: { g: GameView }) {
  const s = g.settings;
  const total = (r: RoleId) => (r === 'villager' ? Math.max(0, g.players.length - specialCount(s.roles)) : s.roles[r]);
  const roles = (['villager', ...SPECIAL_ROLES] as RoleId[]).filter((r) => total(r) > 0);
  const dead = g.players.filter((p) => !p.alive);
  const started = g.phase !== 'lobby';
  const byRole = started && (s.reveal === 'role' || g.phase === 'over');
  const bySide = started && !byRole && s.reveal === 'team';
  const teams = (['town', 'mafia', 'neutral'] as Team[])
    .map((t) => {
      const of = roles.filter((r) => ROLES[r].team === t).reduce((n, r) => n + total(r), 0);
      return { team: t, of, left: of - dead.filter((p) => p.team === t).length };
    })
    .filter((t) => t.of > 0);
  return (
    <ul className="order-last flex w-full flex-wrap items-center gap-1.5 sm:order-none sm:w-auto sm:flex-1 sm:justify-center" aria-label="The roles in play">
      {roles.map((r) => {
        const of = total(r);
        const left = byRole ? of - dead.filter((p) => p.role === r).length : of;
        const gone = byRole && left === 0;
        return (
          <li
            key={r}
            className={cn(`team-${ROLES[r].team} flex items-center gap-1.5 rounded-full border border-(--team)/40 bg-(--team)/10 px-2.5 py-1 text-sm`, gone && 'opacity-45')}
            aria-label={byRole ? `${ROLES[r].name}: ${left} of ${of} alive` : `${of} ${ROLES[r].name}`}
          >
            <RoleIcon role={r} className="size-4" />
            <span className={cn('font-semibold', gone && 'line-through')}>{ROLES[r].name}</span>
            {byRole ? <Dots left={left} of={of} /> : of > 1 && <span className="font-bold tabular-nums">×{of}</span>}
          </li>
        );
      })}
      {bySide &&
        teams.map((t) => (
          <li key={t.team} className={`team-${t.team} flex items-center gap-1.5 rounded-full bg-(--team)/20 px-2.5 py-1 text-sm font-semibold text-(--team)`} aria-label={`${TEAM_NAMES[t.team]}: ${t.left} of ${t.of} alive`}>
            {TEAM_NAMES[t.team]}
            <span className="font-bold tabular-nums" aria-hidden>
              {t.left}/{t.of}
            </span>
          </li>
        ))}
      {started && !byRole && !bySide && <li className="text-muted-foreground px-1 text-sm">The dead keep their secrets</li>}
    </ul>
  );
}

/** One dot for each copy: filled while it's alive, hollow once it's dead. Lots of copies show as a number. */
function Dots({ left, of }: { left: number; of: number }) {
  if (of > 6)
    return (
      <span className="font-bold tabular-nums" aria-hidden>
        {left}/{of}
      </span>
    );
  return (
    <span className="flex gap-0.5" aria-hidden>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={cn('size-2 rounded-full border border-(--team)', i < left && 'bg-(--team)')} />
      ))}
    </span>
  );
}

// ---------- The sky: the phase, its clock, and in the lobby the code ----------

function Hero({ g, stamp }: { g: GameView; stamp: number }) {
  const time: SceneTime =
    g.phase === 'night' ? 'night' : g.phase === 'day' ? 'day' : g.phase === 'over' ? (g.winner?.side === 'town' ? 'day' : 'night') : 'dusk';
  const alive = g.players.filter((p) => p.alive).length;
  const dead = g.players.length - alive;
  const title =
    g.phase === 'lobby'
      ? 'The town gathers'
      : g.phase === 'roles'
        ? 'Read your role'
        : g.phase === 'night'
          ? `Night ${g.day}`
          : g.phase === 'day'
            ? `Day ${g.day}`
            : g.phase === 'hunter'
              ? 'The Hunter’s last shot'
              : g.phase === 'over'
                ? WINNER_WORDS[g.winner!.side].title
                : 'The game was ended';
  const sub =
    g.phase === 'lobby'
      ? `${g.players.length} in town · ${g.settings.hostPlays ? `${g.hostName} hosts` : `${g.hostName} narrates`}`
      : g.phase === 'over'
        ? `${g.day > 0 ? `After ${g.day} ${g.day === 1 ? 'night' : 'nights'} · ` : ''}${alive} survived`
        : g.phase === 'cancelled'
          ? `${g.hostName} ended it`
          : `${alive} alive${dead ? ` · ${dead} dead` : ''}`;
  return (
    <Scene time={time} seed={g.code.charCodeAt(0) * 31 + g.code.charCodeAt(3)} className="min-h-40 shrink-0 lg:h-[24%] lg:min-h-40">
      <div className="flex size-full min-h-40 items-end justify-between gap-4 bg-linear-to-t from-black/85 via-black/30 to-transparent p-5 lg:px-8 lg:py-6">
        <div className="min-w-0">
          <h2 key={title} className="reveal font-heading text-4xl font-bold text-white italic drop-shadow-lg sm:text-6xl xl:text-7xl">
            {title}
          </h2>
          <p className="mt-1 text-lg text-white/85 lg:text-2xl">{sub}</p>
        </div>
        {g.phase === 'lobby' ? (
          <JoinCode code={g.code} />
        ) : (
          !g.closing && (
            <Countdown timeLeft={g.timeLeft} stamp={stamp} className="shrink-0 rounded-2xl bg-black/55 px-4 py-2 text-4xl text-white lg:text-6xl [&>svg]:size-8 lg:[&>svg]:size-12" />
          )
        )}
      </div>
    </Scene>
  );
}

/** The code in the sky, big enough to read from the back of the room. */
function JoinCode({ code }: { code: string }) {
  return (
    <div className="flex shrink-0 flex-col items-end gap-2 rounded-2xl bg-black/55 p-3 lg:p-4">
      <p className="text-white/80 lg:text-lg">
        Join at <span className="font-semibold text-white">{location.host}</span>
      </p>
      <p className="flex gap-2" aria-label={`Code ${code.split('').join(' ')}`}>
        {code.split('').map((c, i) => (
          <span key={i} className="font-heading flex size-14 items-center justify-center rounded-xl border-2 border-(--gold)/70 bg-(--gold)/15 text-4xl font-bold text-(--gold) lg:size-20 lg:text-6xl">
            {c}
          </span>
        ))}
      </p>
    </div>
  );
}

// ---------- The town: everyone in their own seat ----------

/** How many columns the cards need so everyone fits on the screen. */
function columnsFor(n: number): number {
  if (n <= 4) return Math.max(Math.min(n, 2), 1);
  if (n <= 9) return 3;
  return 4;
}

function TownBoard({ g }: { g: GameView }) {
  const players = g.players;
  const cols = columnsFor(players.length);
  const rows = Math.max(1, Math.ceil(players.length / cols));
  const tally = voteTally(g);
  const top = Math.max(0, ...[...tally.entries()].filter(([k]) => k !== 'skip').map(([, t]) => t.n));
  const won = new Set(g.winner?.keys ?? []);
  if (players.length === 0)
    return (
      <section className="bg-card/60 flex min-h-40 items-center justify-center rounded-2xl border border-dashed p-6 text-center">
        <p className="text-muted-foreground text-2xl">Nobody yet. Grab your phone and join with the code!</p>
      </section>
    );
  return (
    <ul
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:h-full lg:min-h-0 lg:grid-cols-[repeat(var(--cols),minmax(0,1fr))] lg:grid-rows-[repeat(var(--rows),minmax(0,1fr))] lg:gap-4"
      style={{ '--cols': cols, '--rows': rows } as CSSProperties}
      aria-label="The town"
    >
      {players.map((p) => (
        <PlayerCard key={p.key} p={p} g={g} votes={tally.get(p.key)} leading={top > 0 && tally.get(p.key)?.n === top} won={won.has(p.key)} dense={rows >= 5} />
      ))}
    </ul>
  );
}

const DEATH_WORDS: Record<DeathCause, string> = { night: 'Killed on night', vote: 'Voted out on day', hunter: 'Shot on day', left: 'Left on day' };
/** The same on a player's card: a picture for how, and when. */
const DEATH_ICONS: Record<DeathCause, typeof Skull> = { night: Moon, vote: Gavel, hunter: Crosshair, left: DoorOpen };

function PlayerCard({
  p,
  g,
  votes,
  leading,
  won,
  dense,
}: {
  p: PlayerView;
  g: GameView;
  votes: { n: number; voters: PlayerView[] } | undefined;
  leading: boolean;
  won: boolean;
  dense: boolean;
}) {
  const day = g.phase === 'day';
  const votedFor = day && p.vote ? (p.vote === 'skip' ? 'nobody' : (g.players.find((x) => x.key === p.vote)?.name ?? '…')) : null;
  const DeathIcon = p.died ? DEATH_ICONS[p.died.how] : Skull;
  const status =
    !p.alive && p.died ? (
      <>
        <DeathIcon className="size-3.5 shrink-0" aria-label={DEATH_WORDS[p.died.how]} />
        <span className="truncate">
          {p.died.how === 'night' ? 'Night' : 'Day'} {p.died.day}
        </span>
      </>
    ) : g.phase === 'roles' && p.ready ? (
      <span className="flex items-center gap-1 text-(--town)">
        <Check className="size-4" /> Ready
      </span>
    ) : votedFor ? (
      <>
        <Vote className="size-3.5 shrink-0" /> <span className="truncate">votes {votedFor}</span>
      </>
    ) : null;
  return (
    <li
      className={cn(
        'bg-card/85 relative flex min-h-20 min-w-0 items-center gap-3 overflow-hidden rounded-2xl border px-3 py-2 shadow-lg transition-colors duration-500 lg:min-h-0',
        !p.alive && 'bg-card/40 text-muted-foreground border-dashed',
        day && leading && 'border-(--mafia) ring-2 ring-(--mafia)/70',
        won && 'border-(--gold) ring-2 ring-(--gold)/60',
      )}
    >
      {/* The accused fill up red as the votes come in. */}
      {day && votes && (
        <span
          className="absolute inset-y-0 left-0 bg-(--mafia)/20 transition-[width] duration-500"
          style={{ width: `${Math.min(100, (votes.n / Math.max(1, needed(g))) * 100)}%` }}
          aria-hidden
        />
      )}
      <span className="relative shrink-0">
        <Face p={p} className={dense ? 'size-11' : 'size-12 min-[1600px]:size-16'} />
        <span className={cn('border-card absolute -top-0.5 -left-0.5 size-3 rounded-full border-2', p.online ? 'bg-(--town)' : 'bg-muted-foreground/40')} aria-label={p.online ? 'Online' : 'Offline'} />
      </span>
      <span className={cn('relative flex min-w-0 flex-1 flex-col gap-0.5', won && 'pr-5')}>
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={cn('truncate text-xl leading-tight font-semibold lg:text-2xl', !p.alive && 'line-through decoration-2')}>{p.name}</span>
          {p.host && <Crown className="size-4 shrink-0 text-(--gold)" aria-label="Host" />}
        </span>
        {(p.role || p.team || (p.key === g.mayor && p.alive)) && (
          <span className="flex flex-wrap items-center gap-1">
            {p.role ? <RoleBadge role={p.role} /> : p.team ? <TeamBadge team={p.team} /> : null}
            {p.key === g.mayor && p.alive && (
              <span className="flex items-center gap-1 rounded-full bg-(--gold)/15 px-2 py-0.5 text-sm text-(--gold)">
                <Landmark className="size-3.5" /> ×2
              </span>
            )}
          </span>
        )}
        {status && <span className="text-muted-foreground flex min-w-0 items-center gap-1 text-sm">{status}</span>}
      </span>
      {day && votes && (
        <span className="font-heading relative shrink-0 text-4xl font-bold text-(--mafia) tabular-nums lg:text-5xl" aria-label={`${votes.n} ${votes.n === 1 ? 'vote' : 'votes'}`}>
          {votes.n}
        </span>
      )}
      {won && <Trophy className="absolute top-2 right-2 size-5 text-(--gold)" aria-label="Won" />}
    </li>
  );
}

/** Votes for each player (and 'skip'), with a revealed Mayor's counting twice. */
function voteTally(g: GameView) {
  const tally = new Map<string, { n: number; voters: PlayerView[] }>();
  if (g.phase !== 'day') return tally;
  for (const p of g.players) {
    if (!p.alive || !p.vote) continue;
    const t = tally.get(p.vote) ?? { n: 0, voters: [] };
    t.n += p.key === g.mayor ? 2 : 1;
    t.voters.push(p);
    tally.set(p.vote, t);
  }
  return tally;
}

/** Votes that send someone out: a majority, or (for "most votes") what a full bar means. */
function needed(g: GameView): number {
  const total = g.players.filter((p) => p.alive).reduce((s, p) => s + (p.key === g.mayor ? 2 : 1), 0);
  return g.settings.vote === 'majority' ? Math.floor(total / 2) + 1 : total;
}

// ---------- The side column ----------

/** What's happening right now. */
function NowCard({ g, who, stamp, inRoom }: { g: GameView; who: Who; stamp: number; inRoom: boolean }) {
  const alive = g.players.filter((p) => p.alive);
  switch (g.phase) {
    case 'lobby': {
      const problem = setupProblem(g.settings, g.players.length);
      return (
        <Panel title={<span className="text-xl">Waiting for {g.hostName} to deal the roles</span>}>
          <p className="text-muted-foreground text-lg">{problem ?? 'Everyone here? The host can start whenever they’re ready.'}</p>
          <p className="text-muted-foreground">This screen shows only what the whole room may see. Turn on sound and the narrator above to hear the news read aloud.</p>
        </Panel>
      );
    }
    case 'roles':
      return (
        <Progress icon={<Eye className="size-6 text-(--gold)" />} title="Everyone reads their role" done={alive.length - g.waiting} of={alive.length} label="ready">
          Look at your own phone, not anyone else’s.
        </Progress>
      );
    case 'night':
      return (
        <Progress icon={<Moon className="size-6 text-(--gold)" />} title="The town sleeps…" done={alive.length - g.waiting} of={alive.length} label="have moved">
          Make your move on your phone.
        </Progress>
      );
    case 'day':
      return <VoteTally g={g} stamp={stamp} />;
    case 'hunter': {
      const hunter = g.news.find((n): n is Extract<NewsItem, { k: 'aim' }> => n.k === 'aim');
      return (
        <Panel
          className="border-(--mafia)/40"
          title={<span className="text-xl">{(hunter && who(hunter.who)?.name) ?? 'The Hunter'} takes aim…</span>}
          icon={<Ghost className="size-6 text-(--mafia)" />}
          action={<Countdown timeLeft={g.timeLeft} stamp={stamp} />}
        >
          <p className="text-muted-foreground text-lg">Everyone hold very still.</p>
        </Panel>
      );
    }
    case 'over': {
      const words = WINNER_WORDS[g.winner!.side];
      return (
        <section className={`team-${words.team} glow bg-card flex flex-col items-center gap-2 rounded-2xl border-2 border-(--team) p-5 text-center`}>
          <Trophy className="size-10 text-(--team)" aria-hidden />
          <h3 className="font-heading text-3xl font-bold">{words.title}</h3>
          <p className="text-muted-foreground text-lg">{words.line}</p>
          {!inRoom && <p className="text-muted-foreground text-sm">Stay on this screen: if {g.hostName} starts another game, the lobby shows here.</p>}
        </section>
      );
    }
    case 'cancelled':
      return (
        <Panel title={<span className="text-xl">{g.hostName} ended this game</span>}>
          <p className="text-muted-foreground text-lg">Stay on this screen: if they start another, it shows here.</p>
        </Panel>
      );
  }
}

function Progress({ icon, title, done, of, label, children }: { icon: ReactNode; title: string; done: number; of: number; label: string; children: ReactNode }) {
  return (
    <Panel title={<span className="text-xl">{title}</span>} icon={icon}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-heading text-4xl font-bold tabular-nums">
          {done}
          <span className="text-muted-foreground text-2xl"> / {of}</span>
        </span>
        <span className="text-muted-foreground">{label}</span>
      </div>
      <div className="bg-muted h-3 overflow-hidden rounded-full" role="progressbar" aria-valuemin={0} aria-valuemax={of} aria-valuenow={done}>
        <div className="h-full rounded-full bg-(--gold) transition-[width] duration-500" style={{ width: `${of ? (done / of) * 100 : 0}%` }} />
      </div>
      <p className="text-muted-foreground text-lg">{children}</p>
    </Panel>
  );
}

/** The town meeting: who has votes, most first, and who still has to vote. */
function VoteTally({ g, stamp }: { g: GameView; stamp: number }) {
  const tally = voteTally(g);
  const rows = [...tally.entries()].sort((a, b) => b[1].n - a[1].n);
  const yet = g.players.filter((p) => p.alive && !p.vote);
  const name = (key: string) => (key === 'skip' ? 'Nobody today' : (g.players.find((p) => p.key === key)?.name ?? 'Someone'));
  return (
    <Panel
      title={<span className="text-xl">Who leaves town?</span>}
      icon={<Vote className="size-6 text-(--mafia)" />}
      action={<span className="text-muted-foreground">{g.settings.vote === 'majority' ? `${needed(g)} to go` : 'Most votes goes'}</span>}
    >
      {g.closing && (
        <div className="bg-highlight text-highlight-foreground flex items-center justify-between gap-3 rounded-xl p-3" role="status">
          <span className="font-semibold">{g.waiting === 0 ? 'All votes are in. Last chance to switch…' : 'The vote is closing. Last chance to vote…'}</span>
          <Countdown timeLeft={g.timeLeft} stamp={stamp} urgentAt={10} />
        </div>
      )}
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-lg">No votes yet. Talk it over, then vote on your phone.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {rows.map(([key, t]) => (
            <li key={key} className="flex items-center gap-3 text-lg">
              <span className="min-w-0 flex-1 truncate font-semibold">{name(key)}</span>
              <span className="flex -space-x-1.5">
                {t.voters.map((v) => (
                  <Avatar key={v.key} name={v.name} src={v.picture} className="ring-card size-6 ring-2" />
                ))}
              </span>
              <span className="font-heading w-8 text-right text-2xl font-bold tabular-nums">{t.n}</span>
            </li>
          ))}
        </ul>
      )}
      {yet.length > 0 && <p className="text-muted-foreground">Still to vote: {yet.map((p) => p.name).join(', ')}</p>}
    </Panel>
  );
}

/** Everyone who's gone, in the order they went, with what the town learned about them. */
function Graveyard({ g }: { g: GameView }) {
  const dead = g.players.filter((p) => !p.alive && p.died).sort((a, b) => a.died!.day - b.died!.day);
  if (!dead.length) return null;
  return (
    <Panel title={<span className="text-xl">The graveyard</span>} icon={<Skull className="text-muted-foreground size-5" />}>
      <ul className="flex flex-col gap-2">
        {dead.map((p) => (
          <li key={p.key} className="flex items-center gap-3">
            <Face p={p} className="size-9" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-semibold">{p.name}</span>
              <span className="text-muted-foreground text-sm">
                {DEATH_WORDS[p.died!.how]} {p.died!.day}
              </span>
            </span>
            {p.role ? <RoleBadge role={p.role} /> : p.team ? <TeamBadge team={p.team} /> : <span className="text-muted-foreground text-sm">Secret</span>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
