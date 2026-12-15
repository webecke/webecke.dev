/** The bar across the top: the app's name, and who's signed in (or a Sign in button). */
import { useUser } from '@webecke/sdk/react';
import { Avatar, Button, cn } from '@webecke/ui';
import { LogIn, LogOut, Wrench } from 'lucide-react';
import { useBoard } from '../data';
import { Link } from '../router';

export function Header({ appName, wide }: { appName: string; wide?: boolean }) {
  const { user, login, logout } = useUser();
  const { board } = useBoard();
  return (
    // Sticky, full width and opaque: on an iPhone home-screen app, iOS paints the status bar
    // in the header's color only when the bar at the top is fixed or sticky, and blurs the
    // top of the page otherwise.
    <header className="bg-header text-header-foreground border-header-line yard-lines sticky top-0 z-30 border-b-[3px] pt-[env(safe-area-inset-top)]">
      <div className={cn('mx-auto flex h-14 items-center gap-2 px-4 sm:px-6', wide ? 'max-w-5xl' : 'max-w-3xl')}>
        <h1 className="min-w-0 truncate text-lg font-bold">
          <Link href="/" className="flex items-center gap-2 rounded-sm focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
            <img src="/icons/icon-192.png" alt="" className="size-8 rounded-lg" />
            {appName}
          </Link>
        </h1>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {board?.me?.admin && (
            <Link
              href="/admin"
              aria-label="Admin"
              className="flex size-11 items-center justify-center rounded-md hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              <Wrench className="size-5" />
            </Link>
          )}
          {user ? (
            <>
              <a
                href="https://account.webecke.dev"
                aria-label="Your account and apps"
                className="rounded-full p-1.5 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
              >
                <Avatar name={user.name} src={user.picture} className="size-8" />
              </a>
              <Button variant="ghost" className="px-3 text-current hover:bg-white/15 hover:text-current" onClick={() => logout()} aria-label="Sign out">
                <LogOut />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </>
          ) : (
            <Button variant="ghost" className="px-3 text-current hover:bg-white/15 hover:text-current" onClick={() => login()}>
              <LogIn /> Sign in
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
