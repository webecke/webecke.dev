/** Pulse's icon: the ring of eight pads, with notes flying out to it. Shapes only. */
import { cn } from '@webecke/ui';

const PADS = Array.from({ length: 8 }, (_, i) => -Math.PI / 2 + (i * Math.PI) / 4);

export function PulseIcon({ className }: { className?: string }) {
  const c = 256;
  const R = 170;
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <defs>
        <radialGradient id="pulse-bg" cx="50%" cy="50%" r="60%">
          <stop offset="0" stopColor="#2a1f4d" />
          <stop offset="1" stopColor="#0b0918" />
        </radialGradient>
      </defs>
      <rect width="512" height="512" fill="url(#pulse-bg)" />
      {PADS.map((a, i) => (
        <line key={`s${i}`} x1={c + Math.cos(a) * 48} y1={c + Math.sin(a) * 48} x2={c + Math.cos(a) * R} y2={c + Math.sin(a) * R} stroke="#ffffff" strokeOpacity="0.12" strokeWidth="6" />
      ))}
      <circle cx={c} cy={c} r={R} fill="none" stroke="#3ee6ff" strokeWidth="12" />
      <circle cx={c} cy={c} r="44" fill="#3ee6ff" fillOpacity="0.25" />
      {PADS.map((a, i) => (
        <circle key={`p${i}`} cx={c + Math.cos(a) * R} cy={c + Math.sin(a) * R} r="34" fill={i === 1 ? '#ff5fa8' : '#1a1433'} stroke={i === 1 ? '#ffffff' : '#3ee6ff'} strokeWidth="10" />
      ))}
      {/* Notes on their way out. */}
      <circle cx={c + Math.cos(PADS[1]!) * 120} cy={c + Math.sin(PADS[1]!) * 120} r="22" fill="#ff5fa8" stroke="#ffffff" strokeWidth="6" />
      <circle cx={c + Math.cos(PADS[3]!) * 96} cy={c + Math.sin(PADS[3]!) * 96} r="16" fill="#ffd166" stroke="#ffffff" strokeWidth="5" />
      <circle cx={c + Math.cos(PADS[7]!) * 96} cy={c + Math.sin(PADS[7]!) * 96} r="16" fill="#ffd166" stroke="#ffffff" strokeWidth="5" />
      <path d={`M ${c + Math.cos(PADS[6]!) * 70} ${c + Math.sin(PADS[6]!) * 70} L ${c + Math.cos(PADS[6]!) * 130} ${c + Math.sin(PADS[6]!) * 130}`} stroke="#b46bff" strokeWidth="26" strokeLinecap="round" />
    </svg>
  );
}
