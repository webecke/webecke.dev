/**
 * A practice run before a minigame, on the phone during its intro (docs/quest.md, "A
 * minigame"): for anyone who doesn't know how to play it. Practice opens the minigame's
 * own practice screen (`MinigameScreens.Practice`, from its kit: kits/practice.tsx), on
 * this phone only: it's given no `send` and no stream, so nothing reaches the room, the TV
 * or anyone else, and it doesn't count. Try again starts a fresh run, Done (or Escape)
 * goes back to the intro card, and the ready button stays at the top. When the intro
 * ends, the intro card goes and practice with it: the real minigame takes over.
 */
import { Badge, Button } from '@webecke/ui';
import { Dumbbell, Loader2, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MINIGAMES, type MinigameId } from '../../../shared/quest/minigames/index';
import { minigameIcon, useMinigameScreens } from './minigames/index';
import type { MinigameProps } from './minigames/types';

export interface PracticeFrameProps {
  id: MinigameId;
  you: string | null;
  people: MinigameProps['people'];
  /** The intro's own ready button (real: it goes to the room), kept at the top while practicing. */
  ready?: ReactNode;
  /** How many are ready and when it starts. */
  status?: ReactNode;
  /** The intro card, given the Practice button to put in it. */
  children: (practice: ReactNode) => ReactNode;
}

/** The intro card, or a practice run in its place. */
export function WithPractice({ id, you, people, ready, status, children }: PracticeFrameProps) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  // Back on the intro card, focus goes back to Practice.
  useEffect(() => {
    if (wasOpen.current && !open) opener.current?.focus();
    wasOpen.current = open;
  }, [open]);
  if (you === null) return <>{children(null)}</>;
  if (open) return <PracticeRun id={id} you={you} people={people} ready={ready} status={status} onDone={() => setOpen(false)} />;
  return (
    <>
      {children(
        <Button ref={opener} size="lg" variant="outline" onClick={() => setOpen(true)}>
          <Dumbbell /> Practice
        </Button>,
      )}
    </>
  );
}

function PracticeRun({ id, you, people, ready, status, onDone }: { id: MinigameId; you: string; people: MinigameProps['people']; ready?: ReactNode; status?: ReactNode; onDone: () => void }) {
  const S = useMinigameScreens(id);
  const game = MINIGAMES[id];
  const Icon = minigameIcon(id);
  const [run, setRun] = useState(0);
  const frame = useRef<HTMLElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  // Focus on the frame, not a button, so a game's own keys (Space to jump) never press one.
  useEffect(() => frame.current?.focus(), [run]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) done.current();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  return (
    <section ref={frame} tabIndex={-1} aria-label={`Practice: ${game.name}`} className="bg-card flex flex-col gap-3 rounded-3xl border p-4 outline-none sm:p-5">
      <div className="flex items-center gap-2">
        <Icon className="text-primary size-5 shrink-0" />
        <h3 className="min-w-0 flex-1 truncate font-bold">{game.name}</h3>
        <Badge>Practice</Badge>
      </div>
      <p className="text-muted-foreground text-sm">
        Just practice: it doesn’t count, and nobody else sees it.
        {status && <> {status}</>}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {ready && <div className="col-span-2 grid sm:col-span-1 sm:flex">{ready}</div>}
        <Button variant="outline" onClick={() => setRun((n) => n + 1)} disabled={!S}>
          <RotateCcw /> Try again
        </Button>
        <Button variant="outline" onClick={onDone}>
          <X /> Done
        </Button>
      </div>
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
