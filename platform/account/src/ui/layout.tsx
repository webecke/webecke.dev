/**
 * The frame around every account.webecke.dev page, in the shared webecke.dev look
 * (@webecke/ui, its default colors), and Sherryl B Goat.
 */
import { Sherryl as SharedSherryl, type Pose } from '@webecke/ui';
import { LogOut, ShieldCheck } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { avatarPath, type AvatarName } from '../avatars';
import { Avatar, Button, ButtonLink, cn } from '@webecke/ui';

export type { Pose };

/** Sherryl B Goat, the webecke family mascot, served from this site's public/sherryl/. */
export function Sherryl(props: Omit<ComponentProps<typeof SharedSherryl>, 'art'>) {
  return <SharedSherryl {...props} art="/sherryl" />;
}

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  avatar: AvatarName;
}

export function SignOutButton({
  label = 'Sign out',
  className,
  variant = 'outline',
  compact,
}: {
  label?: string;
  className?: string;
  variant?: 'outline' | 'ghost' | 'default';
  /** Icon only on small screens. */
  compact?: boolean;
}) {
  return (
    <form method="post" action="/logout" className="contents">
      <Button variant={variant} className={className} aria-label={compact ? label : undefined}>
        <LogOut />
        {compact ? <span className="hidden sm:inline">{label}</span> : label}
      </Button>
    </form>
  );
}

export function Shell({ title, user, wide, children }: { title: string; user?: ShellUser | null; wide?: boolean; children: ReactNode }) {
  const width = wide ? 'max-w-5xl' : 'max-w-2xl';
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
        <meta name="theme-color" content="#1b2550" />
        <title>{`${title} · webecke.dev`}</title>
        <link rel="stylesheet" href="/fonts/fonts.css" />
        <link rel="stylesheet" href="/app.css" />
        <link rel="icon" type="image/png" href="/favicon.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </head>
      <body className="flex min-h-svh flex-col">
        {/* Sticky, full width and opaque: on an iPhone home-screen app, iOS paints the status
            bar in the header's color only when the bar at the top is fixed or sticky, and blurs
            the top of the page otherwise. */}
        <header className="bg-header text-header-foreground border-header-line sticky top-0 z-30 border-b-[3px] pt-[env(safe-area-inset-top)]">
          <div className={cn('mx-auto flex h-14 items-center gap-3 px-4 sm:px-6', width)}>
            <a href="/" className="font-heading flex items-center gap-2.5 text-lg font-bold">
              <img src="/favicon.png" alt="" width={32} height={32} className="size-8 rounded-full" />
              webecke.dev
            </a>
            {user ? (
              <div className="ml-auto flex items-center gap-1">
                {user.isAdmin ? (
                  <ButtonLink href="/admin" variant="ghost" aria-label="Admin" className="px-3 text-current hover:bg-white/15 hover:text-current">
                    <ShieldCheck />
                    <span className="hidden sm:inline">Admin</span>
                  </ButtonLink>
                ) : null}
                <a href="/picture" aria-label="Change your picture" title="Change your picture" className="rounded-full p-1.5 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
                  <Avatar name={user.name || user.email} src={avatarPath(user.avatar)} className="size-8 ring-2 ring-white/30" />
                </a>
                <SignOutButton compact label="Sign out" variant="ghost" className="px-3 text-current hover:bg-white/15 hover:text-current" />
              </div>
            ) : null}
          </div>
        </header>
        <main className={cn('mx-auto w-full flex-1 px-4 py-6 sm:px-6 sm:py-12', width)}>{children}</main>
        <footer className="text-muted-foreground px-4 pb-[max(2rem,env(safe-area-inset-bottom))] text-center text-xs">Sherryl B Goat keeps watch over webecke.dev</footer>
      </body>
    </html>
  );
}
