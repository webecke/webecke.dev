/**
 * A duel: the screen splits in their two colors, their pictures charge in from each side
 * and lock horns in the middle with a flash, and the stakes show underneath: 10 marbles
 * each, or a Box. About 4 seconds.
 */
import { Swords } from 'lucide-react';
import { Burst, NO_COLOR, PlaceholderBox, PlaceholderMarble, Portrait, Sparks, type Vars, type Who } from './parts';

export function DuelCard({ a, b, stakes }: { a: Who; b: Who; stakes: 'marbles' | 'box' }) {
  return (
    <section
      aria-label={`Duel: ${a.name} against ${b.name}`}
      className="quest-moment quest-duel absolute inset-0 isolate overflow-hidden bg-[#0d0822]"
      style={{ '--a': a.color ?? NO_COLOR, '--b': b.color ?? '#ffb35c' } as Vars}
    >
      <div className="quest-m-shake absolute inset-0" style={{ animationDelay: '0.55s' }}>
        <span className="quest-duel-a absolute inset-0" aria-hidden />
        <span className="quest-duel-b absolute inset-0" aria-hidden />
        <span className="quest-duel-lines absolute inset-0" aria-hidden />
        <svg className="quest-bolt absolute inset-0 size-full" viewBox="0 0 160 90" preserveAspectRatio="none" aria-hidden>
          <path pathLength="1" d="M88 14 L81 30 L88 34 L77 54 L85 58 L72 92" fill="none" stroke="#fff" strokeWidth="1.1" strokeLinejoin="round" />
        </svg>

        <div className="absolute inset-x-0 top-[3.2rem] flex justify-center">
          <h2 className="quest-vs-title font-heading flex items-center gap-[1.2rem] text-[5rem] leading-none font-bold tracking-[0.12em] text-white uppercase" role="status" aria-live="polite">
            <Swords className="size-[4.4rem] text-[#ffd36a]" aria-hidden strokeWidth={2.4} />
            Duel!
            <span className="sr-only">
              {a.name} against {b.name}, {stakes === 'box' ? 'for a Box' : 'for 10 marbles each'}
            </span>
          </h2>
        </div>

        <div className="absolute inset-x-0 top-[47%] flex -translate-y-1/2 items-center justify-center">
          <Fighter who={a} side="a" />
          <div className="relative z-10 mx-[-1.6rem] flex size-[13rem] shrink-0 items-center justify-center">
            <span className="quest-impact absolute inset-[-6rem]" style={{ animationDelay: '0.5s' }} aria-hidden />
            <span className="quest-star absolute inset-0" aria-hidden />
            <Sparks count={16} seed={9} className="inset-[-4rem]" />
            <Burst delay={0.5} count={16} distance={12} />
            <span className="quest-vs font-heading relative text-[6.4rem] leading-none font-bold text-[#ffd36a] italic" style={{ animationDelay: '0.62s' }} aria-hidden>
              VS
            </span>
          </div>
          <Fighter who={b} side="b" />
        </div>

        <div className="quest-rise absolute inset-x-0 bottom-[3.4rem] flex justify-center" style={{ animationDelay: '1.1s' }}>
          <p className="font-heading flex items-center gap-[1.2rem] rounded-[1.4rem] bg-[#120a2c]/85 px-[2.2rem] py-[1rem] text-[2.6rem] font-bold text-white ring-2 ring-[#ffd36a]/60 backdrop-blur-sm" aria-hidden>
            {stakes === 'box' ? (
              <>
                <PlaceholderBox className="size-[3.6rem]" />A Box on the line
              </>
            ) : (
              <>
                <span className="flex -space-x-[0.8rem]">
                  {['#3fa7ff', '#ff5d8f', '#47d18c'].map((c) => (
                    <PlaceholderMarble key={c} color={c} size={2.4} />
                  ))}
                </span>
                10 marbles each on the line
              </>
            )}
          </p>
        </div>
      </div>
      <span className="quest-m-flash pointer-events-none absolute inset-0 bg-white" style={{ animationDelay: '0.5s' }} aria-hidden />
    </section>
  );
}

/** One side: their picture charging in, leaning into the other, and their name. */
function Fighter({ who, side }: { who: Who; side: 'a' | 'b' }) {
  const color = side === 'a' ? 'var(--a)' : 'var(--b)';
  return (
    <div className={`quest-charge-${side} flex w-[30rem] flex-col items-center gap-[1.4rem]`}>
      <span className={side === 'a' ? 'quest-push-a rotate-[8deg]' : 'quest-push-b -rotate-[8deg]'}>
        <Portrait name={who.name} picture={who.picture} token={who.token} color={who.color ?? NO_COLOR} className="size-[19rem] [--ring:0.7rem]" />
      </span>
      <span
        className="font-heading max-w-full truncate rounded-[1rem] px-[1.8rem] py-[0.4rem] text-[3rem] leading-tight font-bold text-white shadow-[0_0.4rem_0_rgb(0_0_0/0.35)]"
        style={{ background: `color-mix(in oklab, ${color} 70%, #120a2c)` }}
      >
        {who.name}
      </span>
    </div>
  );
}
