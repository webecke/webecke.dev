/**
 * Star Slice Race on the phones (shared/quest/minigames/starslice.ts): Star Slice's own sky
 * (src/games/starslice/PlayField.tsx, with its rules), one level's, from the race's seed.
 * It's played endless (past the level's target) and with a steady sky, so everyone gets
 * the same stars in the same order however they slice.
 */
import { useState } from 'react';
import { FIELD_H, FIELD_W } from '../../../../shared/starslice/game';
import { HEARTS } from '../../../../shared/starslice/levels';
import { STARSLICE_LEVEL, STARSLICE_OPTIONS } from '../../../../shared/quest/minigames/starslice';
import { PlayField } from '../../starslice/PlayField';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, type ScoreRunProps } from '../kits/race';
import { RunHud } from './hud';

function Run({ seed, playing, onScore, onOut }: ScoreRunProps) {
  const [hearts, setHearts] = useState(HEARTS);
  return (
    <div className="mx-auto" style={{ width: `min(100%, calc((100svh - 18rem) * ${FIELD_W} / ${FIELD_H}))` }}>
      <div className="relative w-full rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)]" style={{ aspectRatio: `${FIELD_W} / ${FIELD_H}` }}>
        <RunHud hearts={hearts} max={HEARTS} />
        <PlayField
          key={seed}
          level={STARSLICE_LEVEL}
          seed={seed}
          paused={!playing}
          options={STARSLICE_OPTIONS}
          onHud={(hud) => {
            if (hud.hearts < hearts) haptic(hud.hearts === 0 ? 'buzz' : 'tick');
            setHearts(hud.hearts);
            onScore(hud.sliced);
          }}
          onEnd={(outcome) => {
            if (outcome === 'lost') onOut();
          }}
        />
      </div>
    </div>
  );
}

export default scoreRaceScreens({ Run, unit: 'stars' });
