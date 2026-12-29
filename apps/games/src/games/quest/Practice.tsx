/**
 * Practice before a minigame (docs/quest.md, "Practice"), and the intro card's ? (how to
 * play it).
 *
 * Practice is the whole room's: anyone playing taps Practice on the intro card and the
 * minigame plays as it always does, on the phones and the TV, with its places at the end,
 * but nothing counts and the room goes back to the intro card (`{ t: 'practice' }` in
 * shared/quest/rules.ts). All that's different is `PracticeBanner` across the top of every
 * phone, with End practice, and `TvPracticeBanner` across the top of the TV.
 */
import { Button, Dialog, cn } from '@webecke/ui';
import { CircleHelp, Dumbbell, X } from 'lucide-react';
import { useState } from 'react';
import type { MinigameId } from '../../../shared/quest/minigames/index';
import { gameFor, type Stakes } from '../../../shared/quest/rules';
import { scoringLine } from './howto';

/** Across the top of every phone while the room practices: that nothing counts, who started it, and End practice. */
export function PracticeBanner({ by, onEnd, disabled }: { by: string | null; onEnd: (() => void) | null; disabled: boolean }) {
  return (
    <section aria-label="Practice" className="bg-primary text-primary-foreground flex flex-wrap items-center gap-x-2 gap-y-2 rounded-2xl px-3 py-2 sm:gap-x-3 sm:px-4 shadow-card">
      <Dumbbell className="size-6 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-heading text-base leading-tight font-bold whitespace-nowrap uppercase sm:text-lg">Practice mode</p>
        <p className="text-sm opacity-90" aria-live="polite">
          Nothing counts.{by && ` ${by} started it.`}
        </p>
      </div>
      {onEnd && (
        <Button variant="secondary" onClick={onEnd} disabled={disabled}>
          <X /> End practice
        </Button>
      )}
    </section>
  );
}

/** Across the top of the TV while the room practices: the rest of the screen is the minigame's, as in a real round. */
export function TvPracticeBanner({ name, className }: { name: string; className?: string }) {
  return (
    <p className={cn('font-heading flex min-w-0 items-center justify-center gap-[1rem] rounded-full bg-[#1f8f4e] px-[2rem] text-[2rem] leading-none font-bold text-white ring-[0.2rem] ring-white/40', className)}>
      <Dumbbell className="size-[2.2rem] shrink-0" aria-hidden />
      <span className="shrink-0 tracking-[0.15em] uppercase">Practice mode</span>
      <span className="truncate text-[1.6rem] font-semibold opacity-90">{name} · nothing counts</span>
    </p>
  );
}

/** The ?: how to play the minigame, its controls, how it scores in Quest and its tips, in a dialog. */
export function HowToPlay({ id, sided, double, teams, duel }: { id: MinigameId; /** Played with two sides, which has its own words. */ sided: boolean; double: boolean; teams: boolean; /** A duel's stakes. */ duel?: Stakes }) {
  const [open, setOpen] = useState(false);
  const game = gameFor(id, sided);
  return (
    <>
      <Button variant="ghost" size="icon" aria-label={`How to play ${game.name}`} onClick={() => setOpen(true)} className="-my-2 shrink-0">
        <CircleHelp className="size-6" />
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`How to play ${game.name}`} footer={<Button onClick={() => setOpen(false)}>Got it</Button>}>
        <div className="flex flex-col gap-4">
          <p>{game.how}</p>
          <div>
            <h4 className="font-semibold">Controls</h4>
            <p className="text-muted-foreground">{game.controls}</p>
          </div>
          <div>
            <h4 className="font-semibold">Scoring in Quest</h4>
            <p className="text-muted-foreground">{scoringLine({ double, teams, duel }, game.sides)}</p>
          </div>
          {!!game.tips?.length && (
            <div>
              <h4 className="font-semibold">Tips</h4>
              <ul className="text-muted-foreground list-disc space-y-1 pl-5">
                {game.tips!.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Dialog>
    </>
  );
}
