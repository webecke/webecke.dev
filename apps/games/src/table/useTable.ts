/**
 * A table game's table, as a page sees it, online or on this phone, behind one interface:
 * the table as the person looking sees it, and a way to send it a message.
 *
 * - `useOnlineTable`: the table's Durable Object over a WebSocket (useLiveSocket).
 * - `useLocalTable`: the same rules (shared/table/table.ts) running in the page, for games
 *   against the computer or with friends passing one phone. Each person at a local table
 *   is a made-up `local:<n>` person, and the page says which seat it's showing.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ClientMessage, TableView } from '../../shared/table/online';
import { applyMessage, botName, createTable, nextAlarm, timeout, view, type Person, type TableData, type Seat } from '../../shared/table/table';
import type { TableGameId } from '../../shared/table/games';
import type { BotLevel } from '../../shared/table/rules';
import { trackPlay } from '../plays';
import { useEmotes, type Emotes } from '../emotes/Emotes';
import { useLiveSocket } from '../useLiveSocket';
import { useAskForTurns } from '../components/TurnPings';

export interface TableHandle<V = unknown, O = unknown> {
  table: TableView<V, O> | null;
  send: (m: ClientMessage) => void;
  /** The last thing the table refused, until the next change. */
  error: string | null;
  connected: boolean;
  gone: boolean;
  local: boolean;
  /** Everyone's reactions, once a game is over. */
  emotes: Emotes;
}

export function useOnlineTable<V, O>(game: TableGameId, code: string, signedInAs: string | undefined): TableHandle<V, O> {
  const emotes = useEmotes();
  const sock = useLiveSocket<TableView<V, O>, ClientMessage>(`/api/${game}/tables/${code}/socket`, signedInAs, emotes.onOther, { closeWhenHidden: true });
  const askForTurns = useAskForTurns();
  const { send: sendRaw } = sock;
  // A first move online is a tap on a game with other people: the moment to ask for turn notifications.
  const send = useCallback(
    (m: ClientMessage) => {
      if (m.t === 'move') askForTurns();
      sendRaw(m);
    },
    [askForTurns, sendRaw],
  );
  return { table: sock.game, send, error: sock.error, connected: sock.connected, gone: sock.gone, local: false, emotes };
}

/** Who sits at a local table: people passing the phone (by name), and computer players. */
export type LocalSeat = { person: string } | { bot: BotLevel };

const localPerson = (i: number, name: string): Person => ({ id: `local:${i}`, name, picture: null });

/** A fresh local table, its game already dealt. */
export function startLocal(game: TableGameId, seats: LocalSeat[], options?: unknown): TableData {
  const ctx = { now: Date.now(), rand: Math.random };
  const people = seats.flatMap((s, i) => ('person' in s ? [localPerson(i, s.person)] : []));
  const host = people[0] ?? localPerson(0, 'You');
  const fresh = createTable({ code: 'HERE', game, host, ctx, options });
  const all: Seat[] = seats.map((s, i) => ('person' in s ? { kind: 'person', person: localPerson(i, s.person) } : { kind: 'bot', name: '', level: s.bot }));
  // Bots get names the way an online table names them.
  const named = all.reduce<Seat[]>((acc, s) => [...acc, s.kind === 'bot' ? { ...s, name: botName(acc, s.level) } : s], []);
  const d = applyMessage({ ...fresh, seats: named }, host, { t: 'start' }, ctx);
  if ('error' in d) throw new Error(d.error);
  return d.data;
}

export interface LocalTable<V, O> {
  data: TableData;
  /** The table as `seat` sees it. */
  viewAs: (seat: number) => TableView<V, O>;
  sendAs: (seat: number, m: ClientMessage) => string | null;
  /** The people's seats, in order. */
  people: number[];
  restart: () => void;
}

/**
 * A table run in the page. `make` deals a fresh one (on first use and on restart). The
 * game's clock, if it has one, runs here too.
 */
export function useLocalTable<V, O>(make: () => TableData): LocalTable<V, O> {
  const [data, setData] = useState<TableData>(make);
  const makeRef = useRef(make);
  makeRef.current = make;

  // Every deal is a go: opening the page and Play again alike. A local table isn't saved,
  // so a reload deals a new one too. The key keeps StrictMode's second run from counting.
  useEffect(() => trackPlay(data.game, `local:${data.createdAt}`), [data.game, data.createdAt]);

  // The game's own clock.
  useEffect(() => {
    const at = nextAlarm(data);
    if (at === null) return;
    const t = setTimeout(() => {
      setData((d) => {
        const c = timeout(d, { now: Date.now(), rand: Math.random });
        return c && 'data' in c ? c.data : d;
      });
    }, Math.max(0, at - Date.now()));
    return () => clearTimeout(t);
  }, [data]);

  const people = useMemo(() => data.seats.flatMap((s, i) => (s.kind === 'person' ? [i] : [])), [data.seats]);
  const viewAs = useCallback((seat: number) => {
    const s = data.seats[seat];
    const id = s?.kind === 'person' ? s.person.id : null;
    return view(data, id, new Set(people.map((i) => (data.seats[i] as Extract<Seat, { kind: 'person' }>).person.id)), 0, Date.now()) as TableView<V, O>;
  }, [data, people]);
  const sendAs = useCallback(
    (seat: number, m: ClientMessage) => {
      const s = data.seats[seat];
      if (s?.kind !== 'person') return 'Nobody sits there.';
      const c = applyMessage(data, s.person, m, { now: Date.now(), rand: Math.random });
      if ('error' in c) return c.error;
      setData(c.data);
      return null;
    },
    [data],
  );
  const restart = useCallback(() => setData(makeRef.current()), []);
  return { data, viewAs, sendAs, people, restart };
}
