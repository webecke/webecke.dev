/**
 * Joining by code: one code means one game, whatever kind, so every join box asks
 * /api/codes/<code> which game has it and goes there (`/<game>/<CODE>`). A Mafia code
 * typed into Chess's box still takes you to the Mafia game, and the box says so on the
 * way. The front page's ticket (`JoinTicket`) and each game's box use this.
 */
import { Alert, AlertDescription, Button, cn } from '@webecke/ui';
import { ArrowRight, LoaderCircle, Ticket } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CODE_LENGTH, isCode, normalizeCode, type CodeLookup } from '../../shared/venue';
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
      return setError(`A code is ${CODE_LENGTH} letters with no vowels, like BRKT.`);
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
    ready: code.length === CODE_LENGTH,
  };
}

type Box = ReturnType<typeof useCodeJoin>;

/**
 * The code as four letter cells, like the number on a ticket. One real field sits over
 * them (see-through), so typing, pasting, the phone's keyboard and screen readers all
 * work as usual; the cells only show what's in it. The fourth letter joins by itself.
 */
export function CodeCells({ box, label, className, onTicket = false }: { box: Box; label: string; className?: string; onTicket?: boolean }) {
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
      <div key={box.misses} aria-hidden className={cn('grid grid-cols-4 gap-2', box.misses > 0 && 'code-miss')}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const letter = box.code[i];
          const here = focused && i === at && !box.found;
          return (
            <span
              key={i}
              className={cn(
                'font-heading relative flex h-14 items-center justify-center rounded-lg border-2 text-3xl font-bold shadow-xs transition-colors',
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
              {letter ?? (here && <span className="bg-primary h-7 w-0.5 animate-pulse rounded-full" />)}
            </span>
          );
        })}
      </div>
      <input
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
        <CodeCells box={box} label={label} className="min-w-0 flex-1 sm:max-w-72" />
        <Button type="submit" size="lg" className="h-14" disabled={box.busy || !box.ready || !!box.found}>
          {box.busy || box.found ? <LoaderCircle className="animate-spin" /> : 'Join'}
        </Button>
      </div>
      <CodeStatus box={box} />
    </form>
  );
}

/**
 * The front page's join box, drawn as a carnival ticket in the carnival's gold, the same
 * in light and dark: notches bitten out of its edges and a torn line by the stub (across
 * the top on a phone, down the side from `sm`), and the code as the ticket's number.
 * Any code, any game.
 */
export function JoinTicket() {
  const box = useCodeJoin('No game has that code right now. Check it with whoever has the game open.');
  return (
    <form onSubmit={box.join} className="ticket bg-brand-accent text-brand-accent-foreground relative flex flex-col rounded-2xl shadow-md sm:flex-row">
      <div
        aria-hidden
        className="flex items-center gap-1.5 border-b-2 border-dashed border-current/25 px-4 py-2 text-xs font-bold tracking-[0.25em] uppercase sm:w-14 sm:shrink-0 sm:justify-center sm:border-r-2 sm:border-b-0 sm:px-0 sm:py-0"
      >
        <span className="flex items-center gap-1.5 opacity-75 sm:-rotate-90 sm:whitespace-nowrap">
          <Ticket className="size-4 sm:rotate-90" /> Admit all
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:pl-5">
        <div className="flex flex-col">
          <h2 className="text-lg leading-tight font-bold">Got a code?</h2>
          <p className="text-sm opacity-80">Type it in to join any game: Mafia, Chess, a Goat Royale room…</p>
        </div>
        <div className="flex items-center gap-2">
          <CodeCells box={box} label="Join code" onTicket className="min-w-0 flex-1" />
          <Button type="submit" size="icon" aria-label="Join" className="size-14 shrink-0 rounded-lg bg-brand text-brand-foreground hover:bg-brand/90" disabled={box.busy || !box.ready || !!box.found}>
            {box.busy || box.found ? <LoaderCircle className="size-6 animate-spin" /> : <ArrowRight className="size-6" />}
          </Button>
        </div>
        <div className="empty:hidden">
          <CodeStatus box={box} />
        </div>
      </div>
    </form>
  );
}
