/**
 * How a game ends on the party's TV, for any game with places: the podium comes up a
 * step at a time, 3rd, 2nd, a drumroll, and the winner with a crown and confetti, all in
 * the middle of the screen; only then it moves aside for everyone below it, 4th place down, and the game's awards ("Clue of the night"). People who tie share a step.
 *
 * It fills its (relative) parent; the game brings the background (`className`), its words
 * and its awards. beats.ts says when each thing happens. Sizes are in em, set from the
 * screen's height (`.finale` in styles.css), so it all fits without scrolling. People who
 * reduce motion get it all at once, still.
 */
import { Avatar, cn } from '@webecke/ui';
import { Crown } from 'lucide-react';
import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import { useCountUp } from '../countUp';
import { placeName } from '../table/parts';
import { PODIUM, finaleBeats, type Beat } from './beats';

export interface FinaleRow {
  key: string;
  name: string;
  picture: string | null;
  /** Shown in place of the picture: a computer player's critter. */
  face?: ReactNode;
  /** A ring round the picture, for a game where everyone has a color. */
  color?: string;
  place: number;
  score: number;
  /** After the score: "KOs". */
  unit?: string;
}

export interface FinaleAward {
  icon: ReactNode;
  title: string;
  name: string;
  picture: string | null;
  detail?: string;
}

const at = (s: number): CSSProperties => ({ animationDelay: `${s}s` });
/** Left to right on the podium: 2nd, the winner, 3rd. */
const ORDER = [2, 1, 3];
const stillPlease = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Face({ row, className }: { row: FinaleRow; className?: string }) {
  return (
    <span
      className={cn('flex shrink-0 items-center justify-center rounded-full', className)}
      style={row.color ? { boxShadow: `0 0 0 0.22em ${row.color}` } : undefined}
    >
      {row.face ?? <Avatar name={row.name} src={row.picture} className="size-full" />}
    </span>
  );
}

