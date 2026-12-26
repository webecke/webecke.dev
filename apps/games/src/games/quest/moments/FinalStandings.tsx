/**
 * The end of a Quest. With Bonus Boxes on, the awards are turned over one by one first
 * ("Most minigames won"). Then the winner's moment: marbles raining down, their picture
 * under a crown, "Ann won all the marbles!", and everyone else's place beside it. The most
 * Boxes wins, then the most marbles; a tie in both shares the win.
 *
 * The winner's Boxes and marbles show their real totals as they come in (never a 0 that
 * counts up); with Bonus Boxes the Boxes tick up from the count before the awards.
 *
 * It runs on its own clock: each award takes BONUS_STEP seconds, then the winner comes in.
 * `finalStandingsMs(bonus)` says when it has all been shown. People who reduce motion get
 * the winner and the awards together, still.
 */
import { Crown, Gift } from 'lucide-react';
import { cn } from '@webecke/ui';
import { Burst, CountUp, MarbleRain, MomentFrame, PlaceholderBox, PlaceholderMarble, Portrait, Rays, listNames, ordinal, type Vars, type Who } from './parts';
import { awardGroups } from './awards';
import { rowWidth } from './rows';

export interface StandingRow extends Who {
  key: string;
  boxes: number;
  marbles: number;
  /** Their Boxes before any Bonus Boxes: the winner's count ticks up from it once the awards are shown. */
  boxesBefore?: number;
}

export interface BonusAward extends Who {
  /** "Most minigames won". */
  title: string;
}

/** Seconds per Bonus Box award. */
const BONUS_STEP = 2.4;
const BONUS_LEAD = 0.9;

/** When the winner's moment starts, in seconds. */
function winnerAt(bonus: number): number {
  return bonus ? BONUS_LEAD + bonus * BONUS_STEP + 0.8 : 0;
}

/** How long until everything's been shown, in ms (the page can move on after this). */
export function finalStandingsMs(bonus: number): number {
  // `bonus` counts awards (titles), not the people sharing them.
  return Math.round((winnerAt(bonus) + 5) * 1000);
}

