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
    // Wide boards use 1024px, matching <Container wide>.
    <header className="bg-header text-header-foreground border-header-line sticky top-0 z-30 border-b-[3px] pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6">
        <h1 className="flex min-w-0 items-center gap-2 truncate text-lg font-bold">
          <StickyMark />
          <span className="truncate">{appName}</span>
        </h1>
        {user && (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <a href="https://account.webecke.dev" aria-label="Your account and apps" className="rounded-full p-1.5 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
              <Avatar name={user.name} src={user.picture} className="size-8" />
            </a>
            {/* Icon only on phones; 44px either way, so it's easy to tap. Signing out needs the gate, so not with no signal. */}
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

function StickyMark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="size-7 shrink-0">
      <rect x="6" y="7" width="20" height="20" rx="1.5" fill="#f6e27a" transform="rotate(-8 16 17)" />
      <circle cx="16" cy="7.5" r="3.2" fill="#e53935" />
    </svg>
  );
}
