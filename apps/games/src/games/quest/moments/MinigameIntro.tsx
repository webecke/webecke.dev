/**
 * The minigame's title card: its icon, its name, how to play in a line and the controls,
 * then everyone's picture, each lighting up with a check as they tap Ready, and a ring
 * counting down. It stays up until everyone's ready or the time runs out (the page decides).
 */
import { Check, Smartphone } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@webecke/ui';
import { MomentFrame, Portrait, type Vars, type Who } from './parts';

export interface ReadyPlayer extends Who {
  ready: boolean;
}

export function MinigameIntro({
  name,
  how,
  controls,
  icon,
  ready,
  secondsLeft,
  seconds = 15,
}: {
  name: string;
  /** One line on how to play. */
  how: string;
  /** "Tilt to steer, tap to jump". */
  controls: string;
  /** The minigame's icon, drawn big. */
  icon: ReactNode;
  ready: ReadyPlayer[];
  secondsLeft: number;
  /** How long the card waits at most, for the ring. */
  seconds?: number;
}) {
  const count = ready.filter((r) => r.ready).length;
  const big = ready.length <= 6;
  const small = ready.length > 12;
  return (
    <MomentFrame label={`Next minigame: ${name}`} dim>
      <div className="absolute inset-0 flex flex-col items-center justify-between px-[5rem] pt-[4rem] pb-[3.2rem]">
        <p className="quest-rise flex items-center gap-[0.8rem] rounded-full bg-white/12 px-[1.6rem] py-[0.5rem] text-[1.4rem] font-semibold tracking-[0.3em] text-[#ffd36a] uppercase ring-1 ring-white/20 backdrop-blur-sm">
          Minigame
        </p>

        <div className="flex w-full max-w-[78rem] items-center justify-center gap-[3.5rem]">
          <div className="quest-tile-in shrink-0" style={{ animationDelay: '0.15s' }}>
            <div className="quest-icon-tile flex size-[17rem] items-center justify-center rounded-[3rem] [&_svg]:size-[11rem]" aria-hidden>
              {icon}
            </div>
          </div>
          <div className="min-w-0">
            <h2 className="quest-title-in font-heading text-[6.4rem] leading-[0.95] font-bold text-white [text-shadow:0_0.3rem_0_rgb(0_0_0/0.3)]" style={{ animationDelay: '0.3s' }}>
              {name}
            </h2>
            <p className="quest-rise mt-[1.2rem] max-w-[46rem] text-[2.2rem] leading-snug font-medium text-[#f3ecff]" style={{ animationDelay: '0.55s' }}>
              {how}
            </p>
            <p
              className="quest-rise mt-[1.4rem] inline-flex items-center gap-[0.8rem] rounded-[1rem] bg-black/30 px-[1.3rem] py-[0.6rem] text-[1.6rem] font-semibold text-[#ffd36a] ring-1 ring-[#ffd36a]/40"
              style={{ animationDelay: '0.7s' }}
            >
              <Smartphone className="size-[1.8rem]" aria-hidden />
              {controls}
            </p>
          </div>
        </div>

        <div className="quest-rise flex w-full max-w-[80rem] items-end justify-center gap-[3rem]" style={{ animationDelay: '0.9s' }}>
          <div className="min-w-0 flex-1">
            <p className="mb-[1.2rem] text-center text-[1.6rem] font-medium text-white/85" aria-live="polite">
              {count === ready.length ? 'Everyone’s ready!' : `Tap Ready on your phone · ${count} of ${ready.length} ready`}
            </p>
            <ul className={cn('flex flex-wrap justify-center', big ? 'gap-[2.2rem]' : small ? 'gap-[0.9rem]' : 'gap-[1.4rem]')}>
              {ready.map((p, i) => (
                <li key={`${p.name}-${i}`} className={cn('flex flex-col items-center gap-[0.5rem]', big ? 'w-[8rem]' : small ? 'w-[4.4rem]' : 'w-[6rem]')}>
                  <span className={cn('relative', p.ready ? 'quest-ready' : 'quest-waiting')}>
                    <Portrait name={p.name} picture={p.picture} color={p.ready ? '#5ee08f' : 'rgb(255 255 255 / 0.35)'} className={cn(big ? 'size-[6.4rem]' : small ? 'size-[3.8rem] [--ring:0.2rem]' : 'size-[5rem] [--ring:0.28rem]')} />
                    {!p.ready && (
                      <span className={cn('absolute -right-[0.4rem] -bottom-[0.2rem] flex items-center justify-center gap-[0.12rem] rounded-full bg-[#3a2f63] ring-[0.2rem] ring-[#140c31]', small ? 'size-[1.6rem]' : 'size-[2.4rem]')}>
                        {[0, 1, 2].map((d) => (
                          <span key={d} className="quest-dot size-[0.32rem] rounded-full bg-white/80" style={{ animationDelay: `${d * 0.18}s` }} />
                        ))}
                      </span>
                    )}
                    {p.ready && (
                      <span className={cn('quest-check absolute -right-[0.4rem] -bottom-[0.2rem] flex items-center justify-center rounded-full bg-[#2fbf6b] text-white ring-[0.2rem] ring-[#140c31]', small ? 'size-[1.6rem]' : 'size-[2.4rem]')}>
                        <Check className={small ? 'size-[1.1rem]' : 'size-[1.6rem]'} strokeWidth={3.5} aria-hidden />
                      </span>
                    )}
                  </span>
                  {!small && (
                    <span className={cn('w-full truncate text-center text-[1.3rem] font-semibold', p.ready ? 'text-white' : 'text-white/60')}>{p.name}</span>
                  )}
                  <span className="sr-only">{p.ready ? 'ready' : 'not ready yet'}</span>
                </li>
              ))}
            </ul>
          </div>
          <Countdown left={secondsLeft} total={seconds} />
        </div>
      </div>
    </MomentFrame>
  );
}

/** A ring that empties as the seconds run out, red for the last five. */
function Countdown({ left, total }: { left: number; total: number }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, left / Math.max(1, total)));
  const low = left <= 5;
  return (
    <div className={cn('quest-countdown relative size-[8.5rem] shrink-0', low && 'quest-countdown-low')} role="timer" aria-label={`${left} seconds left`}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="rgb(15 10 40 / 0.7)" stroke="rgb(255 255 255 / 0.15)" strokeWidth="8" />
        <circle
          className="quest-countdown-arc"
          cx="50"
          cy="50"
          r={r}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          style={{ strokeDashoffset: c * (1 - frac) } as Vars}
        />
      </svg>
      <span key={left} className="quest-tick font-heading absolute inset-0 flex items-center justify-center text-[3.4rem] font-bold text-white tabular-nums" aria-hidden>
        {Math.max(0, Math.ceil(left))}
      </span>
    </div>
  );
}
