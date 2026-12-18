/** Buzzy Bee on the games list: a chubby bee between two flowery tree trunks. */
import { cn } from '@webecke/ui';

function Flower({ x, y, r, petal }: { x: number; y: number; r: number; petal: string }) {
  return (
    <g>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx={x} cy={y - r * 0.62} rx={r * 0.38} ry={r * 0.55} fill={petal} transform={`rotate(${a} ${x} ${y})`} />
      ))}
      <circle cx={x} cy={y} r={r * 0.36} fill="#ffc83d" />
    </g>
  );
}

export function BuzzyBeeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#9fd8ff" />
      <circle cx="410" cy="96" r="46" fill="#ffe27a" />
      <g fill="#ffffff" opacity="0.9">
        <ellipse cx="120" cy="90" rx="52" ry="24" />
        <ellipse cx="150" cy="76" rx="34" ry="26" />
      </g>
      <path d="M0 400q128-50 256 0t256 0v112H0z" fill="#9ad67f" />
      <rect y="440" width="512" height="72" fill="#7cc95e" />
      {/* trunks */}
      <rect x="40" y="0" width="84" height="170" fill="#b5794a" />
      <rect x="40" y="150" width="84" height="22" rx="10" fill="#62b64c" />
      <rect x="40" y="330" width="84" height="182" fill="#b5794a" />
      <rect x="40" y="328" width="84" height="22" rx="10" fill="#62b64c" />
      <rect x="388" y="0" width="84" height="120" fill="#b5794a" />
      <rect x="388" y="100" width="84" height="22" rx="10" fill="#62b64c" />
      <rect x="388" y="380" width="84" height="132" fill="#b5794a" />
      <rect x="388" y="378" width="84" height="22" rx="10" fill="#62b64c" />
      <Flower x={60} y={160} r={20} petal="#ffffff" />
      <Flower x={104} y={160} r={20} petal="#ff9ec0" />
      <Flower x={82} y={340} r={20} petal="#c9a7ff" />
      <Flower x={430} y={110} r={20} petal="#ff9f7a" />
      <Flower x={430} y={390} r={20} petal="#ffffff" />
      {/* bee */}
      <g transform="translate(256 256) rotate(-8)">
        <ellipse cx="-16" cy="-58" rx="30" ry="44" fill="#ffffff" opacity="0.75" transform="rotate(-25 -16 -58)" />
        <ellipse cx="22" cy="-62" rx="28" ry="42" fill="#ffffff" opacity="0.6" transform="rotate(20 22 -62)" />
        <path d="M-78 -6l-22 8 22 8z" fill="#5a3a1e" />
        <ellipse cx="0" cy="0" rx="82" ry="66" fill="#f9c32e" stroke="#c98a12" strokeWidth="6" />
        <g fill="#5a3a1e">
          <path d="M-46 -58q12 58 0 116h20q12-58 0-116z" />
          <path d="M-8 -66q12 66 0 132h20q12-66 0-132z" />
        </g>
        <ellipse cx="-16" cy="-58" rx="30" ry="44" fill="#ffffff" opacity="0.85" transform="rotate(-25 -16 -58)" />
        <path d="M40 -60q10 -34 30 -36" stroke="#5a3a1e" strokeWidth="6" fill="none" strokeLinecap="round" />
        <circle cx="72" cy="-97" r="8" fill="#5a3a1e" />
        <ellipse cx="50" cy="-12" rx="13" ry="17" fill="#2b1a0e" />
        <circle cx="54" cy="-18" r="5" fill="#ffffff" />
        <ellipse cx="34" cy="18" rx="13" ry="9" fill="#ff7890" opacity="0.6" />
        <path d="M46 22q12 14 24 0" stroke="#5a3a1e" strokeWidth="5" fill="none" strokeLinecap="round" />
      </g>
      <g fill="#fff3b0">
        <circle cx="176" cy="330" r="6" />
        <circle cx="160" cy="350" r="4" />
      </g>
    </svg>
  );
}
