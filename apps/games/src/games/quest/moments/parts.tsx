/**
 * What Quest's TV moments share: the dusk sky over Goat Mountain, a person's picture in a
 * ring of their color, a number that counts up, confetti and falling marbles, and stand-ins
 * for the Box, a marble and a purse.
 *
 * Every size is in rem, so a moment grows with the TV's root font size (`data-tv`, src/tv.ts).
 * The animations are in src/styles.css (`quest-` classes); each plays once and settles, and
 * people who reduce motion get the settled card.
 */
import { cn } from '@webecke/ui';
import type { CSSProperties, ReactNode } from 'react';

/** A CSS custom property, for `style`. */
export type Vars = CSSProperties & Record<`--${string}`, string | number>;

/** One person (or team) as a moment shows them. */
export interface Who {
  name: string;
  /** Their profile picture (a goat). Shown as it is, in a circle. */
  picture?: string | null;
  /** Their piece's color, any CSS color. */
  color?: string;
}

/** A neutral ring for someone with no color. */
export const NO_COLOR = '#c9c2ee';

/** A small seeded random, so confetti and rain are the same on every render (and on the server). */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

/** "Ann", "Ann and Ben", "Ann, Ben and Cat". */
export function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The whole TV screen: dusk sky, stars, Goat Mountain. `hot` warms it up (double marbles). */
export function MomentFrame({
  label,
  hot,
  dim,
  className,
  style,
  children,
}: {
  /** What the moment is, for screen readers. */
  label: string;
  hot?: boolean;
  /** Leaves out the big mountain in the middle, so a busy card reads (the payout, the minigame, the end). */
  dim?: boolean;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <section aria-label={label} className={cn('quest-moment quest-moment-sky absolute inset-0 isolate overflow-hidden', hot && 'quest-sky-hot', className)} style={style}>
      <span className="quest-stars" aria-hidden />
      <span className="quest-stars quest-stars-2" aria-hidden />
      <Clouds />
      <Mountains peak={!dim} className={dim ? 'opacity-70' : undefined} />
      {children}
    </section>
  );
}

/** Soft clouds drifting across the dusk, behind the mountains. */
function Clouds() {
  const puff = (x: number, y: number, s: number) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="0" rx="150" ry="9" />
      <ellipse cx="-30" cy="-8" rx="60" ry="10" />
      <ellipse cx="40" cy="-6" rx="46" ry="8" />
    </g>
  );
  return (
    <span className="pointer-events-none absolute inset-x-0 top-[30%] -z-10 h-[30%]" aria-hidden>
      <svg className="quest-clouds absolute inset-0 size-full" viewBox="0 0 1600 300" preserveAspectRatio="xMidYMid slice" fill="#d7a0d0" opacity="0.16">
        {puff(180, 120, 1.3)}
        {puff(640, 60, 0.9)}
        {puff(1080, 150, 1.5)}
        {puff(1450, 80, 1)}
      </svg>
      <svg className="quest-clouds quest-clouds-2 absolute inset-0 size-full" viewBox="0 0 1600 300" preserveAspectRatio="xMidYMid slice" fill="#ffb59a" opacity="0.18">
        {puff(380, 210, 1.1)}
        {puff(900, 240, 0.8)}
        {puff(1300, 230, 1.2)}
      </svg>
    </span>
  );
}

/** A one-time burst of little stars from the middle of its box (when something lands). Decoration only. */
export function Burst({ delay = 0, count = 10, distance = 7, color = '#fff3c4', className }: { delay?: number; count?: number; distance?: number; color?: string; className?: string }) {
  return (
    <span className={cn('quest-burst pointer-events-none absolute top-1/2 left-1/2', className)} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="quest-burst-star"
          style={{ '--a': `${(360 / count) * i + (i % 2) * 12}deg`, '--d': `${distance * (i % 2 ? 0.75 : 1)}rem`, background: color, animationDelay: `${delay}s` } as Vars}
        />
      ))}
    </span>
  );
}

