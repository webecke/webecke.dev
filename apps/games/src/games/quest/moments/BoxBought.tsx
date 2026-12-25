/**
 * Someone reached the summit and bought a Box: sun rays, confetti, "Ann got a Box!", the
 * Box itself in the middle (the page passes the real, animated one as `children`), and
 * their new count, with the new Box popping onto the row. About 5 seconds.
 */
import type { ReactNode } from 'react';
import { Burst, ConfettiBurst, MomentFrame, NO_COLOR, PlaceholderBox, Portrait, Rays, type Vars, type Who } from './parts';

export function BoxBought({ name, picture, color, token, boxes, children }: Who & { boxes: number; children?: ReactNode }) {
  const who = color ?? NO_COLOR;
  const shown = Math.min(boxes, 10);
  return (
    <MomentFrame label={`${name} got a Box`} hot style={{ '--who': who } as Vars}>
      <span className="quest-glow-who absolute inset-0 -z-10" aria-hidden />
      <Rays color="rgb(255 222 140 / 0.42)" className="top-[56%] left-1/2 size-[150rem]" />
      <ConfettiBurst count={90} delay={0.75} />

      <div className="absolute inset-0 z-10 flex flex-col items-center justify-between pt-[3rem] pb-[3.2rem]">
        <header role="status" aria-live="polite" className="quest-title-in flex items-center gap-[2rem]" style={{ animationDelay: '0.1s' }}>
          <Portrait name={name} picture={picture} color={who} token={token} className="size-[8rem] [--ring:0.45rem]" />
          <h2 className="font-heading max-w-[60rem] truncate text-[5.8rem] leading-[1.1] font-bold text-white [text-shadow:0_0.35rem_0_rgb(80_20_10/0.45)]">
            {name} got a Box!
          </h2>
        </header>

        <div className="relative flex flex-1 items-center justify-center">
          <span className="quest-box-shadow absolute bottom-[8%] left-1/2 h-[2.6rem] w-[19rem] -translate-x-1/2 rounded-[50%]" aria-hidden />
          <div className="quest-box-drop relative" style={{ animationDelay: '0.35s' }}>
            {children ?? <PlaceholderBox className="quest-m-float size-[20rem]" />}
          </div>
          <Burst delay={0.8} count={14} distance={17} />
        </div>

        <div className="quest-rise flex flex-col items-center gap-[0.8rem]" style={{ animationDelay: '1.3s' }}>
          <ul className="flex items-end gap-[0.6rem]" aria-hidden>
            {Array.from({ length: shown }, (_, i) => {
              const fresh = i === shown - 1;
              return (
                <li key={i} className={fresh ? 'quest-pop' : undefined} style={fresh ? { animationDelay: '1.8s' } : undefined}>
                  <PlaceholderBox className={fresh ? 'size-[4.6rem]' : 'size-[3.4rem] opacity-90'} />
                </li>
              );
            })}
          </ul>
          <p className="font-heading rounded-full bg-[#1b0f36]/70 px-[1.8rem] py-[0.5rem] text-[2.2rem] font-bold text-white ring-1 ring-white/20 backdrop-blur-sm">
            {boxes === 1 ? 'Their first Box' : <>Now <span className="text-[#ffd36a]">{boxes}</span> Boxes</>}
          </p>
        </div>
      </div>
    </MomentFrame>
  );
}
