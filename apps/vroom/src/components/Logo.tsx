/** Vroom's car, as in icon.svg: a car front with two sound waves. */
export function Logo({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="40 120 432 300" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d="M150 252 188 166c6-13 15-20 29-20h78c14 0 23 7 29 20l38 86z" fill="currentColor" />
      <rect x="100" y="244" width="312" height="124" rx="38" fill="currentColor" />
      <path d="m182 244 26-62h96l26 62z" fill="var(--color-header)" opacity=".55" />
      <circle cx="160" cy="300" r="24" fill="var(--brand-accent)" />
      <circle cx="352" cy="300" r="24" fill="var(--brand-accent)" />
      <rect x="128" y="352" width="56" height="52" rx="14" fill="currentColor" />
      <rect x="328" y="352" width="56" height="52" rx="14" fill="currentColor" />
      <path d="M74 262q-22 44 0 88M438 262q22 44 0 88" stroke="var(--brand-accent)" strokeWidth="16" strokeLinecap="round" fill="none" />
    </svg>
  );
}
