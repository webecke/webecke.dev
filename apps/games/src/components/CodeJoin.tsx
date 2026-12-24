/**
 * Joining by code: one code means one game, whatever kind, so every join box asks
 * /api/codes/<code> which game has it and goes there (`/<game>/<CODE>`). A party room's
 * code typed into Chess's box still takes you to the party, and the box says so on the
 * way. The front page's bar (`JoinBar`, whose Enter code button opens `CodeDialog`) and
 * each game's box use this.
 *
 * Codes are six letters. Games opened before that keep four-letter codes: those join
 * with Enter or the Join button, since four letters could be the start of a six.
 */
import { Alert, AlertDescription, Button, Dialog, Sherryl, cn } from '@webecke/ui';
import { LoaderCircle, Ticket } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { CODE_LENGTH, OLD_CODE_LENGTH, isCode, normalizeCode, type CodeLookup } from '../../shared/venue';
import { ApiError, api } from '../api';
import { GAMES, type Game } from '../games';
import { navigate } from '../router';

/** How long the box shows where it's going before it goes. */
const FOUND_MS = 600;

/** A code box's state, for a box drawn its own way. `notFound` is what to say when no game has the code. */
export function useCodeJoin(notFound: string) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Game | null>(null);
  /** Bumped on each miss, so the cells shake again. */
  const [misses, setMisses] = useState(0);

  async function join(e?: FormEvent) {
    e?.preventDefault();
    if (busy || found) return;
    const c = normalizeCode(code);
    if (!isCode(c)) {
      setMisses((n) => n + 1);
      return setError(`A code is ${CODE_LENGTH} letters with no vowels, like BRKTMP.`);
    }
    setBusy(true);
    setError(null);
    try {
      const { game } = await api<CodeLookup>(`/api/codes/${c}`);
      const page = GAMES.find((g) => g.id === game);
      const to = `/${page?.slug ?? game}/${c}`;
      if (!page) return navigate(to);
      setFound(page);
      setTimeout(() => navigate(to), FOUND_MS);
    } catch (err) {
      setMisses((n) => n + 1);
      setError(err instanceof ApiError && err.status === 404 ? notFound : 'Couldn’t check that code. Try again.');
      setBusy(false);
    }
  }

  return {
    code,
    setCode: (typed: string) => {
      setError(null);
      setCode(normalizeCode(typed).slice(0, CODE_LENGTH));
    },
    busy,
    error,
    found,
    misses,
    join,
    ready: code.length === CODE_LENGTH || code.length === OLD_CODE_LENGTH,
  };
}

type Box = ReturnType<typeof useCodeJoin>;

/**
 * The code as six letter cells, like the number on a ticket, in two threes. One real
 * field sits over them (see-through), so typing, pasting, the phone's keyboard and
 * screen readers all work as usual; the cells only show what's in it. The sixth letter
 * joins by itself. `onTicket`: on gold (pale paper, dark ink, in light and dark).
 * `compact`: small cells, for a one-line bar.
 */