/** Goat Mountain itself: the shaded side, the side the sunset lights, snow, the summit flag and the path up. */
function Peak() {
  return (
    <g>
      <path d="M330 420 L560 236 L630 262 L800 46 L900 158 L962 136 L1270 420 Z" fill="#3b2770" />
      <path d="M800 46 L900 158 L962 136 L1270 420 L905 420 L860 300 L842 190 Z" fill="#8c4a86" opacity="0.85" />
      <path d="M800 46 L842 190 L860 300 L905 420 L960 420 L880 260 L868 150 Z" fill="#b2618f" opacity="0.5" />
      {/* Snow on the top. */}
      <path d="M800 46 L740 124 L764 114 L782 134 L806 110 L828 130 L852 112 L874 128 L900 158 Z" fill="#f2ecff" />
      <path d="M800 46 L828 130 L852 112 L874 128 L900 158 Z" fill="#ffd9e3" />
      {/* The summit flag. */}
      <path d="M800 46 L800 6" stroke="#f2ecff" strokeWidth="3" strokeLinecap="round" />
      <path className="quest-flag" d="M801 8 L834 16 L801 25 Z" fill="#ffc94d" />
      {/* The path up, dotted. */}
      <path
        d="M560 420 C 610 380 690 372 700 330 C 712 282 640 268 690 226 C 734 190 790 196 780 150 C 774 120 792 96 800 70"
        fill="none"
        stroke="#ffd36a"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="1 14"
        opacity="0.55"
      />
    </g>
  );
}

/** Goat Mountain at dusk: a far range, the mountain with its snowy top and summit flag (`peak`), and a near ridge of pines. */
export function Mountains({ peak = true, className }: { peak?: boolean; className?: string }) {
  return (
    <svg
      className={cn('quest-mountains pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[52%] w-full', className)}
      viewBox="0 0 1600 420"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
    >
      {/* The far range, hazy in the dusk. */}
      <path
        d="M0 420 L0 250 L70 222 L150 246 L250 168 L330 214 L410 178 L500 232 L570 206 L650 250 L1000 250 L1080 200 L1160 232 L1250 160 L1330 204 L1420 172 L1500 226 L1600 196 L1600 420 Z"
        fill="#5a3d8c"
        opacity="0.75"
      />
      {peak && <Peak />}
      {/* The near ridge, with pines. */}
      <path d="M0 420 L0 334 L120 306 L240 336 L380 296 L520 344 L700 318 L860 352 L1020 306 L1200 342 L1360 296 L1500 326 L1600 304 L1600 420 Z" fill="#1c1240" />
      <g fill="#140c31">
        {[60, 92, 300, 330, 356, 1090, 1122, 1400, 1428, 1540].map((x, i) => {
          const h = 46 + ((i * 37) % 30);
          const base = 350 - ((i * 13) % 20);
          return <path key={x} d={`M${x} ${base - h} L${x + 17} ${base} L${x - 17} ${base} Z`} />;
        })}
      </g>
    </svg>
  );
}

/**
 * Someone's picture, in a circle ringed in their color. The picture is shown as it is: never
 * cropped to anything but the circle, filtered or tinted. With no picture, their initial.
 */
export function Portrait({ picture, name, color, className, style }: Who & { className?: string; style?: CSSProperties }) {
  return (
    <span className={cn('quest-portrait relative inline-flex shrink-0 rounded-full', className)} style={{ '--who': color ?? NO_COLOR, ...style } as Vars}>
      {picture ? (
        <img src={picture} alt="" draggable={false} className="size-full rounded-full object-cover" />
      ) : (
        <span className="font-heading flex size-full items-center justify-center rounded-full bg-(--who) text-[2.2em] font-bold text-white" aria-hidden>
          {name.trim().charAt(0).toUpperCase() || '?'}
        </span>
      )}
    </span>
  );
}

/**
 * A number that counts up from 0 (CSS only), with the real number for screen readers. People
 * who reduce motion see the number straight away.
 */
