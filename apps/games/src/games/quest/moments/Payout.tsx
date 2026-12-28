/**
 * The payout after a minigame: 1st, 2nd and 3rd on a podium, everyone else in a row
 * underneath. Each one's marbles fall into their purse one by one, from the last place to
 * the first, so the winner lands last, and the "+10" ticks up a marble at a time as they
 * land (payoutPlan.ts says when; the TV's standings tick up from the same plan). People
 * who tied share a step. About 5 seconds, then the standings slide to their new order.
 * Each landing clinks, set ahead so it's heard as the marble lands (src/party/ahead.ts).
 *
 * Beside the TV's standings (`beside`), it keeps clear of the right edge, where they are.
 * A podium too wide for the screen (many people tied) is shrunk to fit.
 */
import { Flame } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cn } from '@webecke/ui';
import { useTimed } from '../../../countUp';
import { Burst, MomentFrame, PlaceholderMarble, Portrait, Purse, marbleColor, ordinal, seeded, type Vars, type Who } from './parts';
import { DROP_MS, FALL, clinksOf, payoutPlan, purseAt, type PayoutPlan, type Planned } from './payoutPlan';
import type { SideColor } from '../../../../shared/quest/sides';
import { playMarble, playPayout } from '../sound';
import { SIDE_LOOK, SideMark, sideWins } from './sideLook';

export interface PayoutRow extends Who {
  key: string;
  /** 1 for first. People who tied have the same place. */
  place: number;
  /** The marbles they won (already doubled on a double round). */
  marbles: number;
  /** Paid double. */
  double?: boolean;
}

export function Payout({ rows, plan: given, since, beside, won }: { rows: PayoutRow[]; plan?: PayoutPlan; since?: number; beside?: boolean; won?: SideColor | null }) {
  const own = useMemo(() => payoutPlan(rows), [rows]);
  const plan = given ?? own;
  const [mounted] = useState(() => performance.now());
  const t0 = since ?? mounted;
  useEffect(() => {
    // No falling marbles: the count is there at once, and so are the clinks.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return void playPayout();
    const t = performance.now() - t0;
    const clinks = clinksOf(plan).filter((at) => at * 1000 > t).map((at) => playMarble(at * 1000 - t));
    return () => clinks.forEach((cancel) => cancel());
  }, [plan, t0]);
  const byPlace = new Map<number, PayoutRow[]>();
  for (const r of [...rows].sort((a, b) => a.place - b.place)) byPlace.set(r.place, [...(byPlace.get(r.place) ?? []), r]);
  // Two sides: only the winners stand on the podium, tied, with the other side underneath.
  const last = won ? 1 : 3;
  // The podium's places, laid out second, first, third.
  const top = [...byPlace.keys()].filter((p) => p <= last);
  const podium = [2, 1, 3].filter((p) => top.includes(p));
  const rest = rows.filter((r) => r.place > last).sort((a, b) => a.place - b.place);
  const anyDouble = rows.some((r) => r.double);
  const crowd = podium.reduce((n, p) => n + byPlace.get(p)!.length, 0);

  return (
    <MomentFrame label="Payout" dim hot={anyDouble}>
      <div className={cn('absolute inset-y-0 left-0 flex flex-col items-center px-[3rem] pt-[2.2rem] pb-[2rem]', beside ? 'right-[17%]' : 'right-0')}>
        <header className="quest-rise flex items-center gap-[1.4rem]">
          <PlaceholderMarble color="#ffd36a" size={3} />
          <h2 className="font-heading text-[4rem] leading-none font-bold text-white [text-shadow:0_0.25rem_0_rgb(0_0_0/0.35)]">Payout</h2>
          {/* Two sides: which one won, since its pieces all share first. */}
          {won && (
            <span className="quest-pop flex items-center gap-[0.6rem] rounded-full px-[1.4rem] py-[0.35rem] text-[1.7rem] font-bold text-white ring-[0.15rem] ring-white/40" style={{ background: SIDE_LOOK[won].bg, animationDelay: '0.3s' }}>
              <SideMark side={won} className="size-[1.5rem]" /> {sideWins(won)}
            </span>
          )}
          {anyDouble && (
            <span className="quest-pop flex items-center gap-[0.4rem] rounded-full bg-gradient-to-b from-[#ffb03a] to-[#e8401f] px-[1.2rem] py-[0.35rem] text-[1.5rem] font-bold text-white shadow-[0_0_1.6rem_rgb(255_120_50/0.7)]" style={{ animationDelay: '0.4s' }}>
              <Flame className="size-[1.6rem] fill-[#ffe08a]" aria-hidden /> Double
            </span>
          )}
        </header>

        <Fit className="mt-auto">
          <ol className="flex w-max items-end justify-center gap-[0.5rem]" aria-label="The podium">
            {podium.map((place) => (
              <Step key={place} place={place} rows={byPlace.get(place)!} plan={plan} since={t0} crowd={crowd} />
            ))}
          </ol>
        </Fit>

        {rest.length > 0 && (
          <ol className={cn('mt-[1.6rem] flex flex-wrap justify-center', won ? 'gap-[0.8rem]' : 'gap-[1rem]')} aria-label="Everyone else">
            {rest.map((r) => (
              <RestCard key={r.key} row={r} at={plan.rows[r.key]} since={t0} side={!!won} />
            ))}
          </ol>
        )}
      </div>
    </MomentFrame>
  );
}

