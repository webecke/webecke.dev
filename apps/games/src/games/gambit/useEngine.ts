/**
 * Ask the engine for something (jobs.ts), in a Web Worker so the page stays smooth. Jobs
 * run one at a time, in order. Without workers, it thinks on the page instead.
 */
import { useCallback, useEffect, useRef } from 'react';
import { runJob, type Job, type JobAnswers } from './jobs';

type Ask = <K extends Job['kind']>(job: Extract<Job, { kind: K }>) => Promise<JobAnswers[K]>;

export function useEngine(): Ask {
  const worker = useRef<Worker | null>(null);
  const waiting = useRef(new Map<number, { job: Job; resolve: (a: unknown) => void }>());
  const next = useRef(0);
  const broken = useRef(false);

  useEffect(() => {
    const pending = waiting.current;
    return () => {
      worker.current?.terminate();
      worker.current = null;
      pending.clear();
    };
  }, []);

  return useCallback((async (job: Job) => {
    try {
      if (broken.current || typeof Worker === 'undefined') throw new Error('no worker');
      if (!worker.current) {
        worker.current = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
        worker.current.onmessage = (e: MessageEvent<{ id: number; answer: unknown }>) => {
          waiting.current.get(e.data.id)?.resolve(e.data.answer);
          waiting.current.delete(e.data.id);
        };
        // The worker couldn't load or crashed: think on the page from now on.
        worker.current.onerror = () => {
          for (const w of waiting.current.values()) w.resolve(safeRun(w.job));
          waiting.current.clear();
          broken.current = true;
        };
      }
      const id = ++next.current;
      const w = worker.current;
      return await new Promise<unknown>((resolve) => {
        waiting.current.set(id, { job, resolve });
        w.postMessage({ id, job });
      });
    } catch {
      // Let the page paint first.
      await new Promise((r) => setTimeout(r, 30));
      return safeRun(job);
    }
  }) as Ask, []);
}

function safeRun(job: Job): unknown {
  try {
    return runJob(job);
  } catch {
    return null;
  }
}

/** Wait at least `ms` from `started`, so a computer's move doesn't land instantly. */
export async function atLeast(started: number, ms: number) {
  const left = ms - (performance.now() - started);
  if (left > 0) await new Promise((r) => setTimeout(r, left));
}
