/**
 * The board (games, teams, everyone's picks) for the whole page, from GET /api/board,
 * plus the helpers every screen uses.
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { allAround, byId, standings, type AllAroundRow, type GameMap, type StandingRow } from '../shared/scoring';
import { CONTEST_IDS } from '../shared/contests';
import type { Board, ContestId, Game, Pick, PickView, Team } from '../shared/types';
import { isHidden } from '../shared/types';
import { api } from './api';

export interface BoardState {
  board: Board | null;
  error: string | null;
  /** Re-reads the board (after an admin change, say). */
  reload: () => Promise<void>;
  teams: Record<string, Team>;
  games: Game[];
  gameMap: GameMap;
  /** The signed-in person's own picks. */
  mine: Record<string, Pick>;
  savePick: (gameId: string, team: string, margin: number | null) => Promise<void>;
  undoSwap: (gameId: string) => Promise<void>;
  tables: Record<ContestId, StandingRow[]>;
  overall: AllAroundRow[];
  /** The board's clock: the server's time, moved along since it was read. */
  now: () => number;
}

const Ctx = createContext<BoardState | null>(null);

export function useBoard(): BoardState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useBoard outside BoardProvider');
  return v;
}

export function BoardProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useUser();
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [skew, setSkew] = useState(0);

  const reload = useCallback(async () => {
    try {
      const b = await api<Board>('/api/board');
      setSkew(Date.parse(b.now) - Date.now());
      setBoard(b);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    if (!loading) void reload();
  }, [loading, user?.id, reload]);

  // Scores move during games: look again every minute while one is on, and when the
  // page comes back into view.
  const anyLive = !!board?.games.some((g) => g.status === 'live' || (g.status === 'scheduled' && Date.parse(g.kickoff) < Date.now() + skew));
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && void reload();
    document.addEventListener('visibilitychange', onVisible);
    const timer = anyLive ? setInterval(() => document.visibilityState === 'visible' && void reload(), 60_000) : undefined;
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    };
  }, [anyLive, reload]);

  const value = useMemo<BoardState>(() => {
    const games = board?.games ?? [];
    const meId = board?.me?.id ?? null;
    const rawMine = (meId && board?.picks[meId]) || {};
    const mine = Object.fromEntries(Object.entries(rawMine).filter((e): e is [string, Pick] => !isHidden(e[1])));
    const tables = Object.fromEntries(CONTEST_IDS.map((c) => [c, standings(c, games, board?.picks ?? {})])) as Record<ContestId, StandingRow[]>;
    const setMine = (picks: Record<string, Pick>) =>
      setBoard((b) => (b && meId ? { ...b, picks: { ...b.picks, [meId]: picks as Record<string, PickView> } } : b));
    return {
      board,
      error,
      reload,
      teams: Object.fromEntries((board?.teams ?? []).map((t) => [t.id, t])),
      games,
      gameMap: byId(games),
      mine,
      tables,
      overall: allAround(tables),
      now: () => Date.now() + skew,
      savePick: async (gameId, team, margin) => {
        const r = await api<{ picks: Record<string, Pick> }>(`/api/picks/${gameId}`, { method: 'PUT', body: JSON.stringify({ team, margin }) });
        setMine(r.picks);
      },
      undoSwap: async (gameId) => {
        const r = await api<{ picks: Record<string, Pick> }>(`/api/picks/${gameId}/swap`, { method: 'DELETE' });
        setMine(r.picks);
      },
    };
  }, [board, error, reload, skew]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export interface PlayerInfo {
  name: string;
  picture: string | null;
}

/**
 * Names and goats for players. Signed-in people get them from the gate; people who
 * aren't signed in see "A player" (only signed-in people can look names up).
 * Imported entries nobody has claimed show the name typed on the old page.
 */
export function usePlayerNames(): { nameOf: (id: string) => PlayerInfo; namesHidden: boolean } {
  const { board } = useBoard();
  const signedIn = !!board?.me;
  const ids = useMemo(() => (signedIn ? (board?.players ?? []).filter((p) => !p.guestName).map((p) => p.id) : []), [board, signedIn]);
  const { people } = usePeople(ids);
  const guests = useMemo(() => new Map((board?.players ?? []).map((p) => [p.id, p.guestName])), [board]);
  const nameOf = useCallback(
    (id: string): PlayerInfo => {
      const guest = guests.get(id);
      if (guest) return { name: guest, picture: null };
      if (id === board?.me?.id) return { name: 'You', picture: people[id]?.picture ?? null };
      const p = people[id];
      if (p) return { name: p.name, picture: p.picture };
      return { name: signedIn ? 'Someone' : 'A player', picture: null };
    },
    [guests, people, board, signedIn],
  );
  return { nameOf, namesHidden: !signedIn && ids.length === 0 && (board?.players.some((p) => !p.guestName) ?? false) };
}

// ---------- formatting ----------

const kickFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

const shortFmt = new Intl.DateTimeFormat(undefined, { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export const kickoffText = (iso: string) => kickFmt.format(new Date(iso));
/** "12/31, 7:30 PM": for tight spots like bracket boxes. */
export const shortKickoffText = (iso: string) => shortFmt.format(new Date(iso));
export const dayText = (iso: string) => dayFmt.format(new Date(iso));

export function marginWords(m: number): string {
  if (m <= 3) return 'Nail-biter';
  if (m <= 7) return 'Close one';
  if (m <= 14) return 'Comfortable';
  if (m <= 24) return 'Big win';
  return 'Blowout';
}
