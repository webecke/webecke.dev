/**
 * The tutorial card: the first time someone opens a game (any of its pages, except a TV
 * screen), a card shows how to play it in a few steps, each with a picture. Closing it
 * (Escape, a tap outside, the close button or "Let's play") remembers that this phone has
 * seen it. "How to play" in the header opens it again (the `OPEN_TUTORIAL` event). It loads
 * apart from the rest of the page, pictures and all.
 *
 * Hidden in Waddles' first step: tapping "row" twice quickly offers to wipe your Waddles
 * records (src/games/waddle/reset.ts), after asking.
 */
import { Button, Dialog } from '@webecke/ui';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GAMES } from '../games';
import { wipeWaddle, type Wiped } from '../games/waddle/reset';
import type { GameId } from '../../shared/games';
import { ART } from './art';
import { OPEN_TUTORIAL, TUTORIALS, gameAt, loadSeen, markSeen, showsTutorial } from './steps';

export function Tutorial({ path }: { path: string }) {
  const id = showsTutorial(path) ? gameAt(path) : null;
  const [open, setOpen] = useState<GameId | null>(null);
  const [step, setStep] = useState(0);
  /** The hidden Waddles wipe: asking, under way, done, or what went wrong. */
  const [wipe, setWipe] = useState<null | 'ask' | 'working' | Wiped | { error: string }>(null);
  const lastTap = useRef(0);

  // The first time this phone opens the game.
  useEffect(() => {
    if (id && !loadSeen().has(id)) {
      setStep(0);
      setOpen(id);
    } else setOpen((shown) => (shown && shown !== id ? null : shown));
  }, [id]);

  // Asked for again (the header's "How to play").
  useEffect(() => {
    const show = () => {
      if (!id) return;
      setStep(0);
      setOpen(id);
    };
    window.addEventListener(OPEN_TUTORIAL, show);
    return () => window.removeEventListener(OPEN_TUTORIAL, show);
  }, [id]);

  const game = open ? GAMES.find((g) => g.id === open) : undefined;
  const steps = open ? TUTORIALS[open] : [];
  const last = step >= steps.length - 1;

  function close() {
    if (open) markSeen(open);
    setOpen(null);
    setWipe(null);
  }

  /** Two taps on the word within 400ms (a double click, or a double tap on a phone). */
  function tapSecret() {
    const now = Date.now();
    if (now - lastTap.current < 400) {
      lastTap.current = 0;
      setWipe('ask');
    } else lastTap.current = now;
  }

  async function runWipe() {
    setWipe('working');
    try {
      setWipe(await wipeWaddle());
    } catch (e) {
      setWipe({ error: e instanceof Error ? e.message : 'Something went wrong.' });
    }
  }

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
  const secret = open === 'waddle' && step === 0 && current.title.endsWith(' row');

  if (wipe) {
    const done = wipe === 'everywhere' || wipe === 'phone';
    return (
      <Dialog
        open
        onClose={wipe === 'working' ? () => {} : done ? () => window.location.reload() : () => setWipe(null)}
        title="Wipe your Waddles records?"
        description={done ? 'Done' : 'This can’t be undone'}
        footer={
          done ? (
            <Button onClick={() => window.location.reload()}>Done</Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => setWipe(null)} disabled={wipe === 'working'}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={runWipe} disabled={wipe === 'working'}>
                {wipe === 'working' ? 'Wiping…' : 'Wipe everything'}
              </Button>
            </>
          )
        }
      >
        <div aria-live="polite" className="text-muted-foreground flex flex-col gap-2">
          {wipe === 'everywhere' ? (
            <p>Your times and furthest level are off the leader birds, and this phone has forgotten your levels and best times.</p>
          ) : wipe === 'phone' ? (
            <p>You’re signed out, so only this phone was wiped. Sign in and do it again to clear the leader birds too.</p>
          ) : (
            <>
              <p>
                Deletes every Waddles time you’ve set and your furthest level from the leader birds, and makes this phone forget
                your levels, best times and any round in progress. Your settings stay.
              </p>
              <p>Other phones you’ve played on remember their own levels: wipe those too, or they’ll put your furthest level back.</p>
              {typeof wipe === 'object' && <p className="text-destructive">{wipe.error}</p>}
            </>
          )}
        </div>
      </Dialog>
    );
  }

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
          <h3 className="text-lg font-bold">
            {secret ? (
              <>
                {current.title.slice(0, -'row'.length)}
                <span className="touch-manipulation select-none" onClick={tapSecret}>
                  row
                </span>
              </>
            ) : (
              current.title
            )}
          </h3>
          <p className="text-muted-foreground mt-1">{current.text}</p>
        </div>
      </div>
    </Dialog>
  );
}
