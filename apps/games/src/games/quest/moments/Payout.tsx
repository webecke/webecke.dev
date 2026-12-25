/**
 * The payout after a minigame: 1st, 2nd and 3rd on a podium, everyone else in a row
 * underneath. Each one's marbles drop into their purse while "+10" counts up, from the
 * last place to the first, so the winner lands last. People who tied share a step. About
 * 6 seconds.
 */
import { Flame } from 'lucide-react';
import { cn } from '@webecke/ui';
import { Burst, CountUp, MomentFrame, PlaceholderMarble, Portrait, Purse, marbleColor, ordinal, seeded, type Vars, type Who } from './parts';

export interface PayoutRow extends Who {
  key: string;
  /** 1 for first. People who tied have the same place. */
  place: number;
  /** The marbles they won (already doubled on a double round). */
  marbles: number;
  /** Paid double. */
  double?: boolean;
}

/** When each place starts paying out: the last places first, the winner last. */
const STEP_AT = { 3: 1.2, 2: 1.9, 1: 2.6 } as Record<number, number>;
const REST_AT = 0.7;

export function Payout({ rows }: { rows: PayoutRow[] }) {
  const byPlace = new Map<number, PayoutRow[]>();
  for (const r of [...rows].sort((a, b) => a.place - b.place)) byPlace.set(r.place, [...(byPlace.get(r.place) ?? []), r]);
  // The podium's places, laid out second, first, third.
  const top = [...byPlace.keys()].filter((p) => p <= 3);
  const podium = [2, 1, 3].filter((p) => top.includes(p));
  const rest = rows.filter((r) => r.place > 3).sort((a, b) => a.place - b.place);
  const anyDouble = rows.some((r) => r.double);

  return (
    <MomentFrame label="Payout" dim hot={anyDouble}>
      <div className="absolute inset-0 flex flex-col items-center px-[4rem] pt-[2.2rem] pb-[2rem]">
        <header className="quest-rise flex items-center gap-[1.4rem]">
          <PlaceholderMarble color="#ffd36a" size={3} />
          <h2 className="font-heading text-[4rem] leading-none font-bold text-white [text-shadow:0_0.25rem_0_rgb(0_0_0/0.35)]">Payout</h2>
          {anyDouble && (
            <span className="quest-pop flex items-center gap-[0.4rem] rounded-full bg-gradient-to-b from-[#ffb03a] to-[#e8401f] px-[1.2rem] py-[0.35rem] text-[1.5rem] font-bold text-white shadow-[0_0_1.6rem_rgb(255_120_50/0.7)]" style={{ animationDelay: '0.4s' }}>
              <Flame className="size-[1.6rem] fill-[#ffe08a]" aria-hidden /> Double
            </span>
          )}
        </header>

        <ol className="mt-auto flex items-end justify-center gap-[0.5rem]" aria-label="The podium">
          {podium.map((place) => (
            <Step key={place} place={place} rows={byPlace.get(place)!} />
          ))}
        </ol>

        {rest.length > 0 && (
          <ol className="mt-[1.6rem] flex flex-wrap justify-center gap-[1rem]" aria-label="Everyone else">
            {rest.map((r, i) => (
              <RestCard key={r.key} row={r} delay={REST_AT + i * 0.12} />
            ))}
          </ol>
        )}
      </div>
    </MomentFrame>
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
function Step({ place, rows }: { place: number; rows: PayoutRow[] }) {
  const look = STEP_LOOK[place];
  const at = STEP_AT[place];
  const wide = rows.length > 1;
  const col = rows.length > 4 ? 9.5 : rows.length > 2 ? 11.5 : 17;
  return (
    <li className="flex flex-col items-center" aria-label={`${look.label}${wide ? ', tied' : ''}`}>
      <div className="flex items-end">
        {rows.map((r, i) => (
          <div key={r.key} className="flex justify-center" style={wide ? { width: `${col}rem` } : undefined}>
            <Winner row={r} place={place} delay={at + i * 0.15} small={rows.length > 2} />
          </div>
        ))}
      </div>
      <div
        className={cn('quest-step relative mt-[1rem] flex items-start overflow-hidden rounded-t-[1.2rem] pt-[1.2rem]', look.h, look.face, wide ? 'px-[0.6rem]' : 'w-[21rem] justify-center px-[0.8rem]')}
        style={{ animationDelay: `${0.25 + (3 - place) * 0.12}s`, width: wide ? `${rows.length * col + 1.2}rem` : undefined }}
      >
        <span className="quest-step-top" aria-hidden />
        <span className="font-heading absolute inset-x-0 bottom-[-1.4rem] text-center text-[8rem] leading-none font-bold text-black/12" aria-hidden>
          {place}
        </span>
        {rows.map((r, i) => (
          <div key={r.key} className="relative flex justify-center" style={wide ? { width: `${col}rem` } : undefined}>
            <Haul row={r} delay={at + i * 0.15} big={place === 1 && !wide} stacked={wide} />
          </div>
        ))}
      </div>
    </li>
  );
}

/** Someone on the podium: their picture and name, standing on their step. */
function Winner({ row, place, delay, small }: { row: PayoutRow; place: number; delay: number; small: boolean }) {
  // Their marbles land at `delay`; they pop up just before.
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
      <p className={cn('quest-rise mt-[0.6rem] truncate text-center font-semibold text-white', small ? 'max-w-[10rem] text-[1.6rem]' : 'max-w-[16rem] text-[1.8rem]')} style={{ animationDelay: `${delay - 0.4}s` }}>
        {row.name}
      </p>
    </div>
  );
}

/** On the step's face: the purse with marbles dropping into it, and the count going up. */
function Haul({ row, delay, big, stacked }: { row: PayoutRow; delay: number; big?: boolean; stacked?: boolean }) {
  const drops = Math.min(8, Math.max(row.marbles > 0 ? 1 : 0, Math.ceil(row.marbles / 1.5)));
  const r = seeded(row.key.length * 31 + row.place * 7 + row.marbles);
  const land = delay + 0.15 * drops + 0.5;
  return (
    <div className={cn('relative flex items-center', stacked ? 'flex-col gap-[0.2rem]' : 'gap-[0.6rem]')}>
      <span className={cn('relative', big ? 'size-[5.4rem]' : 'size-[4.4rem]')}>
        {Array.from({ length: drops }, (_, i) => (
          <span
            key={i}
            className="quest-drop absolute top-[0.6rem] left-1/2"
            style={{ '--sx': `${(r() - 0.5) * (stacked ? 4 : 9)}rem`, animationDelay: `${delay + i * 0.15}s` } as Vars}
            aria-hidden
          >
            <PlaceholderMarble color={marbleColor(i + row.place)} size={1.3} className="-translate-x-1/2" />
          </span>
        ))}
        <span className="quest-purse absolute inset-0" style={{ animationDelay: `${land - 0.15}s` }}>
          <Purse className="size-full" />
        </span>
        <Burst delay={land - 0.1} count={big ? 12 : 8} distance={big ? 5.5 : 4} />
      </span>
      <span className={cn('flex leading-none', stacked ? 'items-baseline gap-[0.4rem]' : 'flex-col items-start')}>
        <CountUp
          value={row.marbles}
          plus
          delay={delay}
          ms={Math.max(500, drops * 150 + 400)}
          className={cn('font-heading quest-gain font-bold text-white', big ? 'text-[4.6rem]' : stacked ? 'text-[3rem]' : 'text-[3.6rem]')}
        />
        {row.double && <span className="quest-gain mt-[0.2rem] text-[1.2rem] font-bold tracking-wider text-white uppercase">×2</span>}
      </span>
    </div>
  );
}

/** Someone below third: a small card in the row under the podium. */
function RestCard({ row, delay }: { row: PayoutRow; delay: number }) {
  return (
    <li className="quest-rise flex items-center gap-[0.9rem] rounded-[1.2rem] bg-[#140c31]/70 py-[0.6rem] pr-[1.2rem] pl-[0.7rem] ring-1 ring-white/15 backdrop-blur-sm" style={{ animationDelay: `${delay - 0.3}s` }}>
      <span className="font-heading w-[2.6rem] text-center text-[1.5rem] font-bold text-white/70">{ordinal(row.place)}</span>
      <Portrait name={row.name} picture={row.picture} token={row.token} color={row.color} className="size-[3.6rem] [--ring:0.22rem]" />
      <span className="max-w-[9rem] truncate text-[1.5rem] font-semibold text-white">{row.name}</span>
      <CountUp value={row.marbles} plus delay={delay} ms={600} className="font-heading ml-[0.4rem] text-[2rem] font-bold text-[#ffd36a]" />
    </li>
  );
}
