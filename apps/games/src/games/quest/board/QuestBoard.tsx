/**
 * A Quest board: the map's scene, its way between spaces and every space, in one `<svg>`
 * that fills its box at 16:9. Goat Mountain has its trail, Treasure Isles its sandy paths,
 * bridges and reef stones, Star Station its corridors. `children` draw on top in map units
 * (1600 × 900): the pieces and the Box go there, at `spaceXY(map, id)`; `under` draws
 * between the way and the spaces (a fork's arrows). `focus` points the camera: on the TV
 * it moves in on whoever's turn it is (`camera.ts`, `useCamera.ts`), and everything drawn
 * in map units moves with it.
 */
import { memo, type ReactNode } from 'react';
import { cn } from '@webecke/ui';
import { MAP_H, MAP_W, type MapId, type QuestMap } from '../../../../shared/quest/map';
import type { Shot } from './camera';
import { BoardIdsProvider, useNewBoardPrefix } from './ids';
import { IslesBackdrop } from './IslesBackdrop';
import { IslesRoute } from './IslesRoute';
import { MountainBackdrop } from './MountainBackdrop';
import { StationBackdrop } from './StationBackdrop';
import { StationCorridors } from './StationCorridors';
import { SpaceDefs, SpaceMark } from './SpaceMark';
import { BoardStyle } from './style';
import { Trail } from './Trail';
import { useCamera } from './useCamera';

const Spaces = memo(function Spaces({ map, highlight }: { map: QuestMap; highlight: string }) {
  const lit = new Set(highlight ? highlight.split(',').map(Number) : []);
  return (
    <g>
      {map.spaces.map((s) => (
        <SpaceMark key={s.id} space={s} highlight={lit.has(s.id)} theme={map.id} />
      ))}
    </g>
  );
});

/** Each map's scene and the way between its spaces. */
const SCENES: Record<MapId, (map: QuestMap) => ReactNode> = {
  mountain: (map) => (
    <>
      <MountainBackdrop />
      <Trail map={map} />
    </>
  ),
  isles: (map) => (
    <>
      <IslesBackdrop />
      <IslesRoute map={map} />
    </>
  ),
  station: (map) => (
    <>
      <StationBackdrop />
      <StationCorridors map={map} />
    </>
  ),
};

export function QuestBoard({
  map,
  children,
  highlight,
  under,
  focus,
  className,
}: {
  map: QuestMap;
  children?: ReactNode;
  /** Drawn on the way between spaces, under the spaces' tiles (a fork's arrows). */
  under?: ReactNode;
  /** Spaces to glow: where the piece can land. */
  highlight?: number[];
  /** What the camera shows (`camera.ts`); left out or null, the whole map. */
  focus?: Shot | null;
  className?: string;
}) {
  const prefix = useNewBoardPrefix();
  const camera = useCamera(focus ?? null);
  return (
    <svg
      viewBox={`0 0 ${MAP_W} ${MAP_H}`}
      preserveAspectRatio="xMidYMid meet"
      className={cn('block h-full w-full select-none', className)}
      role="img"
      aria-label={map.name}
    >
      <BoardIdsProvider value={prefix}>
        <defs>
          <SpaceDefs />
        </defs>
        <BoardStyle />
        <g ref={camera}>
          {SCENES[map.id](map)}
          {under}
          <Spaces map={map} highlight={(highlight ?? []).join(',')} />
          {children}
        </g>
      </BoardIdsProvider>
    </svg>
  );
}
