import { cn } from '@webecke/ui';

/** 20 Questions on the games list: a question mark inside a ring of twenty dots, most of them used. */
export function TwentyIcon({ className }: { className?: string }) {
  const dots = Array.from({ length: 20 }, (_, i) => {
    const a = (i / 20) * Math.PI * 2 - Math.PI / 2;
    return { x: 256 + Math.cos(a) * 196, y: 256 + Math.sin(a) * 196, used: i < 13 };
  });
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#233a5e" />
      <circle cx="256" cy="256" r="168" fill="#2e4b78" />
      {dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r="17" fill={d.used ? '#f2c14e' : '#4a6a9a'} />
      ))}
      {/* The question mark, made of shapes. */}
      <path d="M196 200a60 60 0 11120 0c0 44-60 50-60 96" fill="none" stroke="#fff4d6" strokeWidth="44" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="256" cy="366" r="27" fill="#f2c14e" />
    </svg>
  );
}
