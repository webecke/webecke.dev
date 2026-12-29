/**
 * A phone as a live minigame's controller (kits/live.tsx): a stick that starts wherever a
 * thumb lands, and a big button if the game has one. On a keyboard, the arrows or WASD and
 * Space. It says where the stick is up to 20 times a second while it moves, and a few times a
 * second while it's held still, so a lost message doesn't matter; presses are counted, so
 * none is lost either.
 *
 * With `hold`, there's no stick, only one big button: holding it (or Space, or the right arrow)
 * is the stick pushed right, and letting go lets go, said at once and then often, since a
 * game like Sleeping Giant catches you if it misses the moment you stopped.
 *
 * With `ways`, the stick is for a maze, where only which way matters (steer.ts): it trails the
 * thumb, and a new way is said at once.
 */
import { cn } from '@webecke/ui';
import { useEffect, useRef, useState, type PointerEvent as Press, type ReactNode } from 'react';
import type { PadInput } from '../../../../shared/quest/kits/live';
import type { StreamPort } from '../../../party/stream';
import { mainWay, pushOf, pushOfKeys, trail, type Grip } from './steer';

/** How far the stick goes, in CSS pixels. */
const REACH = 52;
const EVERY_MS = 50;
const STILL_MS = 400;
/** With `hold`: said again this often, so a lost "let go" is soon put right. */
const HOLD_STILL_MS = 100;
/** With `ways`: a new way waits only this long after the last message. */
const TURN_MS = 16;

/** A short buzz on phones that can. */
function buzz(ms: number) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // A missed buzz doesn't matter.
  }
}

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};

type Stick = Grip & { id: number };

