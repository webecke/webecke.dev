/**
 * The computer players, one per level, each with a name and a chalk-doodle face:
 *
 *   easy    Scribbles        often plays wherever it likes
 *   medium  Professor Chalk  thinks it through, mostly
 *   hard    Deep Slate       classic: has looked at every game; ultimate: plays thousands
 *                            of games in its head before each move
 *
 * The levels themselves (how hard each one plays) are in shared/tack/ai.ts.
 */
import { cn } from '@webecke/ui';
import type { Level } from '../../../shared/tack/ai';
import type { Variant } from '../../../shared/tack/rules';

export interface Computer {
  level: Level;
  name: string;
  /** The name when room is short. */
  short: string;
  /** "Easy", "Medium", "Hard". */
  levelName: string;
  blurb: Record<Variant, string>;
}

export const COMPUTERS: Record<Level, Computer> = {
  easy: {
    level: 'easy',
    name: 'Scribbles',
    short: 'Scribbles',
    levelName: 'Easy',
    blurb: {
      classic: 'Draws wherever it feels like. Good for warming up.',
      ultimate: 'Looks ahead a little, then doodles. Good for learning the game.',
    },
  },
  medium: {
    level: 'medium',
    name: 'Professor Chalk',
    short: 'Prof. Chalk',
    levelName: 'Medium',
    blurb: {
      classic: 'Thinks it through, mostly. A fair fight.',
      ultimate: 'Plays a few thousand games in its head first. A fair fight.',
    },
  },
  hard: {
    level: 'hard',
    name: 'Deep Slate',
    short: 'Deep Slate',
    levelName: 'Hard',
    blurb: {
      classic: 'Has worked out every game there is. It never loses. Can you draw?',
      ultimate: 'Plays out up to a hundred thousand games before each move. Good luck.',
    },
  },
};

/** A computer's face, drawn in chalk, in the current text color. */
export function ComputerFace({ level, className }: { level: Level; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cn('shrink-0', className)} aria-hidden fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="5">
      <g filter="url(#tack-chalk)">{FACES[level]}</g>
    </svg>
  );
}

const FACES: Record<Level, React.ReactNode> = {
  // Scribbles: a wobbly round head, a scribble of hair, one eye bigger, a lopsided grin.
  easy: (
    <>
      <path d="M50 22 C72 21 84 38 83 56 C82 75 67 87 49 86 C30 85 17 72 18 54 C19 36 31 23 50 22" />
      <path d="M33 26 C30 14 40 18 38 10 C46 18 48 8 53 16 C57 7 62 18 68 12 C67 20 74 20 71 27" />
      <circle cx="38" cy="50" r="6" />
      <circle cx="63" cy="48" r="3.5" />
      <path d="M33 66 C42 76 58 77 69 63" />
      <path d="M66 61 L71 66" />
    </>
  ),
  // Professor Chalk: a mortarboard, round glasses and a moustache.
  medium: (
    <>
      <path d="M50 30 C70 30 80 44 80 60 C80 77 67 88 50 88 C33 88 20 77 20 60 C20 44 30 30 50 30" />
      <path d="M18 24 L50 12 L82 24 L50 36 Z" />
      <path d="M50 24 L74 30 L74 42" />
      <circle cx="38" cy="56" r="8" />
      <circle cx="62" cy="56" r="8" />
      <path d="M46 56 L54 56" />
      <path d="M34 72 C40 66 46 68 50 72 C54 68 60 66 66 72" />
    </>
  ),
  // Deep Slate: a square slate head with an antenna and a steady, glowing visor.
  hard: (
    <>
      <path d="M22 30 L78 29 L79 84 L21 85 Z" />
      <path d="M50 29 L50 16" />
      <circle cx="50" cy="12" r="4" />
      <path d="M30 46 L70 46 L70 58 L30 58 Z" />
      <path d="M38 52 L44 52 M56 52 L62 52" strokeWidth="6" />
      <path d="M36 72 L64 72" />
      <path d="M14 50 L21 50 M79 50 L86 50" />
    </>
  ),
};
