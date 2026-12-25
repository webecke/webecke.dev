/**
 * A Quest board on Goat Mountain: the scene, the trail and every space, in one `<svg>`
 * that fills its box at 16:9. `children` draw on top in map units (1600 × 900): the
 * pieces and the Box go there, at `spaceXY(map, id)`.
 */
import { memo, type ReactNode } from 'react';
import { cn } from '@webecke/ui';
import { MAP_H, MAP_W, type QuestMap } from '../../../../shared/quest/map';
import { BoardIdsProvider, useNewBoardPrefix } from './ids';
import { MountainBackdrop } from './MountainBackdrop';
import { SpaceDefs, SpaceMark } from './SpaceMark';
import { BoardStyle } from './style';
import { Trail } from './Trail';

const Spaces = memo(function Spaces({ map, highlight }: { map: QuestMap; highlight: string }) {
  const lit = new Set(highlight ? highlight.split(',').map(Number) : []);
  return (
    <g>
      {map.spaces.map((s) => (
        <SpaceMark key={s.id} space={s} highlight={lit.has(s.id)} />
      ))}
    </g>
  );
});

export function MountainBoard({
  map,
  children,
  highlight,
  className,
}: {
  map: QuestMap;
  children?: ReactNode;
  /** Spaces to glow: where the piece can land. */
  highlight?: number[];
  className?: string;
}) {
  const prefix = useNewBoardPrefix();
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
        <MountainBackdrop />
        <Trail map={map} />
        <Spaces map={map} highlight={(highlight ?? []).join(',')} />
        {children}
      </BoardIdsProvider>
    </svg>
  );
}
