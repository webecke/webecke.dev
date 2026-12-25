/**
 * Sol & Nox on a phone, with controls like Undertow's: touch and drag anywhere on the level
 * and a stick appears under your thumb (left and right walk), and buttons bottom right do
 * the rest: Jump (hold it to go higher), Lever when one's in reach, and, for one person
 * with both characters, Switch, which hands the stick to the other one.
 *
 * They write to a `Touch` (engine.ts) that each step reads, so a press never waits on React.
 */
import { cn } from '@webecke/ui';
import { ArrowLeftRight, ArrowUp } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent, type ReactNode } from 'react';
import type { Role } from '../../../shared/solnox/level';
import { colorOf } from '../../../shared/solnox/online';
import { stickTo, type Touch } from './engine';

/** How far the stick's knob goes, in CSS pixels. */
export const REACH = 48;

/** A finger is this screen's main pointer: a phone or tablet (keys still work if it has them). */
export const useTouch = () => useMemo(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, []);

/** What the buttons show, worked out by the loop a few times a second. */
export interface Pad {
  team: number;
  /** Who the stick moves. */
  role: Role;
  /** This page has both characters, so there's a Switch. */
  both: boolean;
  /** A lever's in reach. */
  lever: boolean;
}

export function TouchControls({ touch, pad, onSwitch }: { touch: MutableRefObject<Touch>; pad: Pad; onSwitch: () => void }) {
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; dx: number } | null>(null);
  const [walked, setWalked] = useState(false);

  // Paused, finished, or the page went away with a thumb still down: let go of everything.
  useEffect(() => {
    const t = touch.current;
    const letGo = () => {
      stick.current = null;
      setKnob(null);
      Object.assign(t, { dir: 0, jump: false, tapped: false, pull: false });
    };
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('blur', letGo);
      letGo();
    };
  }, [touch]);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (stick.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    stick.current = { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top };
    setKnob({ x: stick.current.x, y: stick.current.y, dx: 0 });
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const s = stick.current;
    if (s?.id !== e.pointerId) return;
    const to = stickTo(s.x, e.clientX - e.currentTarget.getBoundingClientRect().left, REACH);
    s.x = to.x;
    touch.current.dir = to.dir;
    if (to.dir) setWalked(true);
    setKnob({ x: s.x, y: s.y, dx: to.dx });
  };
  const up = (e: PointerEvent) => {
    if (stick.current?.id !== e.pointerId) return;
    stick.current = null;
    touch.current.dir = 0;
    setKnob(null);
  };

  const other = pad.role === 0 ? 'Nox' : 'Sol';
  return (
    <div className="absolute inset-0 select-none [-webkit-touch-callout:none]" onContextMenu={(e) => e.preventDefault()}>
      {/* The stick's surface, under the buttons. */}
      <div className="absolute inset-0 touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-hidden />
      {knob ? (
        <div className="pointer-events-none absolute size-24 -translate-1/2 rounded-full border-2 border-white/35 bg-white/10" style={{ left: knob.x, top: knob.y }}>
          <div className="absolute top-1/2 left-1/2 size-11 rounded-full bg-white/50" style={{ transform: `translate(calc(-50% + ${knob.dx}px), -50%)` }} />
        </div>
      ) : (
        !walked && (
          <p className="pointer-events-none absolute bottom-28 left-3 rounded-full bg-black/55 px-3 py-1.5 text-sm font-semibold text-white">Drag anywhere to walk</p>
        )
      )}
      <div className="pointer-events-none absolute right-0 bottom-0 flex items-end gap-2 p-3">
        {pad.both && (
          <PadButton label={other} says={`Switch to ${other}`} color={colorOf(pad.team, pad.role === 0 ? 1 : 0)} dark={pad.role === 1} icon={<ArrowLeftRight />} onPress={onSwitch} />
        )}
        <PadButton label="Lever" says="Pull the lever" color="#7ee081" dark icon={<LeverMark />} disabled={!pad.lever} onPress={() => (touch.current.pull = true)} />
        <PadButton
          label="Jump"
          says="Jump (hold to go higher)"
          color={colorOf(pad.team, pad.role)}
          dark={pad.role === 0}
          big
          icon={<ArrowUp />}
          onPress={() => {
            touch.current.jump = true;
            touch.current.tapped = true;
          }}
          onRelease={() => (touch.current.jump = false)}
        />
      </div>
    </div>
  );
}

/**
 * A round button that acts as the finger lands. (Browsers send no click for a second finger
 * while the first holds the stick, so a click counts only from a keyboard or screen reader.)
 */
function PadButton({
  label,
  says,
  icon,
  color,
  dark = false,
  big = false,
  disabled = false,
  onPress,
  onRelease,
}: {
  label: string;
  says: string;
  icon: ReactNode;
  color: string;
  /** Dark words, on a light color. */
  dark?: boolean;
  big?: boolean;
  disabled?: boolean;
  onPress: () => void;
  onRelease?: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={says}
      aria-disabled={disabled}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        if (!disabled) onPress();
      }}
      onPointerUp={onRelease}
      onPointerCancel={onRelease}
      onClick={(e) => {
        if (e.detail !== 0 || disabled) return;
        onPress();
        onRelease?.();
      }}
      className={cn(
        'pointer-events-auto flex touch-none flex-col items-center justify-center rounded-full border-2 font-bold shadow-lg transition-transform focus-visible:ring-4 focus-visible:ring-white/70 focus-visible:outline-none active:scale-95 [&_svg]:size-6',
        big ? 'size-20 text-sm' : 'size-16 text-xs',
        disabled ? 'border-white/20 bg-black/45 text-white/50' : cn('border-white/50 opacity-90', dark ? 'text-[#1b1330]' : 'text-white'),
      )}
      style={disabled ? undefined : { backgroundColor: color }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function LeverMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
      <path d="M12 18 17 7M5 20h14" />
      <circle cx="17.5" cy="6" r="2.5" fill="currentColor" stroke="none" />
    </svg>
  );
}
