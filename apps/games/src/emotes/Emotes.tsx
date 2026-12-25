/**
 * Reactions once a game is over: a button that opens them (`EmoteBar`), and everyone's emotes
 * floating up the screen like a live stream's (`EmoteFloats`), each a sticker over the
 * picture of whoever sent it. `useEmotes` joins them to a game's socket. shared/emotes.ts has the set
 * and the limit; the drawings are icons.tsx.
 *
 * What's floating lives in EmoteFloats alone, so an emote never re-renders the board.
 */
import { Avatar, Button, cn } from '@webecke/ui';
import { ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { EMOTES, EmoteLimit, isEmote, type Emote, type EmoteMessage } from '../../shared/emotes';
import { EMOTE_NAMES, EmoteIcon, EmoteSticker } from './icons';

type From = string | number;
type Heard = (m: EmoteMessage<From>) => void;

export interface Emotes {
  /** The socket's `onOther`: hears emotes, ignores anything else. */
  onOther: (message: unknown) => void;
  /** Floats one on this screen, if this person may send one now. False: too many too fast. */
  show: (from: From, emote: Emote) => boolean;
  listen: (fn: Heard) => () => void;
}

export function useEmotes(): Emotes {
  const listeners = useRef(new Set<Heard>());
  return useMemo(() => {
    const limit = new EmoteLimit();
    const tell = (m: EmoteMessage<From>) => listeners.current.forEach((fn) => fn(m));
    return {
      onOther: (message) => {
        const m = message as Partial<EmoteMessage<From>> | null;
        // A newer Worker may send one this page can't draw yet.
        if (m?.t === 'emote' && m.from !== undefined && isEmote(m.emote)) tell(m as EmoteMessage<From>);
      },
      show: (from, emote) => {
        if (!limit.take('me', Date.now())) return false;
        tell({ t: 'emote', from, emote });
        return true;
      },
      listen: (fn) => {
        listeners.current.add(fn);
        return () => void listeners.current.delete(fn);
      },
    };
  }, []);
}

/**
 * One button that opens the emotes under it, in a row after `children` (Play again). They stay open, to send a few, until it's tapped
 * again or Escape. `onEmote` sends one; `emotes` floats it here at once.
 */
export function EmoteBar({ emotes, you, onEmote, label = 'React', disabled, children }: { emotes: Emotes; you: From; onEmote: (emote: Emote) => void; label?: string; disabled?: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div
      className="flex w-full flex-col gap-2"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        setOpen(false);
        button.current?.focus();
      }}
    >
      <div className="flex flex-wrap gap-2">
        {children}
        <Button ref={button} variant="outline" size="lg" className="has-[>svg]:px-3" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
          <EmoteIcon emote="smile" className="size-6" /> {label}
          <ChevronDown className={cn('transition-transform', open && 'rotate-180')} aria-hidden />
        </Button>
      </div>
      {open && (
        <div id={id} role="group" aria-label="Send a reaction" className="flex w-full max-w-lg flex-wrap justify-center">
          {EMOTES.map((emote) => (
            <button
              key={emote}
              type="button"
              aria-label={EMOTE_NAMES[emote]}
              title={EMOTE_NAMES[emote]}
              disabled={disabled}
              onClick={() => emotes.show(you, emote) && onEmote(emote)}
              className="hover:bg-foreground/10 focus-visible:ring-ring flex h-12 w-1/6 touch-manipulation items-center justify-center rounded-xl outline-none transition-transform select-none focus-visible:ring-2 active:scale-85 disabled:opacity-50"
            >
              <EmoteIcon emote={emote} className="size-9" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Someone's last emote, beside their name, for whoever opens the game after it was sent. */
export function LastEmote({ emote, className }: { emote: Emote; className?: string }) {
  return (
    <span key={emote} role="img" aria-label={`Reacted: ${EMOTE_NAMES[emote]}`} className={cn('pop shrink-0', className)}>
      <EmoteIcon emote={emote} className="size-8" />
    </span>
  );
}

export interface Sender {
  name: string;
  picture: string | null;
}

interface Float extends Sender {
  id: number;
  emote: Emote;
  style: CSSProperties;
}

/** How long one floats: `.emote-float` in styles.css. */
const FLOAT_MS = 4000;
/** The most on screen at once; more push the oldest off. */
const MOST = 30;

/**
 * Emotes floating up both sides of the page, clear of the middle (and of a `tv`'s podium).
 * `who` finds the sender (null: not shown). With two players, `left` is whoever's go up the
 * left, the other's up the right; without it, they take turns.
 */
export function EmoteFloats({ emotes, who, left, tv = false }: { emotes: Emotes; who: (from: From) => Sender | null; left?: From; tv?: boolean }) {
  const [floats, setFloats] = useState<Float[]>([]);
  const find = useRef(who);
  find.current = who;
  const side = useRef(left);
  side.current = left;
  const count = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const add = useCallback(
    (m: EmoteMessage<From>) => {
      const sender = find.current(m.from);
      if (!sender) return;
      const id = ++count.current;
      const r = Math.random();
      const onLeft = side.current === undefined ? id % 2 === 1 : m.from === side.current;
      // A TV has room for two lanes a side; a phone keeps to the very edge.
      const inset = `${tv ? 4 + (Math.floor(id / 2) % 2) * 6 + r * 1.5 : 3.1 + r * 0.8}em`;
      const sway = tv ? 0.5 + Math.random() * 0.8 : 0.2 + Math.random() * 0.3;
      const style = { '--x': onLeft ? inset : `calc(100% - ${inset})`, '--sway': `${(Math.random() > 0.5 ? 1 : -1) * sway}em`, '--rest': `${Math.random() * 40}%` } as CSSProperties;
      setFloats((f) => [...f.slice(1 - MOST), { id, emote: m.emote, name: sender.name, picture: sender.picture, style }]);
      const t = setTimeout(() => {
        timers.current.delete(t);
        setFloats((f) => f.filter((x) => x.id !== id));
      }, FLOAT_MS);
      timers.current.add(t);
    },
    [tv],
  );
  useEffect(() => emotes.listen(add), [emotes, add]);
  useEffect(() => {
    const all = timers.current;
    return () => all.forEach(clearTimeout);
  }, []);

  return (
    <div className={cn('emote-floats', tv && 'emote-floats-tv')} aria-hidden>
      {floats.map((f) => (
        <span key={f.id} className="emote-float" style={f.style}>
          <span className="emote-sway">
            <EmoteSticker emote={f.emote} className="emote-sticker" />
            <Avatar name={f.name} src={f.picture} className="emote-face" />
          </span>
        </span>
      ))}
    </div>
  );
}
