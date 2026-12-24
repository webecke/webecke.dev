import { cn } from '@webecke/ui';

/**
 * Skull King's score tracker on the games list: a grinning skull in a gold crown on deep
 * sea teal, over two crossed tally pencils. Drawn here; it isn't the card game's art.
 */
export function SkullKingIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#14505c" />
      <circle cx="256" cy="270" r="206" fill="#1b6472" />
      {/* Two crossed pencils. */}
      {[42, -42].map((turn) => (
        <g key={turn} transform={`rotate(${turn} 256 330)`}>
          <path d="M236 116h40v380h-40z" fill="#c8452a" />
          <path d="M250 116h12v380h-12z" fill="#e2694f" />
          <path d="M236 496h40v-34h-40z" fill="#f0b43c" />
          <path d="M236 118l20-50 20 50z" fill="#f6ecd3" />
          <path d="M248 88l8-20 8 20z" fill="#0c1b20" />
        </g>
      ))}
      {/* The skull. */}
      <path d="M256 170c-82 0-134 50-134 122 0 42 18 72 46 90v36c0 14 10 24 24 24h128c14 0 24-10 24-24v-36c28-18 46-48 46-90 0-72-52-122-134-122z" fill="#fff7e4" />
      <ellipse cx="204" cy="304" rx="34" ry="38" fill="#0c1b20" />
      <ellipse cx="308" cy="304" rx="34" ry="38" fill="#0c1b20" />
      <circle cx="214" cy="294" r="9" fill="#f0b43c" />
      <circle cx="318" cy="294" r="9" fill="#f0b43c" />
      <path d="M256 340l-17 32h34z" fill="#0c1b20" />
      <path d="M212 400v42M241 402v40M271 402v40M300 400v42" stroke="#0c1b20" strokeWidth="9" strokeLinecap="round" />
      {/* The crown. */}
      <path d="M142 226l-22-126 72 54 64-88 64 88 72-54-22 126c-68-26-160-26-228 0z" fill="#f0b43c" />
      <path d="M142 226c68-26 160-26 228 0l-5-32c-64-22-154-22-218 0z" fill="#d18f1c" />
      <circle cx="256" cy="66" r="15" fill="#ffd97a" />
      <circle cx="120" cy="100" r="13" fill="#ffd97a" />
      <circle cx="392" cy="100" r="13" fill="#ffd97a" />
      <circle cx="256" cy="160" r="15" fill="#c8452a" />
    </svg>
  );
}