export function CountUp({ value, delay = 0, ms = 1100, plus, className }: { value: number; delay?: number; ms?: number; plus?: boolean; className?: string }) {
  return (
    <span className={className}>
      <span className="sr-only">
        {plus && value >= 0 ? '+' : ''}
        {value}
      </span>
      <span
        aria-hidden
        className={cn('quest-count tabular-nums', plus && 'quest-count-plus')}
        style={{ '--n': value, animationDelay: `${delay}s`, animationDuration: `${ms}ms` } as Vars}
      />
    </span>
  );
}

const MARBLE_COLORS = ['#3fa7ff', '#ff5d8f', '#47d18c', '#ffc23d', '#a77bff', '#ff8a3d', '#35d6e0'];

/**
 * STAND-IN: a glass marble. Swap for the real marble from `../art` when it's ready.
 * `size` is in rem.
 */
export function PlaceholderMarble({ color, size = 2, className, style }: { color?: string; size?: number; className?: string; style?: CSSProperties }) {
  return <span className={cn('quest-marble inline-block shrink-0 rounded-full', className)} style={{ '--m': color ?? MARBLE_COLORS[0], width: `${size}rem`, height: `${size}rem`, ...style } as Vars} aria-hidden />;
}

export function marbleColor(i: number): string {
  return MARBLE_COLORS[((i % MARBLE_COLORS.length) + MARBLE_COLORS.length) % MARBLE_COLORS.length];
}

/**
 * STAND-IN: a plain brown shipping box with packing tape, no markings. Swap for the real Box
 * from `../art` when it's ready. It fills its box: size it with the className.
 */
export function PlaceholderBox({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 190" className={cn('block', className)} aria-hidden>
      {/* Shadow. */}
      <ellipse cx="100" cy="178" rx="84" ry="10" fill="#000" opacity="0.28" />
      {/* Left face, right face, top. */}
      <path d="M18 62 L100 92 L100 176 L18 146 Z" fill="#c98b4f" />
      <path d="M100 92 L182 62 L182 146 L100 176 Z" fill="#a96d36" />
      <path d="M18 62 L100 32 L182 62 L100 92 Z" fill="#e2a868" />
      {/* The seam between the flaps, and the tape over it and down the front. */}
      <path d="M59 47 L141 77" stroke="#b77c42" strokeWidth="1.5" />
      <path d="M50 50.3 L132 80.3 L150 73.7 L68 43.7 Z" fill="#f3d39a" opacity="0.95" />
      <path d="M132 80.3 L150 73.7 L150 120 L132 126.6 Z" fill="#dcb579" opacity="0.95" />
      {/* Edge light and a crease. */}
      <path d="M18 62 L100 92 L182 62" fill="none" stroke="#f6c98f" strokeWidth="2" strokeLinejoin="round" />
      <path d="M100 92 L100 176" stroke="#8f5a2b" strokeWidth="1.5" />
      <path d="M40 100 L80 114" stroke="#b07440" strokeWidth="1.2" opacity="0.6" />
      <path d="M118 130 L160 115" stroke="#8a5528" strokeWidth="1.2" opacity="0.5" />
    </svg>
  );
}

/** A drawstring purse for marbles. It fills its box: size it with the className. */
export function Purse({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cn('block', className)} aria-hidden>
      <path d="M30 34 C 12 50 10 88 30 94 C 42 98 58 98 70 94 C 90 88 88 50 70 34 Z" fill="#7a4a8f" />
      <path d="M30 34 C 18 48 16 82 32 90 C 40 93 46 94 52 94 C 34 84 30 56 42 34 Z" fill="#94619f" />
      <path d="M62 40 C 76 52 80 76 72 88" fill="none" stroke="#5c3470" strokeWidth="3" strokeLinecap="round" />
      {/* The gathered neck and the cord. */}
      <path d="M28 22 C 40 30 60 30 72 22 L 70 36 C 58 40 42 40 30 36 Z" fill="#a36fb0" />
      <path d="M30 35 C 42 40 58 40 70 35" fill="none" stroke="#ffd36a" strokeWidth="4" strokeLinecap="round" />
      <path d="M50 38 C 46 46 40 50 36 56 M50 38 C 56 46 60 50 66 54" fill="none" stroke="#ffd36a" strokeWidth="3" strokeLinecap="round" />
      <circle cx="36" cy="57" r="3.5" fill="#ffd36a" />
      <circle cx="66" cy="55" r="3.5" fill="#ffd36a" />
      {/* A marble peeking out of the top. */}
      <circle cx="44" cy="22" r="7" fill="#3fa7ff" />
      <circle cx="58" cy="20" r="6" fill="#ff5d8f" />
      <circle cx="42" cy="20" r="2" fill="#fff" opacity="0.8" />
      <circle cx="56" cy="18" r="1.6" fill="#fff" opacity="0.8" />
    </svg>
  );
}

