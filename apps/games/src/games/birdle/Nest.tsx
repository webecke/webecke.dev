/**
 * Birdle's board and keyboard. Every letter sits in an egg: a guessed letter hatches
 * blue in the right spot (`hit`), stays a speckled orange egg if it's in the word
 * elsewhere (`near`), and goes pale if it isn't in the word (`miss`). Speckles and a
 * beak mark the clues too, so they don't rest on color alone.
 */
import { cn } from '@webecke/ui';
import { Delete } from 'lucide-react';
import type { CSSProperties } from 'react';
import { LENGTH, TRIES, score, type Clue } from '../../../shared/birdle';

const SAYS: Record<Clue, string> = { hit: 'in the right spot', near: 'in the word, somewhere else', miss: 'not in the word' };

export function Nest({ guesses, answer, typing, shake, reveal }: { guesses: string[]; answer: string; typing: string; shake: boolean; reveal: number | null }) {
  const rows = Array.from({ length: TRIES }, (_, r) => r);
  return (
    <div className="flex flex-col gap-1.5" role="grid" aria-label="Your guesses">
      {rows.map((r) => {
        const word = r < guesses.length ? guesses[r]! : r === guesses.length ? typing : '';
        const clues = r < guesses.length ? score(word, answer) : null;
        return (
          <div key={r} role="row" className={cn('flex justify-center gap-1.5', shake && r === guesses.length && 'nudge')}>
            {Array.from({ length: LENGTH }, (_, i) => {
              const letter = word[i]?.toUpperCase() ?? '';
              const clue = clues?.[i];
              return (
                <span
                  key={i}
                  role="gridcell"
                  aria-label={letter ? `${letter}${clue ? `, ${SAYS[clue]}` : ''}` : 'empty'}
                  className={cn(
                    'egg relative flex aspect-[5/6] w-[min(3.75rem,16vw,6svh)] items-center justify-center text-2xl font-bold uppercase sm:text-3xl',
                    clue ? `egg-${clue}` : letter ? 'egg-typed' : 'egg-empty',
                    clue && r === reveal && 'hatch',
                    letter && !clue && 'pop',
                  )}
                  style={clue && r === reveal ? ({ animationDelay: `${i * 0.18}s` } as CSSProperties) : undefined}
                >
                  {clue === 'hit' && <span className="egg-beak" aria-hidden />}
                  <span className="relative">{letter}</span>
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export function Keys({ clues, onKey, disabled }: { clues: Record<string, Clue>; onKey: (key: string) => void; disabled: boolean }) {
  return (
    <div className="flex flex-col gap-1.5 select-none" aria-label="Keyboard">
      {ROWS.map((row, r) => (
        <div key={row} className="flex justify-center gap-1">
          {r === 2 && (
            <button type="button" disabled={disabled} onClick={() => onKey('enter')} className="key key-wide">
              Enter
            </button>
          )}
          {[...row].map((k) => (
            <button
              key={k}
              type="button"
              disabled={disabled}
              onClick={() => onKey(k)}
              aria-label={`${k.toUpperCase()}${clues[k] ? `, ${SAYS[clues[k]]}` : ''}`}
              className={cn('key', clues[k] && `key-${clues[k]}`)}
            >
              {k}
            </button>
          ))}
          {r === 2 && (
            <button type="button" disabled={disabled} onClick={() => onKey('back')} className="key key-wide" aria-label="Delete a letter">
              <Delete className="size-5" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
