/** Clash of Quips' pictures: its icon and the banner's crest. Shapes only, our own. */
import { cn } from '@webecke/ui';

export const MADDER = '#a3262e';
export const WOAD = '#24589e';
const GILT = '#f2b632';
const VELLUM = '#fff6df';

/** A quill, nib down, centered on (0, 0), about 340 tall. */
function Quill() {
  return (
    <g>
      <path d="M0 -170C46 -120 50 -20 16 96L6 136H-6L-16 96C-50 -20 -46 -120 0 -170Z" fill={VELLUM} />
      <path d="M0 -170C-22 -130 -30 -60 -22 20L-6 40Z" fill="#e8d9b6" />
      <path d="M0 -160V150" stroke="#b8862b" strokeWidth="7" strokeLinecap="round" />
      <path d="M-7 136L0 182L7 136Z" fill="#2b1d0e" />
    </g>
  );
}

/** The crest: a shield parted red and blue, two gilt-edged quills crossed over it. */
export function Crest({ className }: { className?: string }) {
  return (
    <svg viewBox="96 72 320 380" className={className} aria-hidden>
      <Shield />
    </svg>
  );
}

function Shield() {
  return (
    <g>
      <path d="M136 112H256V424C196 396 136 344 136 252Z" fill={MADDER} />
      <path d="M376 112H256V424C316 396 376 344 376 252Z" fill={WOAD} />
      <path d="M136 112H376V252C376 344 316 396 256 424C196 396 136 344 136 252Z" fill="none" stroke={GILT} strokeWidth="14" strokeLinejoin="round" />
      <g transform="translate(256 270) rotate(-34)">
        <Quill />
      </g>
      <g transform="translate(256 270) rotate(34) scale(-1 1)">
        <Quill />
      </g>
    </g>
  );
}

/** Clash of Quips on the games list and the party shelf: the crest on royal purple. */
export function QuipsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#2e1a52" />
      <circle cx="256" cy="262" r="210" fill="#3d2466" />
      <Shield />
    </svg>
  );
}