/** Confetti bursting out from the middle and falling. Decoration only. */
export function ConfettiBurst({ count = 70, seed = 7, delay = 0, className }: { count?: number; seed?: number; delay?: number; className?: string }) {
  const r = seeded(seed);
  const colors = ['#ffd36a', '#ff5d8f', '#3fa7ff', '#47d18c', '#a77bff', '#ff8a3d', '#ffffff'];
  return (
    <span className={cn('quest-confetti pointer-events-none absolute inset-0 overflow-hidden', className)} aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const angle = r() * Math.PI * 2;
        const dist = 14 + r() * 34;
        const style: Vars = {
          '--dx': `${Math.cos(angle) * dist * 1.3}rem`,
          '--dy': `${Math.sin(angle) * dist * 0.8 - 8}rem`,
          '--fall': `${18 + r() * 22}rem`,
          '--spin': `${(r() > 0.5 ? 1 : -1) * (360 + r() * 720)}deg`,
          background: colors[i % colors.length],
          width: `${0.5 + r() * 0.7}rem`,
          height: `${0.9 + r() * 0.9}rem`,
          animationDelay: `${delay + r() * 0.25}s`,
          animationDuration: `${2.4 + r() * 1.6}s`,
          borderRadius: r() > 0.7 ? '999px' : '0.12rem',
        };
        return <span key={i} className="quest-confetto" style={style} />;
      })}
    </span>
  );
}

/** Marbles raining down the whole screen, over and over. Decoration only. */
export function MarbleRain({ count = 36, seed = 11, delay = 0, className }: { count?: number; seed?: number; delay?: number; className?: string }) {
  const r = seeded(seed);
  return (
    <span className={cn('quest-rain pointer-events-none absolute inset-0 overflow-hidden', className)} aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const size = 1.4 + r() * 2.2;
        const near = size > 2.8;
        return (
          <span
            key={i}
            className="quest-raindrop"
            style={{ left: `${r() * 98}%`, animationDelay: `${delay + r() * 3.2}s`, animationDuration: `${(near ? 2.2 : 3.2) + r() * 1.4}s` } as Vars}
          >
            <PlaceholderMarble color={marbleColor(i)} size={size} className={cn('quest-raindrop-spin', !near && 'opacity-80')} style={{ animationDuration: `${1 + r() * 2}s` }} />
          </span>
        );
      })}
    </span>
  );
}

/** Sun rays turning slowly behind something, in `color`. Decoration only. */
export function Rays({ color = '#ffd36a', className }: { color?: string; className?: string }) {
  return <span className={cn('quest-rays pointer-events-none absolute', className)} style={{ '--ray': color } as Vars} aria-hidden />;
}

/** Sparks rising, like from a fire. Decoration only. */
export function Sparks({ count = 18, seed = 5, className }: { count?: number; seed?: number; className?: string }) {
  const r = seeded(seed);
  return (
    <span className={cn('pointer-events-none absolute inset-0', className)} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="quest-spark"
          style={
            {
              left: `${4 + r() * 92}%`,
              '--drift': `${(r() - 0.5) * 6}rem`,
              '--rise': `${5 + r() * 7}rem`,
              animationDelay: `${r() * 2}s`,
              animationDuration: `${1.4 + r() * 1.4}s`,
              width: `${0.25 + r() * 0.3}rem`,
              height: `${0.25 + r() * 0.3}rem`,
            } as Vars
          }
        />
      ))}
    </span>
  );
}
