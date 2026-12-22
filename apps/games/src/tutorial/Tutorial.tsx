/**
 * The tutorial card: the first time someone opens a game (any of its pages, except a TV
 * screen), a card shows how to play it in a few steps, each with a picture. It counts as
 * seen as soon as it shows, however they leave it, and that follows their account
 * (seen.ts). "How to play" in the header opens it again (the `OPEN_TUTORIAL` event). It
 * loads apart from the rest of the page, pictures and all.
 */
import { Button, Dialog } from '@webecke/ui';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { GAMES } from '../games';
import type { GameId } from '../../shared/games';
import { ART } from './art';
import { OPEN_TUTORIAL, TUTORIALS, gameAt, showsTutorial } from './steps';
import { markSeen, shouldShow } from './seen';

export function Tutorial({ path }: { path: string }) {
  const id = showsTutorial(path) ? gameAt(path) : null;
  const [open, setOpen] = useState<GameId | null>(null);
  const [step, setStep] = useState(0);

  // The first time this person opens the game.
  useEffect(() => {
    setOpen((shown) => (shown && shown !== id ? null : shown));
    if (!id) return;
    let live = true;
    void shouldShow(id).then((show) => {
      if (!live || !show) return;
      markSeen(id);
      setStep(0);
      setOpen(id);
    });
    return () => {
      live = false;
    };
  }, [id]);

  // Asked for again (the header's "How to play").
  useEffect(() => {
    const show = () => {
      if (!id) return;
      markSeen(id);
      setStep(0);
      setOpen(id);
    };
    window.addEventListener(OPEN_TUTORIAL, show);
    return () => window.removeEventListener(OPEN_TUTORIAL, show);
  }, [id]);

  const game = open ? GAMES.find((g) => g.id === open) : undefined;
  const steps = open ? TUTORIALS[open] : [];
  const last = step >= steps.length - 1;

  const close = () => setOpen(null);

  const back = () => setStep((s) => Math.max(0, s - 1));
  const next = () => (last ? close() : setStep((s) => Math.min(steps.length - 1, s + 1)));

  // The arrow keys step through it too.
  useEffect(() => {
    if (!open) return;
    const count = TUTORIALS[open].length;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setStep((s) => Math.min(count - 1, s + 1));
      if (e.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);

  if (!game || steps.length === 0) return null;
  const current = steps[Math.min(step, steps.length - 1)]!;
  const Art = ART[current.art];

  return (
    <Dialog
      open
      onClose={close}
      title={`How to play ${game.name}`}
      description={`Step ${step + 1} of ${steps.length}`}
      footer={
        <>
          {step > 0 ? (
            <Button variant="outline" onClick={back}>
              <ChevronLeft />
              Back
            </Button>
          ) : (
            <Button variant="ghost" onClick={close}>
              Skip
            </Button>
          )}
          <Button onClick={next}>
            {last ? 'Let’s play' : 'Next'}
            {!last && <ChevronRight />}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div key={step} className="tut-step overflow-hidden rounded-xl shadow-sm">
          <Art />
        </div>
        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {steps.map((_, i) => (
            <span key={i} className={`h-2 rounded-full transition-all ${i === step ? 'bg-primary w-5' : 'bg-muted-foreground/30 w-2'}`} />
          ))}
        </div>
        <div aria-live="polite">
          <h3 className="text-lg font-bold">{current.title}</h3>
          <p className="text-muted-foreground mt-1">{current.text}</p>
        </div>
      </div>
    </Dialog>
  );
}
