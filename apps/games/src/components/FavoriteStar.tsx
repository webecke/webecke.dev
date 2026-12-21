/**
 * The favorite star: in the header on every game's page, and on each game's tile on the
 * front page. Starred is gold; the header's has a white outline so it reads on any
 * game's header color.
 */
import { useEffect, useState } from 'react';
import { Button, cn } from '@webecke/ui';
import { Star } from 'lucide-react';
import type { GameId } from '../../shared/games';
import { gameOf } from '../games';
import { useFavorites } from '../favorites';

export const STAR_GOLD = '#f5a300';

/** The header's star, beside How to play, with a short note after each tap. */
export function HeaderStar({ game }: { game: GameId }) {
  const { has, toggle } = useFavorites();
  const on = has(game);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 1800);
    return () => clearTimeout(t);
  }, [note]);
  const name = gameOf(game).name;
  return (
    <div className="relative">
      <Button
        variant="ghost"
        className="px-3 text-current hover:bg-white/15 hover:text-current"
        aria-pressed={on}
        aria-label={on ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
        onClick={() => setNote(toggle(game) ? 'Added to favorites' : 'Removed from favorites')}
      >
        <Star className="size-5" strokeWidth={2.25} style={on ? { fill: STAR_GOLD, stroke: '#fff' } : undefined} />
        <span className="hidden sm:inline">Favorite</span>
      </Button>
      <div aria-live="polite" className="pointer-events-none absolute top-full right-0 mt-2">
        {note && <p className="bg-foreground text-background rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap shadow-lg">{note}</p>}
      </div>
    </div>
  );
}

/** A tile's star: 44px to tap, drawn small in the tile's corner. `onDark`: on a dark tile, outlined in white. */
export function TileStar({ game, onDark, className }: { game: GameId; onDark?: boolean; className?: string }) {
  const { has, toggle } = useFavorites();
  const on = has(game);
  const name = gameOf(game).name;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(game);
      }}
      className={cn('focus-visible:ring-ring flex size-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none', className)}
    >
      <Star
        className={cn('size-5', !on && (onDark ? 'text-white/90' : 'text-muted-foreground/70'))}
        strokeWidth={2}
        style={on ? { fill: STAR_GOLD, stroke: onDark ? '#fff' : '#b97800' } : undefined}
      />
    </button>
  );
}
