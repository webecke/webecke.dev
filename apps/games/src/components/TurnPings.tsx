/**
 * Turn notifications, on this device: "Tell me when it's my turn". Shown on the front
 * page's Your games and an online table's lobby. One switch covers every game (the browser
 * keeps one permission for the whole app); the server sends the notifications
 * (worker/turns.ts). Nothing shows when it can't help: signed out, a browser without
 * notifications, or no signal.
 *
 * They're on by default as far as a browser lets them be: no site can turn them on by
 * itself, so the first tap that opens, joins or starts a game with other people, or makes
 * a move in one, asks (`useAskForTurns`), once on each phone. Said no, or closed the box: the switch stays.
 */
import { usePush } from '@webecke/sdk/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, cn } from '@webecke/ui';
import { Bell, BellOff, BellRing, LoaderCircle } from 'lucide-react';

/** Set on a phone once it has been asked, so it's asked only the once. */
const ASKED_KEY = 'games:turns:v1:asked';

/**
 * Call what this returns first thing in the tap that opens, joins or starts a game with
 * other people: the first time on this phone, with notifications off, it turns them on
 * (the browser asks only from a tap, so call it before anything is awaited).
 */
export function useAskForTurns(): () => void {
  const push = usePush();
  const { status, turnOn } = push;
  return useCallback(() => {
    if (status !== 'off') return;
    try {
      if (localStorage.getItem(ASKED_KEY)) return;
      localStorage.setItem(ASKED_KEY, new Date().toISOString());
    } catch {
      return; // No storage (a private window): don't ask on every tap.
    }
    void turnOn();
  }, [status, turnOn]);
}

export function TurnPings({ className }: { className?: string }) {
  const push = usePush();
  const note = (text: string) => (
    <p className={cn('text-muted-foreground flex items-start gap-2 text-sm', className)}>
      <Bell className="mt-0.5 size-4 shrink-0" aria-hidden />
      {text}
    </p>
  );
  switch (push.status) {
    case 'off':
      return (
        <div className={cn('flex flex-col items-start gap-1', className)}>
          <Button variant="outline" onClick={() => void push.turnOn()} disabled={push.busy}>
            <Bell className="size-4" aria-hidden />
            {push.busy ? 'Turning on…' : 'Tell me when it’s my turn'}
          </Button>
          {push.error && <p className="text-destructive text-sm">{push.error.message}</p>}
        </div>
      );
    case 'on':
      return (
        <div className={cn('flex w-fit flex-wrap items-center gap-x-3 gap-y-1 text-sm', className)}>
          <span className="flex items-center gap-2">
            <BellRing className="text-primary size-4 shrink-0" aria-hidden />
            Turn notifications are on
          </span>
          <Button variant="outline" onClick={() => void push.turnOff()} disabled={push.busy}>
            {push.busy ? 'Turning off…' : 'Turn off'}
          </Button>
          {push.error && <p className="text-destructive w-full">{push.error.message}</p>}
        </div>
      );
    case 'install-first':
      return note(INSTALL_FIRST);
    case 'blocked':
      return note(BLOCKED);
    default:
      return null;
  }
}

const INSTALL_FIRST = 'To get a notification when it’s your turn, add Games to your Home Screen: tap Share, then Add to Home Screen.';
const BLOCKED = 'Notifications are turned off for Games in this phone’s settings, so it can’t tell you when it’s your turn.';

/**
 * The same switch as a bell, for a section's title line (the front page's Your games):
 * ringing when on, plain when off, crossed out when this phone can't get them yet. A tap
 * turns them on or off and says so for a moment underneath; crossed out, it says why.
 */
export function TurnBell() {
  const push = usePush();
  const [note, setNote] = useState<{ text: string; long?: boolean } | null>(null);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.long ? 6000 : 2200);
    return () => clearTimeout(t);
  }, [note]);
  useEffect(() => {
    if (push.error) setNote({ text: push.error.message, long: true });
  }, [push.error]);
  // Say what a tap did once it has: the switch only reports by its status changing.
  const tapped = useRef(false);
  const { status } = push;
  useEffect(() => {
    if (!tapped.current || (status !== 'on' && status !== 'off')) return;
    tapped.current = false;
    setNote({ text: status === 'on' ? 'I’ll tell you when it’s your turn' : 'Turn notifications off' });
  }, [status]);

  if (status !== 'off' && status !== 'on' && status !== 'install-first' && status !== 'blocked') return null;
  const on = status === 'on';
  const cant = status === 'install-first' || status === 'blocked';
  const label = on ? 'Turn notifications are on. Turn them off' : cant ? 'Why turn notifications are off' : 'Tell me when it’s my turn';
  function tap() {
    if (cant) return setNote((n) => (n ? null : { text: status === 'blocked' ? BLOCKED : INSTALL_FIRST, long: true }));
    tapped.current = true;
    setNote(null);
    void (on ? push.turnOff() : push.turnOn());
  }
  return (
    <span className="relative flex">
      <Button
        variant="ghost"
        size="icon"
        className={cn('size-11 rounded-full', on ? 'text-primary' : 'text-muted-foreground')}
        aria-label={label}
        title={label}
        aria-pressed={cant ? undefined : on}
        disabled={push.busy}
        onClick={tap}
      >
        {push.busy ? (
          <LoaderCircle className="size-5 animate-spin" aria-hidden />
        ) : on ? (
          <BellRing className="size-5" strokeWidth={2.25} aria-hidden />
        ) : cant ? (
          <BellOff className="size-5" aria-hidden />
        ) : (
          <Bell className="size-5" aria-hidden />
        )}
      </Button>
      <span aria-live="polite" className="pointer-events-none absolute top-full right-0 z-20 mt-1">
        {note && (
          <span className={cn('bg-foreground text-background block rounded-md px-3 py-1.5 text-sm font-medium shadow-lg', note.long ? 'w-64' : 'whitespace-nowrap')}>
            {note.text}
          </span>
        )}
      </span>
    </span>
  );
}
