/**
 * The minigame's title card: its icon, its name, how to play in a line and the controls,
 * then everyone's picture, each lighting up with a check as they tap Ready, and the host who
 * starts it. It has no clock: it stays up until everyone's ready or the host taps Start (the
 * page decides). With uneven teams, it shows each team's piece, who's in for it and who sits
 * this one out.
 *
 * Along the bottom, a how-to box goes through the minigame's lines (how, controls, scoring
 * and its tips: ../howto.ts), one every few seconds, on the screens' clock so it holds while
 * the party is paused. While the room practices (`practice`), a Practice banner tops it and
 * the ready line says so.
 */
import { Check, Dumbbell, Play, Smartphone } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@webecke/ui';
import { screenNow, useScreenNow } from '../../../party/clock';
import { howToAt, type HowToLine } from '../howto';
import type { TokenId } from '../../../../shared/quest/tokens';
import { TokenChip } from '../tokens';
import { MomentFrame, Portrait, type Vars, type Who } from './parts';

export interface ReadyPlayer extends Who {
  ready: boolean;
}

/** A team in a minigame with uneven teams: its piece, who plays and who sits out. */
export interface LineupTeam {
  token: TokenId | null;
  /** Its color, any CSS color. */
  color: string;
  in: ReadyPlayer[];
  out: Who[];
}

export function MinigameIntro({
  name,
  how,
  controls,
  icon,
  ready,
  host,
  teams,
  lines = [],
  practice = null,
}: {
  name: string;
  /** One line on how to play. */
  how: string;
  /** "Tilt to steer, tap to jump". */
  controls: string;
  /** The minigame's icon, drawn big. */
  icon: ReactNode;
  ready: ReadyPlayer[];
  /** The room's host, who starts it from their phone. */
  host: Who;
  /** Uneven teams: who's in for each team and who sits out, instead of one row of faces. */
  teams?: LineupTeam[];
  /** What the how-to box goes through. */
  lines?: HowToLine[];
  /** The room is practicing it, started by this person (or someone gone: an empty name). */
  practice?: { name: string } | null;
}) {
  const count = ready.filter((r) => r.ready).length;
  // Many teams' lineups take two rows: a smaller tile leaves them room.
  const roomy = !teams || teams.length <= 4;
  const big = ready.length <= 6;
  const small = ready.length > 12;
  // With the how-to box along the bottom (which has the controls too), the middle is
  // shorter: a smaller tile and title, and the how in two lines at most, so it all fits a
  // 1280×720 TV.
  const boxed = lines.length > 0;
  return (
    <MomentFrame label={`Next minigame: ${name}`} dim>
      <div className={cn('absolute inset-0 flex flex-col items-center justify-between px-[5rem]', boxed ? 'gap-[0.8rem] pt-[2.2rem] pb-[1.6rem]' : roomy ? 'pt-[4rem] pb-[3.2rem]' : 'pt-[2.4rem] pb-[1.8rem]')}>
        {practice ? (
          <p className="quest-rise flex items-center gap-[1rem] rounded-full bg-[#2fbf6b] px-[2.2rem] py-[0.6rem] text-[2rem] font-bold tracking-[0.3em] text-white uppercase shadow-[0_0.4rem_1.4rem_rgb(0_0_0/0.35)] ring-[0.2rem] ring-white/40">
            <Dumbbell className="size-[2.2rem]" aria-hidden />
            Practice
          </p>
        ) : (
          <p className="quest-rise flex items-center gap-[0.8rem] rounded-full bg-white/12 px-[1.6rem] py-[0.5rem] text-[1.4rem] font-semibold tracking-[0.3em] text-[#ffd36a] uppercase ring-1 ring-white/20 backdrop-blur-sm">
            Minigame
          </p>
        )}

        <div className="flex w-full max-w-[78rem] items-center justify-center gap-[3.5rem]">
          <div className="quest-tile-in shrink-0" style={{ animationDelay: '0.15s' }}>
            <div className={cn('quest-icon-tile flex items-center justify-center', roomy && !boxed ? 'size-[17rem] rounded-[3rem] [&_svg]:size-[11rem]' : roomy ? 'size-[11.5rem] rounded-[2.4rem] [&_svg]:size-[7.5rem]' : boxed ? 'size-[7.5rem] rounded-[1.8rem] [&_svg]:size-[4.8rem]' : 'size-[10rem] rounded-[2.2rem] [&_svg]:size-[6.4rem]')} aria-hidden>
              {icon}
            </div>
          </div>
          <div className="min-w-0">
            <h2 className={cn('quest-title-in font-heading leading-[0.95] font-bold', roomy && !boxed ? 'text-[6.4rem]' : roomy ? 'text-[5.2rem]' : boxed ? 'text-[3.6rem]' : 'text-[4.4rem]', ' text-white [text-shadow:0_0.3rem_0_rgb(0_0_0/0.3)]')} style={{ animationDelay: '0.3s' }}>
              {name}
            </h2>
            <p
              className={cn(
                'quest-rise leading-snug font-medium text-[#f3ecff]',
                boxed ? (roomy ? 'mt-[0.9rem] line-clamp-2 max-w-[56rem] text-[1.9rem]' : 'mt-[0.5rem] line-clamp-2 max-w-[60rem] text-[1.5rem]') : roomy ? 'mt-[1.2rem] max-w-[46rem] text-[2.2rem]' : 'mt-[0.8rem] max-w-[46rem] text-[1.8rem]',
              )}
              style={{ animationDelay: '0.55s' }}
            >
              {how}
            </p>
            {!boxed && (
              <p
                className={cn('quest-rise inline-flex items-center gap-[0.8rem] rounded-[1rem] bg-black/30 px-[1.3rem] py-[0.6rem] text-[1.6rem] font-semibold text-[#ffd36a] ring-1 ring-[#ffd36a]/40', roomy ? 'mt-[1.4rem]' : 'mt-[0.9rem]')}
                style={{ animationDelay: '0.7s' }}
              >
                <Smartphone className="size-[1.8rem]" aria-hidden />
                {controls}
              </p>
            )}
          </div>
        </div>

        <div className="quest-rise flex w-full max-w-[80rem] items-end justify-center gap-[3rem]" style={{ animationDelay: '0.9s' }}>
          <div className="min-w-0 flex-1">
            <div className="mb-[0.8rem] flex flex-wrap items-center justify-center gap-x-[1.6rem] gap-y-[0.6rem]">
              <p className="text-[1.6rem] font-medium text-white/85" aria-live="polite">
                {practice
                  ? `Practicing on phones${practice.name ? ` · ${practice.name} started it` : ''} · it doesn’t count`
                  : count === ready.length
                    ? 'Everyone’s ready!'
                    : `Tap Ready on your phone · ${count} of ${ready.length} ready`}
              </p>
              {!practice && <Starter who={host} />}
            </div>
            {teams ? (
              <Lineup teams={teams} />
            ) : (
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
            )}
          </div>
        </div>
        {boxed && <HowToBox lines={lines} />}
      </div>
    </MomentFrame>
  );
}

