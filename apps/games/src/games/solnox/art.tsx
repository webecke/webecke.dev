/** Sol & Nox's icon and the two characters' faces, as shapes. */
import { cn } from '@webecke/ui';
import type { Role } from '../../../shared/solnox/level';

/** The icon: a sky split into day and night, Sol on the sunny side and Nox on the starry one. */
export function SolnoxIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#1b2050" />
      <path d="M0 0H300L212 512H0Z" fill="#f6a94d" />
      <path d="M0 0H300L270 175Q120 200 0 120Z" fill="#ffd36e" />
      <circle cx="380" cy="96" r="6" fill="#ffffff" />
      <circle cx="450" cy="160" r="4" fill="#ffffff" />
      <circle cx="330" cy="200" r="4" fill="#ffffff" />
      <circle cx="470" cy="60" r="5" fill="#ffffff" />
      <rect y="400" width="512" height="112" fill="#3b3154" />
      <rect y="400" width="512" height="16" fill="#7d69a6" />
      <Character role={0} x={88} y={210} color="#ffc93c" />
      <Character role={1} x={292} y={210} color="#4656c8" />
    </svg>
  );
}

/** Sol or Nox at (x, y): a 132 × 190 figure, facing the middle. */
export function Character({ role, x, y, color }: { role: Role; x: number; y: number; color: string }) {
  const face = role === 0 ? 1 : -1;
  const ex = 66 + face * 14;
  return (
    <g transform={`translate(${x} ${y})`}>
      {role === 0 ? (
        <g fill="#ffe08a">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const a = Math.PI + (i / 6) * Math.PI;
            const p = (r: number, d: number) => `${66 + Math.cos(a + d) * r},${70 + Math.sin(a + d) * r}`;
            return <path key={i} d={`M${p(62, -0.2)}L${p(104, 0)}L${p(62, 0.2)}Z`} />;
          })}
        </g>
      ) : (
        <g>
          <circle cx={56} cy={12} r={36} fill="#e8ecff" />
          <circle cx={40} cy={22} r={33} fill={color} />
        </g>
      )}
      <rect x="0" y="16" width="132" height="174" rx="56" fill={color} stroke="#160f2b" strokeWidth="9" />
      <ellipse cx={66 + face * 8} cy="128" rx="36" ry="40" fill="#ffffff" opacity="0.3" />
      {[-22, 22].map((dx) => (
        <g key={dx}>
          <ellipse cx={ex + dx} cy="72" rx="15" ry="19" fill="#ffffff" />
          <circle cx={ex + dx + face * 5} cy="75" r="8" fill="#160f2b" />
        </g>
      ))}
    </g>
  );
}
