/**
 * Practice before a minigame, on the phones during its intro (docs/quest.md, "Practice"),
 * and the intro card's ? (how to play it).
 *
 * Practice is the whole room's: anyone playing taps Practice and the room goes into it
 * (`{ t: 'practice' }` in shared/quest/rules.ts); anyone in the game taps End practice and
 * it's back to the intro card, ready marks as they were. While it's on, every phone shows
 * `PracticeBanner` at the top, and each phone playing the minigame plays its own run
 * (`PracticeRun`): the minigame's own practice screen (`MinigameScreens.Practice`, from its
 * kit: kits/practice.tsx), on that phone only, given no `send` and no stream, so nothing
 * reaches the room, the TV or anyone else, and it doesn't count. Play again starts a fresh
 * run. The room says when it's practicing, so a phone that reloads comes back into it.
 */
import { Badge, Button, Dialog } from '@webecke/ui';
import { CircleHelp, Dumbbell, Loader2, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MINIGAMES, type MinigameId } from '../../../shared/quest/minigames/index';
import { scoringLine } from './howto';
import { minigameIcon, useMinigameScreens } from './minigames/index';
import type { MinigameProps } from './minigames/types';

/** Across the top of every phone while the room practices: what's on, who started it, and End practice. */
export function PracticeBanner({ name, by, onEnd, disabled }: { name: string; by: string | null; onEnd: (() => void) | null; disabled: boolean }) {
  return (
    <section aria-label="Practice" className="bg-primary text-primary-foreground flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-4 py-3 shadow-card">
      <Dumbbell className="size-6 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-heading text-xl leading-tight font-bold tracking-wide uppercase">Practice</p>
        <p className="text-sm opacity-90" aria-live="polite">
          {name}: nothing counts.{by && ` ${by} started it.`}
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

/** This phone's own practice run of the minigame, against the computer where it needs one. */
export function PracticeRun({ id, you, people, help }: { id: MinigameId; you: string; people: MinigameProps['people']; help?: ReactNode }) {
  const S = useMinigameScreens(id);
  const game = MINIGAMES[id];
  const Icon = minigameIcon(id);
  const [run, setRun] = useState(0);
  const frame = useRef<HTMLElement>(null);

  // Focus on the frame, not a button, so a game's own keys (Space to jump) never press one.
  // No scrolling to it, so the Practice banner above stays in sight.
  useEffect(() => frame.current?.focus({ preventScroll: true }), [run]);

  return (
    <section ref={frame} tabIndex={-1} aria-label={`Practice: ${game.name}`} className="bg-card flex flex-col gap-3 rounded-3xl border p-4 outline-none sm:p-5">
      <div className="flex items-center gap-2">
        <Icon className="text-primary size-5 shrink-0" />
        <h3 className="min-w-0 flex-1 truncate font-bold">{game.name}</h3>
        <Badge>Practice</Badge>
        {help}
      </div>
      <p className="text-muted-foreground text-sm">On this phone only. It doesn’t count.</p>
      <Button variant="outline" onClick={() => setRun((n) => n + 1)} disabled={!S} className="self-start">
        <RotateCcw /> Play again
      </Button>
      {S ? (
        <S.Practice key={run} game={game} you={you} people={people} />
      ) : (
        <p className="text-muted-foreground flex items-center gap-2">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Getting it ready…
        </p>
      )}
    </section>
  );
}

/** The ?: how to play the minigame, its controls, how it scores in Quest and its tips, in a dialog. */
export function HowToPlay({ id, double, teams }: { id: MinigameId; double: boolean; teams: boolean }) {
  const [open, setOpen] = useState(false);
  const game = MINIGAMES[id];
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
            <p className="text-muted-foreground">{scoringLine({ double, teams })}</p>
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
