/**
 * The minigame's title card: its icon, its name, how to play in a line and the controls,
 * then everyone's picture, each lighting up with a check as they tap Ready. It never says who
 * starts it or that it's waiting on the host. It has no clock: it stays up until everyone's
 * ready or the host taps Start (the page decides). With uneven teams, it shows each team's
 * piece, who's in for it and who sits this one out.
 *
 * Along the bottom, a how-to box goes through the minigame's lines (how, controls, scoring
 * and its tips: ../howto.ts), one every few seconds, on the screens' clock so it holds while
 * the party is paused.
 */
import { Check, Smartphone } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@webecke/ui';
import { screenNow, useScreenNow } from '../../../party/clock';
import { howToAt, type HowToLine } from '../howto';
import type { TokenId } from '../../../../shared/quest/tokens';
import { TokenChip } from '../tokens';
import { MomentFrame, Portrait, type Vars, type Who } from './parts';
import type { SideColor } from '../../../../shared/quest/sides';
import { rowWidth } from './rows';
import { SIDE_LOOK, SideMark } from './sideLook';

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

/** One of a minigame's two sides: what it's called and does, who's on it, and any of their teammates sitting out. */
export interface IntroSide {
  color: SideColor;
  /** "Troll", or "Trolls" for more than one. */
  role: string;
  how: string;
  in: ReadyPlayer[];
  out: Who[];
}

