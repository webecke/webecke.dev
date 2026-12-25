/**
 * Turkey Trot's controls, for its own page and Quest's race alike: presses that go down and
 * come up, since holding a jump makes it higher and holding down keeps Fred ducking.
 *
 * - The field: a tap jumps for as long as the finger stays down; a swipe down ducks
 *   instead, until the finger lifts.
 * - The Jump and Duck buttons: held, they jump or duck (Space or Enter on one too, for a keyboard).
 * - Keys anywhere on the page: Space, ↑ or W jump; ↓ or S duck.
 */
import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

/** How far a finger moves down before a tap becomes a swipe to duck, in CSS pixels. */
const SWIPE = 22;

export interface TrotInput {
  jump(on: boolean): void;
  duck(on: boolean): void;
  /** Whether the run is over: then Space or ↑ (once the card has settled) or Enter start the next. */
  over?(): boolean;
  again?(key: 'jump' | 'Enter'): void;
}

const JUMP_KEYS = new Set([' ', 'Spacebar', 'ArrowUp', 'w', 'W']);
const DUCK_KEYS = new Set(['ArrowDown', 's', 'S']);

export function useTrotControls(input: TrotInput) {
  const ref = useRef(input);
  ref.current = input;
  const touch = useRef<{ id: number; y: number; swiped: boolean } | null>(null);

  useEffect(() => {
    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      const onDuck = !!t?.closest?.('[data-trot-duck]');
      const onJump = !!t?.closest?.('[data-trot-jump]');
      const isJump = JUMP_KEYS.has(e.key) || (onJump && e.key === 'Enter');
      const isDuck = DUCK_KEYS.has(e.key) || (onDuck && (e.key === ' ' || e.key === 'Enter'));
      if (down && ref.current.over?.()) {
        // Leave the run-over card's own buttons to do their thing.
        if (t?.tagName === 'BUTTON' && !onDuck && !onJump) return;
        if (isJump || e.key === 'Enter') {
          e.preventDefault();
          if (!e.repeat) ref.current.again?.(e.key === 'Enter' ? 'Enter' : 'jump');
        }
        return;
      }
      if (!isJump && !isDuck) return;
      e.preventDefault();
      if (e.repeat) return;
      if (isDuck) ref.current.duck(down);
      else ref.current.jump(down);
    };
    const onDown = key(true);
    const onUp = key(false);
    // Let go of everything if the page loses focus mid-press.
    const blur = () => {
      ref.current.jump(false);
      ref.current.duck(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', blur);
    };
  }, []);

  const end = (e: PointerEvent<HTMLElement>) => {
    const t = touch.current;
    if (!t || t.id !== e.pointerId) return;
    touch.current = null;
    if (t.swiped) ref.current.duck(false);
    else ref.current.jump(false);
  };

  return {
    field: {
      onPointerDown(e: PointerEvent<HTMLElement>) {
        e.preventDefault();
        if (touch.current) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        touch.current = { id: e.pointerId, y: e.clientY, swiped: false };
        ref.current.jump(true);
      },
      onPointerMove(e: PointerEvent<HTMLElement>) {
        const t = touch.current;
        if (!t || t.id !== e.pointerId || t.swiped || e.clientY - t.y < SWIPE) return;
        t.swiped = true;
        ref.current.jump(false);
        ref.current.duck(true);
      },
      onPointerUp: end,
      onPointerCancel: end,
    },
    jumpButton: {
      'data-trot-jump': true,
      onPointerDown(e: PointerEvent<HTMLElement>) {
        e.preventDefault();
        if (ref.current.over?.()) return ref.current.again?.('jump');
        e.currentTarget.setPointerCapture?.(e.pointerId);
        ref.current.jump(true);
      },
      onPointerUp() {
        ref.current.jump(false);
      },
      onPointerCancel() {
        ref.current.jump(false);
      },
      onLostPointerCapture() {
        ref.current.jump(false);
      },
      onContextMenu(e: MouseEvent<HTMLElement>) {
        e.preventDefault();
      },
    },
    duckButton: {
      'data-trot-duck': true,
      onPointerDown(e: PointerEvent<HTMLElement>) {
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        ref.current.duck(true);
      },
      onPointerUp() {
        ref.current.duck(false);
      },
      onPointerCancel() {
        ref.current.duck(false);
      },
      onLostPointerCapture() {
        ref.current.duck(false);
      },
      onContextMenu(e: MouseEvent<HTMLElement>) {
        e.preventDefault();
      },
    },
  };
}
