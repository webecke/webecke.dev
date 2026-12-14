/**
 * Goat Royale's controls: a touch stick and butt button (a phone as a controller, or on
 * the screen of a game on this phone), the keyboard, and game controllers.
 */
import { cn } from '@webecke/ui';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { IDLE, type Input } from '../../../shared/royale';

/** How far the stick can go, in CSS pixels. */
const REACH = 56;

/**
 * A stick on the left (it starts wherever your thumb lands) and a big butt button on the
 * right. Calls `onChange` with every change.
 */
export function TouchPad({ onChange, color, className, compact, onPage }: { onChange: (i: Input) => void; color: string; className?: string; compact?: boolean; onPage?: boolean }) {
  const [stick, setStick] = useState<{ id: number; x: number; y: number; dx: number; dy: number } | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const now = useRef<Input>(IDLE);
  const set = (i: Input) => {
    now.current = i;
    onChange(i);
  };

  function stickDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    setStick({ id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, dx: 0, dy: 0 });
  }
  function stickMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!stick || stick.id !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    let dx = e.clientX - r.left - stick.x;
    let dy = e.clientY - r.top - stick.y;
    const d = Math.hypot(dx, dy);
    if (d > REACH) {
      dx = (dx / d) * REACH;
      dy = (dy / d) * REACH;
    }
    setStick({ ...stick, dx, dy });
    set({ ...now.current, x: Math.round((dx / REACH) * 100) / 100, y: Math.round((dy / REACH) * 100) / 100 });
  }
  function stickUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (stick?.id !== e.pointerId) return;
    setStick(null);
    set({ ...now.current, x: 0, y: 0 });
  }
  function buttDown(e: ReactPointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setHeld(e.pointerId);
    set({ ...now.current, b: true });
    buzz(8);
  }
  function buttUp(e: ReactPointerEvent<HTMLButtonElement>) {
    if (held !== e.pointerId) return;
    setHeld(null);
    set({ ...now.current, b: false });
  }

  return (
    <div className={cn('flex touch-none items-stretch gap-3 select-none', className)} onContextMenu={(e) => e.preventDefault()}>
      <div
        className={cn('relative flex-1 overflow-hidden rounded-3xl border-2 border-dashed', onPage ? 'border-border bg-muted' : 'border-white/40 bg-black/15')}
        onPointerDown={stickDown}
        onPointerMove={stickMove}
        onPointerUp={stickUp}
        onPointerCancel={stickUp}
        role="application"
        aria-label="Stick: drag to run"
      >
        {stick ? (
          <>
            <span className={cn('absolute size-28 -translate-x-1/2 -translate-y-1/2 rounded-full border-4', onPage ? 'border-muted-foreground/40' : 'border-white/50')} style={{ left: stick.x, top: stick.y }} />
            <span className="absolute size-14 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-lg" style={{ left: stick.x + stick.dx, top: stick.y + stick.dy, background: color }} />
          </>
        ) : (
          <span className={cn('absolute inset-0 flex items-center justify-center font-semibold', onPage ? 'text-muted-foreground' : 'text-white/80', compact ? 'text-sm' : 'text-lg')}>Drag to run</span>
        )}
      </div>
      <button
        type="button"
        className={cn(
          'flex shrink-0 items-center justify-center self-center rounded-full border-4 border-white/70 font-heading font-bold text-white shadow-xl transition-transform',
          compact ? 'size-24 text-lg' : 'size-36 text-2xl sm:size-44',
          held !== null && 'scale-90',
        )}
        style={{ background: color }}
        onPointerDown={buttDown}
        onPointerUp={buttUp}
        onPointerCancel={buttUp}
        aria-label="Butt: hold to wind up, let go to charge"
      >
        BUTT
      </button>
    </div>
  );
}

/** A buzz on phones that can, once the person has touched the page (browsers refuse before). */
export function buzz(pattern: number | number[]) {
  if (typeof navigator === 'undefined' || !navigator.vibrate) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  navigator.vibrate(pattern);
}

/** Keys held right now (by code), while the page is open. */
export function useKeys() {
  const keys = useRef(new Set<string>());
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      keys.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const clear = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);
  return keys;
}

/** The keyboard as a controller: WASD or the arrows to run, Space (or K, or Enter) to butt. */
export function keyboardInput(keys: Set<string>): Input {
  const x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const y = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  const d = Math.hypot(x, y) || 1;
  return { x: x / d, y: y / d, b: keys.has('Space') || keys.has('KeyK') || keys.has('Enter') };
}

/** Each connected game controller as a controller (left stick or d-pad, and A or any face button). */
export function gamepadInputs(): (Input | null)[] {
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
  return Array.from(pads, (p) => {
    if (!p || !p.connected) return null;
    let x = p.axes[0] ?? 0;
    let y = p.axes[1] ?? 0;
    if (Math.hypot(x, y) < 0.2) (x = 0), (y = 0);
    const btn = (i: number) => !!p.buttons[i]?.pressed;
    if (btn(14)) x = -1;
    if (btn(15)) x = 1;
    if (btn(12)) y = -1;
    if (btn(13)) y = 1;
    return { x, y, b: btn(0) || btn(1) || btn(2) || btn(3) || btn(7) };
  });
}

/** Whichever is doing something: the first input that isn't idle. */
export function either(...inputs: (Input | null | undefined)[]): Input {
  for (const i of inputs) if (i && (i.b || Math.hypot(i.x, i.y) > 0.15)) return i;
  return IDLE;
}
