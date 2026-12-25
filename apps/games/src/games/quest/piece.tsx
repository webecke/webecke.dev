/**
 * What a piece wears on each map (tokens.tsx draws the pieces), and the shading they share.
 */

/**
 * What a piece wears on each map: a knit beanie with a pom-pom on Goat Mountain, a pirate
 * hat on Treasure Isles, and a headset with an antenna on Star Station.
 */
export type PieceOutfit = 'mountain' | 'isles' | 'station';

/** A hex color mixed toward black (amount < 0) or white (amount > 0). */
export function shade(hex: string, amount: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  const mix = (c: number) => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export const OUTLINE = '#1c1a26';

/** The mountain beanie: cream knit with a stripe and a pom-pom in the team's color. Drawn around (0, 0). */
function Beanie({ color }: { color: string }) {
  const ribs = [-14, -10, -6, -2, 2, 6, 10, 14];
  return (
    <g>
      {/* The dome, knit in rows of little Vs. */}
      <path d="M-19 1C-19 -14 -10 -23 0 -23S19 -14 19 1Z" fill="#f6f0e4" stroke={OUTLINE} strokeWidth={2} strokeLinejoin="round" />
      <path d="M-17.6 -8.5Q0 -12.5 17.6 -8.5L18.6 -3Q0 -7 -18.6 -3Z" fill={color} />
      <path d="M-17.6 -8.5Q0 -12.5 17.6 -8.5M-18.6 -3Q0 -7 18.6 -3" stroke={shade(color, -0.35)} strokeOpacity={0.5} strokeWidth={0.8} fill="none" />
      <g stroke="#cfc4b1" strokeWidth={0.9} fill="none" strokeLinecap="round">
        <path d="M-12 -14l2 2 2 -2M-4 -16l2 2 2 -2M4 -16l2 2 2 -2M12 -14l-2 2 -2 -2M-8 -19l2 2 2 -2M4 -19l2 2 2 -2" />
      </g>
      <path d="M-11 -17C-8 -20 -4 -21.5 0 -21.5" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" fill="none" opacity={0.9} />
      {/* The ribbed cuff. */}
      <rect x={-21} y={-1} width={42} height={10} rx={4} fill="#ebe2d2" stroke={OUTLINE} strokeWidth={2} />
      <path d={ribs.map((x) => `M${x} 1.5V6.5`).join('')} stroke="#c9bca6" strokeWidth={1.3} strokeLinecap="round" />
      {/* The pom-pom, fluffy. */}
      <g transform="translate(0 -26)">
        <circle r={8} fill={color} stroke={OUTLINE} strokeWidth={2} />
        <circle cx={-3} cy={-3} r={3.2} fill={shade(color, 0.45)} />
        <circle cx={2.5} cy={-4.2} r={1.6} fill={shade(color, 0.6)} />
        <circle cx={3.6} cy={2.6} r={2.2} fill={shade(color, -0.2)} opacity={0.6} />
      </g>
    </g>
  );
}

/** The pirate hat: a black tricorn with gold trim and a feather in the team's color. Drawn around (0, 0). */
function Tricorn({ color }: { color: string }) {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M-14 -6C-18 -20 -6 -30 6 -26C16 -24 20 -14 16 -4" fill={color} stroke={OUTLINE} strokeWidth={1.8} transform="translate(-4 -4) rotate(-20)" />
      <path d="M-16 -12C-20 -22 -10 -24 -4 -18" fill="none" stroke={shade(color, 0.45)} strokeWidth={1.4} transform="translate(-4 -4) rotate(-20)" />
      <path d="M-22 4C-24 -10 -14 -22 0 -22S24 -10 22 4Z" fill="#1f2433" stroke={OUTLINE} strokeWidth={2} />
      <path d="M-27 6C-18 -4 -8 2 0 -6C8 2 18 -4 27 6C18 12 8 6 0 12C-8 6 -18 12 -27 6Z" fill="#2a3042" stroke={OUTLINE} strokeWidth={2} />
      <path d="M-25 6C-17 -2 -8 3.4 0 -3.6C8 3.4 17 -2 25 6" fill="none" stroke="#f2c14e" strokeWidth={1.8} />
      <g transform="translate(0 -11)" fill="#fff" stroke={OUTLINE} strokeWidth={0.8}>
        <circle r={4} />
        <path d="M-6 3l12 5M6 3l-12 5" strokeWidth={2.2} stroke="#fff" />
      </g>
      <circle cx={-1.4} cy={-11.6} r={0.9} fill={OUTLINE} />
      <circle cx={1.4} cy={-11.6} r={0.9} fill={OUTLINE} />
    </g>
  );
}

/** The station headset: a band in the team's color, an earpiece and an antenna with a glowing tip. Drawn around (0, 0). */
function Antenna({ color }: { color: string }) {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M2 -14L8 -36" stroke={OUTLINE} strokeWidth={4.4} />
      <path d="M2 -14L8 -36" stroke="#cbd5e1" strokeWidth={2.2} />
      <circle cx={8.6} cy={-38} r={6.4} fill="#7ee7ff" stroke={OUTLINE} strokeWidth={1.8} />
      <circle cx={6.8} cy={-40} r={2} fill="#fff" />
      <path d="M-20 6C-20 -12 -8 -20 2 -20S22 -12 22 6" fill="none" stroke={OUTLINE} strokeWidth={8} />
      <path d="M-20 6C-20 -12 -8 -20 2 -20S22 -12 22 6" fill="none" stroke={color} strokeWidth={5} />
      <rect x={-6} y={-24} width={14} height={10} rx={3} fill="#e2e8f0" stroke={OUTLINE} strokeWidth={1.8} />
      <circle cx={1} cy={-19} r={2} fill={shade(color, 0.3)} />
    </g>
  );
}

/** The map's outfit, drawn around (0, 0): its bottom middle sits on the head. */
export function Outfit({ outfit, color }: { outfit: PieceOutfit; color: string }) {
  if (outfit === 'mountain') return <Beanie color={color} />;
  if (outfit === 'isles') return <Tricorn color={color} />;
  return <Antenna color={color} />;
}
