/**
 * Filler's six colors: each one's name, its paint, and the small symbol it always carries,
 * so nobody has to tell tiles apart by color alone.
 */
export const CANDY = [
  { name: 'Red', paint: '#ee3350', ink: '#ffffff' },
  { name: 'Yellow', paint: '#ffc928', ink: '#7a4a00' },
  { name: 'Green', paint: '#27b45c', ink: '#ffffff' },
  { name: 'Blue', paint: '#2f8ef5', ink: '#ffffff' },
  { name: 'Purple', paint: '#a04be8', ink: '#ffffff' },
  { name: 'Black', paint: '#454a63', ink: '#ffffff' },
] as const;

/** Each symbol fills about 40 by 40, around 0,0. */
const SYMBOLS = [
  // A heart, a star, a clover, a drop, a diamond and a moon.
  'M0 18C-14 7-20 0-20-8A10 10 0 0 1 0-11 10 10 0 0 1 20-8C20 0 14 7 0 18Z',
  'M0-21L6-7 21-6 9.500 4 13 19 0 11-13 19-9.500 4-21-6-6-7Z',
  'M-3 4A10 10 0 1 1-9-6 10 10 0 1 1 9-6 10 10 0 1 1 3 4L6 20H-6Z',
  'M0-21C9-9 15-2 15 6A15 15 0 0 1-15 6C-15-2-9-9 0-21Z',
  'M0-21L16 0 0 21-16 0Z',
  'M7-19A19 19 0 1 0 18 10 15 15 0 0 1 7-19Z',
];

export function Symbol({ color, x = 0, y = 0, size = 40, opacity = 0.75 }: { color: number; x?: number; y?: number; size?: number; opacity?: number }) {
  return <path d={SYMBOLS[color]} transform={`translate(${x} ${y}) scale(${size / 40})`} fill={CANDY[color]!.ink} opacity={opacity} />;
}

/** One glossy tile with its symbol, its top left at x,y. */
export function Candy({ color, x = 0, y = 0, size = 100 }: { color: number; x?: number; y?: number; size?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size / 100})`}>
      <rect x={4} y={7} width={92} height={90} rx={22} fill="#000" opacity={0.28} />
      <rect x={4} y={3} width={92} height={90} rx={22} fill={CANDY[color]!.paint} />
      <path d="M12 30A18 18 0 0 1 30 10H70A18 18 0 0 1 88 30Q50 18 12 30Z" fill="#fff" opacity={0.38} />
      <Symbol color={color} x={50} y={52} size={42} />
    </g>
  );
}
