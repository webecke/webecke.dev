/** The bar across the top: the app's name (back to the lobby), and who's signed in or Sign in. */
import { useUser } from '@webecke/sdk/react';
import { Avatar, Button } from '@webecke/ui';
import { LogIn, LogOut } from 'lucide-react';
import { linkTo } from '../hooks';

export function Header({ appName }: { appName: string }) {
  const { user, loading, login, logout } = useUser();
  return (
    <header className="bg-header text-header-foreground border-header-line border-b-[3px] pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-2xl items-center gap-3 px-4 sm:px-6">
        <h1 className="truncate text-lg font-bold">
          <a {...linkTo('/')} className="rounded focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
            ♞&#xFE0E; {appName}
          </a>
        </h1>
        {user ? (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <a href="https://account.webecke.dev" aria-label="Your account and apps" className="rounded-full p-1.5 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
              <Avatar name={user.name} src={user.picture} className="size-8" />
            </a>
            {/* Icon only on phones; 44px either way, so it's easy to tap. */}
            <Button variant="ghost" className="px-3 text-current hover:bg-white/15 hover:text-current" onClick={() => logout()} aria-label="Sign out">
              <LogOut />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        ) : (
          !loading && (
            <Button variant="ghost" className="ml-auto px-3 text-current hover:bg-white/15 hover:text-current" onClick={() => login()}>
              <LogIn /> Sign in
            </Button>
          )
        )}
      </div>
    </header>
  );
}
