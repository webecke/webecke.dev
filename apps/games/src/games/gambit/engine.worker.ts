/**
 * Gambit Grove's engine, off the page's main thread, so the board never freezes while it
 * thinks (useEngine.ts starts this). Gets { id, job }, answers { id, answer }.
 */
import { runJob, type Job } from './jobs';

const scope = self as unknown as { onmessage: ((e: MessageEvent) => void) | null; postMessage: (m: unknown) => void };

scope.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = e.data;
  let answer: unknown = null;
  try {
    answer = runJob(job);
  } catch {
    answer = null;
  }
  scope.postMessage({ id, answer });
};
