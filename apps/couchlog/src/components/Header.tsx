/** The bar across the top: the app's name and TV, Settings, who's signed in, and Sign out. */
import { useUser } from '@webecke/sdk/react';
import { Avatar, Button } from '@webecke/ui';
import { LogOut, Settings } from 'lucide-react';
import { useState } from 'react';
import type { ThemeId } from '../lib/theme';
import { SettingsDialog } from './Settings';

export function Header({ appName, theme, onTheme }: { appName: string; theme: ThemeId; onTheme: (id: ThemeId) => void }) {
  const { user, logout } = useUser();
  const [settings, setSettings] = useState(false);
  return (
    <>
      {/* Sticky, full width and opaque: on an iPhone home-screen app, iOS paints the status
          bar in the header's color only when the bar at the top is fixed or sticky, and blurs
          the top of the page otherwise. (Slick's glass header gets the page's color there.) */}
      <header className="cl-header bg-header text-header-foreground border-header-line sticky top-0 z-30 border-b-[3px] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-3 px-4 sm:px-6">
          <h1 className="flex min-w-0 items-center gap-2.5 text-lg font-bold">
            <TvLogo />
            <span className="truncate">{appName}</span>
          </h1>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <Button variant="ghost" size="icon" className="text-current hover:bg-white/15 hover:text-current" onClick={() => setSettings(true)} aria-haspopup="dialog" aria-label="Settings">
              <Settings />
            </Button>
            {user && (
              <>
                <a href="https://account.webecke.dev" aria-label="Your account and apps" className="rounded-full p-1.5 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
                  <Avatar name={user.name} src={user.picture} className="size-8" />
                </a>
                {/* Icon only on phones; 44px either way, so it's easy to tap. */}
                <Button variant="ghost" className="px-3 text-current hover:bg-white/15 hover:text-current" onClick={() => logout('/')} aria-label="Sign out">
                  <LogOut />
                  <span className="hidden sm:inline">Sign out</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>
      <SettingsDialog open={settings} onClose={() => setSettings(false)} theme={theme} onTheme={onTheme} />
    </>
  );
}

/** The Couch Log TV, from the first Couch Log. Its screen takes the open show's color. */
export function TvLogo({ className = 'h-7 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 34 30" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect x="2" y="5" width="30" height="20" rx="5" fill="var(--show)" />
      <rect x="6" y="9" width="17" height="12" rx="2" fill="#fff" />
      <circle cx="27.5" cy="12" r="1.8" fill="var(--brand-accent)" />
      <circle cx="27.5" cy="18" r="1.8" fill="var(--brand-accent)" />
      <path d="M11 5 7 1M23 5l4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M8 25v3M26 25v3" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