export function FinalStandings({ rows, bonus = [] }: { rows: StandingRow[]; bonus?: BonusAward[] }) {
  const sorted = [...rows].sort((x, y) => y.boxes - x.boxes || y.marbles - x.marbles);
  const places = sorted.map((r) => 1 + sorted.findIndex((s) => s.boxes === r.boxes && s.marbles === r.marbles));
  const winners = sorted.filter((_, i) => places[i] === 1);
  const others = sorted.map((r, i) => ({ r, place: places[i] })).filter((x) => x.place > 1);
  const awards = awardGroups(bonus);
  const start = winnerAt(awards.length);
  // A tie for the win: up to 4 in a row, smaller and in rows past that.
  const crowd = winners.length > 4;
  const at = (s: number) => `${start + s}s`;
  const headline = `${listNames(winners.map((w) => w.name))} won all the marbles!`;

  return (
    <MomentFrame label="Final standings" hot dim className="quest-final" style={{ '--start': `${start}s` } as Vars}>
      {awards.length > 0 && <BonusReveal awards={awards} leaveAt={start - 0.7} />}

      <div className="quest-winner-layer absolute inset-0">
        <MarbleRain count={44} delay={start + 0.3} className="z-0" />
        <div className={cn('absolute inset-0 z-10 flex items-center gap-[3rem] px-[4.5rem] py-[2rem]', others.length ? 'justify-between' : 'justify-center')}>
          {/* The winner. */}
          <div className="relative flex min-w-0 flex-1 flex-col items-center text-center">
            <Rays color="rgb(255 214 110 / 0.4)" className="top-[38%] left-1/2 -z-10 size-[110rem]" />
            <span className="quest-spot absolute inset-x-[-4rem] top-[48%] bottom-[-4rem] -z-10" aria-hidden />
            <div
              className={cn('quest-pop flex items-end justify-center', crowd ? 'flex-wrap gap-x-[1.2rem] gap-y-[0.4rem]' : 'gap-[1.6rem]')}
              style={{ animationDelay: at(0.2), maxWidth: crowd ? `${rowWidth(winners.length, 4, 6.5, 1.2)}rem` : undefined }}>
              {winners.map((w) => (
                <div key={w.key} className="relative flex flex-col items-center">
                  <Crown className={cn('quest-crown fill-[#ffd36a] text-[#a8670e] drop-shadow-[0_0.3rem_0.6rem_rgb(0_0_0/0.4)]', crowd ? '-mb-[0.9rem] size-[4rem]' : '-mb-[1.4rem] size-[6.5rem]')} strokeWidth={1.4} aria-hidden style={{ animationDelay: at(0.9) }} />
                  <Burst delay={start + 1.3} count={14} distance={11} className="top-[60%]" />
                  <Portrait name={w.name} picture={w.picture} token={w.token} color={w.color} className={cn('quest-m-float quest-portrait-gold', crowd ? 'size-[6.5rem] [--ring:0.45rem]' : winners.length > 2 ? 'size-[9rem]' : winners.length > 1 ? 'size-[11rem]' : bonus.length ? 'size-[11rem]' : 'size-[15rem]', !crowd && '[--ring:0.7rem]')} />
                </div>
              ))}
            </div>
            <div role="status" aria-live="polite">
              <h2
                className={cn('quest-title-in font-heading mt-[1.6rem] max-w-[48rem] font-bold text-white [text-shadow:0_0.35rem_0_rgb(70_20_10/0.5)]', winners.length > 2 ? 'text-[3.4rem]' : bonus.length ? 'text-[4.4rem]' : 'text-[5rem]', 'leading-[1.04]')}
                style={{ animationDelay: at(0.5) }}>
                {listNames(winners.map((w) => w.name))} <span className="quest-gold-text">won all the marbles!</span>
              </h2>
              <span className="sr-only">{headline}</span>
            </div>
            <p className="quest-rise font-heading mt-[1.4rem] flex items-center gap-[1.6rem] text-[2.6rem] font-bold text-white" style={{ animationDelay: at(1) }}>
              <span className="flex items-center gap-[0.6rem]">
                <PlaceholderBox className="size-[3.4rem]" />
                <CountUp value={winners[0]?.boxes ?? 0} from={winners[0]?.boxesBefore} delay={start + 1.3} ms={700} />
                <span className="text-[1.8rem] font-semibold text-white/80">{winners[0]?.boxes === 1 ? 'Box' : 'Boxes'}</span>
              </span>
              <span className="flex items-center gap-[0.6rem]">
                <PlaceholderMarble color="#ffd36a" size={2.4} />
                <span className="tabular-nums">{winners[0]?.marbles ?? 0}</span>
                <span className="text-[1.8rem] font-semibold text-white/80">marbles</span>
              </span>
            </p>
            {awards.length > 0 && (
              <ul className="quest-rise mt-[1.2rem] flex max-w-full flex-col items-center gap-[0.4rem]" style={{ animationDelay: at(1.4) }} aria-label="Bonus Boxes">
                {awards.map((a) => (
                  <li key={a.title} className="flex max-w-full items-center gap-[0.5rem] rounded-full bg-[#1b0f36]/75 py-[0.25rem] pr-[0.9rem] pl-[0.25rem] text-[1.2rem] text-white ring-1 ring-[#ffd36a]/40">
                    <span className="flex shrink-0 -space-x-[0.6rem]">
                      {a.who.map((b, i) => (
                        <Portrait key={`${b.name}-${i}`} name={b.name} picture={b.picture} token={b.token} color={b.color} className="size-[2.2rem] [--ring:0.15rem]" />
                      ))}
                    </span>
                    <span className="min-w-0 truncate font-semibold">{listNames(a.who.map((b) => b.name))}</span>
                    <span className="shrink-0 text-white/70">{a.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Everyone else. */}
          {others.length > 0 && (
            <ol className="quest-panel-in relative flex w-[36rem] shrink-0 flex-col gap-[0.5rem] rounded-[2rem] bg-[#140b30]/80 p-[1.4rem] ring-1 ring-white/15 backdrop-blur-md" style={{ animationDelay: at(1.6) }} aria-label="The rest of the standings">
              {others.map(({ r, place }, i) => (
                <li
                  key={r.key}
                  className="quest-rise flex items-center gap-[1rem] rounded-[1.2rem] bg-white/6 px-[1rem] py-[0.55rem]"
                  style={{ animationDelay: at(1.8 + i * 0.12) }}
                >
                  <span className="font-heading w-[3rem] text-center text-[1.7rem] font-bold text-white/70">{ordinal(place)}</span>
                  <Portrait name={r.name} picture={r.picture} token={r.token} color={r.color} className={cn(others.length > 6 ? 'size-[3rem] [--ring:0.18rem]' : 'size-[3.6rem] [--ring:0.22rem]')} />
                  <span className="min-w-0 flex-1 truncate text-[1.6rem] font-semibold text-white">{r.name}</span>
                  <span className="flex items-center gap-[0.3rem] text-[1.6rem] font-bold text-white tabular-nums" aria-label={`${r.boxes} ${r.boxes === 1 ? 'Box' : 'Boxes'}`}>
                    <PlaceholderBox className="size-[2.2rem]" />
                    {r.boxes}
                  </span>
                  <span className="flex w-[4.6rem] items-center justify-end gap-[0.3rem] text-[1.6rem] font-bold text-[#ffd36a] tabular-nums" aria-label={`${r.marbles} marbles`}>
                    <PlaceholderMarble color="#ffd36a" size={1.2} />
                    {r.marbles}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </MomentFrame>
  );
}

/** How big each face on an award's card is, by how many share it (they fit its 20.8rem inside). */
function faceSize(n: number): string {
  return n === 1 ? 'size-[10rem] [--ring:0.4rem]' : n === 2 ? 'size-[7.5rem] [--ring:0.32rem]' : n <= 4 ? 'size-[5.6rem] [--ring:0.26rem]' : 'size-[4.2rem] [--ring:0.2rem]';
}

/** The Bonus Boxes, turned over one award at a time, before the winner. A tie shares its card. */
function BonusReveal({ awards, leaveAt }: { awards: { title: string; who: BonusAward[] }[]; leaveAt: number }) {
  return (
    <div className="quest-bonus-layer absolute inset-0 z-10 flex flex-col items-center justify-center gap-[3rem]" style={{ animationDelay: `${leaveAt}s` }}>
      <header className="quest-title-in flex flex-col items-center gap-[0.6rem]">
        <p className="flex items-center gap-[0.8rem] text-[1.6rem] font-semibold tracking-[0.3em] text-[#ffd36a] uppercase">
          <Gift className="size-[1.8rem]" aria-hidden />
          Before the winner
        </p>
        <h2 className="font-heading text-[5.4rem] leading-none font-bold text-white [text-shadow:0_0.3rem_0_rgb(0_0_0/0.35)]">Bonus Boxes</h2>
      </header>
      <ol className="flex items-stretch justify-center gap-[2rem]" aria-live="polite">
        {awards.map((a, i) => {
          const at = BONUS_LEAD + i * BONUS_STEP;
          const n = a.who.length;
          const names = listNames(a.who.map((b) => b.name));
          return (
            <li key={a.title} className="quest-rise grid w-[24rem] [perspective:60rem]" style={{ animationDelay: `${0.25 + i * 0.12}s` }}>
              {/* Face down until its turn. */}
              <div className="quest-card-back col-start-1 row-start-1 flex items-center justify-center rounded-[2rem] ring-2 ring-[#ffd36a]/70" style={{ animationDelay: `${at}s` }} aria-hidden>
                <PlaceholderBox className="size-[9rem] opacity-90" />
              </div>
              <div className="quest-card-flip col-start-1 row-start-1 flex flex-col items-center gap-[1rem] rounded-[2rem] bg-gradient-to-b from-[#3a2470] to-[#1b0f3d] px-[1.6rem] pt-[1.6rem] pb-[1.4rem] text-center shadow-[0_1rem_3rem_rgb(0_0_0/0.45)] ring-2 ring-[#ffd36a]/70" style={{ animationDelay: `${at + 0.3}s` }}>
                <p className="font-heading min-h-[4.6rem] text-[2rem] leading-tight font-bold text-[#ffd36a]">{a.title}</p>
                <span className="relative flex min-h-[10rem] flex-wrap content-center items-center justify-center gap-[0.6rem]" style={{ maxWidth: `${rowWidth(n, n <= 4 ? 2 : 4, n === 1 ? 10 : n === 2 ? 7.5 : n <= 4 ? 5.6 : 4.2, 0.6)}rem` }}>
                  {a.who.map((b, j) => (
                    <Portrait key={`${b.name}-${j}`} name={b.name} picture={b.picture} token={b.token} color={b.color} className={faceSize(n)} />
                  ))}
                  <Burst delay={at + 0.6} count={10} distance={8} />
                </span>
                <p className={cn('w-full font-bold text-white', n === 1 ? 'truncate text-[2.2rem]' : n <= 2 ? 'line-clamp-2 text-[1.8rem] leading-tight' : 'line-clamp-2 text-[1.4rem] leading-tight')}>{names}</p>
                <p className="quest-pop flex items-center gap-[0.4rem] text-[1.7rem] font-bold text-white/90" style={{ animationDelay: `${at + 0.8}s` }}>
                  <PlaceholderBox className="size-[3rem]" />
                  {n === 1 ? '+1 Box' : '+1 Box each'}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
