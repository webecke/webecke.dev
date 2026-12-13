import { Check, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { normalizeColor, PALETTE, textOn } from '../../shared/color';

const RAINBOW = 'conic-gradient(#ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #3b82f6, #8b5cf6, #ec4899, #ef4444)';

/**
 * A show's color: a row of colors to tap, and a rainbow one that opens the phone's own
 * color wheel for any other color. Two rows of six on a phone.
 */
export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const current = normalizeColor(value) ?? PALETTE[0].c;
  const isPreset = PALETTE.some((p) => p.c === current);
  // The color under the wheel while it's open: shown at once, saved when the wheel closes.
  const [draft, setDraft] = useState<string | null>(null);
  const custom = draft ?? (isPreset ? null : current);
  const wheel = useRef<HTMLInputElement>(null);
  const latest = useRef(onChange);
  latest.current = onChange;

  // React's onChange fires on every move of the wheel; the native change event fires once,
  // when it's closed. Only that one saves, so dragging doesn't send a save per pixel.
  useEffect(() => {
    const el = wheel.current;
    if (!el) return;
    const done = () => {
      const c = normalizeColor(el.value);
      setDraft(null);
      if (c) latest.current(c);
    };
    el.addEventListener('change', done);
    return () => el.removeEventListener('change', done);
  }, []);

  return (
    <div role="group" aria-label="Show color" className="flex flex-wrap gap-2.5">
      {PALETTE.map((c, i) => {
        const on = !custom && current === c.c;
        return (
          <button
            key={c.c}
            type="button"
            aria-pressed={on}
            aria-label={`Color ${i + 1}`}
            onClick={() => onChange(c.c)}
            className="grid size-11 place-items-center rounded-full border-[3px] border-transparent aria-pressed:border-current"
            style={{ background: c.c, color: c.on }}
          >
            {on && <Check className="size-5" strokeWidth={3} />}
          </button>
        );
      })}
      <label
        className="has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-background relative grid size-11 cursor-pointer place-items-center rounded-full border-[3px] has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-offset-2"
        style={custom ? { background: custom, color: textOn(custom), borderColor: 'currentColor' } : { background: RAINBOW, color: '#ffffff', borderColor: 'transparent' }}
      >
        <input
          ref={wheel}
          type="color"
          value={(custom ?? current).toLowerCase()}
          onChange={(e) => setDraft(normalizeColor(e.target.value))}
          aria-label={custom ? `Any color (picked ${custom})` : 'Any color'}
          className="absolute inset-0 size-full cursor-pointer rounded-full opacity-0"
        />
        {custom ? <Check className="pointer-events-none size-5" strokeWidth={3} /> : <Plus className="pointer-events-none size-5 drop-shadow" strokeWidth={3} />}
      </label>
    </div>
  );
}
