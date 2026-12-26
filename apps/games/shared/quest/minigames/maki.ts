/**
 * Maki Loop as a puzzle race (docs/quest.md, "Minigames"): everyone gets the same small
 * level, made from the race's seed by Maki Loop's own maker (shared/maki.ts): about level
 * 3, 4 kinds of sushi on an oval belt with 4 seats, one the computer player can clear. The
 * answer is the taps (`Tap`: tick and box), and the rules' own `replay` checks they clear it.
 */
import { makeLevel, replay, type Level, type Recipe, type Tap } from '../../maki';
import { puzzleRace } from '../kits/race';

export const MAKI_RACE: Recipe = { kinds: 4, spare: 1, capacity: 4, spread: 'full', shape: 'oval' };

/** More taps or ticks than a race could take: a longer answer is junk. */
const MOST_TAPS = 1_000;
const MOST_TICKS = 20_000;

/** The race's level from its seed: the same on every phone and the server. */
export const makiRaceLevel = (seed: number): Level => makeLevel(MAKI_RACE, `quest:${seed}`);

export const maki = puzzleRace<Level, Tap[]>({
  id: 'maki',
  name: 'Maki Race',
  how: 'Sort the sushi: 4 of a kind close a box. Close every box first to win.',
  controls: 'Tap a box to send its last piece round the belt',
  tips: [
    'Everyone gets the same level. First to clear it wins.',
    'Use the spare box to hold a piece you don’t need yet.',
    'Look a few pieces ahead before you tap.',
    'The others place in the order they finish.',
  ],
  runMs: 150_000,
  make: makiRaceLevel,
  parseAnswer(raw) {
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > MOST_TAPS) return null;
    let last = 0;
    for (const t of raw) {
      if (!Array.isArray(t) || t.length !== 2) return null;
      const [tick, box] = t as unknown[];
      if (!Number.isInteger(tick) || !Number.isInteger(box) || (tick as number) < last || (tick as number) > MOST_TICKS || (box as number) < 0 || (box as number) >= MAKI_RACE.kinds + MAKI_RACE.spare + 1) return null;
      last = tick as number;
    }
    return raw as Tap[];
  },
  check: (level, taps) => taps.every(([, box]) => box < level.boxes.length) && replay(level, taps).status === 'won',
});
