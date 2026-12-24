/**
 * Rang Riot's controls: a touch stick with RANG, DASH and FIRE buttons (a phone as a
 * controller, or on the screen of a game on this phone), two players' keys on one
 * keyboard, and game controllers.
 */
import { cn } from '@webecke/ui';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { IDLE, type Input } from '../../../shared/rangriot/rules';

/** How far the stick can go, in CSS pixels. */
const REACH = 56;

type Button = 'rang' | 'dash' | 'fire';

/**
 * A stick on the left (it starts wherever your thumb lands), a big RANG button and DASH
 * and FIRE beside it. Calls `onChange` with every change. `ammo` lights up FIRE.
 */
export function TouchPad({ onChange, color, className, compact, onPage, ammo }: { onChange: (i: Input) => void; color: string; className?: string; compact?: boolean; onPage?: boolean; ammo?: boolean }) {
  const [stick, setStick] = useState<{ id: number; x: number; y: number; dx: number; dy: number } | null>(null);
  const [held, setHeld] = useState<Record<Button, number | null>>({ rang: null, dash: null, fire: null });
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
  const press = (b: Button) => ({
    onPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setHeld((h) => ({ ...h, [b]: e.pointerId }));
      set({ ...now.current, [b]: true });
      buzz(8);
    },
    onPointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
      setHeld((h) => (h[b] === e.pointerId ? { ...h, [b]: null } : h));
      set({ ...now.current, [b]: false });
    },
    onPointerCancel(e: ReactPointerEvent<HTMLButtonElement>) {
      setHeld((h) => (h[b] === e.pointerId ? { ...h, [b]: null } : h));
      set({ ...now.current, [b]: false });
    },
  });
  const ring = 'flex shrink-0 items-center justify-center rounded-full border-4 border-white/70 font-heading font-bold text-white shadow-xl transition-transform';

  return (
    <div className={cn('flex touch-none items-stretch gap-3 select-none', className)} onContextMenu={(e) => e.preventDefault()}>
      <div
        className={cn('relative flex-1 overflow-hidden rounded-3xl border-2 border-dashed', onPage ? 'border-border bg-muted' : 'border-white/40 bg-black/15')}
        onPointerDown={stickDown}
        onPointerMove={stickMove}
        onPointerUp={stickUp}
        onPointerCancel={stickUp}
        role="application"
        aria-label="Stick: drag to run and aim"
      >
        {stick ? (
          <>
            <span className={cn('absolute size-28 -translate-x-1/2 -translate-y-1/2 rounded-full border-4', onPage ? 'border-muted-foreground/40' : 'border-white/50')} style={{ left: stick.x, top: stick.y }} />
            <span className="absolute size-14 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-lg" style={{ left: stick.x + stick.dx, top: stick.y + stick.dy, background: color }} />
          </>
        ) : (
          <span className={cn('absolute inset-0 flex items-center justify-center text-center font-semibold', onPage ? 'text-muted-foreground' : 'text-white/80', compact ? 'text-sm' : 'text-lg')}>Drag to run and aim</span>
        )}
      </div>
      <div className={cn('grid shrink-0 grid-cols-[auto_auto] grid-rows-2 items-center gap-2', compact ? '' : 'sm:gap-3')}>
        <button
          type="button"
          className={cn(ring, 'row-span-2', compact ? 'size-24 text-lg' : 'size-32 text-2xl sm:size-40', held.rang !== null && 'scale-90')}
          style={{ background: color }}
          aria-label="Rang: tap to swipe, hold to wind up and let go to throw"
          {...press('rang')}
        >
          RANG
        </button>
        <button type="button" className={cn(ring, 'bg-slate-700', compact ? 'size-14 text-xs' : 'size-20 text-sm', held.dash !== null && 'scale-90')} aria-label="Dash" {...press('dash')}>
          DASH
        </button>
        <button
          type="button"
          className={cn(ring, compact ? 'size-14 text-xs' : 'size-20 text-sm', ammo ? 'bg-amber-500' : 'bg-slate-700 opacity-50', held.fire !== null && 'scale-90')}
          aria-label={ammo ? 'Fire your power-up' : 'Fire (pick up a sling, bolts or traps first)'}
          {...press('fire')}
        >
          FIRE
        </button>
      </div>
    </div>
  );
}

/** A buzz on phones that can, once the person has touched the page (browsers refuse before). */
export function buzz(pattern: number | number[]) {
  if (typeof navigator === 'undefined' || !navigator.vibrate) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  navigator.vibrate(pattern);
}

const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash', 'Period', 'Comma', 'Quote']);

/** Keys held right now (by code), while the page is open. */
export function useKeys() {
  const keys = useRef(new Set<string>());
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (GAME_KEYS.has(e.code)) e.preventDefault();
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

/** The two sets of keys for two people on one keyboard. */
export const KEYSETS = {
  left: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], rang: ['Space', 'KeyE'], dash: ['ShiftLeft', 'KeyQ'], fire: ['KeyR', 'KeyF'] },
  right: { up: ['KeyI', 'ArrowUp'], down: ['KeyK', 'ArrowDown'], left: ['KeyJ', 'ArrowLeft'], right: ['KeyL', 'ArrowRight'], rang: ['KeyU', 'Period'], dash: ['KeyO', 'Slash'], fire: ['KeyP', 'Comma'] },
} as const;
export type KeySet = keyof typeof KEYSETS;

/** The words for each set, for the page. */
export const KEY_HELP: Record<KeySet | 'both', string> = {
  left: 'WASD to run, Space to throw (tap to swipe), Q or Left Shift to dash, R to fire',
  right: 'IJKL or the arrows to run, U or . to throw, O or / to dash, P or , to fire',
  both: 'WASD or the arrows to run, Space or U to throw (tap to swipe), Shift or O to dash, R or P to fire',
};

/** A keyboard as a controller: one set of keys, or both (one person on the whole keyboard). */
export function keyboardInput(keys: Set<string>, set: KeySet | 'both'): Input {
  const sets = set === 'both' ? [KEYSETS.left, KEYSETS.right] : [KEYSETS[set]];
  const any = (k: 'up' | 'down' | 'left' | 'right' | 'rang' | 'dash' | 'fire') => sets.some((s) => s[k].some((c) => keys.has(c)));
  const x = (any('right') ? 1 : 0) - (any('left') ? 1 : 0);
  const y = (any('down') ? 1 : 0) - (any('up') ? 1 : 0);
  const d = Math.hypot(x, y) || 1;
  return { x: x / d, y: y / d, rang: any('rang'), dash: any('dash') || (set === 'both' && keys.has('ShiftRight')), fire: any('fire') };
}

/** Each connected game controller as a controller (left stick or d-pad; A or RT throws, B or LB dashes, X or Y fires). */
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
    return { x, y, rang: btn(0) || btn(7) || btn(5), dash: btn(1) || btn(4) || btn(6), fire: btn(2) || btn(3) };
  });
}

/** Whether a controller is doing anything at all. */
export const busy = (i: Input | null | undefined) => !!i && (i.rang || i.dash || i.fire || Math.hypot(i.x, i.y) > 0.15);

/** Several controllers for one critter: the stick of whichever is moving, any button held on any of them. */
export function merge(...inputs: (Input | null | undefined)[]): Input {
  const out = { ...IDLE };
  for (const i of inputs) {
    if (!i) continue;
    if (Math.hypot(i.x, i.y) > Math.hypot(out.x, out.y)) (out.x = i.x), (out.y = i.y);
    out.rang ||= i.rang;
    out.dash ||= i.dash;
    out.fire ||= i.fire;
  }
  return out;
}
