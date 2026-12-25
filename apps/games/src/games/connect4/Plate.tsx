/**
 * Connect 4's plate, drawn in SVG units: what's seen through the holes (`PlateBack`, drawn
 * before the discs) and the chunky blue plate with its foot (`PlateFront`, after), so the
 * discs show through the holes. Its board and Quest's speed duel both draw with it.
 */
import { CELLS, COLS, ROWS, colOf, rowOf } from '../../../shared/connect4';

/** The drawing: a cell is 100 wide, with room on top for the hovering disc and a foot below. */
export const CELL = 100;
export const SIDE = 12;
export const TOP = 112;
export const FOOT = 56;
export const W = COLS * CELL + SIDE * 2;
export const PLATE_H = ROWS * CELL + SIDE * 2;
export const H = TOP + PLATE_H + FOOT;
export const HOLE = 40;
export const colX = (col: number) => SIDE + CELL * (col + 0.5);
export const rowY = (row: number) => TOP + SIDE + CELL * (ROWS - row - 0.5);
export const HOVER_Y = 54;

/** The plate: a rounded slab with 42 holes cut out of it. */
const PLATE = [
  `M26 ${TOP}H${W - 26}a26 26 0 0 1 26 26V${TOP + PLATE_H}H0V${TOP + 26}a26 26 0 0 1 26 -26Z`,
  ...Array.from({ length: CELLS }, (_, c) => `M${colX(colOf(c)) - HOLE} ${rowY(rowOf(c))}a${HOLE} ${HOLE} 0 1 0 ${HOLE * 2} 0a${HOLE} ${HOLE} 0 1 0 ${-HOLE * 2} 0Z`),
].join('');

/** How long a drop to this row takes, bounce and all: longer the further it falls. */
export const dropMs = (row: number) => 340 + 45 * (ROWS - row);

export function PlateBack() {
  return (
    <>
      <defs>
        <linearGradient id="c4-plate" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3f6df2" />
          <stop offset="45%" stopColor="#2450d3" />
          <stop offset="100%" stopColor="#1c3fb0" />
        </linearGradient>
      </defs>
      {/* Seen through the holes. */}
      <rect x={SIDE} y={TOP + SIDE} width={COLS * CELL} height={ROWS * CELL} className="c4-back" />
    </>
  );
}

/** `cells`: each cell's seat or -1; `won`: the winning cells, whose neighbours dim. */
export function PlateFront({ cells, won }: { cells: number[]; won: Set<number> }) {
  return (
    <>
    {/* The foot it stands on, then the plate. */}
    <path d={`M10 ${H}L30 ${TOP + PLATE_H - 4}H${W - 30}L${W - 10} ${H}H${W - 130}L${W - 146} ${TOP + PLATE_H + 34}H146L130 ${H}Z`} fill="#16308a" stroke="#16308a" strokeWidth={8} strokeLinejoin="round" />
    <path d={PLATE} fillRule="evenodd" fill="url(#c4-plate)" />
    <path d={`M4 ${TOP + 30}a24 24 0 0 1 24 -25H${W - 28}a24 24 0 0 1 24 25`} fill="none" stroke="#8eabff" strokeWidth={5} strokeLinecap="round" />
    <rect y={TOP + PLATE_H - 9} width={W} height={9} fill="#16308a" />
    {Array.from({ length: CELLS }, (_, c) => (
      <g key={c} transform={`translate(${colX(colOf(c))} ${rowY(rowOf(c))})`} fill="none">
        <circle r={HOLE + 2} stroke="#16308a" strokeWidth={5} />
        <path d={`M${-(HOLE + 4) * 0.7} ${(HOLE + 4) * 0.7}A${HOLE + 4} ${HOLE + 4} 0 0 0 ${(HOLE + 4) * 0.7} ${(HOLE + 4) * 0.7}`} stroke="#7d9dff" strokeWidth={3} strokeLinecap="round" />
        {won.size > 0 && !won.has(c) && cells[c]! >= 0 && <circle r={HOLE} fill="#0b1a4d" opacity={0.45} />}
      </g>
    ))}
    </>
  );
}
