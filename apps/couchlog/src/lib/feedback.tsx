/**
 * A toast at the bottom of the screen, and confetti for finished seasons.
 *
 * The toast is a popover, so it shows in the browser's top layer: above an open modal
 * Dialog, which would otherwise cover it (and any error it reports).
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type Toast = (msg: string) => void;
const ToastContext = createContext<Toast>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState('');
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const el = useRef<HTMLDivElement>(null);
  const toast = useCallback<Toast>((m) => {
    setMsg(m);
    setOn(true);
    // Show it again each time, so it lands above anything opened since (like a Dialog).
    const t = el.current;
    if (t?.showPopover) {
      if (t.matches(':popover-open')) t.hidePopover();
      t.showPopover();
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOn(false), 2600);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div ref={el} popover="manual" className={`cl-toast${on ? ' on' : ''}`} role="status" aria-live="polite">
        {msg}
      </div>
    </ToastContext.Provider>
  );
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function confetti(color: string, big: boolean) {
  if (reduced()) return;
  const cv = document.createElement('canvas');
  cv.className = 'cl-confetti';
  cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  if (!ctx) return cv.remove();
  const dpr = devicePixelRatio || 1;
  const W = (cv.width = innerWidth * dpr);
  const H = (cv.height = innerHeight * dpr);
  const cols = [color, '#FFC94A', '#FFFFFF', '#9B5DE5', '#1FA59A'];
  const parts = Array.from({ length: big ? 220 : 120 }, () => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.3,
    y: H * 0.35,
    vx: (Math.random() - 0.5) * 18 * dpr,
    vy: (-Math.random() * 16 - 6) * dpr,
    r: (Math.random() * 6 + 4) * dpr,
    a: Math.random() * 6,
    va: (Math.random() - 0.5) * 0.4,
    c: cols[(Math.random() * cols.length) | 0]!,
  }));
  const t0 = performance.now();
  const tick = (t: number) => {
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += 0.55 * dpr;
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.985;
      p.a += p.va;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      ctx.restore();
    }
    if (t - t0 < 2200) requestAnimationFrame(tick);
    else cv.remove();
  };
  requestAnimationFrame(tick);
}
