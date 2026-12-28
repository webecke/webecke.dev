/**
 * The minigame wheel: after everyone's turn, a big game-show wheel of minigames sweeps in,
 * spins fast, slows with its peg clicking past the pointer, and lands on the round's pick
 * (shared/quest/wheel.ts says where, and when). The pick then glows and its name comes up
 * big, and the intro card takes over. About 5 seconds; 3 after the host's "A different
 * minigame".
 *
 * Every TV draws the same spin from the wheel's start (`elapsed` in the view, on this
 * page's clock), so a TV that opens mid-spin joins it where it is. That's the screens' clock
 * (src/party/clock.ts): the spin holds while the host has the game paused. The rotor turns in a
 * frame loop that sets its transform straight on the element; React only hears when the
 * slice under the pointer changes. People who reduce motion see no spin: the wheel waits,
 * then shows where it landed.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { cn } from '@webecke/ui';
import type { MinigameId } from '../../../../shared/quest/minigames/index';
import { SPIN_KICK, WHEEL_IN_MS, endAngle, landsAt, pegTimes, sliceDeg, spinMs, underPointer, wheelAngle, type Spin } from '../../../../shared/quest/wheel';
import { loadMinigame, minigameIcon } from '../minigames/index';
import { playWheelDing, playWheelTick } from '../sound';
import { screenNow, screenPerf, screenTimeout } from '../../../party/clock';
import { Burst, MomentFrame, Rays, type Vars } from './parts';

/** The wheel as the TV's view gives it. */
export type WheelSpin = Omit<Spin, 'slices'> & { slices: { id: MinigameId; name: string }[]; elapsed: number };

/** Each minigame's slice color: its game's own, near enough, and all different. */
const LOOK: Record<MinigameId, string> = {
  quickdraw: '#ffb703',
  connect4: '#e63946',
  dots: '#2a9d8f',
  filler: '#f77f00',
  tack: '#3d5a40',
  tiles: '#1d3557',
  waddles: '#219ebc',
  sudoku: '#5e60ce',
  wordwood: '#2d6a4f',
  maki: '#c1121f',
  dash: '#6c584c',
  parry: '#4361ee',
  slinger: '#9d4edd',
  buzzybee: '#f4a300',
  turkeytrot: '#bc6c25',
  starslice: '#3a0ca3',
  stopclock: '#ef476f',
  flock: '#55a630',
  followbox: '#a47148',
  copycat: '#06aed5',
  rps: '#d63384',
  trollbridge: '#3f7d4e',
  saucer: '#5b3fb0',
  herd: '#8a5a2b',
  giant: '#5f6f52',
  billy: '#b23a48',
  roundup: '#0f766e',
  marblejar: '#2563eb',
};
const lookOf = (id: string) => LOOK[id as MinigameId] ?? '#7c5cff';

/** A slice's name, short enough for the wheel ("Speed Connect 4" is "Connect 4", "Dash Race" is "Dash"). */
export function shortName(name: string): string {
  return name.replace(/^Speed /, '').replace(/ Race$/, '');
}

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Bulbs round the rim. */
const BULBS = 28;