/** Shrinks its child to fit its width, from the bottom middle, when it's wider (a podium full of ties). */
function Fit({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const measure = () => {
      const w = inner.current?.offsetWidth ?? 0;
      const room = box.current?.clientWidth ?? 0;
      setScale(w > room && w > 0 ? room / w : 1);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    if (inner.current) ro.observe(inner.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className={cn('flex w-full justify-center', className)}>
      <div ref={inner} className="w-max shrink-0 origin-bottom" style={scale < 1 ? { transform: `scale(${scale})` } : undefined}>
        {children}
      </div>
    </div>
  );
}

const STEP_LOOK: Record<number, { h: string; face: string; label: string }> = {
  1: { h: 'h-[15rem]', face: 'quest-step-gold', label: '1st' },
  2: { h: 'h-[11.5rem]', face: 'quest-step-silver', label: '2nd' },
  3: { h: 'h-[8.5rem]', face: 'quest-step-bronze', label: '3rd' },
};

/**
 * One step of the podium: everyone in that place standing on it, each with their purse.
 * Tied people (a speed duel ties every winner) each get a column of the same width, so
 * their purse sits right under them, stacked over the count to fit.
 */
function Step({ place, rows, plan, since, crowd }: { place: number; rows: PayoutRow[]; plan: PayoutPlan; since: number; crowd: number }) {
  const look = STEP_LOOK[place];
  const wide = rows.length > 1;
  // Narrower columns the more people share the podium.
  const col = rows.length > 4 || crowd > 6 ? 9.5 : rows.length > 2 ? 11.5 : 15;
  const small = rows.length > 2 || crowd > 5;
  return (
    <li className="flex flex-col items-center" aria-label={`${look.label}${wide ? ', tied' : ''}`}>
      <div className="flex items-end">
        {rows.map((r) => (
          <div key={r.key} className="flex justify-center" style={wide ? { width: `${col}rem` } : undefined}>
            <Winner row={r} place={place} delay={plan.rows[r.key]?.start ?? 0} small={small} />
          </div>
        ))}
      </div>
      <div
        className={cn('quest-step relative mt-[1rem] flex items-start rounded-t-[1.2rem] pt-[1.2rem]', look.h, look.face, wide ? 'px-[0.6rem]' : rows[0]!.double ? 'w-[24rem] justify-center px-[0.8rem]' : 'w-[21rem] justify-center px-[0.8rem]')}
        style={{ animationDelay: `${0.25 + (3 - place) * 0.12}s`, width: wide ? `${rows.length * col + 1.2}rem` : undefined }}
      >
        {/* The big number, cut off by the step's bottom. The step itself doesn't clip, so the marbles show as they fall in. */}
        <span className="absolute inset-0 overflow-hidden rounded-t-[1.2rem]" aria-hidden>
          <span className="quest-step-top" />
          <span className="font-heading absolute inset-x-0 bottom-[-1.4rem] text-center text-[8rem] leading-none font-bold text-black/12">{place}</span>
        </span>
        {rows.map((r) => (
          <div key={r.key} className="relative flex justify-center" style={wide ? { width: `${col}rem` } : undefined}>
            <Haul row={r} at={plan.rows[r.key]} since={since} big={place === 1 && !wide} stacked={wide} />
          </div>
        ))}
      </div>
    </li>
  );
}

/** Someone on the podium: their picture and name, standing on their step. */
function Winner({ row, place, delay, small }: { row: PayoutRow; place: number; delay: number; small: boolean }) {
  // Their marbles start falling at `delay`; they pop up just before.
  const face = place === 1 ? 'size-[9rem]' : 'size-[7.5rem]';
  return (
    <div className="flex flex-col items-center">
      <div className="quest-pop relative" style={{ animationDelay: `${delay - 0.5}s` }}>
        <Portrait name={row.name} picture={row.picture} token={row.token} color={row.color} className={cn(small ? 'size-[6.5rem]' : face, '[--ring:0.45rem]')} />
        <span
          className={cn(
            'font-heading absolute -top-[0.6rem] -left-[1rem] flex size-[3.2rem] items-center justify-center rounded-full text-[1.4rem] font-bold shadow-lg ring-[0.2rem] ring-white/80',
            place === 1 ? 'bg-[#ffcf4a] text-[#4a2a00]' : place === 2 ? 'bg-[#dfe6f2] text-[#2a3346]' : 'bg-[#e39a5b] text-[#3d1c05]',
          )}
          aria-hidden
        >
          {ordinal(place)}
        </span>
      </div>
      <p className={cn('quest-rise mt-[0.6rem] truncate text-center font-semibold text-white', small ? 'max-w-[9rem] text-[1.6rem]' : 'max-w-[14rem] text-[1.8rem]')} style={{ animationDelay: `${delay - 0.4}s` }}>
        {row.name}
      </p>
    </div>
  );
}

/** The marbles falling into a purse, one by one, landing where its count ticks up. */
function Drops({ at, seed, spread, from = '-30rem', size }: { at: Planned | undefined; seed: number; spread: number; from?: string; size: number }) {
  const r = seeded(seed);
  return (
    <>
      {(at?.drops ?? []).map((d, i) => (
        <span
          key={i}
          className="quest-drop absolute top-[0.6rem] left-1/2"
          style={{ '--sx': `${(r() - 0.5) * spread}rem`, '--fy': from, animationDelay: `${d.at - FALL}s`, animationDuration: `${DROP_MS}ms` } as Vars}
          aria-hidden
        >
          <PlaceholderMarble color={marbleColor(i + seed)} size={size} className="-translate-x-1/2" />
        </span>
      ))}
    </>
  );
}

/** How many have landed in a purse so far, kept up to date: null before the first lands. */
function usePurse(at: Planned | undefined, since: number): number | null {
  const end = (at?.drops.at(-1)?.at ?? (at?.start ?? 0) + FALL) + 0.05;
  return useTimed((t) => purseAt(at, t), end, since);
}

/**
 * "+7", ticking up as each marble lands: hidden (its room kept) until the first does, so it
 * never says +0 while they're still falling. Its width is the final number's, so nothing
 * shifts as it grows.
 */
function Gain({ n, final, className }: { n: number | null; final: number; className?: string }) {
  return (
    <span className={cn('inline-block tabular-nums', className)} style={{ minWidth: `${String(final).length + 1}ch` }}>
      <span className="sr-only">+{final}</span>
      <span aria-hidden className={n === null ? 'invisible' : undefined}>
        +{n ?? final}
      </span>
    </span>
  );
}

/** On the step's face: the purse with marbles dropping into it, and the count going up. */
function Haul({ row, at, since, big, stacked }: { row: PayoutRow; at: Planned | undefined; since: number; big?: boolean; stacked?: boolean }) {
  const n = usePurse(at, since);
  const all = !!at && n === row.marbles;
  return (
    <div className={cn('relative flex items-center', stacked ? 'flex-col gap-[0.2rem]' : 'gap-[0.6rem]')}>
      <span className={cn('relative', big ? 'size-[5.4rem]' : 'size-[4.4rem]')}>
        <Drops at={at} seed={row.key.length * 31 + row.place * 7 + row.marbles} spread={stacked ? 4 : 9} size={1.3} />
        {/* It bounces with every marble that lands. */}
        <span key={n ?? 0} className={cn('absolute inset-0', n !== null && n > 0 && 'quest-purse')}>
          <Purse className="size-full" />
        </span>
        {all && n! > 0 && <Burst count={big ? 12 : 8} distance={big ? 5.5 : 4} />}
      </span>
      <span className={cn('flex leading-none', stacked ? 'items-baseline gap-[0.4rem]' : 'flex-col items-start')}>
        <Gain n={n} final={row.marbles} className={cn('font-heading quest-gain font-bold text-white', big ? 'text-[4.6rem]' : stacked ? 'text-[3rem]' : 'text-[3.6rem]')} />
        {row.double && <span className="quest-gain mt-[0.2rem] text-[1.2rem] font-bold tracking-wider text-white uppercase">×2</span>}
      </span>
    </div>
  );
}

/** Someone below third (or on the side that lost, `side`: no place, so 7 fit in one row): a small card in the row under the podium, with a little purse of their own. */
function RestCard({ row, at, since, side }: { row: PayoutRow; at: Planned | undefined; since: number; side?: boolean }) {
  const n = usePurse(at, since);
  return (
    <li className={cn('quest-rise flex items-center rounded-[1.2rem] bg-[#140c31]/70 py-[0.6rem] ring-1 ring-white/15 backdrop-blur-sm', side ? 'w-[9rem] flex-wrap justify-center gap-x-[0.5rem] gap-y-[0.3rem] px-[0.4rem]' : 'gap-[0.9rem] pr-[1.2rem] pl-[0.7rem]')} style={{ animationDelay: `${(at?.start ?? 0) - 0.3}s` }}>
      {!side && <span className="font-heading w-[2.6rem] text-center text-[1.5rem] font-bold text-white/70">{ordinal(row.place)}</span>}
      <Portrait name={row.name} picture={row.picture} token={row.token} color={row.color} className="size-[3.6rem] [--ring:0.22rem]" />
      <span className={cn('truncate text-[1.5rem] font-semibold text-white', side ? 'w-full text-center' : 'max-w-[9rem]')}>{row.name}</span>
      <span className={cn('relative size-[2.6rem] shrink-0', !side && 'ml-[0.4rem]')}>
        <Drops at={at} seed={row.key.length * 17 + row.place} spread={2} from="-9rem" size={0.9} />
        <span key={n ?? 0} className={cn('absolute inset-0', n !== null && n > 0 && 'quest-purse')}>
          <Purse className="size-full" />
        </span>
      </span>
      <Gain n={n} final={row.marbles} className="font-heading text-[2rem] font-bold text-[#ffd36a]" />
    </li>
  );
}
