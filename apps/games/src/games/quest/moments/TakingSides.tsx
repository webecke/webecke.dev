/**
 * Two sides (docs/quest.md, "Two sides"): each piece shows the color of the space it ended on,
 * the greens flip like a coin to red or blue, then red slides to the left and blue to the
 * right. It goes by how long is left (`endsIn`) on the screens' clock, so a TV that opens
 * partway through joins it where it is, and a pause holds it. When and where: sidesLayout.ts.
 */
import { useEffect, useState } from 'react';
import { cn } from '@webecke/ui';
import { SIDES_MS } from '../../../../shared/quest/rules';
import type { SideColor, Split } from '../../../../shared/quest/sides';
import { screenNow, useScreenNow } from '../../../party/clock';
import { playNote } from '../sound';
import { Burst, MomentFrame, Portrait, type Vars, type Who } from './parts';
import { APART_MS, CARD, FLIP_MS, SIDES_SHOWN_MS, SIDE_HEAD, STAGE, flipsAt, sideBox, sidesLayout } from './sidesLayout';
import { SIDE_LOOK, SideMark } from './sideLook';

export function TakingSides({ split, who, endsIn }: { split: Split; who: Who[]; endsIn: number | null }) {
  const [began] = useState(() => screenNow() - (SIDES_MS - Math.min(SIDES_MS, endsIn ?? SIDES_MS)));
  const now = useScreenNow(true, 50) - began;
  const flips = flipsAt(split);
  const spots = sidesLayout(split.color);
  const apart = now >= APART_MS;
  const count = (c: SideColor) => split.color.filter((x) => x === c).length;
  const small = Math.min(count('red'), count('blue'));
  const big = Math.max(count('red'), count('blue'));
  const title = split.shape === 'few' ? `${small} against ${big}!` : 'Half against half!';

  useEffect(() => {
    // A note as each coin lands, then one for each side as they part.
    const t = screenNow() - began;
    const at = flips.flatMap((ms, i) => (ms === null ? [] : [{ ms, f: split.color[i] === 'red' ? 440 : 587 }]));
    const notes = [...at, { ms: APART_MS, f: 392 }, { ms: APART_MS + 170, f: 523 }, { ms: APART_MS + 340, f: 784 }];
    const off = notes.filter((n) => n.ms > t).map((n) => playNote(n.f, 0.3, { inMs: n.ms - t }));
    return () => off.forEach((cancel) => cancel());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <MomentFrame label="Two sides" dim>
      {(['red', 'blue'] as const).map((c) => (
        <span
          key={c}
          className={cn('quest-side-wash absolute inset-y-0 w-1/2', c === 'red' ? 'left-0' : 'right-0', !apart && (c === 'red' ? '-translate-x-full' : 'translate-x-full'))}
          style={{ background: `linear-gradient(${c === 'red' ? '100deg' : '260deg'}, ${SIDE_LOOK[c].bg}, color-mix(in oklab, ${SIDE_LOOK[c].bg} 45%, transparent))` }}
          aria-hidden
        />
      ))}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-[1.6rem]">
        <header className="flex h-[9.4rem] flex-col items-center justify-center text-center" role="status" aria-live="polite">
          <h2 key={String(apart)} className="quest-pop font-heading text-[5.4rem] leading-none font-bold text-white [text-shadow:0_0.3rem_0_rgb(0_0_0/0.35)]">
            {apart ? title : 'Two sides!'}
          </h2>
          <p className="mt-[0.9rem] text-[1.9rem] leading-tight font-medium text-white/90">
            {apart ? 'The minigame is next.' : 'Your space picks your side. Green flips a coin.'}
          </p>
          {now >= SIDES_SHOWN_MS && (
            <span className="sr-only">
              {(['red', 'blue'] as const).map((c) => `${SIDE_LOOK[c].word}: ${who.filter((_, i) => split.color[i] === c).map((w) => w.name).join(', ')}.`).join(' ')}
            </span>
          )}
        </header>
        <div className="relative" style={{ width: `${STAGE.w}rem`, height: `${STAGE.h}rem` }}>
          {apart &&
            (['red', 'blue'] as const).map((c) => (
              <p
                key={c}
                className="quest-pop font-heading absolute top-0 flex items-center justify-center gap-[0.8rem] text-[2.6rem] leading-none font-bold text-white"
                style={{ left: `${sideBox(c).x}rem`, width: `${sideBox(c).w}rem`, height: `${SIDE_HEAD}rem`, animationDelay: '0.35s' }}
              >
                <SideMark side={c} className="size-[2.2rem]" /> {SIDE_LOOK[c].word}
              </p>
            ))}
          {apart && (
            <span className="quest-vs font-heading absolute top-1/2 left-1/2 text-[3rem] leading-none font-bold text-[#ffd36a] italic" style={{ animationDelay: '0.4s', translate: '-50% -50%' }} aria-hidden>
              VS
            </span>
          )}
          <ul aria-label="Every piece">
            {who.map((w, i) => {
              const spot = spots[i];
              const side = split.color[i];
              if (!spot || !side) return null;
              const lands = flips[i] ?? null;
              const landed = lands === null || now >= lands;
              const turning = lands !== null && !landed && now >= lands - FLIP_MS;
              const at = apart ? spot.apart : spot.together;
              const look = landed ? side : 'green';
              return (
                <li key={i} className="quest-side-card absolute top-0 left-0" style={{ width: `${CARD.w}rem`, height: `${CARD.h}rem`, transform: `translate(${at.x}rem, ${at.y}rem)` }}>
                  <div className="quest-pop flex size-full flex-col items-center rounded-[1.4rem] bg-[#140c31]/85 px-[0.4rem] pt-[0.8rem] ring-[0.25rem] ring-(--side)" style={{ '--side': SIDE_LOOK[look].light, animationDelay: `${Math.max(0, 0.15 + i * 0.07)}s` } as Vars}>
                    <Portrait name={w.name} picture={w.picture} token={w.token} color={w.color} className="size-[6.4rem]" />
                    <span className="mt-[0.4rem] w-full truncate text-center text-[1.4rem] leading-tight font-semibold text-white">{w.name}</span>
                    <span className="relative mt-auto mb-[0.7rem]">
                      {/* The space's color: a green one spins like a coin till it lands on its side. */}
                      <span className={cn('flex h-[2.6rem] items-center gap-[0.5rem] rounded-full px-[1rem] text-[1.3rem] font-bold text-white', turning && 'quest-side-coin')} style={{ background: SIDE_LOOK[look].bg }}>
                        <SideMark side={look} className="size-[1.2rem]" /> {SIDE_LOOK[look].word}
                      </span>
                      {lands !== null && landed && !apart && <Burst count={8} distance={3.5} color={SIDE_LOOK[side].light} />}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </MomentFrame>
  );
}
