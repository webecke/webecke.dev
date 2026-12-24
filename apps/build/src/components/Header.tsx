/** The bar across the top: a shell prompt, who's signed in, and Sign out. */
import { useUser } from '@webecke/sdk/react';
import { Avatar, Button } from '@webecke/ui';
import { LogOut } from 'lucide-react';
import { Link } from '../router';

export function Header() {
  const { user, logout } = useUser();
  const handle = user ? user.name.split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '') || 'you' : 'guest';
  return (
    // Sticky, full width and opaque: on an iPhone home-screen app, iOS paints the status
    // bar in the header's color only when the bar at the top is fixed or sticky.
    <header className="bg-header text-header-foreground border-header-line sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="truncate rounded-sm text-base font-bold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:text-lg">
          <span className="text-muted-foreground">{handle}@</span>build<span className="text-muted-foreground">:~$</span>
          <span className="cursor" aria-hidden="true" />
        </Link>
        {user && (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <a href="https://account.webecke.dev" aria-label="Your account and apps" className="rounded-full p-1.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              <Avatar name={user.name} src={user.picture} className="size-8 grayscale-[30%]" />
            </a>
            <Button variant="ghost" className="px-3 text-current" onClick={() => logout('/')} aria-label="Sign out">
              <LogOut />
              <span className="hidden sm:inline">logout</span>
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
