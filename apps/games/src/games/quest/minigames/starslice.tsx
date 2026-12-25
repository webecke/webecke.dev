/**
 * Star Slice Race on the phones (shared/quest/minigames/starslice.ts): Star Slice's own sky
 * (src/games/starslice/PlayField.tsx, with its rules), from the race's seed. It's played
 * endless, sudden death (one heart) and with a steady sky that speeds up as it goes, so
 * everyone gets the same stars in the same order however they slice.
 */
import { FIELD_H, FIELD_W } from '../../../../shared/starslice/game';
import { STARSLICE_LEVEL, STARSLICE_OPTIONS } from '../../../../shared/quest/minigames/starslice';
import { PlayField } from '../../starslice/PlayField';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, type ScoreRunProps } from '../kits/race';

function Run({ seed, playing, onScore, onOut }: ScoreRunProps) {
  return (
    <div className="mx-auto" style={{ width: `min(100%, calc((100svh - 18rem) * ${FIELD_W} / ${FIELD_H}))` }}>
      <div className="relative w-full rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)]" style={{ aspectRatio: `${FIELD_W} / ${FIELD_H}` }}>
        <PlayField
          key={seed}
          level={STARSLICE_LEVEL}
          seed={seed}
          paused={!playing}
          options={STARSLICE_OPTIONS}
          onHud={(hud) => {
            if (hud.hearts === 0) haptic('buzz');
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

export default scoreRaceScreens({ Run, unit: 'stars', clock: false, pack: true });