export function CodeCells({
  box,
  label,
  className,
  onTicket = false,
  compact = false,
  inputRef,
}: {
  box: Box;
  label: string;
  className?: string;
  onTicket?: boolean;
  compact?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const [focused, setFocused] = useState(false);
  const typed = useRef(box.code);
  useEffect(() => {
    // Join as soon as the last letter goes in (not when the box is filled some other way).
    if (box.ready && typed.current.length === CODE_LENGTH - 1 && !box.error) void box.join();
    typed.current = box.code;
  }, [box.code]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = Math.min(box.code.length, CODE_LENGTH - 1);
  return (
    <div className={cn('relative rounded-xl', focused && 'ring-ring ring-offset-background ring-2 ring-offset-2', className)}>
      {/* Keyed by misses, so the shake plays again on each miss without touching the field. */}
      <div key={box.misses} aria-hidden className={cn('grid grid-cols-6', compact ? 'gap-1' : 'gap-1.5', box.misses > 0 && 'code-miss')}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const letter = box.code[i];
          const here = focused && i === at && !box.found;
          return (
            <span
              key={i}
              className={cn(
                'font-heading relative flex items-center justify-center rounded-lg border-2 font-bold shadow-xs transition-colors',
                compact ? 'h-11 w-8 text-xl' : 'h-14 text-3xl',
                // A little more room between the threes, so the code reads as two halves.
                i === CODE_LENGTH / 2 && (compact ? 'ml-1' : 'ml-1.5'),
                // On the gold ticket the cells are the same in light and dark: pale paper, dark ink.
                onTicket ? 'text-brand-accent-foreground bg-white/80' : 'bg-card',
                box.error
                  ? 'border-destructive/70'
                  : here
                    ? 'border-primary'
                    : letter
                      ? onTicket
                        ? 'border-brand-accent-foreground/40'
                        : 'border-foreground/25'
                      : onTicket
                        ? 'border-brand-accent-foreground/25 border-dashed'
                        : 'border-border border-dashed',
                box.found && 'border-primary bg-primary text-primary-foreground',
              )}
            >
              {letter ?? (here && <span className={cn('bg-primary w-0.5 animate-pulse rounded-full', compact ? 'h-5' : 'h-7')} />)}
            </span>
          );
        })}
      </div>
      <input
        ref={inputRef}
        value={box.code}
        onChange={(e) => box.setCode(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        aria-label={label}
        aria-invalid={!!box.error}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        disabled={!!box.found}
        className="absolute inset-0 size-full cursor-text rounded-xl text-base opacity-0"
      />
    </div>
  );
}

/** What happened: where it's going, or what went wrong. */
export function CodeStatus({ box }: { box: Box }) {
  if (box.found) {
    const { Icon, name } = box.found;
    return (
      <p role="status" className="flex items-center gap-2 font-semibold">
        <Icon className="size-8 shrink-0 rounded-lg" />
        {name}. Taking you there…
      </p>
    );
  }
  if (box.error)
    return (
      <Alert variant="destructive">
        <AlertDescription>{box.error}</AlertDescription>
      </Alert>
    );
  return null;
}

/** A game's own join box: the cells, Join, and what happened. */
export function CodeJoin({ label = 'Game code', notFound = 'There’s no game with that code. Check it with whoever sent it.' }: { label?: string; notFound?: string }) {
  const box = useCodeJoin(notFound);
  return (
    <form onSubmit={box.join} className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <CodeCells box={box} label={label} className="min-w-0 flex-1 sm:max-w-80" />
        <Button type="submit" size="lg" className="h-14" disabled={box.busy || !box.ready || !!box.found}>
          {box.busy || box.found ? <LoaderCircle className="animate-spin" /> : 'Join'}
        </Button>
      </div>
      <CodeStatus box={box} />
    </form>
  );
}

/**
 * The front page's join bar: one slim gold bar, the same in light and dark, with an Enter
 * code button that opens the code box (`CodeDialog`). Any code, any game.
 */
export function JoinBar() {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  function enter() {
    // A phone only brings its keyboard up for a field focused during the tap itself, so
    // open the dialog now (not on the next render) and put the cursor in the code here.
    flushSync(() => setOpen(true));
    input.current?.focus();
  }
  return (
    <>
      <div className="bg-brand-accent text-brand-accent-foreground flex items-center gap-2 rounded-2xl py-2 pr-2 pl-1.5 shadow-md min-[400px]:gap-2.5">
        <Sherryl pose="celebrating" size="sm" className="size-10 rounded-none bg-transparent max-[359px]:hidden min-[400px]:size-13" />
        <h2 className="font-heading min-w-0 flex-1 truncate text-lg leading-tight font-bold min-[360px]:text-xl">Join the party</h2>
        <Button onClick={enter} className="bg-brand text-brand-foreground hover:bg-brand/90 h-12 shrink-0 rounded-xl px-3">
          <Ticket className="max-[399px]:hidden" /> Enter code
        </Button>
      </div>
      <CodeDialog open={open} onClose={() => setOpen(false)} inputRef={input} />
    </>
  );
}

/**
 * The code box in a dialog: a sheet from the bottom on a phone, a card on a laptop. It
 * starts empty each time it opens. To bring a phone's keyboard up with it, open it with
 * `flushSync` and focus `inputRef` in the tap's own handler, as `JoinBar` does.
 */
export function CodeDialog({ open, onClose, inputRef }: { open: boolean; onClose: () => void; inputRef?: RefObject<HTMLInputElement | null> }) {
  const own = useRef<HTMLInputElement>(null);
  const input = inputRef ?? own;
  // Each closing clears the box, so it opens empty (not on opening: that would swap the
  // field out from under the cursor).
  const [closed, setClosed] = useState(0);
  useEffect(() => {
    if (!open) return setClosed((n) => n + 1);
    // After the dialog has focused itself (its effect runs first), put the cursor in the
    // code, so a phone's keyboard comes up with it.
    input.current?.focus();
  }, [open]);
  // On a phone it drops from the top, not the shared sheet from the bottom: the keyboard would cover that.
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Enter a code"
      description="The code from whoever’s hosting, or on the big screen. It works for any game."
      className="top-0 bottom-auto max-h-[60svh] rounded-t-none rounded-b-xl pt-[env(safe-area-inset-top)] sm:max-h-[85svh] sm:rounded-xl sm:pt-0"
    >
      <CodeForm key={closed} inputRef={input} />
    </Dialog>
  );
}

function CodeForm({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  const box = useCodeJoin('No game has that code right now. Check it with whoever has the game open.');
  return (
    <form onSubmit={box.join} className="flex flex-col gap-3 pt-1">
      <div className="flex items-center gap-2">
        <CodeCells box={box} label="Join code" inputRef={inputRef} className="min-w-0 flex-1" />
        <Button type="submit" size="lg" className="h-14" disabled={box.busy || !box.ready || !!box.found}>
          {box.busy || box.found ? <LoaderCircle className="animate-spin" /> : 'Join'}
        </Button>
      </div>
      <CodeStatus box={box} />
    </form>
  );
}
