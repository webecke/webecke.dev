/**
 * What the arcade games keep on this phone (localStorage, keys start `games:<game>:v1:`):
 * your best run (`best`), whether you've seen how to play (`seen`), and finished runs
 * waiting to go to the leaderboards (`unsent:<day>`). The leaderboards keep only your
 * best run of each day, so only the best waiting run of each day is kept here too.
 */
import type { ArcadeGame, ArcadeReport } from '../../../shared/arcade';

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

/** Puts a finished run in the queue for the leaderboards, if it's the day's best so far. */
export function queueRun(report: ArcadeReport) {
  const waiting = read<ArcadeReport>(report.game, `unsent:${report.day}`);
  if (!waiting || waiting.score < report.score) write(report.game, `unsent:${report.day}`, report);
}

/** Runs still waiting to go to the leaderboards, oldest day first. */
export function unsentRuns(game: ArcadeGame): ArcadeReport[] {
  const out: ArcadeReport[] = [];
  const start = `${prefix(game)}unsent:`;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(start)) continue;
      const r = read<ArcadeReport>(game, key.slice(prefix(game).length));
      if (r && r.game === game && typeof r.day === 'string' && typeof r.score === 'number') out.push(r);
    }
  } catch {
    // No storage: nothing waiting.
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}

/** Drops a day's waiting run, unless a better one has been queued since it went. */
export function markRunSent(report: ArcadeReport) {
  const waiting = read<ArcadeReport>(report.game, `unsent:${report.day}`);
  if (waiting && waiting.score > report.score) return;
  try {
    localStorage.removeItem(`${prefix(report.game)}unsent:${report.day}`);
  } catch {
    // Nothing to do.
  }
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
