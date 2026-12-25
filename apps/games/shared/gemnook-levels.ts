/**
 * Gem Nook pictures: each digit is a socket's target color, `.` is empty space.
 * Starting gems are mixed from a seed so every level is the same every time, and
 * mixed by reversing legal moves so each one can be finished. The first 10 pictures
 * stay as they shipped. Later pictures are made from the level number, and there is
 * no last level.
 */
import { parsePicture, scrambleWithSolution, replay, startPlay, isWon, countsMatch, rng, type Level, type Move } from './gemnook';

interface Picture {
  name: string;
  traySize: number;
  seed: number;
  rounds: number;
  art: string[];
}

const PICTURES: Picture[] = [
  {
    name: 'Flower',
    traySize: 6,
    seed: 1101,
    rounds: 8,
    art: ['..111..', '.11111.', '1121211', '.11111.', '..111..', '...3...', '..333..'],
  },
  {
    name: 'House',
    traySize: 8,
    seed: 2202,
    rounds: 8,
    art: ['...2...', '..222..', '.22222.', '2222222', '.33333.', '.3.3.3.', '.33333.'],
  },
  {
    name: 'Fish',
    traySize: 8,
    seed: 3303,
    rounds: 8,
    art: ['..44...', '.4444..', '4444445', '.4444..', '..44.5.', '....55.', '.....5.'],
  },
  {
    name: 'Star',
    traySize: 10,
    seed: 4404,
    rounds: 12,
    art: ['...2...', '..212..', '2211122', '.21112.', '..2.2..', '.2...2.', '2.....2'],
  },
  {
    name: 'Tree',
    traySize: 10,
    seed: 5505,
    rounds: 10,
    art: ['...3...', '..353..', '.33333.', '3353533', '.33333.', '..333..', '...4...', '...4...', '..444..'],
  },
  {
    name: 'Heart',
    traySize: 10,
    seed: 6606,
    rounds: 12,
    art: ['.11.11.', '1121211', '1225221', '.12521.', '..151..', '...1...'],
  },
  {
    name: 'Boat',
    traySize: 12,
    seed: 7707,
    rounds: 12,
    art: ['...5...', '...2...', '..525..', '...5...', '4444444', '.44444.', '..444..'],
  },
  {
    name: 'Moon',
    traySize: 12,
    seed: 8808,
    rounds: 14,
    art: ['..222..', '.2662..', '2666..1', '2666...', '2666..1', '.2662..', '..222..'],
  },
  {
    name: 'Kite',
    traySize: 12,
    seed: 9909,
    rounds: 12,
    art: ['...6...', '..656..', '.65156.', '6656566', '.65156.', '..656..', '...6...', '...4...', '..4.4..'],
  },
  {
    name: 'Cup',
    traySize: 12,
    seed: 1010,
    rounds: 16,
    art: ['.11111.', '.1.3.1.', '.1...1.', '.11311.', '..111..', '...2...', '..242..', '.22222.'],
  },
];

function makeLevel(n: number, pic: Picture): Level & { solution: Move[] } {
  const parsed = parsePicture(pic.art);
  const base = { n, name: pic.name, rows: parsed.rows, cols: parsed.cols, traySize: pic.traySize, target: parsed.target };
  let built = scrambleWithSolution(base, pic.seed, pic.rounds);
  let level: Level & { solution: Move[] } = { ...base, start: built.start, solution: built.solution };
  const ok = (lv: Level & { solution: Move[] }) => {
    const end = replay(lv, lv.solution);
    return !!end && isWon(lv, end) && !isWon(lv, startPlay(lv)) && countsMatch(lv);
  };
  for (let extra = 1; extra < 40 && !ok(level); extra++) {
    built = scrambleWithSolution(base, pic.seed + extra * 97, pic.rounds + extra);
    level = { ...base, start: built.start, solution: built.solution };
  }
  return level;
}

const BUILT = PICTURES.map((pic, i) => makeLevel(i + 1, pic));
export const LEVELS: Level[] = BUILT.map(({ solution: _solution, ...level }) => level);
/** The first stretch of pictures, kept exactly as they shipped. */
export const LEVEL_COUNT = LEVELS.length;
export const FIRST_LEVELS = LEVEL_COUNT;
/** The highest level a link or a save will accept. */
export const MAX_LEVEL = 100_000;
/** How many pictures the home list shows at least, locked ones included. */
export const LEVELS_SHOWN = 24;
/** How many locked pictures ahead the list always shows. */
export const LEVELS_AHEAD = 8;

/** A level number the generator and the pages will accept. */
export const isLevelNumber = (n: number) => Number.isSafeInteger(n) && n >= 1 && n <= MAX_LEVEL;

const LATER_NAMES = ['Gem', 'Tile', 'Patch', 'Bloom', 'Nest', 'Shell', 'Lantern', 'Crown'] as const;
const laterBuilt = new Map<number, Level & { solution: Move[] }>();

/** A later picture, from its number: a small board of 2 to 4 colors. */
function laterPicture(n: number): Picture {
  const rand = rng(n * 9973 + 41);
  const rows = 7 + Math.floor(rand() * 3);
  const cols = 7;
  const colors = 2 + Math.min(2, Math.floor((n - LEVEL_COUNT) / 40) + Math.floor(rand() * 2));
  const art: string[] = [];
  for (let r = 0; r < rows; r++) {
    let line = '';
    for (let c = 0; c < cols; c++) {
      const edge = r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
      if (edge && rand() < 0.28) {
        line += '.';
        continue;
      }
      line += String(1 + Math.floor(rand() * colors));
    }
    art.push(line);
  }
  // Keep enough sockets that the picture isn't empty or a handful of gems.
  const sockets = art.join('').replace(/\./g, '').length;
  if (sockets < 12) {
    art[Math.floor(rows / 2)] = '1'.repeat(cols);
  }
  return {
    name: `${LATER_NAMES[(n - 1) % LATER_NAMES.length]} ${n}`,
    traySize: 8 + Math.floor(rand() * 5),
    seed: 1000 + n * 17,
    rounds: 10 + Math.min(8, Math.floor((n - LEVEL_COUNT) / 20)),
    art,
  };
}

function builtAt(n: number): (Level & { solution: Move[] }) | null {
  if (!isLevelNumber(n)) return null;
  if (n <= LEVEL_COUNT) return BUILT[n - 1] ?? null;
  const hit = laterBuilt.get(n);
  if (hit) return hit;
  const made = makeLevel(n, laterPicture(n));
  laterBuilt.set(n, made);
  return made;
}

export function levelAt(n: number): Level | null {
  const built = builtAt(n);
  if (!built) return null;
  const { solution: _solution, ...level } = built;
  return level;
}

/**
 * The last level number the home list shows: every picture up through the next one
 * you can play, then locked ones ahead, and at least LEVELS_SHOWN.
 */
export function levelsListed(next: number): number {
  const n = isLevelNumber(next) ? next : 1;
  return Math.min(MAX_LEVEL, Math.max(LEVELS_SHOWN, n + LEVELS_AHEAD));
}

/** A recorded way to finish level n, for tests. */
export function solutionAt(n: number): Move[] {
  return builtAt(n)?.solution ?? [];
}