export function Finale({
  title,
  headline,
  rows,
  crowned,
  quick,
  awards = [],
  corner,
  controls,
  onBeat,
  className,
}: {
  /** The small line on top, from the start: "Signing off". */
  title: string;
  /** Who won, in the game's words. Shown when the winner is. */
  headline: string;
  rows: FinaleRow[];
  /** Somebody won. If not: the headline and everyone's scores, with no podium. */
  crowned: boolean;
  /** No drumroll: everyone just watched who won. */
  quick?: boolean;
  awards?: FinaleAward[];
  corner: ReactNode;
  controls?: ReactNode;
  /** For sounds: called as each thing comes up. */
  onBeat?: (beat: Beat) => void;
  className?: string;
}) {
  const sorted = [...rows].sort((a, b) => a.place - b.place);
  const places = sorted.map((r) => r.place).join();
  const beats = useMemo(() => finaleBeats(places ? places.split(',').map(Number) : [], { crowned, quick }), [places, crowned, quick]);
  const rest = sorted.filter((r) => !crowned || r.place > PODIUM);
  const win = beats.win ?? 0;

  const tell = useRef(onBeat);
  tell.current = onBeat;
  // Only as it opens: someone leaving afterwards doesn't set the sounds off again.
  const first = useRef(beats);
  useEffect(() => {
    const b = first.current;
    const say = (beat: Beat, s: number) => setTimeout(() => tell.current?.(beat), s * 1000);
    if (stillPlease()) {
      const t = b.win === null ? undefined : say('win', 0);
      return () => clearTimeout(t);
    }
    const timers = b.rest.map((s) => say('place', s));
    for (const [place, s] of Object.entries(b.steps)) if (place !== '1') timers.push(say('step', s!));
    if (b.drum !== null) timers.push(say('drum', b.drum));
    if (b.win !== null) timers.push(say('win', b.win));
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <section aria-label="Final scores" className={cn('finale absolute inset-0 isolate z-20 flex flex-col overflow-hidden text-white', className)}>
      {crowned && (
        <span className="finale-late pointer-events-none absolute inset-0 z-30" style={at(win)}>
          <Confetti count={110} delay={win} />
          <Confetti count={70} delay={win + 0.9} />
        </span>
      )}
      <header className="flex items-start justify-between gap-[1em]">
        <div>{corner}</div>
        <div className="flex items-center">{controls}</div>
      </header>
      <div className="-mt-[2.2em] flex flex-col items-center text-center">
        <p className="text-[1.4em] tracking-[0.3em] uppercase opacity-75">{title}</p>
        <div className="grid min-h-[5.6em] max-w-[64em] place-items-center">
          {crowned && !quick && (
            <p className="finale-tease font-heading col-start-1 row-start-1 text-[2.6em] font-bold opacity-0" style={{ animationDelay: `${beats.drum}s, ${win - 0.1}s` }} aria-hidden>
              And the winner is…
            </p>
          )}
          <h2 className={cn('finale-headline font-heading col-start-1 row-start-1 leading-[1.05] font-bold text-balance', headline.length > 40 ? 'text-[2.8em]' : 'text-[4.2em]')} style={at(win)}>
            {headline}
          </h2>
        </div>
      </div>

      <div className={cn('flex min-h-0 flex-1 items-end gap-[2.5em]', crowned && 'finale-floor')}>
        {crowned && (
          <ol
            className={cn('flex h-full min-w-0 flex-1 items-end justify-center gap-[0.8em]', beats.slide !== null && 'finale-slide')}
            // In the middle of the screen until it moves: half the list's width and the gap further right.
            style={beats.slide !== null ? ({ ...at(beats.slide), '--aside': rest.length > 8 ? '17.75em' : '11.75em' } as CSSProperties) : undefined}
            aria-label="The podium"
          >
            {ORDER.map((place) => {
              const here = sorted.filter((r) => r.place === place);
              return here.length > 0 && <Step key={place} place={place} rows={here} delay={beats.steps[place]!} quick={quick} />;
            })}
          </ol>
        )}
        {rest.length > 0 && (
          <ol
            className={cn(
              'grid shrink-0 content-center gap-[0.45em] self-center',
              rest.length > 8 ? 'w-[33em] grid-cols-2' : 'w-[21em]',
              !crowned && 'mx-auto',
              !crowned && rest.length <= 8 && 'w-[30em]',
            )}
            aria-label={crowned ? 'The rest of the places' : 'Everyone’s scores'}
          >
            {rest.map((r, i) => (
              <li key={r.key} className="finale-row flex min-w-0 items-center gap-[0.6em] rounded-[1em] bg-white/10 px-[0.8em] py-[0.4em]" style={at(beats.rest[i] ?? 0)}>
                <span className={cn('font-heading w-[2em] shrink-0 text-center text-[1.1em] font-bold opacity-70', !crowned && 'hidden')}>{crowned ? placeName(r.place) : ''}</span>
                <Face row={r} className="size-[2.3em]" />
                <span className="min-w-0 flex-1 truncate text-[1.25em] font-semibold">{r.name}</span>
                <Score row={r} className="text-[1.4em]" />
              </li>
            ))}
          </ol>
        )}
      </div>

      {awards.length > 0 && (
        <ul className="mt-[1.2em] flex justify-center gap-[1.2em]" aria-label="Awards">
          {awards.map((a, i) => (
            <li key={a.title} className="finale-row flex max-w-[27em] min-w-0 flex-1 items-center gap-[0.9em] rounded-[1.3em] bg-white/10 px-[1em] py-[0.7em] ring-1 ring-white/15" style={at(beats.awards + i * 0.5)}>
              <Avatar name={a.name} src={a.picture} className="size-[3.4em] shrink-0" />
              <span className="flex min-w-0 flex-col">
                <span className="text-(--brand-accent) flex items-center gap-[0.35em] text-[1em] font-bold [&_svg]:size-[1.1em] [&_svg]:shrink-0">
                  {a.icon} {a.title}
                </span>
                <span className="truncate text-[1.3em] leading-tight font-semibold">{a.name}</span>
                {a.detail && <span className="truncate text-[1em] opacity-80">{a.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const COLORS = ['#ffd36a', '#ff5d8f', '#3fa7ff', '#47d18c', '#a77bff', '#ff8a3d', '#ffffff'];

/** Confetti bursting from the middle and falling, once. */
function Confetti({ count, delay }: { count: number; delay: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = Math.random() * Math.PI * 2;
        const far = 14 + Math.random() * 34;
        return {
          '--dx': `${Math.cos(angle) * far * 1.3}em`,
          '--dy': `${Math.sin(angle) * far * 0.8 - 8}em`,
          '--fall': `${18 + Math.random() * 22}em`,
          '--spin': `${(Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 720)}deg`,
          background: COLORS[i % COLORS.length],
          width: `${0.5 + Math.random() * 0.7}em`,
          height: `${0.9 + Math.random() * 0.9}em`,
          borderRadius: Math.random() > 0.7 ? '999px' : '0.12em',
          animationDelay: `${delay + Math.random() * 0.25}s`,
          animationDuration: `${2.4 + Math.random() * 1.6}s`,
        } as CSSProperties;
      }),
    [count, delay],
  );
  return (
    <span className="absolute inset-0 overflow-hidden" aria-hidden>
      {pieces.map((style, i) => (
        <span key={i} className="finale-confetto" style={style} />
      ))}
    </span>
  );
}

function Score({ row, className }: { row: FinaleRow; className?: string }) {
  return (
    <span className={cn('font-heading shrink-0 font-bold tabular-nums', className)}>
      {row.score}
      {row.unit && <span className="ml-[0.3em] text-[0.65em] font-semibold opacity-75">{row.unit}</span>}
    </span>
  );
}

/**
 * A step's score, counting up as the step comes in. Until then it's hidden (its room kept),
 * so the podium never says 0 while it waits. JavaScript, not a CSS counter: Safari didn't
 * redraw that as it ran, and showed 0 until it was over.
 */
function PodiumScore({ score, delay, ms }: { score: number; delay: number; ms: number }) {
  const { n, started } = useCountUp({ from: 0, to: score, delay, ms });
  return (
    <span className={cn('tabular-nums', !started && 'invisible')} aria-hidden>
      {started ? n : score}
    </span>
  );
}

/** One step of the podium, with whoever shares the place standing on it. */
function Step({ place, rows, delay, quick }: { place: number; rows: FinaleRow[]; delay: number; quick?: boolean }) {
  const n = rows.length;
  const first = place === 1;
  const face = n === 1 ? (first ? 'size-[9em]' : 'size-[6.5em]') : n === 2 ? 'size-[5.4em]' : n <= 4 ? 'size-[4em]' : 'size-[2.8em]';
  return (
    <li className={cn('finale-step relative flex min-w-0 flex-col items-center', !first && 'z-10', n === 1 ? 'w-[15em]' : n === 2 ? 'w-[17em]' : n <= 6 ? 'w-[21em]' : 'w-[34em]')} style={at(delay)}>
      {first && (
        // Hidden until the step comes up: they reach past the floor.
        <span className="finale-late absolute inset-0 -z-10" style={at(delay)}>
          <span className="finale-rays absolute top-[8em] left-1/2 size-[110em]" />
        </span>
      )}
      {first && <Crown className="finale-crown -mb-[0.5em] size-[4.2em] fill-[#ffd36a] text-[#a8670e]" strokeWidth={1.4} style={at(delay + 0.7)} aria-hidden />}
      <ul className={cn('flex w-full flex-wrap items-end justify-center gap-x-[0.8em] gap-y-[0.3em]', first && 'finale-bob')}>
        {rows.map((r) => (
          <li key={r.key} className={cn('flex min-w-0 flex-col items-center gap-[0.4em]', n === 1 ? 'w-full' : n === 2 ? 'w-[7.6em]' : n <= 4 ? 'w-[6em]' : 'w-[4.6em]')}>
            <Face row={r} className={cn(face, first && !r.color && 'ring-[0.3em] ring-[#ffd36a]')} />
            <span className={cn('w-full truncate text-center font-bold', n === 1 ? (first ? 'text-[1.9em]' : 'text-[1.5em]') : n === 2 ? 'text-[1.3em]' : 'text-[1em]')}>{r.name}</span>
          </li>
        ))}
      </ul>
      <div className={cn('finale-block mt-[0.5em] flex w-full flex-col items-center justify-center', `finale-block-${place}`)}>
        <span className="font-heading text-[1.3em] leading-none font-bold opacity-70">{placeName(place)}</span>
        <span className={cn('font-heading leading-tight font-bold', first ? 'text-[4em]' : 'text-[2.8em]')}>
          <span className="sr-only">{rows[0]!.score}</span>
          <PodiumScore score={rows[0]!.score} delay={delay + 0.3} ms={quick ? 500 : 900} />
          {rows[0]!.unit && <span className="ml-[0.25em] text-[0.45em] font-semibold">{rows[0]!.unit}</span>}
        </span>
      </div>
    </li>
  );
}
