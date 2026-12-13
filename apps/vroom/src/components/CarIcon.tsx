/** A car in its own color, for lists and headings. */
import { Car as CarGlyph } from 'lucide-react';

export function CarBadge({ color, className = 'size-12' }: { color: string; className?: string }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-xl text-white shadow-card ${className}`} style={{ backgroundColor: color }} aria-hidden>
      <CarGlyph className="size-[55%]" />
    </span>
  );
}
