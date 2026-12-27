/** The bar across the top: the app's name, the favorite star and How to play on a game's pages, and who's signed in with Sign out (or a Sign in button). */
import { useUser } from '@webecke/sdk/react';
import { Avatar, Button, cn } from '@webecke/ui';
import { CircleHelp, LogIn, LogOut } from 'lucide-react';
import { Tent } from './Carnival';
import { Link, usePath } from '../router';
import { OPEN_TUTORIAL, gameAt, showsTutorial } from '../tutorial/steps';
import { HeaderStar } from './FavoriteStar';

/**
 * `wide`: as wide as a page in a wide Container (the games list).
 *
 * Sticky, full width and opaque: on an iPhone home-screen app, iOS paints the status bar
 * in the header's color only when the bar at the top is fixed or sticky, and blurs the
 * top of the page otherwise. `games-header` keeps webecke.dev's own fonts in it on every
 * game's page; only its colors follow the game's look.
 */
export function Header({ appName, wide }: { appName: string; wide?: boolean }) {
  // With no signal, `user` is whoever was signed in here last (`offline`): whose progress this is.
  const { user, loading, error, offline, login, logout } = useUser();
  const shown = user;
  const path = usePath();
  // A game's own pages, not the TV screens the room watches.
  const help = showsTutorial(path);
  const game = help ? gameAt(path) : null;
  return (
    <header className="games-header bg-header text-header-foreground border-header-line sticky top-0 z-30 border-b-[3px] pt-[env(safe-area-inset-top)]">
      <div className={cn('mx-auto flex h-14 items-center gap-3 px-4 sm:px-6', wide ? 'max-w-5xl' : 'max-w-2xl')}>
        <h1 className="truncate text-lg font-bold">
          <Link href="/" className="flex items-center gap-2 rounded-sm focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
            <span className="flex size-9 items-center justify-center rounded-full bg-[#fff3e0] shadow-sm">
              <Tent className="size-7" />
            </span>
            {appName}
          </Link>
        </h1>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {game && <HeaderStar game={game} />}
          {help && (
            <Button variant="ghost" className="px-3 text-current hover:bg-white/15 hover:text-current" onClick={() => window.dispatchEvent(new Event(OPEN_TUTORIAL))} aria-label="How to play">
              <CircleHelp />
              <span className="hidden sm:inline">How to play</span>
            </Button>
          )}
          {shown && (
            <a href="https://account.webecke.dev" aria-label="Your account and apps" className="rounded-full p-1.5 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
              <Avatar name={shown.name} src={shown.picture} className="size-8" />
            </a>
          )}
          {/* Signing out needs the gate, so only when it answered. */}
          {user && !offline && (
            <>
              {/* Icon only on phones; 44px either way, so it's easy to tap. On a game's page a
                  phone has no room for it beside the star and How to play: it's on the front page. */}
              <Button
                variant="ghost"
                className={cn('px-3 text-current hover:bg-white/15 hover:text-current', game && 'hidden sm:inline-flex')}
                onClick={() => logout('/')}
                aria-label="Sign out"
              >
                <LogOut />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </>
          )}
          {/* Only once the gate says nobody's signed in: not while it's loading, or with no signal.
              Comes back to this page. Icon only on a game's page on a phone, to fit beside the
              star and How to play. */}
          {!user && !loading && !error && (
            <Button variant="ghost" className="px-3 text-current hover:bg-white/15 hover:text-current" onClick={() => login()} aria-label="Sign in">
              <LogIn />
              <span className={cn(game && 'hidden sm:inline')}>Sign in</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
