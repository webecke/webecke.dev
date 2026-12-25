/**
 * Slinger Race on the phones (shared/quest/minigames/slinger.ts): Spell Slinger's own rules
 * (shared/slinger.ts) and drawing (src/games/slinger/draw.ts), from the race's seed, so
 * everyone gets the same creatures. Casting is by drawing a rune, as in the game (with a
 * finger, or a mouse); a cleared wave takes no pick. No sound.
 */
import { cn } from '@webecke/ui';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { FIELD_H, FIELD_W, MAGE, RUNES, RUNE_NAMES, canCast, cast, readRune, step, type Point, type Rune, type SlingerEvent, type SlingerState } from '../../../../shared/slinger';
import { slingerRaceRun, slingerSkipPick } from '../../../../shared/quest/minigames/slinger';
import { draw, effects, freshFx } from '../../slinger/draw';
import { RuneGlyph } from '../../slinger/RuneGlyph';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, type ScoreRunProps } from '../kits/race';
import { RunHud } from './hud';

function Run({ seed, playing, onScore, onOut }: ScoreRunProps) {
  const sim = useRef<SlingerState>(slingerRaceRun(seed));
  const seeded = useRef(seed);
  const fx = useRef(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<number | null>(null);
  const drawing = useRef<number | null>(null);
  const live = useRef(playing);
  live.current = playing;
  const report = useRef({ onScore, onOut });
  report.current = { onScore, onOut };
  const [, setTick] = useState(0);

  if (seeded.current !== seed) {
    seeded.current = seed;
    sim.current = slingerRaceRun(seed);
    fx.current = freshFx();
  }

  /** What just happened: bolts and words, a buzz, the score, the next wave, the end. */
  function after(events: SlingerEvent[]) {
    const s = sim.current;
    if (!events.length) return;
    effects(fx.current, events);
    for (const e of events) if (e.type === 'hurt') haptic(s.phase === 'dead' ? 'buzz' : 'tick');
    slingerSkipPick(s);
    report.current.onScore(s.score);
    if (s.phase === 'dead') report.current.onOut();
    setTick((n) => n + 1);
  }

  /** A spell: catch the clock up to now first. */
  function spell(rune: Rune) {
    const s = sim.current;
    if (!live.current || s.phase !== 'play') return;
    const now = performance.now();
    if (last.current !== null) step(s, Math.min(50, now - last.current));
    last.current = now;
    const before = s.events;
    cast(s, rune);
    after([...before, ...s.events]);
  }

  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    const frame = (now: number) => {
      const s = sim.current;
      const ms = prev === null ? 0 : Math.min(50, now - prev);
      prev = now;
      if (live.current && s.phase === 'play' && last.current !== null) {
        step(s, Math.min(50, now - last.current));
        after(s.events);
      }
      if (!live.current) fx.current.trail = [];
      last.current = now;
      draw(canvas.current, s, fx.current, ms);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Where a pointer is, in field units. */
  function at(e: { clientX: number; clientY: number }, box: DOMRect): Point {
    return { x: ((e.clientX - box.left) / box.width) * FIELD_W, y: ((e.clientY - box.top) / box.height) * FIELD_H };
  }

  function down(e: PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    if (!live.current || drawing.current !== null) return;
    drawing.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    fx.current.trail = [at(e, e.currentTarget.getBoundingClientRect())];
  }

  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (drawing.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    for (const ev of e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]) fx.current.trail.push(at(ev, box));
  }

  function up(e: PointerEvent<HTMLCanvasElement>) {
    if (drawing.current !== e.pointerId) return;
    drawing.current = null;
    const trail = fx.current.trail;
    fx.current.trail = [];
    if (e.type === 'pointercancel') return;
    const rune = readRune(trail, 45);
    if (rune) spell(rune);
    else if (trail.length > 3) fx.current.labels.push({ text: 'Didn’t catch that', x: MAGE.x, y: MAGE.y - 110, life: 1, color: '#94a3b8', size: 24 });
  }

  const s = sim.current;
  const ready = playing && canCast(s);
  return (
    <div className="mx-auto flex flex-col gap-2" style={{ width: 'min(100%, calc((100svh - 21rem) * 2 / 3))' }}>
      <div className="relative">
        <RunHud hearts={s.hearts} max={s.maxHearts} detail={`Wave ${s.wave}`} />
        <canvas
          ref={canvas}
          className="block aspect-[2/3] w-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          role="img"
        aria-label="The field. Draw a rune on it: a line, a circle or a V."
        />
      </div>
      <ul className={cn('flex items-center justify-around gap-2 rounded-xl border px-2 py-1.5 transition-opacity', !ready && playing && 'opacity-50')} aria-label="Runes to draw">
        {RUNES.map((rune) => (
          <li key={rune} className="flex items-center gap-1.5 text-sm font-semibold">
            <RuneGlyph rune={rune} className="size-6" />
            {RUNE_NAMES[rune]}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default scoreRaceScreens({ Run });
