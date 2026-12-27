/**
 * The pad people draw on, with a finger, a pen or a mouse: 13 inks, three brushes, a
 * bucket, an eraser, undo and clear (which undo brings back). The game keeps the drawing
 * (`value`) and hears it after each stroke. It never scrolls the page while drawing.
 * Drawings are shared/sketch.ts; the colors are the paper's, the same in dark mode.
 */
import { Button, cn } from '@webecke/ui';
import { Eraser, PaintBucket, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { BRUSHES, BUCKET, ERASER, INKS, SKETCH_SIZE, encodePath, hasRoom, thin, type Points, type Sketch, type Stroke } from '../../shared/sketch';
import { clear, drawLine, lengthOf, marksOf, paint, pen } from './paint';

const BRUSH_NAMES = ['Thin brush', 'Medium brush', 'Thick brush'];

export function SketchPad({ value, onChange, disabled, label = 'Your drawing', className }: { value: Sketch; onChange: (s: Sketch) => void; disabled?: boolean; label?: string; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ink, setInk] = useState(1);
  const [tool, setTool] = useState(1);
  const [full, setFull] = useState(false);
  const line = useRef<{ id: number; points: Points; ink: number; tool: number } | null>(null);
  /** What's on the canvas now, so a stroke just drawn isn't drawn again. */
  const drawn = useRef<Sketch | null>(null);
  /** What Clear threw away, until the next stroke. */
  const [cleared, setCleared] = useState<Sketch | null>(null);

  const redraw = (sketch: Sketch) => {
    const ctx = canvas.current && pen(canvas.current);
    if (!ctx) return;
    clear(ctx);
    const marks = marksOf(sketch);
    paint(ctx, marks, 0, lengthOf(marks));
    drawn.current = sketch;
  };
  useEffect(() => {
    if (drawn.current !== value) redraw(value);
  }, [value]);

  const add = (s: Stroke) => {
    if (!hasRoom(value, s)) {
      setFull(true);
      return redraw(value);
    }
    const next = [...value, s];
    // A fill depends on every line before it, so it's drawn from the saved strokes, as everyone else will see it.
    if (s[1] === BUCKET) redraw(next);
    else drawn.current = next;
    setCleared(null);
    onChange(next);
  };
  const undo = () => {
    setFull(false);
    if (cleared && !value.length) {
      setCleared(null);
      onChange(cleared);
    } else if (value.length) onChange(value.slice(0, -1));
  };

  const at = (e: { clientX: number; clientY: number }): [number, number] => {
    const box = canvas.current!.getBoundingClientRect();
    const on = (v: number) => Math.min(SKETCH_SIZE, Math.max(0, Math.round(v * SKETCH_SIZE)));
    return [on((e.clientX - box.left) / box.width), on((e.clientY - box.top) / box.height)];
  };
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (disabled || line.current || e.button !== 0) return;
    e.preventDefault();
    const p = at(e);
    if (tool === BUCKET) return add([ink, BUCKET, encodePath(p)]);
    e.currentTarget.setPointerCapture(e.pointerId);
    line.current = { id: e.pointerId, points: p, ink, tool };
    const ctx = pen(e.currentTarget);
    if (ctx) drawLine(ctx, ink, tool, p, 0, 1);
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const l = line.current;
    if (!l || l.id !== e.pointerId) return;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
    const before = l.points.length / 2;
    for (const ev of events.length ? events : [e]) {
      const [x, y] = at(ev);
      const [lx, ly] = l.points.slice(-2) as [number, number];
      if (Math.abs(x - lx) + Math.abs(y - ly) >= 3) l.points.push(x, y);
    }
    const n = l.points.length / 2;
    const ctx = n > before && pen(e.currentTarget);
    if (ctx) drawLine(ctx, l.ink, l.tool, l.points, Math.max(1, before - 1), n);
  };
  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    const l = line.current;
    if (!l || l.id !== e.pointerId) return;
    line.current = null;
    add([l.ink, l.tool, encodePath(thin(l.points))]);
  };

  const erasing = ink === ERASER;
  const toolClass = (on: boolean) => cn('size-11 shrink-0 p-0', on && 'ring-ring ring-2');
  return (
    <div className={cn('flex w-full flex-col gap-2', className)}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        className={cn('block aspect-square w-full touch-none rounded-xl border bg-[#fffdf7] shadow-sm select-none', disabled ? 'opacity-70' : 'cursor-crosshair')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      <div className="flex items-center justify-between gap-0.5" role="group" aria-label="Tools">
        {BRUSHES.map((_, i) => (
          <Button key={i} variant="outline" className={toolClass(tool === i)} aria-label={BRUSH_NAMES[i]} aria-pressed={tool === i} disabled={disabled} onClick={() => setTool(i)}>
            <span className="bg-foreground rounded-full" style={{ width: 5 + i * 7, height: 5 + i * 7 }} />
          </Button>
        ))}
        <Button
          variant="outline"
          className={toolClass(tool === BUCKET)}
          aria-label="Fill an area"
          aria-pressed={tool === BUCKET}
          disabled={disabled}
          onClick={() => {
            setTool(BUCKET);
            if (erasing) setInk(1);
          }}
        >
          <PaintBucket />
        </Button>
        <Button
          variant="outline"
          className={toolClass(erasing)}
          aria-label="Eraser"
          aria-pressed={erasing}
          disabled={disabled}
          onClick={() => {
            setInk(ERASER);
            if (tool === BUCKET) setTool(1);
          }}
        >
          <Eraser />
        </Button>
        <Button variant="outline" className="size-11 shrink-0 p-0" aria-label="Undo" disabled={disabled || (!value.length && !cleared)} onClick={undo}>
          <Undo2 />
        </Button>
        <Button
          variant="outline"
          className="size-11 shrink-0 p-0"
          aria-label="Clear the paper"
          disabled={disabled || !value.length}
          onClick={() => {
            setFull(false);
            setCleared(value);
            onChange([]);
          }}
        >
          <Trash2 />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 sm:grid-cols-13" role="group" aria-label="Colors">
        {INKS.map((c, i) =>
          i === ERASER ? null : (
            <button
              key={c.name}
              type="button"
              aria-label={c.name}
              aria-pressed={ink === i}
              disabled={disabled}
              onClick={() => setInk(i)}
              className="focus-visible:ring-ring flex h-11 items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:outline-none"
            >
              <span className={cn('size-9 rounded-full border border-black/20 dark:border-white/40 transition-transform', ink === i && 'ring-foreground ring-offset-background scale-90 ring-3 ring-offset-2')} style={{ background: c.color }} />
            </button>
          ),
        )}
      </div>
      {full && (
        <p className="text-destructive text-sm" role="status">
          The paper is full. Undo something to draw more.
        </p>
      )}
    </div>
  );
}
