/** Gatecrash's icon: two glowing gates on a road, a little archer heading for the blue one. Shapes only. */
import { cn } from '@webecke/ui';

export function GatecrashIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#7cc7f2" />
      <rect y="150" width="512" height="362" fill="#7cc35a" />
      <polygon points="214,150 298,150 470,512 42,512" fill="#a8916a" />
      <polygon points="222,150 290,150 446,512 66,512" fill="#e2d3ae" />
      <polygon points="232,190 280,190 290,214 222,214" fill="#d3c197" />
      <polygon points="208,262 304,262 318,296 194,296" fill="#d3c197" />
      <rect x="88" y="150" width="160" height="150" rx="8" fill="#2a9df4" opacity="0.55" />
      <rect x="88" y="150" width="160" height="150" rx="8" fill="none" stroke="#2a9df4" strokeWidth="12" />
      <rect x="264" y="150" width="160" height="150" rx="8" fill="#e5484d" opacity="0.55" />
      <rect x="264" y="150" width="160" height="150" rx="8" fill="none" stroke="#e5484d" strokeWidth="12" />
      <rect x="118" y="210" width="100" height="22" rx="6" fill="#ffffff" />
      <rect x="157" y="171" width="22" height="100" rx="6" fill="#ffffff" />
      <rect x="294" y="210" width="100" height="22" rx="6" fill="#ffffff" />
      <ellipse cx="178" cy="452" rx="54" ry="16" fill="#000000" opacity="0.18" />
      <ellipse cx="178" cy="398" rx="46" ry="54" fill="#2f7de1" />
      <ellipse cx="178" cy="374" rx="30" ry="22" fill="#8cc3ff" />
      <ellipse cx="200" cy="336" rx="7" ry="20" fill="#f5b912" transform="rotate(28 200 336)" />
      <ellipse cx="128" cy="420" rx="26" ry="31" fill="#2f7de1" />
      <ellipse cx="228" cy="420" rx="26" ry="31" fill="#2f7de1" />
      <ellipse cx="128" cy="406" rx="17" ry="12" fill="#8cc3ff" />
      <ellipse cx="228" cy="406" rx="17" ry="12" fill="#8cc3ff" />
    </svg>
  );
}
