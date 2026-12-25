/**
 * The pages every table game has, built from the game's own board and words:
 *
 * - its front page (`TableHome`): New game, your tables, joining by a code, your record;
 * - starting a game, step by step (setup.tsx, /<game>/new…);
 * - a table online (`OnlineTable`, /<game>/<CODE>);
 * - against computer players on this phone (`ComputerTable`, /<game>/play/computer/<n>/<level>);
 * - friends passing one phone (`FriendsTable`, /<game>/play/friends/<n>), with a curtain
 *   between turns when moves are secret.
 *
 * A game's board takes the table as the person looking sees it and a way to move (absent
 * while they can't). `fresh` asks it to play the last turn's reveal as soon as it shows.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button, ButtonLink, buttonVariants, cn } from '@webecke/ui';
import { Play, Plus, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import type { ClientMessage, TableView } from '../../shared/table/online';
import type { TableGameId } from '../../shared/table/games';
import type { BotLevel } from '../../shared/table/rules';
import { CodeJoin } from '../components/CodeJoin';
import { WaitingToast } from '../components/WaitingToast';
import { EmoteBar, EmoteFloats } from '../emotes/Emotes';
import { trackPlay } from '../plays';
import { Link, navigate } from '../router';
import { Curtain, GameOver, LEVEL_NAMES, Lobby, Panel, RecordCard, TableActions, TableBar, TableCode, TableMissing, TablePage, YourTables } from './parts';
import { startLocal, useLocalTable, useOnlineTable, type LocalSeat } from './useTable';
import { friendsNames } from './setup';

export interface BoardProps<V = unknown, O = unknown> {
  t: TableView<V, O>;
  onMove?: (move: unknown) => void;
  /** When this view arrived: clocks count down from it. */
  stamp: number;
  fresh?: boolean;
}

export interface TableGameUi<V = unknown, O = unknown> {
  game: TableGameId;
  name: string;
  /** What the game calls one player (“wizard”, “gunner”). */
  player: string;
  Board: ComponentType<BoardProps<V, O>>;
  /** The host's settings in the lobby (read-only for everyone else when `set` is absent). */
  /** `inviting`: on the invite screen, where whoever is invited always goes first. */
  Settings?: ComponentType<{ options: O; set?: (o: O) => void; inviting?: boolean }>;
  /** The settings in a few words (“8 × 7 board · No clock”), for the invite screen. */
  brief: (options: O) => string;
  /** The clock waits for the first move, so an invited game can't run out before it's opened. */
  clockWaits?: boolean;
  HowTo: ComponentType<{ narrow?: boolean }>;
  /** Moves are secret until everyone's in: friends on one phone pass it behind a curtain. */
  secret: boolean;
  /** Fewest and most seats. */
  seats: [number, number];
  /** A game that always fills its seats: how many computer players one person gets. */
  computers?: number;
  /** A line about opening a table online. */
  online: string;
}

/** A game's front page: its own hero, New game (setup.tsx has the steps), your tables, joining by a code, your record and how to play. */
export function TableHome<V, O>({ ui, hero }: { ui: TableGameUi<V, O>; hero: ReactNode }) {
  const HowTo = ui.HowTo;
  return (
    <TablePage title={ui.name} back="/" backLabel="All games">
      {hero}
      <Link href={`/${ui.game}/new`} className={cn(buttonVariants({ size: 'lg' }), 'text-lg sm:self-start sm:px-12')}>
        <Plus /> New game
      </Link>
      <YourTables game={ui.game} />
      <div className="flex flex-col gap-4 md:flex-row [&>*]:flex-1">
        <Panel title="Join with a code" icon={<Users className="text-primary size-5" />}>
          <CodeJoin label="Table code" notFound="There’s no table with that code. Check it with whoever sent it." />
        </Panel>
        <RecordCard game={ui.game} />
      </div>
      <HowTo />
    </TablePage>
  );
}

/** A table online. */
export function OnlineTable<V, O>({ ui, code }: { ui: TableGameUi<V, O>; code: string }) {
  const { user, loading } = useUser();
  const h = useOnlineTable<V, O>(ui.game, code, loading ? undefined : (user?.id ?? ''));
  const t = h.table;
  const stamp = useMemo(() => (t ? Date.now() : 0), [t]);
  // A go for each person seated, when the host starts it or everyone asks for another
  // (the round goes up); watchers don't count. The key skips reconnects and reloads.
  const counts = !!t && t.you !== null && t.round > 0 && (t.phase === 'playing' || t.phase === 'over');
  const round = t?.round;
  useEffect(() => {
    if (counts) trackPlay(ui.game, `${code}:${round}`);
  }, [counts, ui.game, code, round]);
  const home = `/${ui.game}`;
  if (!t) return <TableMissing gone={h.gone} code={code} home={home} name={ui.name} />;
  const { Board, Settings, HowTo } = ui;
  const playing = (t.phase === 'playing' || t.phase === 'over') && !!t.state;
  return (
    <TablePage title={ui.name} back={home} backLabel={`Back to ${ui.name}`} action={playing && <TableActions t={t} connected={h.connected} send={h.send} />}>
      {h.error && <Alert variant="destructive"><AlertDescription>{h.error}</AlertDescription></Alert>}
      {t.phase === 'cancelled' && (
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <p className="text-lg">{t.hostName} closed this table.</p>
          <ButtonLink href={home}>Back to {ui.name}</ButtonLink>
        </div>
      )}
      {t.phase === 'lobby' && (
        <Lobby
          t={t}
          send={h.send}
          game={ui.game}
          settings={Settings ? <Settings options={t.options} set={t.host ? (options) => h.send({ t: 'options', options }) : undefined} /> : undefined}
          rules={<HowTo narrow />}
        />
      )}
      {playing && (
        <>
          <TableBar t={t}>
            {t.round > 1 && <span className="text-muted-foreground text-sm">Game {t.round}</span>}
          </TableBar>
          {t.phase === 'over' && (
            <GameOver
              t={t}
              send={h.send}
              emotes={
                t.you === null
                  ? undefined
                  : (buttons) => (
                      <EmoteBar emotes={h.emotes} you={t.you!} onEmote={(emote) => h.send({ t: 'emote', emote })} disabled={!h.connected}>
                        {buttons}
                      </EmoteBar>
                    )
              }
            />
          )}
          {t.phase === 'over' && <WaitingToast asked={t.you !== null && !!t.seats[t.you]?.again} names={t.seats.filter((s) => !s.bot && !s.again).map((s) => s.name)} />}
          <EmoteFloats emotes={h.emotes} who={(from) => t.seats[Number(from)] ?? null} left={t.seats.length === 2 ? (t.you ?? 0) : undefined} />
          <Board t={t} stamp={stamp} onMove={t.phase === 'playing' ? (move) => h.send({ t: 'move', move }) : undefined} />
          <TableCode code={code} />
        </>
      )}
    </TablePage>
  );
}

