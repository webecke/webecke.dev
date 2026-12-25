/**
 * Treasure Isles' route between spaces: a sandy path across each island, a plank bridge
 * with rope rails over the water between islands, and stepping stones across the reef on
 * each fork's short cut. Little arrows on the bridges point the way round (clockwise).
 */
import { memo, useMemo } from 'react';
import type { QuestMap } from '../../../../shared/quest/map';
import { legPoint, trailLegs, type TrailLeg } from './geometry';
import { ISLES_ISLAND_OF } from './IslesBackdrop';

/** A small arrow halfway along a leg, pointing the way. */
export function legArrow(leg: TrailLeg, at = 0.5): string {
  const p = legPoint(leg, at);
  const a = legPoint(leg, at - 0.04);
  const b = legPoint(leg, at + 0.04);
  const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return `translate(${Math.round(p.x * 10) / 10} ${Math.round(p.y * 10) / 10}) rotate(${Math.round(ang)})`;
}

export const IslesRoute = memo(function IslesRoute({ map }: { map: QuestMap }) {
  const legs = useMemo(() => trailLegs(map), [map]);
  const reef = legs.filter((l) => l.steep);
  const bridge = legs.filter((l) => !l.steep && ISLES_ISLAND_OF[l.from] !== ISLES_ISLAND_OF[l.to]);
  const sand = legs.filter((l) => !l.steep && ISLES_ISLAND_OF[l.from] === ISLES_ISLAND_OF[l.to]);
  const key = (l: TrailLeg) => l.from + '>' + l.to;
  return (
    <g aria-hidden fill="none" strokeLinecap="round" strokeLinejoin="round">
      {/* Shadows on the water under the bridges and stones. */}
      <g stroke="#06324d" strokeOpacity="0.3" strokeWidth="36" transform="translate(0 6)">
        {[...bridge, ...reef].map((l) => (
          <path key={key(l)} d={l.d} />
        ))}
      </g>
      {/* The sandy path on the islands. */}
      <g>
        {sand.map((l) => (
          <g key={key(l)}>
            <path d={l.d} stroke="#c9944e" strokeWidth="32" />
            <path d={l.d} stroke="#f0cf8e" strokeWidth="24" />
            <path d={l.d} stroke="#b98445" strokeWidth="4" strokeDasharray="0.1 14" strokeOpacity="0.7" />
          </g>
        ))}
      </g>
      {/* Plank bridges: rope rails, then planks with gaps. */}
      <g>
        {bridge.map((l) => (
          <g key={key(l)}>
            <path d={l.d} stroke="#3b220e" strokeWidth="34" />
            <path d={l.d} stroke="#e8d3a8" strokeWidth="29" />
            <path d={l.d} stroke="#9a6233" strokeWidth="25" strokeLinecap="butt" strokeDasharray="8 3" />
            <path d={l.d} stroke="#c48a52" strokeWidth="25" strokeLinecap="butt" strokeDasharray="0 1 3 7" strokeOpacity="0.6" />
          </g>
        ))}
      </g>
      {/* Stepping stones across the reef. */}
      <g>
        {reef.map((l) => (
          <g key={key(l)}>
            <path d={l.d} stroke="#4a5568" strokeWidth="30" strokeDasharray="0.1 19" />
            <path d={l.d} stroke="#a7a0b4" strokeWidth="25" strokeDasharray="0.1 19" />
            <path d={l.d} stroke="#e7e2ee" strokeWidth="11" strokeDasharray="0.1 19" transform="translate(-2 -3)" />
          </g>
        ))}
      </g>
      {/* Which way round. */}
      <g fill="#fff" stroke="#3b220e" strokeWidth="2">
        {bridge.map((l) => (
          <path key={key(l)} d="M-6 -7L5 0L-6 7Z" transform={legArrow(l)} />
        ))}
      </g>
    </g>
  );
});
