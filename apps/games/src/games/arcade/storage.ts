/**
 * What the arcade games keep on this phone (localStorage, keys start `games:<game>:v1:`):
 * your best run (`best`) and whether you've seen how to play (`seen`). Finished runs
 * waiting to go to the leaderboards are in the outbox (`runs(game)`). The leaderboards
 * keep only your best run of each day, so only the best waiting run of each day is kept
 * there too.
 */
import type { ArcadeGame, ArcadeReport } from '../../../shared/arcade';
import { keysStartingWith, waiting, type Waiting } from '../../waiting';

export interface Best {
  score: number;
  reached: number;
}

const prefix = (game: ArcadeGame) => `games:${game}:v1:`;

export function loadBest(game: ArcadeGame): Best | null {
  const b = read<Partial<Best>>(game, 'best');
  return b && typeof b.score === 'number' && typeof b.reached === 'number' ? { score: b.score, reached: b.reached } : null;
}

/** Saves the run if it's your best yet; true if it was. */
export function saveIfBest(game: ArcadeGame, run: Best): boolean {
  const best = loadBest(game);
  if (best && best.score >= run.score) return false;
  write(game, 'best', run);
  return true;
}

export function loadSeen(game: ArcadeGame): boolean {
  return read<boolean>(game, 'seen') === true;
}

export function saveSeen(game: ArcadeGame) {
  write(game, 'seen', true);
}

const isReport = (v: unknown): v is ArcadeReport => {
  const r = v as Partial<ArcadeReport> | null;
  return !!r && typeof r.game === 'string' && typeof r.day === 'string' && typeof r.score === 'number';
};

const queues = new Map<ArcadeGame, Waiting<ArcadeReport>>();

/**
 * A game's finished runs waiting for the leaderboards, one a day (the day's best), each
 * stamped with whoever played it (src/waiting.ts). They used to wait under `unsent:<day>`.
 */
export function runs(game: ArcadeGame): Waiting<ArcadeReport> {
  let q = queues.get(game);
  if (!q) {
    q = waiting<ArcadeReport>(`${game}-runs`, {
      isBody: isReport,
      moveOld(add) {
        for (const key of keysStartingWith(`${prefix(game)}unsent:`)) {
          const r = read<unknown>(game, key.slice(prefix(game).length));
          if (isReport(r) && r.game === game) add(r.day, r, r.playedAt);
          localStorage.removeItem(key);
        }
      },
    });
    queues.set(game, q);
  }
  return q;
}

/** Puts a finished run in the queue for the leaderboards, if it's the day's best so far. */
export function queueRun(report: ArcadeReport) {
  runs(report.game).add(report.day, report, (waiting, next) => (next.score > waiting.score ? next : waiting));
}

/** Runs still waiting to go to the leaderboards, for whoever is signed in here, oldest day first. */
export function unsentRuns(game: ArcadeGame): ArcadeReport[] {
  return runs(game)
    .list()
    .filter((r) => r.game === game)
    .sort((a, b) => a.day.localeCompare(b.day));
}

function read<T>(game: ArcadeGame, key: string): T | null {
  try {
    const raw = localStorage.getItem(prefix(game) + key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

function write(game: ArcadeGame, key: string, value: unknown) {
  try {
    localStorage.setItem(prefix(game) + key, JSON.stringify(value));
  } catch {
    // Private mode or full: the game still plays, it just won't remember.
  }
}