/** Against computer players, on this phone. */
export function ComputerTable<V, O>({ ui, foes, level }: { ui: TableGameUi<V, O>; foes: number; level: BotLevel }) {
  const make = useCallback(() => startLocal(ui.game, [{ person: 'You' }, ...Array.from({ length: foes }, (): LocalSeat => ({ bot: level }))]), [ui.game, foes, level]);
  const local = useLocalTable<V, O>(make);
  const t = local.viewAs(0);
  const [error, setError] = useState<string | null>(null);
  const stamp = useMemo(() => Date.now(), [local.data]);
  const send = (m: ClientMessage) => setError(local.sendAs(0, m));
  const { Board } = ui;
  return (
    <TablePage title={ui.name} back={`/${ui.game}`} backLabel={`Back to ${ui.name}`} action={<TableActions t={t} connected send={send} />}>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <TableBar t={t}>
        <span className="text-muted-foreground text-sm">Against the computer · {LEVEL_NAMES[level]}</span>
      </TableBar>
      {t.phase === 'over' && <GameOver t={t} onAgain={local.restart} />}
      <Board t={t} stamp={stamp} onMove={t.phase === 'playing' ? (move) => send({ t: 'move', move }) : undefined} />
    </TablePage>
  );
}

/** Friends passing one phone, by the names typed when they started (setup.tsx). */
export function FriendsTable<V, O>({ ui, players }: { ui: TableGameUi<V, O>; players: number }) {
  const [names] = useState(() => friendsNames(players, ui.player));
  return <FriendsGame ui={ui} names={names} onNew={() => navigate(`/${ui.game}/new/friends`)} />;
}

/**
 * The game on one phone. Secret moves: a curtain before each person's turn, and everyone
 * watches each turn's reveal together before the phone goes round again. Open moves: the
 * board shows whoever's turn it is, with no curtain.
 */
function FriendsGame<V, O>({ ui, names, onNew }: { ui: TableGameUi<V, O>; names: string[]; onNew: () => void }) {
  const make = useCallback(() => startLocal(ui.game, names.map((person): LocalSeat => ({ person }))), [ui.game, names]);
  const local = useLocalTable<V, O>(make);
  const everyone: TableView<V, O> = { ...local.viewAs(0), you: null };
  const next = everyone.seats.findIndex((s) => s.toAct);
  const [holding, setHolding] = useState<number | null>(null);
  // How many state changes everyone has seen together (for secret games: one per turn's reveal).
  const turns = turnCount(everyone);
  const [watched, setWatched] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const stamp = useMemo(() => Date.now(), [local.data]);
  const { Board } = ui;
  const page = (body: ReactNode) => (
    <TablePage title={`${ui.name} · on this phone`} back={`/${ui.game}`} backLabel={`Back to ${ui.name}`}>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {body}
    </TablePage>
  );
  const move = (seat: number) => (m: unknown) => {
    setError(local.sendAs(seat, { t: 'move', move: m }));
    if (ui.secret) setHolding(null);
  };
  if (everyone.phase === 'over')
    return page(
      <>
        <GameOver t={everyone} onAgain={() => (local.restart(), setWatched(0), setHolding(null))} />
        <Button variant="ghost" onClick={onNew}>
          {everyone.maxSeats > 2 ? 'Change who’s playing' : 'New game'}
        </Button>
        <Board t={everyone} stamp={stamp} fresh={turns > watched} />
      </>,
    );
  if (!ui.secret) return page(<Board t={local.viewAs(next)} stamp={stamp} onMove={move(next)} />);
  if (turns > watched)
    return page(
      <>
        <Button size="lg" onClick={() => (setWatched(turns), setHolding(null))}>
          <Play /> Next: pass to {names[next]}
        </Button>
        <Board t={everyone} stamp={stamp} fresh />
      </>,
    );
  if (holding !== next) return page(<Curtain name={names[next]!} onReady={() => setHolding(next)} />);
  return page(<Board t={local.viewAs(next)} stamp={stamp} onMove={move(next)} />);
}

/** How many turns have gone off: the game's own count (`turns`) if it keeps one, else the length of its log, which every secret-move game keeps. */
function turnCount(t: TableView): number {
  const s = t.state as { log?: unknown[]; turns?: number } | null;
  return s?.turns ?? s?.log?.length ?? 0;
}
