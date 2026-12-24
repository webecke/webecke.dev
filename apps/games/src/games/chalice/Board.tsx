/**
 * Chalice's board: every square of the 3, 4 or 5 dimensional board at once, laid out as
 * small square boards side by side (layout.ts), drawn in SVG.
 *
 * Squares are shaded by whether their coordinates add up odd or even, which works in any
 * number of dimensions (a Seer keeps to its shade, as a bishop does). When a piece is
 * picked, the lines through it along each direction are tinted in that direction's color,
 * so you can see how the small boards join up, and where it can go is marked: a dot to
 * move, a ring to take, in amber where your Chalice could be taken next.
 */
import type { CSSProperties, MouseEvent } from 'react';
import { AXES, geometry, kindOf, sideOf, type Game } from '../../../shared/chalice/rules';
import { PieceShape } from './art';
import type { Layout } from './layout';

export type Mark = 'move' | 'take' | 'risky' | 'risky-take';

export interface BoardProps {
  game: Game;
  layout: Layout;
  /** Pixels per square, or null to fill the box. */
  cell: number | null;
  selected: number | null;
  marks: Map<number, Mark>;
  /** The squares on the picked piece's lines, by the direction they lie along. */
  lines: Map<number, number>;
  /** Chalices that could be taken right now, and what threatens them. */
  danger: number[];
  threats: number[];
  cursor: number | null;
  onCell: (cell: number) => void;
}

const LIGHT = '#efe4f3';
const DARK = '#c3a6d3';
const PAD = 0.3;

export function Board({ game, layout: l, cell, selected, marks, lines, danger, threats, cursor, onCell }: BoardProps) {
  const g = geometry(game.dims);
  const last = game.history[game.history.length - 1];
  const click = (e: MouseEvent<SVGSVGElement>) => {
    const at = (e.target as Element).closest('[data-cell]');
    if (at) onCell(Number(at.getAttribute('data-cell')));
  };
  const size: CSSProperties = cell ? { width: (l.width + PAD * 2) * cell, height: (l.height + PAD * 2) * cell } : { width: '100%', height: '100%' };
  const moved = last ? { from: last.from, to: last.to, n: game.history.length } : null;

  return (
    <svg
      viewBox={`${-PAD} ${-PAD} ${l.width + PAD * 2} ${l.height + PAD * 2}`}
      style={size}
      className="block shrink-0 touch-manipulation select-none"
      preserveAspectRatio="xMidYMid meet"
      onClick={click}
      aria-hidden
    >
      {l.blocks.map((b, i) => (
        <rect key={`b${i}`} x={b.x - 0.25} y={b.y - 0.25} width={b.w + 0.5} height={b.h + 0.5} rx="0.35" fill="#2b1636" opacity="0.14" />
      ))}
      {l.boards.map((b, i) => (
        <rect key={`s${i}`} x={b.x - 0.1} y={b.y - 0.1} width={b.size + 0.2} height={b.size + 0.2} rx="0.18" fill="#3b1f4a" />
      ))}
      {g.coords.map((c, i) => {
        const odd = c.reduce((a, v) => a + v, 0) % 2 === 1;
        const axis = lines.get(i);
        const recent = moved && (i === moved.from || i === moved.to);
        return (
          <g key={i} data-cell={i} className="cursor-pointer">
            <rect x={l.x[i]} y={l.y[i]} width="1" height="1" fill={odd ? DARK : LIGHT} />
            {recent ? <rect x={l.x[i]} y={l.y[i]} width="1" height="1" fill="#f6c443" opacity="0.5" /> : null}
            {axis !== undefined ? <rect x={l.x[i]} y={l.y[i]} width="1" height="1" fill={AXES[axis]!.color} opacity="0.38" /> : null}
            {i === selected ? <rect x={l.x[i]! + 0.04} y={l.y[i]! + 0.04} width="0.92" height="0.92" fill="none" stroke="#2b1636" strokeWidth="0.08" /> : null}
          </g>
        );
      })}
      {danger.map((i) => (
        <circle key={`d${i}`} className="chalice-danger" cx={l.x[i]! + 0.5} cy={l.y[i]! + 0.5} r="0.5" fill="#ef4444" opacity="0.55" />
      ))}
      {threats.map((i) => (
        <rect key={`t${i}`} x={l.x[i]! + 0.05} y={l.y[i]! + 0.05} width="0.9" height="0.9" rx="0.12" fill="none" stroke="#ef4444" strokeWidth="0.09" />
      ))}
      {game.board.map((p, i) => {
        if (!p) return null;
        const slide = moved && moved.to === i ? { '--dx': `${l.x[moved.from]! - l.x[i]!}px`, '--dy': `${l.y[moved.from]! - l.y[i]!}px` } : null;
        return (
          <g key={slide ? `p${i}:${moved!.n}` : `p${i}`} transform={`translate(${l.x[i]! + 0.5} ${l.y[i]! + 0.5})`} pointerEvents="none">
            <g className={slide ? 'chalice-slide' : undefined} style={slide as CSSProperties | undefined}>
              <g transform="scale(0.0088)">
                <PieceShape kind={kindOf(p)} side={sideOf(p)} />
              </g>
            </g>
          </g>
        );
      })}
      {[...marks].map(([i, m]) => {
        const risky = m === 'risky' || m === 'risky-take';
        const color = risky ? '#f59e0b' : '#2b1636';
        return m === 'take' || m === 'risky-take' ? (
          <circle key={`m${i}`} cx={l.x[i]! + 0.5} cy={l.y[i]! + 0.5} r="0.43" fill="none" stroke={color} strokeWidth="0.1" pointerEvents="none" />
        ) : (
          <circle key={`m${i}`} cx={l.x[i]! + 0.5} cy={l.y[i]! + 0.5} r="0.17" fill={color} opacity={risky ? 0.95 : 0.6} pointerEvents="none" />
        );
      })}
      {cursor !== null ? (
        <rect x={l.x[cursor]! + 0.02} y={l.y[cursor]! + 0.02} width="0.96" height="0.96" rx="0.1" fill="none" stroke="#0ea5e9" strokeWidth="0.09" strokeDasharray="0.18 0.1" pointerEvents="none" />
      ) : null}
    </svg>
  );
}
