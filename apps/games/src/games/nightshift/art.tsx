/** Night Shift's icon: a fox burglar's masked face over an elevator shaft at night. Shapes only. */
import { cn } from '@webecke/ui';

export function NightShiftIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#1b2150" />
      <rect x="176" y="0" width="160" height="512" fill="#0b0e22" />
      <rect x="190" y="0" width="10" height="512" fill="#2b3160" />
      <rect x="312" y="0" width="10" height="512" fill="#2b3160" />
      <rect x="252" y="0" width="8" height="120" fill="#4b5068" />
      <rect x="0" y="372" width="176" height="20" fill="#0d1028" />
      <rect x="336" y="372" width="176" height="20" fill="#0d1028" />
      <rect x="56" y="232" width="80" height="140" rx="6" fill="#36e2c7" />
      <rect x="66" y="242" width="60" height="130" fill="#17685f" />
      <rect x="376" y="232" width="80" height="140" rx="6" fill="#141729" />
      <rect x="384" y="240" width="64" height="132" fill="#4a5072" />
      <polygon points="166,172 206,64 256,150" fill="#f07a2b" />
      <polygon points="346,172 306,64 256,150" fill="#f07a2b" />
      <polygon points="186,150 206,98 230,142" fill="#1a1a24" />
      <polygon points="326,150 306,98 282,142" fill="#1a1a24" />
      <ellipse cx="256" cy="236" rx="112" ry="100" fill="#f07a2b" />
      <polygon points="256,330 176,250 336,250" fill="#fff3e4" />
      <rect x="150" y="196" width="212" height="44" rx="22" fill="#1a1a24" />
      <circle cx="210" cy="218" r="13" fill="#ffffff" />
      <circle cx="302" cy="218" r="13" fill="#ffffff" />
      <circle cx="256" cy="318" r="16" fill="#1a1a24" />
      <rect x="136" y="390" width="240" height="70" rx="28" fill="#2d3a5a" />
    </svg>
  );
}