export function MinigameIntro({
  label = 'Minigame',
  name,
  how,
  controls,
  icon,
  ready,
  teams,
  sides,
  lines = [],
}: {
  /** What's over its name: "Minigame", or a duel and its stakes. */
  label?: string;
  name: string;
  /** One line on how to play. */
  how: string;
  /** "Tilt to steer, tap to jump". */
  controls: string;
  /** The minigame's icon, drawn big. */
  icon: ReactNode;
  ready: ReadyPlayer[];
  /** Uneven teams: who's in for each team and who sits out, instead of one row of faces. */
  teams?: LineupTeam[];
  /** Two sides: who's on each and what it does, instead of one row of faces (or the teams). */
  sides?: [IntroSide, IntroSide];
  /** What the how-to box goes through. */
  lines?: HowToLine[];
}) {
  const count = ready.filter((r) => r.ready).length;
  // Many teams' lineups take two rows: a smaller tile leaves them room.
  const roomy = !sides && (!teams || teams.length <= 4);
  const big = ready.length <= 6;
  const small = ready.length > 12;
  // Faces wrap in even rows (12 is 6 and 6, not 11 and a lonely 1): the row's widest is
  // what the 80rem column holds, cut down to the even count (rows.ts).
  const tile = big ? 8 : small ? 4.4 : 7;
  const gap = big ? 2.2 : small ? 0.9 : 1.4;
  const faceRow = rowWidth(ready.length, Math.floor((80 + gap) / (tile + gap)), tile, gap);
  // With the how-to box along the bottom (which has the controls too), the middle is
  // shorter: a smaller tile and title, and the how in two lines at most, so it all fits a
  // 1280×720 TV.
  const boxed = lines.length > 0;
  return (
    <MomentFrame label={`Next minigame: ${name}`} dim>
      <div className={cn('absolute inset-0 flex flex-col items-center justify-between px-[5rem]', boxed ? 'gap-[0.8rem] pt-[2.2rem] pb-[1.6rem]' : roomy ? 'pt-[4rem] pb-[3.2rem]' : 'pt-[2.4rem] pb-[1.8rem]')}>
        <p className="quest-rise flex items-center gap-[0.8rem] rounded-full bg-white/12 px-[1.6rem] py-[0.5rem] text-[1.4rem] font-semibold tracking-[0.3em] text-[#ffd36a] uppercase ring-1 ring-white/20 backdrop-blur-sm">
          {label}
        </p>

        <div className="flex w-full max-w-[78rem] items-center justify-center gap-[3.5rem]">
          <div className="quest-tile-in shrink-0" style={{ animationDelay: '0.15s' }}>
            <div className={cn('quest-icon-tile flex items-center justify-center', roomy && !boxed ? 'size-[17rem] rounded-[3rem]' : roomy ? 'size-[11.5rem] rounded-[2.4rem]' : boxed ? 'size-[7.5rem] rounded-[1.8rem]' : 'size-[10rem] rounded-[2.2rem]')} aria-hidden>
              {/* The icon fills this box (it's given size-full): sizing its svgs instead would blow up an icon made of several (Copycat's marbles, the hands). */}
              <span className={cn('flex', roomy && !boxed ? 'size-[11rem]' : roomy ? 'size-[7.5rem]' : boxed ? 'size-[4.8rem]' : 'size-[6.4rem]')}>{icon}</span>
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
            <p className="mb-[0.8rem] text-center text-[1.6rem] font-medium text-white/85" aria-live="polite">
              {count === ready.length ? 'Everyone’s ready!' : `Tap Ready on your phone · ${count} of ${ready.length} ready`}
            </p>
            {sides ? (
              <SidesLineup sides={sides} />
            ) : teams ? (
              <Lineup teams={teams} />
            ) : (
              <ul className={cn('mx-auto flex flex-wrap justify-center', big ? 'gap-[2.2rem]' : small ? 'gap-[0.9rem]' : 'gap-[1.4rem]')} style={{ maxWidth: `${faceRow}rem` }}>
                {ready.map((p, i) => (
                  <li key={`${p.name}-${i}`} className={cn('flex flex-col items-center gap-[0.5rem]', big ? 'w-[8rem]' : small ? 'w-[4.4rem]' : 'w-[7rem]')}>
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


/** Two sides: a panel each, the first (the few) narrower, with its shape, what it's called, what it does and its people. */
function SidesLineup({ sides }: { sides: [IntroSide, IntroSide] }) {
  // One apart is still halves.
  const few = sides[0].in.length < sides[1].in.length && (sides[0].in.length < 2 || sides[1].in.length - sides[0].in.length > 1);
  return (
    <div className={cn('mx-auto grid items-stretch gap-[1.4rem]', few ? 'grid-cols-[2fr_3fr]' : 'grid-cols-2')}>
      {sides.map((s) => {
        // Names under the faces while they fit in a row; past that, smaller faces in even rows.
        const named = s.in.length <= (few && s === sides[0] ? 4 : 7);
        const tile = named ? (few && s === sides[1] ? 5.8 : 6.2) : 3.5;
        const room = few && s === sides[1] ? 44 : few ? 28 : 36;
        const gap = named ? 0.5 : 0.6;
        return (
          <section key={s.color} aria-label={s.role} className="flex min-w-0 flex-col items-center rounded-[1.6rem] bg-black/35 px-[1.2rem] pb-[0.8rem] ring-[0.22rem] ring-(--side)" style={{ '--side': SIDE_LOOK[s.color].light } as Vars}>
            <h3 className="font-heading -mt-[0.2rem] flex items-center gap-[0.7rem] rounded-b-[1.1rem] px-[1.6rem] py-[0.5rem] text-[2rem] leading-none font-bold text-white" style={{ background: SIDE_LOOK[s.color].bg }}>
              <SideMark side={s.color} className="size-[1.5rem]" /> {s.role}
              {!s.role.startsWith(SIDE_LOOK[s.color].word) && <span className="sr-only">, the {SIDE_LOOK[s.color].word.toLowerCase()} side</span>}
            </h3>
            <p className="mt-[0.6rem] text-center text-[1.5rem] leading-snug font-medium text-balance text-[#f3ecff]">{s.how}</p>
            <ul className="mx-auto mt-[0.8rem] flex flex-1 flex-wrap content-center items-start justify-center" style={{ gap: `${named ? gap : 0.9}rem ${gap}rem`, maxWidth: `${rowWidth(s.in.length, Math.floor((room + gap) / (tile + gap)), tile, gap)}rem` }}>
              {s.in.map((p, i) => (
                <li key={`${p.name}-${i}`} className="flex flex-col items-center gap-[0.3rem]" style={{ width: `${tile}rem` }}>
                  <span className={cn('relative', p.ready ? 'quest-ready' : 'quest-waiting')}>
                    <Portrait name={p.name} picture={p.picture} color={p.ready ? '#5ee08f' : 'rgb(255 255 255 / 0.35)'} className={named ? 'size-[4.6rem] [--ring:0.26rem]' : 'size-[3.2rem] [--ring:0.18rem]'} />
                    {p.ready && (
                      <span className={cn('quest-check absolute -right-[0.4rem] -bottom-[0.2rem] flex items-center justify-center rounded-full bg-[#2fbf6b] text-white ring-[0.2rem] ring-[#140c31]', named ? 'size-[2rem]' : 'size-[1.5rem]')}>
                        <Check className="size-[70%]" strokeWidth={3.5} aria-hidden />
                      </span>
                    )}
                  </span>
                  <span className={cn(named ? 'w-full truncate text-center text-[1.2rem] font-semibold' : 'sr-only', p.ready ? 'text-white' : 'text-white/70')}>{p.name}</span>
                  <span className="sr-only">{p.ready ? 'ready' : 'not ready yet'}</span>
                </li>
              ))}
            </ul>
            {s.out.length > 0 && (
              <p className="mt-[0.6rem] max-w-full truncate text-[1.1rem] text-white/70">
                Sitting out: {s.out.map((p) => p.name).join(', ')}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
