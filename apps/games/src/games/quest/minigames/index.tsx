/**
 * Every Quest minigame's screens, by id: a small icon for its intro card, and its phone
 * and TV screens, each minigame its own download, fetched when Quest picks it (the intro
 * card gives it time to arrive). The ids are the rules' (shared/quest/minigames/index.ts),
 * so TypeScript checks none is missing.
 */
import { Radio, Zap } from 'lucide-react';
import { useEffect, useState, type ComponentType } from 'react';
import type { MinigameId } from '../../../../shared/quest/minigames/index';
import { BuzzyBeeIcon } from '../../buzzybee/BuzzyBeeIcon';
import { Connect4Icon } from '../../connect4/Connect4Icon';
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
import { WaddleIcon } from '../../waddle/WaddleIcon';
import { WordwoodIcon } from '../../wordwood/art';
import type { MinigameScreens } from './types';

export interface MinigameEntry {
  Icon: ComponentType<{ className?: string }>;
  load: () => Promise<{ default: MinigameScreens }>;
}

export const MINIGAME_SCREENS: Record<MinigameId, MinigameEntry> = {
  dial: { Icon: ({ className }) => <Radio className={className} aria-hidden />, load: () => import('./dial') },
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
  starslice: { Icon: StarsliceIcon, load: () => import('./starslice') },
};

const loaded = new Map<MinigameId, MinigameScreens>();
const loading = new Map<MinigameId, Promise<MinigameScreens>>();

/** Starts a minigame's screens downloading (once), and says when they're here. */
export function loadMinigame(id: MinigameId): Promise<MinigameScreens> {
  let p = loading.get(id);
  if (!p) {
    p = MINIGAME_SCREENS[id].load().then((m) => (loaded.set(id, m.default), m.default));
    // A flaky connection: the next ask tries again.
    p.catch(() => loading.delete(id));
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
