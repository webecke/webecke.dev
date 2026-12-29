/** The bar across the top: the app's name, its pages, who's signed in, and Sign out. */
import { useUser } from '@webecke/sdk/react';
import { Avatar, Button, cn } from '@webecke/ui';
import { LogOut } from 'lucide-react';

export type Page = 'week' | 'themes' | 'anchors';
const PAGES: { id: Page; label: string }[] = [
  { id: 'week', label: 'This week' },
  { id: 'themes', label: 'Themes' },
  { id: 'anchors', label: 'Anchors' },
];

export function Header({ appName, page, onPage }: { appName: string; page: Page; onPage: (p: Page) => void }) {
  const { user, offline, logout } = useUser();
  return (
    // Sticky, full width and opaque: on an iPhone home-screen app, iOS paints the status
    // bar in the header's color only when the bar at the top is fixed or sticky, and blurs
    // the top of the page otherwise. Keep backdrop-filter off it, too.
    <header className="bg-header text-header-foreground sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 px-4 sm:h-16 sm:flex-nowrap sm:px-6">
        <h1 className="flex h-14 items-center text-lg font-bold">{appName}</h1>
        {user && (
          <>
            <nav aria-label="Pages" className="order-last flex w-full gap-6 sm:order-none sm:w-auto">
              {PAGES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-current={page === p.id ? 'page' : undefined}
                  onClick={() => onPage(p.id)}
                  className={cn(
                    'h-11 cursor-pointer border-b-[3px] border-transparent font-medium opacity-75 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none',
                    page === p.id && 'border-header-line opacity-100',
                  )}
                >
                  {p.label}
                </button>
              ))}
            </nav>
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
          </>
        )}
      </div>
    </header>
  );
}
