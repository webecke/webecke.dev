/**
 * Puppy Patch progress on this phone (`games:puppatch:v2:progress`):
 * the highest unlocked level, stars and best score on each cleared level.
 * Sound stays under `games:puppatch:v1:sound`.
 */
import { isLevelNumber, starsFor } from '../../../shared/puppatch';

const KEY = 'games:puppatch:v2:progress';
const SOUND_KEY = 'games:puppatch:v1:sound';

export interface Progress {
  unlocked: number;
  stars: Record<string, 1 | 2 | 3>;
  scores: Record<string, number>;
}

const empty = (): Progress => ({ unlocked: 1, stars: {}, scores: {} });

function asStars(v: unknown): 1 | 2 | 3 | null {
  return v === 1 || v === 2 || v === 3 ? v : null;
}

export function loadProgress(): Progress {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    if (!raw) return empty();
    const data = JSON.parse(raw) as Partial<Progress>;
    const unlocked = Number(data.unlocked);
    const stars: Progress['stars'] = {};
    const scores: Progress['scores'] = {};
    if (data.stars && typeof data.stars === 'object') {
      for (const [k, v] of Object.entries(data.stars)) {
        const n = Number(k);
        const s = asStars(v);
        if (isLevelNumber(n) && s) stars[String(n)] = s;
      }
    }
    if (data.scores && typeof data.scores === 'object') {
      for (const [k, v] of Object.entries(data.scores)) {
        const n = Number(k);
        const score = Number(v);
        if (isLevelNumber(n) && Number.isFinite(score) && score >= 0) scores[String(n)] = Math.floor(score);
      }
    }
    return {
      unlocked: isLevelNumber(unlocked) ? unlocked : 1,
      stars,
      scores,
    };
  } catch {
    return empty();
  }
}

function saveProgress(p: Progress): Progress {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(p));
  } catch {
    // Private browsing: it plays, it just isn't kept.
  }
  return p;
}

export function isOpen(progress: Progress, level: number): boolean {
  return isLevelNumber(level) && level <= progress.unlocked;
}

export function nextLevel(progress: Progress): number {
  return progress.unlocked;
}

export function recordClear(level: number, hp: number, score: number): Progress {
  const cur = loadProgress();
  const stars = starsFor(hp);
  const key = String(level);
  const prevStars = cur.stars[key] ?? 0;
  const prevScore = cur.scores[key] ?? 0;
  const next: Progress = {
    unlocked: Math.max(cur.unlocked, level + 1),
    stars: { ...cur.stars, [key]: (Math.max(prevStars, stars) as 1 | 2 | 3) },
    scores: { ...cur.scores, [key]: Math.max(prevScore, Math.floor(score)) },
  };
  return saveProgress(next);
}

export function loadSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function saveSound(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
  } catch {
    // It just won't remember.
  }
}
