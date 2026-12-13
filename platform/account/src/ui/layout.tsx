/** The frame around every account.webecke.dev page, and Sherryl B Goat. */
import { LogOut, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { avatarPath, type AvatarName } from '../avatars';
import { Avatar, Button, ButtonLink, cn } from './components/ui';

/** Sherryl B Goat, the webecke family mascot. Pictures are in public/sherryl/. */
export type Pose = 'waving' | 'sleeping' | 'error' | 'family_logo' | AnimatedPose;
/** Poses that also come animated (public/sherryl/animated/). */
export type AnimatedPose = 'celebrating' | 'debugging' | 'thinking' | 'waiting';
const ANIMATED = new Set<string>(['celebrating', 'debugging', 'thinking', 'waiting'] satisfies AnimatedPose[]);

const SIZES = { sm: 'size-16', md: 'size-28', lg: 'size-40' } as const;

/**
 * Sherryl in a light circle. Animated poses move (an animated WebP, no JavaScript),
 * except for people who've asked their device to reduce motion: they get the still.
 */
export function Sherryl({ pose, size = 'md', className }: { pose: Pose; size?: keyof typeof SIZES; className?: string }) {
  const still = `/sherryl/${pose}.webp`;
  const img = <img src={ANIMATED.has(pose) ? `/sherryl/animated/${pose}.webp` : still} alt="Sherryl B Goat" width={320} height={320} className="size-[88%] object-contain" />;
  return (
    <span data-pose={pose} className={cn('bg-spot inline-flex shrink-0 items-center justify-center rounded-full', SIZES[size], className)}>
      {ANIMATED.has(pose) ? (
        <picture className="contents">
          <source media="(prefers-reduced-motion: reduce)" srcSet={still} />
          {img}
        </picture>
      ) : (
        img
      )}
    </span>
  );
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
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <meta name="theme-color" content="#1d4f3c" />
        <title>{`${title} · webecke.dev`}</title>
        <link rel="stylesheet" href="/app.css" />
        <link rel="icon" type="image/png" href="/favicon.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </head>
      <body className="flex min-h-svh flex-col">
        <header className="bg-forest text-white">
          <div className={cn('mx-auto flex h-14 items-center gap-3 px-4', width)}>
            <a href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
              <img src="/favicon.png" alt="" width={32} height={32} className="size-8 rounded-full" />
              webecke.dev
            </a>
            {user ? (
              <div className="ml-auto flex items-center gap-1.5">
                {user.isAdmin ? (
                  <ButtonLink href="/admin" variant="ghost" size="sm" aria-label="Admin" className="text-white hover:bg-white/10 hover:text-white">
                    <ShieldCheck />
                    <span className="hidden sm:inline">Admin</span>
                  </ButtonLink>
                ) : null}
                <a href="/picture" aria-label="Change your picture" title="Change your picture" className="rounded-full focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
                  <Avatar name={user.name || user.email} src={avatarPath(user.avatar)} className="size-8 ring-2 ring-white/30" />
                </a>
                <SignOutButton compact label="Sign out" variant="ghost" className="h-8 px-2.5 text-white hover:bg-white/10 hover:text-white" />
              </div>
            ) : null}
          </div>
          <div className="from-navy via-pine-bright to-navy h-1 bg-gradient-to-r" />
        </header>
        <main className={cn('mx-auto w-full flex-1 px-4 py-8 sm:py-12', width)}>{children}</main>
        <footer className="text-muted-foreground px-4 pb-8 text-center text-xs">Sherryl B Goat keeps watch over webecke.dev</footer>
      </body>
    </html>
  );
}
