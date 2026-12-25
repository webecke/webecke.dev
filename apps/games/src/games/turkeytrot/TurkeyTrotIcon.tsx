/** Turkey Trot on the games list: Fred, mid-leap over a hay bale in an autumn field. */
import { cn } from '@webecke/ui';

const FEATHERS = [-150, -128, -106, -84, -62, -40];

export function TurkeyTrotIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#9fd3f2" />
      <rect y="250" width="512" height="262" fill="#fde6c2" opacity="0.6" />
      <circle cx="420" cy="100" r="50" fill="#ffd66e" />
      <path d="M0 360q128-40 256-10t256-6v168H0z" fill="#e9c27a" />
      <g fill="#e3692b">
        <circle cx="70" cy="330" r="34" />
        <circle cx="470" cy="320" r="30" />
      </g>
      <circle cx="40" cy="342" r="24" fill="#c9412c" />
      <rect y="400" width="512" height="112" fill="#b47d45" />
      <rect y="394" width="512" height="12" fill="#9bb24f" />
      {/* hay bale */}
      <rect x="300" y="330" width="130" height="80" rx="12" fill="#f0d06a" />
      <rect x="300" y="380" width="130" height="30" rx="8" fill="#d4ab48" />
      <rect x="334" y="330" width="9" height="80" fill="#a35d2a" />
      <rect x="388" y="330" width="9" height="80" fill="#a35d2a" />
      <g stroke="#b88a2e" strokeWidth="4" strokeLinecap="round">
        <path d="M312 352h106M312 368h106" />
      </g>
      {/* Fred */}
      <g transform="translate(206 250) rotate(-8)">
        {FEATHERS.map((a, i) => (
          <g key={a} transform={`rotate(${a + 90} -30 -10)`}>
            <ellipse cx="-30" cy="-80" rx="24" ry="62" fill="#6b3a1c" />
            <ellipse cx="-30" cy="-72" rx="18" ry="48" fill={i % 2 ? '#d9822b' : '#c56f22'} />
            <ellipse cx="-30" cy="-114" rx="13" ry="16" fill="#f6ead0" />
          </g>
        ))}
        <path d="M-6 50l-20 52M18 50l26 46" stroke="#e08a1e" strokeWidth="12" strokeLinecap="round" fill="none" />
        <ellipse cx="0" cy="0" rx="78" ry="66" fill="#7a4a25" />
        <ellipse cx="-14" cy="8" rx="44" ry="32" fill="#4e2f18" transform="rotate(-12 -14 8)" />
        <path d="M-40 20h28M-36 34h26" stroke="#e9d3a4" strokeWidth="8" strokeLinecap="round" />
        <path d="M44 -30q18-40 30-64" stroke="#d9b98f" strokeWidth="26" strokeLinecap="round" fill="none" />
        <circle cx="76" cy="-100" r="34" fill="#ebcba0" />
        <path d="M104 -108l34 10-34 12z" fill="#f2b22e" />
        <path d="M100 -116q22 4 18 40-12-14-20-24z" fill="#d8342b" />
        <ellipse cx="90" cy="-66" rx="11" ry="16" fill="#d8342b" />
        <circle cx="86" cy="-110" r="9" fill="#2b1a0e" />
        <circle cx="89" cy="-114" r="3.5" fill="#ffffff" />
      </g>
    </svg>
  );
}
