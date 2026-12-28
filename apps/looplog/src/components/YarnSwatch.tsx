/** A yarn color chip. Drawn as SVG so the app CSP can stay free of inline styles. */
export function YarnSwatch({ color, className = 'size-11', title }: { color: string; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`yarn-swatch ${className}`} aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title ? <title>{title}</title> : null}
      <rect width="32" height="32" rx="6" fill={color} />
    </svg>
  );
}
