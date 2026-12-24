/**
 * The engine's jobs, the same on the page and in the Web Worker (engine.worker.ts):
 * review a move, pick a computer's move, give a hint, suggest a plan, defend a lesson
 * position.
 */
import { botMove, type BotId } from '../../../shared/gambit/bots';
import { hintFor, planFor, positionOf, reviewMove, threatOf, type GameLine, type Hint, type MoveReview } from '../../../shared/gambit/coach';

export type Job =
  | { kind: 'review'; line: GameLine; move: string; them: string }
  | { kind: 'bot'; line: GameLine; bot: BotId }
  | { kind: 'hint'; line: GameLine }
  | { kind: 'plan'; line: GameLine }
  | { kind: 'defend'; line: GameLine; timeMs: number };

export interface JobAnswers {
  review: MoveReview;
  bot: string | null;
  hint: Hint | null;
  plan: { plan: string[]; threat: string | null };
  defend: string | null;
}

export function runJob(job: Job): JobAnswers[Job['kind']] {
  switch (job.kind) {
    case 'review':
      return reviewMove(job.line, job.move, { them: job.them, depth: 7, timeMs: 650 });
    case 'bot':
      return botMove(job.line, job.bot);
    case 'hint':
      return hintFor(job.line, { depth: 8, timeMs: 900 });
    case 'plan': {
      const pos = positionOf(job.line);
      return { plan: planFor(pos), threat: threatOf(pos)?.uci ?? null };
    }
    case 'defend': {
      const pos = positionOf(job.line);
      return pos.search({ timeMs: job.timeMs }).move;
    }
  }
}
