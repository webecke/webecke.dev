/**
 * Wordwood's grid of letters. Drag across a word to pick it out (the line snaps to the
 * nearest of the eight ways), or tap its first letter and then its last. With a keyboard:
 * the arrow keys move, Enter or Space marks the first letter and then the last, and
 * Escape lets go. Found words stay marked in their own highlighter color.
 */
import { cn } from '@webecke/ui';
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { endOf, snapLine, spell, type Cell, type Puzzle } from '../../../shared/wordwood';
import { markFor } from './art';

export type Outcome = 'found' | 'again' | 'miss';

interface Props {
  puzzle: Puzzle;
  /** Found words and the order they were found in (which sets their color). */
  found: Map<string, number>;
  /** A letter a hint points at: the first of a word still hidden. */
  hint: Cell | null;
  disabled: boolean;
  /** The round is over: the marks wave. */
  done: boolean;
  /** A line was picked; says whether it was a new word, one already found, or neither. */
  onPick: (line: Cell[]) => Outcome;
  /** The line under a drag grew or shrank to this many letters. */
  onStretch?: (letters: number) => void;
  /** The first touch of a round: wakes the sound up, starts the count. */
  onTouch?: () => void;
}

const same = (a: Cell | null, b: Cell | null) => !!a && !!b && a.r === b.r && a.c === b.c;

