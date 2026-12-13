/**
 * A search result's poster that opens bigger on a tap, so people can check it's the right
 * show or movie before adding it. The small poster shows at once; the large one (served
 * from this site, like the small) fades in over it when it arrives, and the small one stays
 * if the large one can't be had.
 */
import { cn, Dialog } from '@webecke/ui';
import { ExternalLink, LoaderCircle, ZoomIn } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Poster } from './Poster';

export function PosterZoom({
  src,
  large,
  title,
  detail,
  link,
  action,
}: {
  /** The small poster, or null for none (then there's nothing to open). */
  src: string | null;
  /** The same poster, bigger. */
  large: string | null;
  title: string;
  /** The row's details: year, network… */
  detail?: string;
  /** Its page where it came from (TVmaze or TMDB), to check more there. */
  link?: { href: string; label: string };
  /** The row's button (Add…) again under the big poster. It gets `close`, to close first. */
  action?: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  if (!src) return <Poster src={null} title={title} />;
  const close = () => setOpen(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`See the poster for ${title} bigger`}
        className="focus-visible:ring-ring relative -m-1 shrink-0 rounded-lg p-1 outline-none focus-visible:ring-2"
      >
        <Poster src={src} title={title} />
        <span aria-hidden className="bg-card text-foreground absolute right-0 bottom-0 grid size-5 place-items-center rounded-full border shadow-sm">
          <ZoomIn className="size-3" strokeWidth={2.5} />
        </span>
      </button>
      <Dialog open={open} onClose={close} title={title} description={detail || undefined} footer={action?.(close)}>
        <div className="flex flex-col items-center gap-3">
          {open && <BigPoster small={src} large={large ?? src} title={title} />}
          {link && (
            <a href={link.href} target="_blank" rel="noopener noreferrer" className="text-muted-foreground inline-flex min-h-11 items-center gap-1 text-sm underline underline-offset-4">
              {link.label} <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
      </Dialog>
    </>
  );
}

function BigPoster({ small, large, title }: { small: string; large: string; title: string }) {
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading');
  return (
    // As wide as fits, but short enough to leave the title and button on a small phone.
    <div className="bg-muted relative aspect-[2/3] w-[min(100%,18rem,calc(56svh*2/3))] overflow-hidden rounded-xl shadow-lg">
      <img src={small} alt={state === 'loaded' ? '' : `Poster for ${title}`} className="absolute inset-0 size-full object-cover" />
      {state !== 'failed' && (
        <img
          src={large}
          alt={state === 'loaded' ? `Poster for ${title}` : ''}
          onLoad={() => setState('loaded')}
          onError={() => setState('failed')}
          className={cn('absolute inset-0 size-full object-cover transition-opacity duration-300', state === 'loaded' ? 'opacity-100' : 'opacity-0')}
        />
      )}
      {state === 'loading' && (
        <span className="bg-card/85 absolute right-2 bottom-2 grid size-8 place-items-center rounded-full" role="status" aria-label="Loading a bigger poster">
          <LoaderCircle className="size-4 animate-spin" />
        </span>
      )}
    </div>
  );
}
