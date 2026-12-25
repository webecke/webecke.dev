/**
 * Star Station's corridors between spaces: straight steel tubes with a grated floor, a
 * light strip down each side and glowing arrows, since every corridor runs one way.
 * Each airlock where corridors meet gets a hatch ring with hazard stripes, and each room
 * (a Box spot) a round deck with a beam ring.
 */
import { memo, useMemo } from 'react';
import type { QuestMap } from '../../../../shared/quest/map';
import { STATION_X, STATION_Y } from './StationBackdrop';

interface Leg {
  from: number;
  to: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const StationCorridors = memo(function StationCorridors({ map }: { map: QuestMap }) {
  const legs = useMemo<Leg[]>(
    () => map.spaces.flatMap((a) => a.next.map((to) => ({ from: a.id, to, x1: a.x, y1: a.y, x2: map.spaces[to]!.x, y2: map.spaces[to]!.y }))),
    [map],
  );
  const airlocks = map.spaces.filter((s) => (STATION_X as readonly number[]).includes(s.x) && (STATION_Y as readonly number[]).includes(s.y));
  const d = (l: Leg) => `M${l.x1} ${l.y1}L${l.x2} ${l.y2}`;
  const key = (l: Leg) => l.from + '>' + l.to;
  /** A line `off` to one side of a leg. */
  const side = (l: Leg, off: number) => {
    const len = Math.hypot(l.x2 - l.x1, l.y2 - l.y1) || 1;
    const nx = (-(l.y2 - l.y1) / len) * off;
    const ny = ((l.x2 - l.x1) / len) * off;
    return `M${l.x1 + nx} ${l.y1 + ny}L${l.x2 + nx} ${l.y2 + ny}`;
  };
  const arrow = (l: Leg) => {
    const ang = (Math.atan2(l.y2 - l.y1, l.x2 - l.x1) * 180) / Math.PI;
    return `translate(${(l.x1 + l.x2) / 2} ${(l.y1 + l.y2) / 2}) rotate(${Math.round(ang)})`;
  };
  return (
    <g aria-hidden fill="none">
      <g stroke="#000" strokeOpacity="0.45" strokeWidth="60" strokeLinecap="round" transform="translate(0 6)">
        {legs.map((l) => (
          <path key={key(l)} d={d(l)} />
        ))}
      </g>
      <g stroke="#2a3446" strokeWidth="54" strokeLinecap="round">
        {legs.map((l) => (
          <path key={key(l)} d={d(l)} />
        ))}
      </g>
      <g stroke="#8a9ab2" strokeWidth="48" strokeLinecap="round">
        {legs.map((l) => (
          <path key={key(l)} d={d(l)} />
        ))}
      </g>
      <g stroke="#1b2434" strokeWidth="36" strokeLinecap="square">
        {legs.map((l) => (
          <path key={key(l)} d={d(l)} />
        ))}
      </g>
      {/* The grated floor. */}
      <g stroke="#2d3a52" strokeWidth="30" strokeDasharray="3 7">
        {legs.map((l) => (
          <path key={key(l)} d={d(l)} />
        ))}
      </g>
      {/* Light strips down both sides. */}
      <g stroke="#38bdf8" strokeWidth="2.4" strokeOpacity="0.85">
        {legs.map((l) => (
          <g key={key(l)}>
            <path d={side(l, 15)} />
            <path d={side(l, -15)} />
          </g>
        ))}
      </g>
      {/* Hatches where corridors meet, rooms bigger. */}
      {airlocks.map((s) => {
        const room = s.kind === 'boxspot';
        const r = room ? 60 : 46;
        return (
          <g key={s.id} transform={`translate(${s.x} ${s.y})`}>
            <circle r={r + 4} fill="#000" opacity="0.4" transform="translate(0 5)" />
            <circle r={r} fill="#56657e" stroke="#1d2737" strokeWidth="2.4" />
            <circle r={r - 6} fill="none" stroke="#facc15" strokeWidth="7" strokeDasharray="9 9" />
            <circle r={r - 6} fill="none" stroke="#111827" strokeWidth="7" strokeDasharray="9 9" strokeDashoffset="9" />
            <circle r={r - 11} fill="#2a3446" />
            {room && <circle r={r - 2} fill="none" stroke="#7ee7ff" strokeWidth="2.4" className="qb-glow" />}
          </g>
        );
      })}
      {/* Arrows: the way each corridor runs. */}
      <g fill="#7ee7ff" stroke="#0c4a6e" strokeWidth="1.6" strokeLinejoin="round" className="qb-glow">
        {legs.map((l) => (
          <path key={key(l)} d="M-9 -9L3 0L-9 9H-3L9 0L-3 -9Z" transform={arrow(l)} />
        ))}
      </g>
    </g>
  );
});
