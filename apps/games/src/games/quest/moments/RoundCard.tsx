/**
 * The start of a round: "Round 4 of 10" swoops in on a ribbon over Goat Mountain at dusk,
 * with a trail of marbles for the rounds so far. In the last rounds (`double`) the sky
 * burns and a flaming "Double marbles!" ribbon rises under it. About 3.5 seconds.
 */
import { Flame } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@webecke/ui';
import { Burst, MomentFrame, PlaceholderMarble, Sparks, marbleColor, seeded } from './parts';

/** How many of the last rounds pay double (docs/quest.md, "A round"). */
const DOUBLE_ROUNDS = 3;

export function RoundCard({ round, rounds, double }: { round: number; rounds: number; double?: boolean }) {
  return (
    <MomentFrame label={`Round ${round} of ${rounds}`} hot={double}>
      <div className={cn('absolute inset-0 flex flex-col items-center gap-[2.6rem]', double ? 'pt-[5.5rem]' : 'pt-[10rem]')}>
        <div role="status" aria-live="polite" className="relative -rotate-2">
          <span className="quest-halo" aria-hidden />
          <div className="quest-swoop relative">
            <Ribbon>
              <h2 className="font-heading flex items-center gap-[1.6rem] leading-none text-[#2b1546]">
                <span className="quest-ribbon-word text-[3.4rem] font-bold tracking-[0.18em] uppercase">Round</span>
                <span className="quest-numeral quest-pop relative -my-[4rem] text-[13rem] font-bold tabular-nums" style={{ animationDelay: '0.55s' }}>
                  {round}
                  <Burst delay={0.75} count={12} distance={9} />
                </span>
                <span className="quest-ribbon-word text-[3.4rem] font-bold tracking-[0.06em] whitespace-nowrap">of {rounds}</span>
              </h2>
            </Ribbon>
            <span className="quest-shine" aria-hidden />
          </div>
        </div>

        <RoundTrail round={round} rounds={rounds} />

        {double && <DoubleRibbon />}
      </div>
    </MomentFrame>
  );
}

/** A banner ribbon: a gold band with its folded tails behind. */
export function Ribbon({ children, tone = 'gold', className }: { children: ReactNode; tone?: 'gold' | 'flame'; className?: string }) {
  return (
    <div className={cn('quest-ribbon relative', tone === 'flame' && 'quest-ribbon-flame', className)}>
      <span className="quest-ribbon-tail quest-ribbon-tail-l" aria-hidden />
      <span className="quest-ribbon-tail quest-ribbon-tail-r" aria-hidden />
      <div className="quest-ribbon-band relative flex items-center justify-center px-[4.5rem] py-[1.6rem]">{children}</div>
    </div>
  );
}

/** A marble for every round played, a glowing one for this one, empty sockets for the rest (ringed in fire where they pay double). */
function RoundTrail({ round, rounds }: { round: number; rounds: number }) {
  const size = rounds > 10 ? 2.1 : 2.6;
  return (
    <ol className="quest-rise flex items-center gap-[0.9rem]" style={{ animationDelay: '0.9s' }} aria-label={`${round - 1} of ${rounds} rounds played`}>
      {Array.from({ length: rounds }, (_, i) => {
        const n = i + 1;
        const hot = n > rounds - DOUBLE_ROUNDS;
        const style = { width: `${size}rem`, height: `${size}rem`, animationDelay: `${1 + i * 0.05}s` } as CSSProperties;
        if (n < round)
          return (
            <li key={n} className="quest-pop" style={style}>
              <PlaceholderMarble color={marbleColor(i)} size={size} />
            </li>
          );
        if (n === round)
          return (
            <li key={n} className="quest-pop relative" style={{ ...style, animationDelay: '1.4s' }} aria-current="step">
              <span className={cn('quest-trail-now', hot && 'quest-trail-now-hot')} aria-hidden />
              <PlaceholderMarble color={hot ? '#ff7a45' : '#ffd36a'} size={size} className="relative scale-125" />
            </li>
          );
        return <li key={n} className={cn('quest-socket quest-pop rounded-full', hot && 'quest-socket-hot')} style={style} />;
      })}
    </ol>
  );
}

/** "Double marbles!" on a ribbon on fire, with sparks going up. */
function DoubleRibbon() {
  return (
    <div className="quest-double relative mt-[2.4rem]" style={{ animationDelay: '1.5s' }}>
      <Flames />
      <Sparks count={22} className="-top-[5rem] bottom-1/2" />
      <Ribbon tone="flame">
        <p className="font-heading flex items-center gap-[1rem] text-[3.6rem] leading-none font-bold whitespace-nowrap text-white">
          <Flame className="size-[3.4rem] fill-[#ffd36a] text-[#fff3c4]" aria-hidden strokeWidth={1.5} />
          Double marbles!
          <Flame className="size-[3.4rem] fill-[#ffd36a] text-[#fff3c4]" aria-hidden strokeWidth={1.5} />
        </p>
      </Ribbon>
      <p className="quest-rise mx-auto mt-[1.4rem] w-fit rounded-full bg-[#2a0d1f]/75 px-[1.6rem] py-[0.4rem] text-center text-[1.7rem] font-semibold text-[#ffe7c2] ring-1 ring-[#ffb27a]/40 backdrop-blur-sm" style={{ animationDelay: '2s' }}>
        The last {DOUBLE_ROUNDS} rounds pay double
      </p>
    </div>
  );
}

/** Tongues of fire along the top of the ribbon. */
function Flames() {
  const r = seeded(3);
  const tongues = Array.from({ length: 19 }, (_, i) => ({ x: 2 + i * 5.3 + (r() - 0.5) * 2, h: 2.4 + r() * 3.8, w: 2.4 + r() * 1.6, d: r() * 0.8, ms: 0.6 + r() * 0.5 }));
  return (
    <span className="pointer-events-none absolute inset-x-[2%] -top-[3.8rem] h-[5rem]" aria-hidden>
      <span className="quest-fire-glow" />
      {tongues.map((t, i) => (
        <span key={i} className="quest-tongue" style={{ left: `${t.x}%`, height: `${t.h}rem`, width: `${t.w}rem`, animationDelay: `${t.d}s`, animationDuration: `${t.ms}s` }} />
      ))}
    </span>
  );
}
