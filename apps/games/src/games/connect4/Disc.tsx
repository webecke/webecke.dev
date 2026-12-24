/**
 * Connect 4's discs: red ones with a raised star, yellow ones with a raised moon, so
 * nobody has to tell them apart by color. Drawn round 0,0; `Chip` is one on its own,
 * for beside a name.
 */

/** A disc's radius. */
const DISC_R = 46;

export const SIDES = [
  { name: 'Red', mark: 'star', light: '#ff9a8f', main: '#e8413c', dark: '#a81d24', edge: '#7d1119' },
  { name: 'Yellow', mark: 'moon', light: '#fff2ad', main: '#ffc928', dark: '#c98500', edge: '#8f5c00' },
] as const;

const STAR = `M${Array.from({ length: 10 }, (_, k) => {
  const a = ((k * 36 - 90) * Math.PI) / 180;
  const r = k % 2 ? 10.5 : 23;
  return `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
}).join('L')}Z`;
const MOON = 'M12 -20A22 22 0 1 0 12 20A24 24 0 0 1 12 -20Z';

export function Disc({ seat }: { seat: 0 | 1 }) {
  const s = SIDES[seat];
  const mark = seat === 0 ? STAR : MOON;
  return (
    <g strokeLinejoin="round">
      <circle r={DISC_R} fill={s.edge} />
      <circle r={DISC_R - 2} cy={-1.5} fill={s.main} />
      <circle r={33} cy={1.5} fill="none" stroke={s.light} strokeWidth={3} opacity={0.8} />
      <circle r={33} fill="none" stroke={s.dark} strokeWidth={3} />
      <path d={mark} transform="translate(0 3)" fill={s.edge} stroke={s.edge} strokeWidth={3} />
      <path d={mark} fill={s.light} stroke={s.light} strokeWidth={2} />
    </g>
  );
}

/** A small disc for beside a name or in a list. */
export function Chip({ seat, className }: { seat: 0 | 1; className?: string }) {
  return (
    <svg viewBox="-48 -48 96 96" className={className} aria-hidden>
      <Disc seat={seat} />
    </svg>
  );
}
