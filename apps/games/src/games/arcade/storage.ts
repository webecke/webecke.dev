/**
 * What the arcade games keep on this phone (localStorage, keys start `games:<game>:v1:`):
 * your best run (`best`, an account save: `<game>-best`, shared/arcade-best.ts) and
 * whether you've seen how to play (`seen`). Finished runs
 * waiting to go to the leaderboards are in the outbox (`runs(game)`). The leaderboards
 * keep only your best run of each day, so only the best waiting run of each day is kept
 * there too.
 */
import type { ArcadeGame, ArcadeReport } from '../../../shared/arcade';
import { ARCADE_BEST, BEST_SAVES, hasBest, type Best } from '../../../shared/arcade-best';
import { localSave, type LocalSave } from '../../saves';
import { keysStartingWith, waiting, type Waiting } from '../../waiting';

export type { Best } from '../../../shared/arcade-best';

const prefix = (game: ArcadeGame) => `games:${game}:v1:`;

const bests = new Map<ArcadeGame, LocalSave<Best | null>>();
function bestSave(game: ArcadeGame): LocalSave<Best | null> | null {
  if (!hasBest(game)) return null;
  let save = bests.get(game);
  if (!save) bests.set(game, (save = localSave(BEST_SAVES[game], ARCADE_BEST)));
  return save;
}

/** Your best run of `game`: on this phone for whoever is signed in here, and in their account. */
export function loadBest(game: ArcadeGame): Best | null {
  return bestSave(game)?.load() ?? null;
}

/** Saves the run if it's your best yet; true if it was. */
export function saveIfBest(game: ArcadeGame, run: Best): boolean {
  const save = bestSave(game);
  const best = save?.load();
  if (!save || (best && best.score >= run.score)) return false;
  save.store(run);
  return true;
}

/**
 * The leaderboard's best run of yours (from any phone): kept as your best if it's better
 * than this phone's, so one from before bests were kept in the account still counts.
 */
export function raiseBest(game: ArcadeGame, run: Best) {
  const save = bestSave(game);
  if (!save) return;
  const best = save.load();
  const next = ARCADE_BEST.merge(best, ARCADE_BEST.parse(run));
  if (next !== best) save.store(next);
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