/**
 * The how-to box along the bottom: one line at a time, fading to the next every few
 * seconds (`howToAt`), from when it first showed, on the screens' clock.
 */
export function HowToBox({ lines }: { lines: HowToLine[] }) {
  const [since] = useState(screenNow);
  const now = useScreenNow(true, 250);
  const at = howToAt(now - since, lines.length);
  const line = lines[at]!;
  return (
    <div className="quest-rise w-full max-w-[80rem] shrink-0" style={{ animationDelay: '1.1s' }}>
      <div className="flex h-[7rem] items-center gap-[1.6rem] rounded-[1.6rem] bg-black/45 px-[2rem] py-[0.8rem] ring-1 ring-white/20 backdrop-blur-sm">
        <div key={at} className="quest-fade flex min-w-0 flex-1 items-center gap-[1.6rem]">
          <span className="shrink-0 rounded-full bg-[#ffd36a] px-[1rem] py-[0.2rem] text-[1.2rem] font-bold tracking-[0.12em] text-[#140c31] uppercase">{line.label}</span>
          <p className="line-clamp-3 min-w-0 text-[1.6rem] leading-[1.3] font-medium text-balance text-white">{line.text}</p>
        </div>
        <span className="flex shrink-0 gap-[0.4rem]" aria-hidden>
          {lines.map((_, i) => (
            <span key={i} className={cn('size-[0.6rem] rounded-full', i === at ? 'bg-[#ffd36a]' : 'bg-white/25')} />
          ))}
        </span>
      </div>
    </div>
  );
}

/**
 * Uneven teams: a card a team, with its piece on top, who plays this one and, beside them, who
 * sits it out. More than four teams go in rows of four, smaller.
 */
