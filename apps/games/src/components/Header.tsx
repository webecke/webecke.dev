/** The bar across the top: the app's name, who's signed in, and Sign out. */
import { useUser } from '@webecke/sdk/react';
import { Avatar, Button, cn } from '@webecke/ui';
import { LogOut } from 'lucide-react';
import { Penguin } from '../games/waddle/Penguin';
import { Link } from '../router';

/** `wide` lines it up with pages that use a desktop's room (`Container wide`). */
export function Header({ appName, wide = false }: { appName: string; wide?: boolean }) {
  const { user, logout } = useUser();
  return (
    <header className="bg-header text-header-foreground border-header-line border-b-[3px] pt-[env(safe-area-inset-top)]">
      <div className={cn('mx-auto flex h-14 items-center gap-3 px-4 sm:px-6', wide ? 'max-w-5xl' : 'max-w-2xl')}>
        <h1 className="truncate text-lg font-bold">
          <Link href="/" className="flex items-center gap-2 rounded-sm focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
            <span className="flex size-9 items-center justify-center rounded-full bg-white/15">
              <Penguin className="size-7" />
            </span>
            {appName}
          </Link>
        </h1>
        {user && (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <a href="https://account.webecke.dev" aria-label="Your account and apps" className="rounded-full p-1.5 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
              <Avatar name={user.name} src={user.picture} className="size-8" />
            </a>
            {/* Icon only on phones; 44px either way, so it's easy to tap. */}
            <Button variant="ghost" className="px-3 text-current hover:bg-white/15 hover:text-current" onClick={() => logout('/')} aria-label="Sign out">
              <LogOut />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
