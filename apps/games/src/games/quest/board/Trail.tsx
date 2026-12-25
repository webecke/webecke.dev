/**
 * The trail between spaces: a dirt path with pale stepping stones down the middle. A
 * fork's steep way is grey rock cut into steps, so it reads as the hard climb.
 */
import { memo, useMemo } from 'react';
import type { QuestMap } from '../../../../shared/quest/map';
import { trailLegs } from './geometry';

export const Trail = memo(function Trail({ map }: { map: QuestMap }) {
  const legs = useMemo(() => trailLegs(map), [map]);
  const easy = legs.filter((l) => !l.steep);
  const steep = legs.filter((l) => l.steep);
  return (
    <g aria-hidden fill="none" strokeLinecap="round" strokeLinejoin="round">
      {/* Shadow and edge under every leg, so the legs join cleanly. */}
      <g stroke="#2a1830" strokeOpacity="0.28" strokeWidth="38" transform="translate(0 4)">
        {legs.map((l) => (
          <path key={l.from + '>' + l.to} d={l.d} />
        ))}
      </g>
      <g stroke="#6b4426" strokeWidth="32">
        {easy.map((l) => (
          <path key={l.from + '>' + l.to} d={l.d} />
        ))}
      </g>
      <g stroke="#4c3f4c" strokeWidth="32">
        {steep.map((l) => (
          <path key={l.from + '>' + l.to} d={l.d} />
        ))}
      </g>
      {/* The easy trail: packed dirt, a lighter middle and stepping stones. */}
      <g>
        {easy.map((l) => (
          <g key={l.from + '>' + l.to}>
            <path d={l.d} stroke="#d4a46a" strokeWidth="25" />
            <path d={l.d} stroke="#e8c48e" strokeWidth="13" />
            <path d={l.d} stroke="#fff1d2" strokeWidth="6.5" strokeDasharray="0.1 17" />
          </g>
        ))}
      </g>
      {/* The steep way: grey rock cut into steps. */}
      <g>
        {steep.map((l) => (
          <g key={l.from + '>' + l.to}>
            <path d={l.d} stroke="#a3959c" strokeWidth="25" />
            <path d={l.d} stroke="#5d4e5a" strokeWidth="25" strokeLinecap="butt" strokeDasharray="3.5 10.5" />
            <path d={l.d} stroke="#d8ccd0" strokeWidth="25" strokeLinecap="butt" strokeDasharray="0 3.5 1.6 8.9" />
          </g>
        ))}
      </g>
    </g>
  );
});