export function Board({ puzzle, found, hint, disabled, done, onPick, onStretch, onTouch }: Props) {
  const { size } = puzzle;
  const box = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ from: Cell; to: Cell; moved: boolean; id: number } | null>(null);
  const [anchor, setAnchor] = useState<Cell | null>(null);
  const [cursor, setCursor] = useState<Cell>({ r: 0, c: 0 });
  const [keys, setKeys] = useState(false);
  const [flash, setFlash] = useState<{ line: Cell[]; kind: 'miss' | 'again' } | null>(null);
  const flashTimer = useRef(0);

  function cellAt(e: PointerEvent): Cell {
    const rect = (area.current ?? box.current)!.getBoundingClientRect();
    const c = Math.floor(((e.clientX - rect.left) / rect.width) * size);
    const r = Math.floor(((e.clientY - rect.top) / rect.height) * size);
    return { r: Math.max(0, Math.min(size - 1, r)), c: Math.max(0, Math.min(size - 1, c)) };
  }

  function pickLine(line: Cell[]) {
    const outcome = onPick(line);
    if (outcome !== 'found' && line.length > 1) {
      window.clearTimeout(flashTimer.current);
      setFlash({ line, kind: outcome === 'again' ? 'again' : 'miss' });
      flashTimer.current = window.setTimeout(() => setFlash(null), 420);
    }
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    onTouch?.();
    setKeys(false);
    box.current?.setPointerCapture(e.pointerId);
    const cell = cellAt(e);
    setDrag({ from: cell, to: cell, moved: false, id: e.pointerId });
    onStretch?.(1);
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    if (!drag || e.pointerId !== drag.id) return;
    const cell = cellAt(e);
    if (same(cell, drag.to)) return;
    const before = snapLine(size, drag.from, drag.to).length;
    const after = snapLine(size, drag.from, cell).length;
    if (after !== before) onStretch?.(after);
    setDrag({ ...drag, to: cell, moved: drag.moved || !same(cell, drag.from) });
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    if (!drag || e.pointerId !== drag.id) return;
    const cell = cellAt(e);
    const to = drag.moved || !same(cell, drag.from) ? cell : drag.to;
    setDrag(null);
    if (!drag.moved && same(to, drag.from)) {
      // A tap: the first tap marks a letter, a tap on another picks the line between.
      if (anchor && !same(anchor, to)) {
        pickLine(snapLine(size, anchor, to));
        setAnchor(null);
      } else setAnchor(same(anchor, to) ? null : to);
      return;
    }
    setAnchor(null);
    pickLine(snapLine(size, drag.from, to));
  }

  function cancel() {
    setDrag(null);
  }

  function key(e: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const m = moves[e.key];
    if (m) {
      e.preventDefault();
      setKeys(true);
      setCursor((c) => ({ r: Math.max(0, Math.min(size - 1, c.r + m[0])), c: Math.max(0, Math.min(size - 1, c.c + m[1])) }));
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onTouch?.();
      setKeys(true);
      if (!anchor) setAnchor(cursor);
      else if (same(anchor, cursor)) setAnchor(null);
      else {
        pickLine(snapLine(size, anchor, cursor));
        setAnchor(null);
      }
      return;
    }
    if (e.key === 'Escape' && anchor) {
      e.preventDefault();
      setAnchor(null);
    }
  }

  // The line being drawn: a drag, or from the marked letter to the keyboard's cursor.
  const live = drag ? snapLine(size, drag.from, drag.to) : anchor && keys ? snapLine(size, anchor, cursor) : anchor ? [anchor] : null;
  const placed = puzzle.words.filter((p) => found.has(p.word));
  const liveWord = live && live.length > 1 ? spell(puzzle, live) : '';

  return (
    <div className="flex flex-col gap-1.5">
      <p className="ww-reading text-center text-sm font-semibold tracking-[0.25em] tabular-nums" aria-live="polite">
        {liveWord || '\u00a0'}
      </p>
      <div
        ref={box}
        role="application"
        aria-roledescription="word search grid"
        tabIndex={disabled ? -1 : 0}
        aria-label={`Letter grid, ${size} by ${size}. Arrow keys move, Enter marks the first and last letter of a word.`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onKeyDown={key}
        onFocus={() => setKeys(true)}
        onBlur={() => setKeys(false)}
        className={cn('ww-board focus-visible:ring-ring relative aspect-square w-full touch-none rounded-2xl select-none focus-visible:ring-4 focus-visible:outline-none', done && 'ww-done')}
        style={{ ['--n' as string]: size }}
      >
        <svg viewBox={`0 0 ${size} ${size}`} className="ww-inner pointer-events-none absolute overflow-visible" aria-hidden>
          {placed.map((p, i) => (
            <Capsule key={p.word} from={{ r: p.r, c: p.c }} to={endOf(p)} color={markFor(found.get(p.word)!)} className="ww-mark" style={{ animationDelay: done ? `${i * 60}ms` : undefined }} />
          ))}
          {flash && <Capsule from={flash.line[0]!} to={flash.line.at(-1)!} color={flash.kind === 'again' ? '#bcd7cc' : '#f08a7e'} className="ww-flash" />}
          {live && <Capsule from={live[0]!} to={live.at(-1)!} color="#f6c445" className="ww-live" />}
          {hint && !disabled && <circle cx={hint.c + 0.5} cy={hint.r + 0.5} r="0.46" className="ww-hint" />}
          {keys && !disabled && <rect x={cursor.c + 0.06} y={cursor.r + 0.06} width="0.88" height="0.88" rx="0.2" className="ww-cursor" />}
        </svg>
        <div ref={area} className="ww-inner absolute grid" style={{ gridTemplate: `repeat(${size}, minmax(0, 1fr)) / repeat(${size}, minmax(0, 1fr))` }} aria-hidden>
          {puzzle.letters.map((ch, i) => (
            <span key={i} className="ww-letter flex items-center justify-center">
              {disabled ? '' : ch}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Capsule({ from, to, color, className, style }: { from: Cell; to: Cell; color: string; className?: string; style?: CSSProperties }) {
  return (
    <line
      x1={from.c + 0.5}
      y1={from.r + 0.5}
      x2={to.c + 0.5}
      y2={to.r + 0.5}
      stroke={color}
      strokeWidth="0.78"
      strokeLinecap="round"
      pathLength={1}
      className={className}
      style={style}
    />
  );
}
