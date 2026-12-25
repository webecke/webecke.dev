/**
 * The pages every table game has, built from the game's own board and words:
 *
 * - its front page (`TableHome`): play the computer, friends on this phone, or online;
 * - a table online (`OnlineTable`, /<game>/<CODE>);
 * - against computer players on this phone (`ComputerTable`, /<game>/play/computer/<n>/<level>);
 * - friends passing one phone (`FriendsTable`, /<game>/play/friends/<n>), with a curtain
 *   between turns when moves are secret.
 *
 * A game's board takes the table as the person looking sees it and a way to move (absent
 * while they can't). `fresh` asks it to play the last turn's reveal as soon as it shows.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button, ButtonLink, Input, Label } from '@webecke/ui';
import { Bot, Play, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import type { ClientMessage, TableView } from '../../shared/table/online';
import type { TableGameId } from '../../shared/table/games';
import type { BotLevel } from '../../shared/table/rules';
import { trackPlay } from '../plays';
import { navigate } from '../router';
import { Curtain, GameOver, LEVEL_NAMES, Lobby, OnlinePanel, Panel, RecordCard, Segmented, TableActions, TableBar, TableCode, TableMissing, TablePage, YourTables } from './parts';
import { startLocal, useLocalTable, useOnlineTable, type LocalSeat } from './useTable';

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
  Settings?: ComponentType<{ options: O; set?: (o: O) => void }>;
  HowTo: ComponentType<{ narrow?: boolean }>;
  /** Moves are secret until everyone's in: friends on one phone pass it behind a curtain. */
  secret: boolean;
  /** Fewest and most seats. */
  seats: [number, number];
}

/** A game's front page: its own hero at the top, then the three ways to play, your tables, your record and how to play. */
export function TableHome<V, O>({ ui, hero, onlineBlurb }: { ui: TableGameUi<V, O>; hero: ReactNode; onlineBlurb: string }) {
  const [min, max] = ui.seats;
  const [foes, setFoes] = useState(1);
  const [level, setLevel] = useState<BotLevel>('medium');
  const [friends, setFriends] = useState(min);
  const HowTo = ui.HowTo;
  return (
    <TablePage title={ui.name} back="/" backLabel="All games">
      {hero}
      <div className="grid gap-4 md:grid-cols-3">
        <Panel title="Play the computer" icon={<Bot className="text-primary size-5" />}>
          {max > 2 && (
            <>
              <Label>Computer {ui.player}s</Label>
              <Segmented label={`How many computer ${ui.player}s`} value={foes} onChange={setFoes} options={Array.from({ length: max - 1 }, (_, i) => ({ value: i + 1, label: `${i + 1}` }))} />
            </>
          )}
          <Label>Level</Label>
          <Segmented label="Level" value={level} onChange={setLevel} options={(['easy', 'medium', 'hard'] as const).map((l) => ({ value: l, label: LEVEL_NAMES[l] }))} />
          <Button size="lg" onClick={() => navigate(`/${ui.game}/play/computer/${foes}/${level}`)}>
            <Play /> Start
          </Button>
        </Panel>
        <Panel title="Friends on this phone" icon={<Users className="text-primary size-5" />}>
          <p className="text-muted-foreground">{ui.secret ? 'Pass the phone round. Each move stays hidden until everyone’s in.' : 'Pass the phone round, taking turns.'}</p>
          {max > min && <Segmented label="How many players" value={friends} onChange={setFriends} options={Array.from({ length: max - min + 1 }, (_, i) => ({ value: min + i, label: `${min + i} players` }))} />}
          <Button size="lg" onClick={() => navigate(`/${ui.game}/play/friends/${friends}`)}>
            <Play /> Start
          </Button>
        </Panel>
        <OnlinePanel game={ui.game} blurb={onlineBlurb} maxSeats={max} />
      </div>
      <YourTables game={ui.game} />
      <RecordCard game={ui.game} />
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
          {t.phase === 'over' && <GameOver t={t} send={h.send} />}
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

/** Friends passing one phone: name everyone, then take turns. */
export function FriendsTable<V, O>({ ui, players }: { ui: TableGameUi<V, O>; players: number }) {
  const [names, setNames] = useState<string[] | null>(null);
  if (!names) return <NamePlayers ui={ui} players={players} onStart={setNames} />;
  return <FriendsGame key={names.join('|')} ui={ui} names={names} onNew={() => setNames(null)} />;
}

function NamePlayers<V, O>({ ui, players, onStart }: { ui: TableGameUi<V, O>; players: number; onStart: (names: string[]) => void }) {
  const label = ui.player[0]!.toUpperCase() + ui.player.slice(1);
  const [names, setNames] = useState(() => Array.from({ length: players }, (_, i) => `${label} ${i + 1}`));
  return (
    <TablePage title={`${ui.name} · on this phone`} back={`/${ui.game}`} backLabel={`Back to ${ui.name}`}>
      <Panel title="Who’s playing?" className="mx-auto w-full max-w-md">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            onStart(names.map((n, i) => n.trim().slice(0, 20) || `${label} ${i + 1}`));
          }}
        >
          {names.map((n, i) => (
            <div key={i} className="flex flex-col gap-1">
              <Label htmlFor={`p${i}`}>Player {i + 1}</Label>
              <Input id={`p${i}`} value={n} maxLength={20} onChange={(e) => setNames(names.map((x, k) => (k === i ? e.target.value : x)))} />
            </div>
          ))}
          <Button size="lg" type="submit">
            <Play /> Start
          </Button>
        </form>
      </Panel>
    </TablePage>
  );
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
          Change who’s playing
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

/** The routes every table game has, under /<game>/. */
export function tableRoute(path: string, game: string): { kind: 'home' } | { kind: 'table'; code: string } | { kind: 'computer'; foes: number; level: BotLevel } | { kind: 'friends'; players: number } | null {
  if (path === `/${game}`) return { kind: 'home' };
  const rest = path.startsWith(`/${game}/`) ? path.slice(game.length + 2) : null;
  if (rest === null) return null;
  const code = rest.match(/^((?:[B-DF-HJ-NP-TV-XZ]{2}){2,3})$/);
  if (code) return { kind: 'table', code: code[1]! };
  const computer = rest.match(/^play\/computer\/([1-3])\/(easy|medium|hard)$/);
  if (computer) return { kind: 'computer', foes: Number(computer[1]), level: computer[2] as BotLevel };
  const friends = rest.match(/^play\/friends\/([2-4])$/);
  if (friends) return { kind: 'friends', players: Number(friends[1]) };
  return null;
}