function Lineup({ teams }: { teams: LineupTeam[] }) {
  const many = teams.length > 4;
  const most = Math.max(1, ...teams.map((t) => t.in.length));
  const face = many ? (most > 1 ? 'size-[3.1rem] [--ring:0.18rem]' : 'size-[3.8rem] [--ring:0.22rem]') : most > 2 ? 'size-[4.6rem] [--ring:0.24rem]' : 'size-[5.8rem]';
  return (
    <ul className={cn('mx-auto flex flex-wrap items-stretch justify-center pt-[1.3rem]', many ? 'gap-x-[0.8rem] gap-y-[1.4rem]' : 'gap-[1.6rem]')}>
      {teams.map((t, i) => (
        <li
          key={i}
          className={cn(
            'relative flex items-center rounded-[1.4rem] bg-black/30 ring-[0.2rem] ring-(--team)',
            many ? 'w-[calc((100%-2.4rem)/4)] max-w-[17rem] justify-center gap-[0.5rem] px-[0.6rem] pt-[1.4rem] pb-[0.5rem]' : 'gap-[1rem] px-[1.2rem] pt-[1.7rem] pb-[0.8rem]',
          )}
          style={{ '--team': t.color } as Vars}
        >
          <TokenChip token={t.token} color={t.color} className={cn('absolute left-1/2 -translate-x-1/2', many ? '-top-[1.2rem] size-[2.4rem]' : '-top-[1.6rem] size-[3.2rem]')} />
          <ul className={cn('flex justify-center', many ? 'gap-[0.3rem]' : 'gap-[0.9rem]')}>
            {t.in.map((p, j) => (
              <li key={`${p.name}-${j}`} className={cn('flex flex-col items-center gap-[0.3rem]', many ? 'w-[3.9rem]' : 'w-[6.6rem]')}>
                <span className={cn('relative', p.ready ? 'quest-ready' : 'quest-waiting')}>
                  <Portrait name={p.name} picture={p.picture} color={p.ready ? '#5ee08f' : 'rgb(255 255 255 / 0.35)'} className={face} />
                  <span
                    className={cn(
                      'absolute -right-[0.4rem] -bottom-[0.2rem] flex items-center justify-center gap-[0.12rem] rounded-full ring-[0.2rem] ring-[#140c31]',
                      many ? 'size-[1.5rem]' : 'size-[2.2rem]',
                      p.ready ? 'quest-check bg-[#2fbf6b] text-white' : 'bg-[#3a2f63]',
                    )}
                  >
                    {p.ready ? (
                      <Check className="size-[70%]" strokeWidth={3.5} aria-hidden />
                    ) : (
                      [0, 1, 2].map((d) => <span key={d} className="quest-dot size-[0.32rem] rounded-full bg-white/80" style={{ animationDelay: `${d * 0.18}s` }} />)
                    )}
                  </span>
                </span>
                <span className={cn('w-full truncate text-center font-semibold', many ? 'text-[1rem]' : 'text-[1.2rem]', p.ready ? 'text-white' : 'text-white/60')}>{p.name}</span>
                <span className="sr-only">{p.ready ? 'ready' : 'not ready yet'}</span>
              </li>
            ))}
          </ul>
          {t.out.length > 0 && (
            <div className={cn('flex flex-col items-center justify-center gap-[0.3rem] self-stretch border-l border-white/15', many ? 'pl-[0.5rem]' : 'pl-[1rem]')}>
              <p className={cn('font-semibold tracking-[0.12em] whitespace-nowrap text-white/60 uppercase', many ? 'text-[0.8rem]' : 'text-[0.95rem]')}>Sits out</p>
              <ul className="flex justify-center gap-[0.4rem]">
                {t.out.map((p, j) => (
                  <li key={`${p.name}-${j}`} className={cn('flex flex-col items-center gap-[0.2rem]', many ? 'w-[3rem]' : 'w-[4.6rem]')}>
                    <Portrait name={p.name} picture={p.picture} color="rgb(255 255 255 / 0.25)" className={cn('opacity-60 grayscale-[0.6]', many ? 'size-[2.2rem] [--ring:0.15rem]' : 'size-[3rem] [--ring:0.18rem]')} />
                    <span className={cn('w-full truncate text-center text-white/55', many ? 'text-[0.85rem]' : 'text-[1rem]')}>{p.name}</span>
                    <span className="sr-only">sitting this one out</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The host, who starts it: "Waiting for Ann to start", with their picture and a Play badge. */
function Starter({ who }: { who: Who }) {
  return (
    <p className="inline-flex max-w-full items-center gap-[0.8rem] rounded-full bg-black/40 py-[0.25rem] pr-[1.3rem] pl-[0.25rem] text-[1.6rem] font-medium text-white ring-1 ring-[#ffd36a]/50 backdrop-blur-sm">
      <span className="relative shrink-0">
        <Portrait name={who.name} picture={who.picture} color={who.color ?? '#ffd36a'} className="size-[2.5rem] [--ring:0.16rem]" />
        <span className="absolute -right-[0.35rem] -bottom-[0.2rem] flex size-[1.3rem] items-center justify-center rounded-full bg-[#ffd36a] text-[#140c31] ring-[0.15rem] ring-[#140c31]">
          <Play className="size-[0.7rem] translate-x-[0.05rem] fill-current" strokeWidth={3} aria-hidden />
        </span>
      </span>
      <span className="min-w-0 truncate">
        Waiting for <span className="font-bold text-[#ffd36a]">{who.name}</span> to start
      </span>
    </p>
  );
}
