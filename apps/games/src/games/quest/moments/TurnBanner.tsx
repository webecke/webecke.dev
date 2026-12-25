/**
 * Whose turn it is: a ribbon in their color whips across the screen with their team's piece
 * (or their picture) and "Ann's turn", with a small picture of who rolls (`face`) when that
 * helps tell who should pick up their phone. It dims what's behind it rather than hiding it, so it can sit over the
 * board. About 2 seconds.
 */
import type { Vars, Who } from './parts';
import { NO_COLOR, Portrait } from './parts';

/** Speed streaks across the ribbon: where (% down), how long (rem), when (s). */
const STREAKS: [number, number, number][] = [
  [12, 14, 0],
  [26, 22, 0.35],
  [41, 10, 0.15],
  [57, 18, 0.5],
  [70, 12, 0.25],
  [84, 20, 0.05],
  [33, 8, 0.6],
  [77, 9, 0.42],
];

export function TurnBanner({ name, picture, color, token, face }: Who & { face?: string | null }) {
  const who = color ?? NO_COLOR;
  return (
    <section aria-label={`${name}’s turn`} className="quest-moment absolute inset-0 isolate overflow-hidden" style={{ '--who': who } as Vars}>
      <span className="quest-scrim absolute inset-0" aria-hidden />
      <div className="absolute inset-x-[-6%] top-1/2 -translate-y-1/2 -rotate-[4deg]">
        {/* A thin stripe in their color runs the other way, just ahead of the ribbon. */}
        <span className="quest-turn-stripe absolute inset-x-0 -top-[2.2rem] h-[0.9rem]" aria-hidden />
        <span className="quest-turn-stripe quest-turn-stripe-2 absolute inset-x-0 -bottom-[2.2rem] h-[0.9rem]" aria-hidden />
        <div className="quest-turn-ribbon relative flex h-[11rem] items-center">
          <span className="absolute inset-0 overflow-hidden" aria-hidden>
            {STREAKS.map(([top, w, d], i) => (
              <span key={i} className="quest-streak" style={{ top: `${top}%`, width: `${w}rem`, animationDelay: `${d}s` }} />
            ))}
          </span>
          <div className="relative flex w-full items-center justify-center gap-[2.4rem] pr-[4rem]">
            <span className="quest-turn-face inline-flex shrink-0 rotate-[4deg]">
              <Portrait name={name} picture={picture} color={who} token={token} className="size-[13rem] [--ring:0.65rem]" />
            </span>
            <h2 role="status" aria-live="polite" className="quest-turn-words font-heading flex max-w-[56rem] min-w-0 rotate-[4deg] text-[6.2rem] leading-[1.15] font-bold whitespace-nowrap text-white">
              {face !== undefined && <Portrait name={name} picture={face} color={who} className="mr-[1.4rem] size-[6rem] shrink-0 self-center [--ring:0.3rem]" />}
              <span className="min-w-0 truncate">{name}</span>
              <span className="shrink-0 text-[#ffd36a]">’s turn</span>
            </h2>
          </div>
        </div>
      </div>
    </section>
  );
}
