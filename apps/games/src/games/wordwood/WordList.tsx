/**
 * Wordwood's word list: a chip for each hidden word, crossed out in its highlighter color
 * once found, with a pop when it's just found and a glow on the one a hint points at.
 */
import { cn } from '@webecke/ui';
import type { Puzzle } from '../../../shared/wordwood';
import { markFor } from './art';

export function WordList({ puzzle, found, hinted, justFound, paused }: { puzzle: Puzzle; found: Map<string, number>; hinted: string | null; justFound: string | null; paused: boolean }) {
  return (
    <section aria-label="Words to find" className="flex flex-col gap-2">
      <h3 className="text-muted-foreground hidden text-sm font-semibold tracking-wide uppercase md:block">Words to find</h3>
      <ul className={cn('flex flex-wrap justify-center gap-1.5 md:justify-start md:gap-2', paused && 'opacity-40')}>
        {puzzle.words.map((p) => {
          const at = found.get(p.word);
          const isFound = at !== undefined;
          return (
            <li
              key={p.word}
              className={cn(
                'ww-chip inline-flex min-h-8 items-center rounded-full px-2.5 text-sm font-bold tracking-wide sm:min-h-9 sm:px-3',
                isFound && 'ww-chip-found',
                justFound === p.word && 'ww-chip-pop',
                hinted === p.word && !isFound && 'ww-chip-hint',
              )}
              style={isFound ? { ['--mark' as string]: markFor(at) } : undefined}
            >
              {isFound ? <span className="sr-only">Found: </span> : null}
              {p.word}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
