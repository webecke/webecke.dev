/** A little polar scene: penguins on an ice floe, bobbing on the sea. */
import { cn } from '@webecke/ui';
import type { ReactNode } from 'react';
import { Penguin } from './Penguin';

export function Scene({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <div className={cn('scene-sky relative overflow-hidden rounded-2xl', className)}>
      <div className="scene-sun absolute -top-2 right-1 size-20" aria-hidden />
      {children}
      <div className="absolute inset-x-0 bottom-0 h-[46%]" aria-hidden>
        {/* The floe, its penguins, and the sea in front */}
        <svg viewBox="0 0 400 120" preserveAspectRatio="none" className="absolute inset-0 size-full">
          <path d="M70 46c30-12 230-14 262 0 8 4 4 14-6 16-60 10-190 10-252 0-10-2-12-12-4-16z" fill="#f8fcff" />
          <path d="M74 60c64 9 186 9 250 0l-8 14c-60 7-176 7-234 0z" fill="#cfe6f3" />
        </svg>
        <div className="absolute bottom-[56%] left-1/2 flex w-[62%] -translate-x-1/2 items-end justify-center gap-[2%]">
          <Penguin className="waddle w-[24%] [animation-delay:-0.4s]" />
          <Penguin className="waddle w-[30%]" mood="happy" />
          <Penguin className="waddle w-[22%] [animation-delay:-1s]" />
        </div>
        <svg viewBox="0 0 440 120" preserveAspectRatio="none" className="swell absolute -right-6 bottom-0 h-[62%] w-[calc(100%+24px)]">
          <path d="M0 30q27-16 55 0t55 0 55 0 55 0 55 0 55 0 55 0 55 0V120H0z" fill="var(--sea)" opacity="0.55" />
          <path d="M0 52q27-14 55 0t55 0 55 0 55 0 55 0 55 0 55 0 55 0V120H0z" fill="var(--sea)" />
        </svg>
      </div>
    </div>
  );
}
