/** The bar across the top: the app's name, who's signed in, and Sign out. */
import { useUser } from '@webecke/sdk/react';
import { Avatar, Button } from '@webecke/ui';
import { LogOut } from 'lucide-react';

export function Header({ appName }: { appName: string }) {
  const { user, offline, logout } = useUser();
  return (
    // Sticky, full width and opaque: on an iPhone home-screen app, iOS paints the status
    // bar in the header's color only when the bar at the top is fixed or sticky, and blurs
    // the top of the page otherwise. Keep backdrop-filter off it, too.
    <header className="bg-header text-header-foreground border-header-line sticky top-0 z-30 border-b-[3px] pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6">
        <h1 className="flex min-w-0 items-center gap-2 truncate text-lg font-bold">
          <YarnMark />
          <span className="truncate">{appName}</span>
        </h1>
        {user && (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <a href="https://account.webecke.dev" aria-label="Your account and apps" className="rounded-full p-1.5 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
              <Avatar name={user.name} src={user.picture} className="size-8" />
            </a>
            {!offline && (
              <Button variant="ghost" className="px-3 text-current hover:bg-white/15 hover:text-current" onClick={() => logout('/')} aria-label="Sign out">
                <LogOut />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

function YarnMark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="size-7 shrink-0">
      <circle cx="14" cy="18" r="9" fill="#f4efe6" />
      <ellipse cx="14" cy="18" rx="9" ry="3.4" fill="none" stroke="#d99b38" strokeWidth="1.5" transform="rotate(-24 14 18)" />
      <ellipse cx="14" cy="18" rx="3.4" ry="9" fill="none" stroke="#2d5a43" strokeWidth="1.3" />
      <path d="M22 8.5c0-2.2 2.2-3.6 4-2.6 1.4.8 1.4 2.8-.2 3.6" fill="none" stroke="#d99b38" strokeWidth="1.9" strokeLinecap="round" />
      <rect x="21.2" y="8" width="1.9" height="16" rx="0.95" fill="#d99b38" transform="rotate(28 22.1 16)" />
    </svg>
  );
}
