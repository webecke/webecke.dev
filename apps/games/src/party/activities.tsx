/**
 * Each game's screens in a Webecke Party room (`ActivityScreens`, in `screens/<id>.tsx`):
 * its banner, settings, phone and TV screens, and its settings' rules. Each game's are
 * their own download, fetched when the host picks it (`useScreens`), so they're usually
 * here before it starts; until then the pages show its card (shelf.ts). A phone downloads
 * only the games it plays. A new game adds its card there and its screens here, or
 * typecheck fails.
 */
import { checkBuild, needsNewerBuild } from '../build';
import { useEffect, useState, type ReactNode } from 'react';
import type { Activity } from '../../shared/party/activity';
import type { ActivityId } from '../../shared/party/activities';
import type { ClientMessage as RoomMessage, RoomView } from '../../shared/party/online';
import type { StreamPort } from './stream';
import type { MusicCue, MusicPick } from '../music/tracks';

export interface ActivityScreens {
  /** Its settings' rules, as the game's activity has them. */
  settings: Activity<unknown, unknown, unknown>['settings'];
  /** Its banner, as on its own front page: shown once it's picked. `tv` is the big-screen size. */
  Banner(props: { tv?: boolean }): ReactNode;
  Settings(props: { settings: unknown; players: number; onChange: (s: unknown) => void; disabled?: boolean }): ReactNode;
  /**
   * The game on a phone. `room.runner` says this page runs it (a game on a page): its
   * messages go as `{ t: 'run', m }`. `stream` sends and hears stream messages.
   */
  /** `error` is the room's last refusal, for a game that covers the room's page (where it shows otherwise). */
  Phone(props: { view: unknown; room: RoomView; send: (m: RoomMessage) => void; stream: StreamPort; disabled: boolean; error?: string | null }): ReactNode;
  /** The game on the TV. The lead TV (`room.runner`) runs a game on the TV, sending `{ t: 'run', m }` and stream messages. */
  Tv(props: { view: unknown; room: RoomView; connected: boolean; corner: ReactNode; send: (m: RoomMessage) => void; stream: StreamPort }): ReactNode;
  /**
   * The music its TV plays (src/music/), from the game's view: a cue, or null for none.
   * `soon`: songs to load early. Left out, the game plays no music (only Quest has some yet).
   */
  music?(view: unknown): { pick: MusicPick | null; soon?: MusicCue[] };
  /** For a game whose finale keeps the winner till last: how long phones wait to say who won while a TV shows it, in ms. */
  finaleMs?(view: unknown): number;
}

/** Each game's screens, as their own download. */
export const SCREENS: Record<ActivityId, () => Promise<{ default: ActivityScreens }>> = {
  tuned: () => import('./screens/tuned'),
  mafia: () => import('./screens/mafia'),
  undertow: () => import('./screens/undertow'),
  royale: () => import('./screens/royale'),
  quips: () => import('./screens/quips'),
  conartists: () => import('./screens/conartists'),
  rangriot: () => import('./screens/rangriot'),
  solnox: () => import('./screens/solnox'),
  bannerfall: () => import('./screens/bannerfall'),
  quest: () => import('./screens/quest'),
};

const loaded = new Map<ActivityId, ActivityScreens>();
const loading = new Map<ActivityId, Promise<ActivityScreens>>();

/** Fetches a game's screens (once), and keeps them. */
export function loadScreens(id: ActivityId): Promise<ActivityScreens> {
  let p = loading.get(id);
  if (!p) {
    // A game this page doesn't know is from a newer build: reload onto it (src/build.ts).
    if (!SCREENS[id]) {
      needsNewerBuild();
      return Promise.reject(new Error(`No screens for ${id}`));
    }
    p = SCREENS[id]().then(
      (m) => (loaded.set(id, m.default), m.default),
      (e: unknown) => {
        // A failed download: no signal (tried again), or a deploy took the old file away.
        loading.delete(id);
        void checkBuild(true);
        throw e;
      },
    );
    loading.set(id, p);
  }
  return p;
}

/**
 * A game's screens, or null while they download (fetching them if they aren't here yet).
 * Null for no game. A download that fails is tried again every few seconds.
 */
export function useScreens(id: ActivityId | null): ActivityScreens | null {
  const [, bump] = useState(0);
  const here = id ? (loaded.get(id) ?? null) : null;
  useEffect(() => {
    if (!id || loaded.has(id)) return;
    let live = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const fetch = () =>
      loadScreens(id).then(
        () => live && bump((n) => n + 1),
        () => {
          if (live) retry = setTimeout(fetch, 3000);
        },
      );
    void fetch();
    return () => {
      live = false;
      clearTimeout(retry);
    };
  }, [id]);
  return here;
}