export function Wheel({ wheel }: { wheel: WheelSpin }) {
  const n = wheel.slices.length;
  const deg = sliceDeg(wheel);
  const pick = wheel.slices[wheel.land]!;
  // When it started, on this page's clock: taken once, from the first view.
  const start = useRef(screenNow() - wheel.elapsed).current;
  const lands = landsAt(wheel);
  const still = useMemo(reduceMotion, []);

  const rotor = useRef<HTMLDivElement>(null);
  const flapper = useRef<HTMLDivElement>(null);
  const blur = useRef<HTMLSpanElement>(null);
  const [under, setUnder] = useState(() => (still ? -1 : underPointer(wheel, wheelAngle(wheel, screenNow() - start))));
  const [landed, setLanded] = useState(() => screenNow() - start >= lands);
  const [spinning, setSpinning] = useState(false);

  // The TV knows the pick already: start its screens downloading for the intro card.
  useEffect(() => {
    void loadMinigame(pick.id).catch(() => {});
  }, [pick.id]);

  // Every click and the ding, set ahead so they're heard as the pegs pass (src/party/ahead.ts).
  useEffect(() => {
    const t = screenNow() - start;
    if (t >= lands) return;
    const pegs = still ? [] : pegTimes(wheel).filter((p) => p.at > t);
    const sounds = [...pegs.map((p) => playWheelTick(p.speed, p.at - t)), playWheelDing(lands - t)];
    return () => sounds.forEach((cancel) => cancel());
    // One spin per wheel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const end = endAngle(wheel);
    const place = (angle: number) => {
      if (rotor.current) rotor.current.style.transform = `rotate(${angle}deg)`;
    };
    if (landed) {
      place(end);
      return;
    }
    if (still) {
      // No spin: the wheel waits, then shows where it stopped.
      place(0);
      return screenTimeout(() => {
        place(end);
        setUnder(wheel.land);
        setLanded(true);
      }, Math.max(0, start + lands - screenNow()));
    }
    let raf = 0;
    let turning = false;
    let last = -1;
    let lastAngle = wheelAngle(wheel, screenNow() - start);
    let lastAt = screenPerf();
    const top = (end / spinMs(wheel)) * SPIN_KICK; // the fastest it goes, degrees a ms
    const frame = () => {
      const t = screenNow() - start;
      const now = screenPerf();
      if (t >= lands) {
        place(end);
        if (flapper.current) flapper.current.style.transform = '';
        if (blur.current) blur.current.style.opacity = '0';
        setUnder(wheel.land);
        setSpinning(false);
        setLanded(true);
        return;
      }
      const angle = wheelAngle(wheel, t);
      place(angle);
      const speed = Math.min(1, Math.abs(angle - lastAngle) / Math.max(1, now - lastAt) / Math.max(0.001, top));
      lastAngle = angle;
      lastAt = now;
      if (blur.current) blur.current.style.opacity = String(Math.max(0, speed - 0.25) * 0.9);
      // The flapper kicks back as each peg passes it, and springs home.
      const past = 1 - (((-angle % deg) + deg) % deg) / deg;
      if (flapper.current) flapper.current.style.transform = `rotate(${-(1 - Math.min(1, past / 0.35)) * 24 * Math.min(1, 0.4 + speed)}deg)`;
      const i = underPointer(wheel, angle);
      if (i !== last) {
        last = i;
        setUnder(i);
      }
      if (t > WHEEL_IN_MS && !turning) {
        turning = true;
        setSpinning(true);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // One spin per wheel: the view's later copies change nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = landed ? pick : under >= 0 ? wheel.slices[under] : null;
  const ShownIcon = shown ? minigameIcon(shown.id) : null;
  const color = shown ? lookOf(shown.id) : '#7c5cff';

  return (
    <MomentFrame label={landed ? `The wheel picked ${pick.name}` : 'The minigame wheel is spinning'} dim>
      <div className="absolute inset-0 flex items-center justify-center gap-[5rem] px-[4rem]">
        {/* The wheel. */}
        <div className={cn('quest-wheel-in relative size-[45rem] shrink-0', landed && 'quest-wheel-landed')} style={{ '--pick': lookOf(pick.id) } as Vars}>
          {landed && <Rays color="rgb(255 226 150 / 0.4)" className="quest-wheel-rays top-1/2 left-1/2 size-[120rem]" />}
          <span className="quest-wheel-glow absolute inset-[1.5rem] rounded-full" aria-hidden />
          {/* The rim, with its bulbs: chasing while it spins, all flashing once it lands. */}
          <div className="quest-wheel-rim absolute inset-0 rounded-full" aria-hidden>
            {Array.from({ length: BULBS }, (_, i) => (
              <span
                key={i}
                className={cn('quest-wheel-bulb', spinning && 'quest-wheel-chase', landed && 'quest-wheel-flash')}
                style={{ '--a': `${(360 / BULBS) * i}deg`, animationDelay: spinning ? `${-(i % 4) * 0.09}s` : `${(i % 2) * 0.15}s` } as Vars}
              />
            ))}
          </div>
          {/* The rotor: slices, their icons and names, and the pegs. */}
          <div className="absolute inset-[2.5rem]">
            <div ref={rotor} className="quest-wheel-rotor absolute inset-0 rounded-full will-change-transform">
              <svg viewBox="-100 -100 200 200" className="absolute inset-0 size-full" aria-hidden>
                <defs>
                  <radialGradient id="quest-wheel-shade" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse">
                    <stop offset="0.25" stopColor="#000" stopOpacity="0.25" />
                    <stop offset="0.6" stopColor="#000" stopOpacity="0" />
                    <stop offset="0.93" stopColor="#fff" stopOpacity="0.12" />
                    <stop offset="1" stopColor="#000" stopOpacity="0.3" />
                  </radialGradient>
                </defs>
                {wheel.slices.map((s, i) => (
                  <path key={i} d={wedge(i * deg, (i + 1) * deg, 100)} fill={lookOf(s.id)} />
                ))}
                {/* Every other slice a touch darker, so like colors side by side still part. */}
                {wheel.slices.map((_, i) => (i % 2 ? <path key={i} d={wedge(i * deg, (i + 1) * deg, 100)} fill="#000" opacity="0.14" /> : null))}
                <circle r="100" fill="url(#quest-wheel-shade)" />
                {wheel.slices.map((_, i) => {
                  const [x, y] = polar(i * deg, 100);
                  return <line key={i} x1="0" y1="0" x2={x} y2={y} stroke="#fff6dc" strokeWidth="1.4" opacity="0.85" />;
                })}
                {/* Once it lands, every slice but the pick dims. */}
                {landed &&
                  wheel.slices.map((_, i) => (i === wheel.land ? null : <path key={`dim-${i}`} className="quest-wheel-dim" d={wedge(i * deg, (i + 1) * deg, 100)} fill="#0b0720" />))}
                {landed && <path className="quest-wheel-win" d={wedge(wheel.land * deg, (wheel.land + 1) * deg, 99)} fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" />}
                <circle r="99" fill="none" stroke="#3a1d0c" strokeWidth="2.5" />
                {wheel.slices.map((_, i) => {
                  const [x, y] = polar(i * deg, 92);
                  return (
                    <g key={i}>
                      <circle cx={x} cy={y} r="3.1" fill="#7a4a12" />
                      <circle cx={x - 0.6} cy={y - 0.6} r="2.2" fill="#ffe08a" />
                    </g>
                  );
                })}
              </svg>
              {wheel.slices.map((s, i) => (
                <Slice key={i} id={s.id} name={s.name} angle={(i + 0.5) * deg} n={n} win={landed && i === wheel.land} />
              ))}
            </div>
            <span ref={blur} className="quest-wheel-blur pointer-events-none absolute inset-0 rounded-full opacity-0" aria-hidden />
            {/* The hub. */}
            <div className="quest-wheel-hub absolute top-1/2 left-1/2 flex size-[8.5rem] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full" aria-hidden>
              <span className="quest-wheel-hub-star size-[4rem]" />
            </div>
          </div>
          {/* The pointer, at the top, with its flapper. */}
          <div className="absolute top-[-1.8rem] left-1/2 z-10 -translate-x-1/2" aria-hidden>
            <div ref={flapper} className="quest-wheel-flapper origin-[50%_2rem]">
              <svg viewBox="0 0 60 84" className="h-[6.6rem] w-[4.7rem] drop-shadow-[0_0.5rem_0.4rem_rgb(0_0_0/0.45)]">
                <path d="M30 82 L6 30 A26 26 0 1 1 54 30 Z" fill="#7a3d0a" />
                <path d="M30 76 L10 30 A22 22 0 1 1 50 30 Z" fill="#ffc94d" />
                <path d="M30 70 L14 30 A18 18 0 0 1 30 10 Z" fill="#fff1b8" opacity="0.6" />
                <circle cx="30" cy="27" r="8" fill="#7a3d0a" />
                <circle cx="28" cy="25" r="3" fill="#ffe9a6" />
              </svg>
            </div>
          </div>
        </div>

        {/* What it's on now, then what it picked. */}
        <div className="flex w-[34rem] shrink-0 flex-col items-center gap-[2rem] text-center">
          <p className="quest-rise flex items-center gap-[0.8rem] rounded-full bg-white/12 px-[1.6rem] py-[0.5rem] text-[1.4rem] font-semibold tracking-[0.3em] text-[#ffd36a] uppercase ring-1 ring-white/20 backdrop-blur-sm">
            {landed ? 'Next up' : 'Minigame wheel'}
          </p>
          <div
            key={landed ? 'landed' : 'spinning'}
            className={cn('quest-wheel-card relative flex w-full flex-col items-center gap-[1.6rem] rounded-[2.4rem] px-[2rem] pt-[2.4rem] pb-[2rem]', landed && 'quest-wheel-card-landed')}
            style={{ '--slice': color } as Vars}
          >
            {landed && <Burst count={16} distance={16} color="#fff3c4" className="top-[8rem]" />}
            <span className={cn('quest-wheel-tile flex size-[12rem] items-center justify-center rounded-[2.6rem] p-[1.6rem]', landed && 'quest-wheel-tile-landed')}>
              {ShownIcon ? <ShownIcon className="size-full" /> : <span className="quest-wheel-hub-star size-[5rem] opacity-70" />}
            </span>
            <h2
              className={cn('font-heading flex h-[11rem] items-center leading-[1.05] font-bold text-white [text-shadow:0_0.3rem_0_rgb(0_0_0/0.35)]', landed ? 'quest-title-in text-[5rem]' : 'text-[4rem] opacity-90')}
              aria-live="polite"
            >
              {landed ? pick.name : shown ? shown.name : 'Spinning…'}
            </h2>
          </div>
          <p className={cn('text-[1.7rem] font-medium text-white/80 transition-opacity', landed ? 'opacity-100' : 'opacity-0')}>Get your phone ready!</p>
        </div>
      </div>
    </MomentFrame>
  );
}

/** One slice's face: its icon on a disc, and its short name near the rim, upright when it's at the top. */
function Slice({ id, name, angle, n, win }: { id: MinigameId; name: string; angle: number; n: number; win: boolean }) {
  const Icon = minigameIcon(id);
  const roomy = n <= 8;
  return (
    <div className="absolute top-0 left-1/2 flex h-1/2 w-[9rem] origin-bottom flex-col items-center pt-[1.7rem]" style={{ transform: `translateX(-50%) rotate(${angle}deg)` } as CSSProperties}>
      <span
        className={cn(
          'font-heading flex h-[3.6rem] w-full items-center justify-center text-center leading-[1.02] font-bold text-white [text-shadow:0_0.15rem_0_rgb(0_0_0/0.5),0_0_0.6rem_rgb(0_0_0/0.35)]',
          roomy ? 'text-[1.75rem]' : 'text-[1.6rem]',
        )}
      >
        {shortName(name)}
      </span>
      <span className={cn('quest-wheel-disc mt-[0.7rem] flex items-center justify-center rounded-full p-[0.8rem]', roomy ? 'size-[6.4rem]' : 'size-[5.6rem]', win && 'quest-wheel-disc-win')} style={{ '--slice': lookOf(id) } as Vars}>
        <Icon className="size-full" />
      </span>
    </div>
  );
}

/** A point `r` from the middle, `deg` clockwise from the top. */
function polar(deg: number, r: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [Math.sin(a) * r, -Math.cos(a) * r];
}

/** A slice of the wheel, from `a` to `b` degrees clockwise from the top. */
function wedge(a: number, b: number, r: number): string {
  const [x1, y1] = polar(a, r);
  const [x2, y2] = polar(b, r);
  return `M0 0 L${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}