export function LivePad({
  stream,
  button,
  buttonOff,
  hold,
  ways,
  disabled,
  top,
  hint,
  color,
}: {
  stream?: StreamPort;
  /** The button's word ("Drop!"), or none. */
  button?: string | null;
  /** One big hold-to-go button instead of the stick: its words let go and held. */
  hold?: { up: string; down: string } | null;
  /** A maze's stick: only which way matters. */
  ways?: boolean;
  /** The button does nothing right now (no shots left). */
  buttonOff?: boolean;
  disabled: boolean;
  top: ReactNode;
  /** On the stick, until it's touched. */
  hint: string;
  color: string;
}) {
  const [stick, showStick] = useState<Stick | null>(null);
  // The latest, for moves that come faster than the page draws.
  const grip = useRef<Stick | null>(null);
  const setStick = (s: Stick | null) => {
    grip.current = s;
    showStick(s);
  };
  const [down, setDown] = useState(false);
  const [holding, setHolding] = useState(false);
  const holds = useRef(false);
  holds.current = !!hold;
  const byWays = useRef(false);
  byWays.current = !!ways;
  // Presses count up from anywhere, so a phone that reloads is far from what the TV has heard, and the TV starts its count again (`countPresses`).
  const now = useRef<PadInput>({ x: 0, y: 0, n: Math.floor(Math.random() * 1e9) });
  const sent = useRef({ text: '', at: 0 });
  const off = useRef(false);
  off.current = disabled;

  const tell = useRef((_force?: boolean) => {});
  tell.current = (force) => {
    if (off.current) return;
    const text = JSON.stringify(now.current);
    const t = performance.now();
    if (!force && (t - sent.current.at < EVERY_MS || (text === sent.current.text && t - sent.current.at < (holds.current ? HOLD_STILL_MS : STILL_MS)))) return;
    sent.current = { text, at: t };
    stream?.send(now.current);
  };
  const press = useRef(() => {});
  press.current = () => {
    if (!button || buttonOff || disabled) return;
    now.current = { ...now.current, n: now.current.n + 1 };
    buzz(12);
    tell.current(true);
  };
  const aim = (x: number, y: number, force = false) => {
    now.current = { ...now.current, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
    tell.current(force);
  };

  useEffect(() => {
    const id = setInterval(() => tell.current(), EVERY_MS);
    const held = new Set<string>();
    const keys = () => {
      if (byWays.current) {
        const { x, y } = pushOfKeys([...held].flatMap((k) => (KEYS[k] ? [KEYS[k]] : [])));
        return aim(x, y, true);
      }
      let x = 0;
      let y = 0;
      for (const k of held) (x += (KEYS[k] ?? [1, 0])[0]), (y += (KEYS[k] ?? [1, 0])[1]);
      // Held to go: only ever right, or not.
      if (holds.current) (x = Math.max(0, Math.sign(x))), (y = 0);
      setHolding(holds.current && x > 0);
      const len = Math.hypot(Math.sign(x), Math.sign(y)) || 1;
      aim(Math.sign(x) / len, Math.sign(y) / len, true);
    };
    const typing = (e: KeyboardEvent) => e.target instanceof Element && !!e.target.closest('input, textarea, select, [role="dialog"]');
    const onDown = (e: KeyboardEvent) => {
      if (typing(e) || e.repeat) return;
      if (KEYS[e.code] || (holds.current && e.code === 'Space' && !(e.target instanceof Element && e.target.closest('button')))) {
        e.preventDefault();
        held.add(e.code);
        keys();
      } else if (e.code === 'Space' && !(e.target instanceof Element && e.target.closest('button'))) {
        e.preventDefault();
        press.current();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (held.delete(e.code)) keys();
    };
    const letGo = () => {
      held.clear();
      aim(0, 0, true);
      setStick(null);
      setHolding(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', letGo);
    document.addEventListener('visibilitychange', letGo);
    return () => {
      clearInterval(id);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', letGo);
      document.removeEventListener('visibilitychange', letGo);
      letGo();
    };
  }, []);

  // Held to go (`hold`): pushed right while it's down.
  const grab = (on: boolean) => {
    if (on && disabled) return;
    setHolding(on);
    if (on) buzz(8);
    aim(on ? 1 : 0, 0, true);
  };
  useEffect(() => {
    if (disabled && holding) grab(false);
  });

  function start(e: Press<HTMLDivElement>) {
    if (grip.current) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    setStick({ id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, dx: 0, dy: 0 });
  }
  function move(e: Press<HTMLDivElement>) {
    const stick = grip.current;
    if (stick?.id !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (ways) {
      const next = trail(stick, e.clientX - r.left, e.clientY - r.top);
      setStick({ ...next, id: stick.id });
      const push = pushOf(next, now.current);
      const turned = mainWay(push) !== mainWay(now.current);
      return aim(push.x, push.y, turned && performance.now() - sent.current.at >= TURN_MS);
    }
    let dx = e.clientX - r.left - stick.x;
    let dy = e.clientY - r.top - stick.y;
    const far = Math.hypot(dx, dy);
    if (far > REACH) (dx = (dx / far) * REACH), (dy = (dy / far) * REACH);
    setStick({ ...stick, dx, dy });
    aim(dx / REACH, dy / REACH);
  }
  function end(e: Press<HTMLDivElement>) {
    if (grip.current?.id !== e.pointerId) return;
    setStick(null);
    aim(0, 0, true);
  }

  return (
    <div className="flex flex-col gap-3 select-none" onContextMenu={(e) => e.preventDefault()}>
      {top}
      {hold ? (
        <button
          type="button"
          disabled={disabled}
          aria-pressed={holding}
          onPointerDown={(e) => {
            try {
              e.currentTarget.setPointerCapture?.(e.pointerId);
            } catch {
              // Held all the same; a finger that slides off and lifts still lets go (onPointerCancel).
            }
            grab(true);
          }}
          onPointerUp={() => grab(false)}
          onPointerCancel={() => grab(false)}
          onLostPointerCapture={() => grab(false)}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
              e.preventDefault();
              grab(true);
            }
          }}
          onKeyUp={(e) => {
            if (e.key === 'Enter' || e.key === ' ') grab(false);
          }}
          onBlur={() => holding && grab(false)}
          className={cn(
            'font-heading focus-visible:ring-ring flex h-[46svh] min-h-56 w-full touch-none flex-col items-center justify-center gap-2 rounded-3xl border-4 border-white/70 text-3xl font-bold text-white shadow-xl transition-transform select-none focus-visible:ring-4 focus-visible:outline-none disabled:opacity-40 sm:mx-auto sm:max-w-md sm:text-4xl',
            holding && 'scale-[0.97] brightness-110',
          )}
          style={{ background: color }}
        >
          <span>{holding ? hold.down : hold.up}</span>
          <span className="text-base font-semibold opacity-90 sm:text-lg">{holding ? 'Let go to stop' : hint}</span>
        </button>
      ) : (
        <div className="flex h-[46svh] min-h-56 touch-none items-stretch gap-3">
          <div className="border-border bg-muted relative flex-1 overflow-hidden rounded-3xl border-2 border-dashed" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} role="application" aria-label={`Stick: ${hint}`}>
            {stick ? (
              <>
                <span className={cn('border-muted-foreground/40 absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-4', ways ? 'size-20' : 'size-28')} style={{ left: stick.x, top: stick.y }} />
                <span className="absolute size-14 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-lg" style={{ left: stick.x + stick.dx, top: stick.y + stick.dy, background: color }} />
              </>
            ) : (
              <span className="text-muted-foreground absolute inset-0 flex items-center justify-center px-3 text-center font-semibold">{hint}</span>
            )}
          </div>
          {button && (
            <button
              type="button"
              disabled={disabled || buttonOff}
              onPointerDown={() => {
                setDown(true);
                press.current();
              }}
              onPointerUp={() => setDown(false)}
              onPointerCancel={() => setDown(false)}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                  e.preventDefault();
                  press.current();
                }
              }}
              className={cn('font-heading focus-visible:ring-ring size-32 shrink-0 touch-none self-center rounded-full border-4 border-white/70 text-xl font-bold text-white shadow-xl transition-transform focus-visible:ring-4 focus-visible:outline-none disabled:opacity-40 sm:size-40', down && 'scale-90')}
              style={{ background: color }}
            >
              {button}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
