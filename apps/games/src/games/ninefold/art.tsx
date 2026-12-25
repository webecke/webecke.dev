/** Ninefold's pictures: its icon on the games list, and the faint grid behind its front page. */
import { cn } from '@webecke/ui';

/** Ninefold on the games list: a 3×3 of boxes on cobalt, a few numbers in, one cell picked. */
export function NinefoldIcon({ className }: { className?: string }) {
  const at = (k: number) => 116 + k * 93;
  const shown: [number, number, string, boolean][] = [
    [0, 0, '5', false],
    [1, 2, '3', false],
    [2, 1, '9', true],
    [0, 2, '7', false],
    [2, 2, '1', false],
  ];
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#2549b8" />
      <circle cx="430" cy="82" r="120" fill="#ff6b5b" opacity="0.18" />
      <rect x="70" y="70" width="372" height="372" rx="36" fill="#f7f8fd" />
      <rect x="163" y="163" width="93" height="93" fill="#dfe6fb" />
      <rect x={at(1) - 46} y={at(2) - 46} width="93" height="93" fill="#ffd8d2" />
      <path d="M163 82v348M256 82v348M349 82v348M82 163h348M82 256h348M82 349h348" stroke="#c4cdea" strokeWidth="6" />
      <rect x="82" y="82" width="348" height="348" rx="26" fill="none" stroke="#1b2f73" strokeWidth="14" />
      {shown.map(([r, c, d, hot]) => (
        <text key={`${r}${c}`} x={at(c)} y={at(r) + 26} textAnchor="middle" fontSize="74" fontWeight="800" fontFamily="system-ui, sans-serif" fill={hot ? '#e2483a' : '#1b2f73'}>
          {d}
        </text>
      ))}
    </svg>
  );
}
