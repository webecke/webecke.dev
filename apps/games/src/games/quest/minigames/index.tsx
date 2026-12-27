/**
 * Every Quest minigame's screens, by id: a small icon for its intro card, and its phone
 * and TV screens, each minigame its own download, fetched when Quest picks it (the intro
 * card gives it time to arrive). The ids are the rules' (shared/quest/minigames/index.ts),
 * so TypeScript checks none is missing.
 */
import { cn } from '@webecke/ui';
import { checkBuild, needsNewerBuild } from '../../../build';
import { Gamepad2, Timer, Zap } from 'lucide-react';
import { useEffect, useId, useState, type ComponentType } from 'react';
import type { MinigameId } from '../../../../shared/quest/minigames/index';
import { BuzzyBeeIcon } from '../../buzzybee/BuzzyBeeIcon';
import { Connect4Icon } from '../../connect4/Connect4Icon';
import { CopycatIcon } from './copycat-art';
import { DashIcon } from '../../dash/Sprites';
import { DotsIcon } from '../../dots/DotsIcon';
import { FillerIcon } from '../../filler/FillerIcon';
import { MakiIcon } from '../../maki/Sushi';
import { NinefoldIcon } from '../../ninefold/art';
import { ParryIcon } from '../../parry/ParryIcon';
import { SlingerIcon } from '../../slinger/SlingerIcon';
import { StarsliceIcon } from '../../starslice/art';
import { TackIcon } from '../../tack/TackIcon';
import { TilesIcon } from '../../tiles/TilesIcon';
import { TurkeyTrotIcon } from '../../turkeytrot/TurkeyTrotIcon';
import { WaddleIcon } from '../../waddle/WaddleIcon';
import { WordwoodIcon } from '../../wordwood/art';
import { FlockIcon } from './flock-art';
import { BillyIcon } from './billy-art';
import { GiantIcon } from './giant-art';
import { HerdIcon } from './herd-art';
import { MarbleJarIcon } from './marblejar-art';
import { RoundupIcon } from './roundup-art';
import { RpsIcon } from './rps-art';
import { SaucerIcon } from './saucer-art';
import { TrollBridgeIcon } from './trollbridge-art';
import { BoxDefs, BoxShadow, ClosedBody } from '../box';
import { MarbleArt } from '../marbles';
import type { MinigameScreens } from './types';

export interface MinigameEntry {
  Icon: ComponentType<{ className?: string }>;
  load: () => Promise<{ default: MinigameScreens }>;
}

export const MINIGAME_SCREENS: Record<MinigameId, MinigameEntry> = {
  quickdraw: { Icon: ({ className }) => <Zap className={className} aria-hidden />, load: () => import('./quickdraw') },
  connect4: { Icon: Connect4Icon, load: () => import('./connect4') },
  dots: { Icon: DotsIcon, load: () => import('./dots') },
  filler: { Icon: FillerIcon, load: () => import('./filler') },
  tack: { Icon: TackIcon, load: () => import('./tack') },
  tiles: { Icon: TilesIcon, load: () => import('./tiles') },
  waddles: { Icon: WaddleIcon, load: () => import('./waddles') },
  sudoku: { Icon: NinefoldIcon, load: () => import('./sudoku') },
  wordwood: { Icon: WordwoodIcon, load: () => import('./wordwood') },
  maki: { Icon: MakiIcon, load: () => import('./maki') },
  dash: { Icon: DashIcon, load: () => import('./dash') },
  parry: { Icon: ParryIcon, load: () => import('./parry') },
  slinger: { Icon: SlingerIcon, load: () => import('./slinger') },
  buzzybee: { Icon: BuzzyBeeIcon, load: () => import('./buzzybee') },
  turkeytrot: { Icon: TurkeyTrotIcon, load: () => import('./turkeytrot') },
  starslice: { Icon: StarsliceIcon, load: () => import('./starslice') },
  stopclock: { Icon: ({ className }) => <Timer className={className} aria-hidden />, load: () => import('./stopclock') },
  flock: { Icon: FlockIcon, load: () => import('./flock') },
  followbox: { Icon: FollowBoxIcon, load: () => import('./followbox') },
  copycat: { Icon: CopycatIcon, load: () => import('./copycat') },
  rps: { Icon: RpsIcon, load: () => import('./rps') },
  trollbridge: { Icon: TrollBridgeIcon, load: () => import('./trollbridge') },
  saucer: { Icon: SaucerIcon, load: () => import('./saucer') },
  herd: { Icon: HerdIcon, load: () => import('./herd') },
  giant: { Icon: GiantIcon, load: () => import('./giant') },
  billy: { Icon: BillyIcon, load: () => import('./billy') },
  roundup: { Icon: RoundupIcon, load: () => import('./roundup') },
  marblejar: { Icon: MarbleJarIcon, load: () => import('./marblejar') },
};

/** Follow the Box's icon: a Box with the marble rolling out from under it. One picture, so it sizes like the others. */
function FollowBoxIcon({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="2 20 204 176" className={cn('block', className)} aria-hidden>
      <BoxDefs id={id} />
      <BoxShadow id={id} />
      <g transform="translate(-10 0) scale(0.95)">
        <ClosedBody id={id} />
      </g>
      <g transform="translate(128 112) scale(1.1)">
        <MarbleArt id={`${id}-m`} />
      </g>
    </svg>
  );
}

/**
 * A minigame's icon. One this page doesn't know (the server is a newer build) gets a plain
 * one; loading its screens reloads the page onto the new build.
 */
export function minigameIcon(id: MinigameId): MinigameEntry['Icon'] {
  return MINIGAME_SCREENS[id]?.Icon ?? PlainIcon;
}
const PlainIcon: MinigameEntry['Icon'] = ({ className }) => <Gamepad2 className={className} aria-hidden />;

const loaded = new Map<MinigameId, MinigameScreens>();
const loading = new Map<MinigameId, Promise<MinigameScreens>>();

/** Starts a minigame's screens downloading (once), and says when they're here. */
export function loadMinigame(id: MinigameId): Promise<MinigameScreens> {
  let p = loading.get(id);
  if (!p) {
    // A minigame this page doesn't know is from a newer build: reload onto it (src/build.ts).
    if (!MINIGAME_SCREENS[id]) {
      needsNewerBuild();
      return Promise.reject(new Error(`No screens for ${id}`));
    }
    p = MINIGAME_SCREENS[id].load().then((m) => (loaded.set(id, m.default), m.default));
    // A flaky connection (the next ask tries again), or a deploy took the old file away.
    p.catch(() => {
      loading.delete(id);
      void checkBuild(true);
    });
    loading.set(id, p);
  }
  return p;
}

/** A minigame's screens, or null while they download. */
export function useMinigameScreens(id: MinigameId): MinigameScreens | null {
  const [, setTick] = useState(0);
  const screens = loaded.get(id) ?? null;
  useEffect(() => {
    if (screens) return;
    let on = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tryLoad = () =>
      loadMinigame(id).then(
        () => on && setTick((n) => n + 1),
        () => void (timer = setTimeout(() => on && tryLoad(), 1500)),
      );
    tryLoad();
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [id, screens]);
  return screens;
}
