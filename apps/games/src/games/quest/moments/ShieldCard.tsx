/**
 * A Shield turns a duel down: the challenger charges in as for a duel, slams into the other
 * one's Shield with a flash and bounces back, then "Blocked!" and what happened. The Shield is
 * the real power-up's picture, passed by the page as `children`. About 3.5 seconds.
 */
import type { ReactNode } from 'react';
import { Burst, NO_COLOR, Portrait, Sparks, type Vars, type Who } from './parts';

/** `a` called the duel; `b` had the Shield. */
export function ShieldCard({ a, b, children }: { a: Who; b: Who; children: ReactNode }) {
  return (
    <section
      aria-label={`${b.name}’s Shield turns down ${a.name}’s duel`}
      className="quest-moment quest-duel absolute inset-0 isolate overflow-hidden bg-[#0d0822]"
      style={{ '--a': a.color ?? NO_COLOR, '--b': b.color ?? '#ffb35c' } as Vars}
    >
      <div className="quest-m-shake absolute inset-0" style={{ animationDelay: '0.55s' }}>
        <span className="quest-duel-a absolute inset-0" aria-hidden />
        <span className="quest-duel-b absolute inset-0" aria-hidden />
        <span className="quest-duel-lines absolute inset-0" aria-hidden />

        <div className="absolute inset-x-0 top-[3.2rem] flex justify-center">
          <h2 className="quest-vs font-heading text-[6.4rem] leading-none font-bold tracking-[0.08em] uppercase" style={{ animationDelay: '0.7s' }}>
            Blocked!
          </h2>
        </div>

        <div className="absolute inset-x-0 top-[50%] flex -translate-y-1/2 items-center justify-center" aria-hidden>
          <div className="quest-recoil flex w-[26rem] justify-center">
            <Portrait name={a.name} picture={a.picture} token={a.token} color={a.color ?? NO_COLOR} className="size-[15rem] [--ring:0.6rem]" />
          </div>
          <div className="relative z-10 mx-[1rem] flex shrink-0 items-center justify-center">
            <span className="quest-impact absolute inset-[-7rem]" style={{ animationDelay: '0.5s' }} />
            <Sparks count={16} seed={5} className="inset-[-4rem]" />
            <Burst delay={0.5} count={18} distance={15} color="#bfe0ff" />
            <div className="quest-shield-up relative">{children}</div>
          </div>
          <div className="flex w-[26rem] justify-center">
            <Portrait name={b.name} picture={b.picture} token={b.token} color={b.color ?? NO_COLOR} className="size-[18rem] [--ring:0.7rem]" />
          </div>
        </div>

        <div className="quest-rise absolute inset-x-0 bottom-[3.4rem] flex justify-center px-[4rem]" style={{ animationDelay: '1s' }}>
          <p className="font-heading rounded-[1.4rem] bg-[#120a2c]/85 px-[2.2rem] py-[1rem] text-center text-[2.6rem] leading-tight font-bold text-balance text-white ring-2 ring-[#8fc4ff]/60 backdrop-blur-sm" role="status" aria-live="polite">
            {b.name}’s Shield turns down {a.name}’s duel
          </p>
        </div>
      </div>
      <span className="quest-m-flash pointer-events-none absolute inset-0 bg-white" style={{ animationDelay: '0.5s' }} aria-hidden />
    </section>
  );
}
