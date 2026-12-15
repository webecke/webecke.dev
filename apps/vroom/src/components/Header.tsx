/** The bar across the top: Vroom, whether there's signal, who's signed in, and Sign out. */
import { Avatar, Button, Dialog } from '@webecke/ui';
import { CloudOff, LogOut } from 'lucide-react';
import { useState } from 'react';
import type { Vroom } from '../lib/useVroom';
import { Logo } from './Logo';

export function Header({ vroom, onHome }: { vroom: Vroom; onHome: () => void }) {
  const { me, connection, waiting } = vroom;
  const [confirm, setConfirm] = useState(false);
  const signOut = () => (waiting.length ? setConfirm(true) : vroom.logout());
  return (
    // Sticky, full width and opaque: on an iPhone home-screen app, iOS paints the status bar
    // in the header's color only when the bar at the top is fixed or sticky, and blurs the
    // top of the page otherwise.
    <header className="bg-header text-header-foreground border-header-line sticky top-0 z-30 border-b-[3px] pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-4 sm:px-6">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onHome();
          }}
          className="-ml-1 flex min-h-11 items-center gap-2 rounded-md px-1 text-lg font-bold focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
        >
          <Logo className="size-7" />
          Vroom
        </a>
        {connection === 'offline' && (
          <span className="flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-sm font-medium">
            <CloudOff className="size-4" aria-hidden /> Offline
          </span>
        )}
        {me && (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <a href="https://account.webecke.dev" aria-label="Your account and apps" className="rounded-full p-1.5 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
              <Avatar name={me.name} src={me.picture} className="size-8" />
            </a>
            {/* Icon only on phones; 44px either way, so it's easy to tap. */}
            <Button variant="ghost" className="px-3 text-current hover:bg-white/15 hover:text-current" onClick={signOut} aria-label="Sign out">
              <LogOut />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        )}
      </div>
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Sign out with entries waiting?"
        description={`${waiting.length === 1 ? '1 entry hasn’t' : `${waiting.length} entries haven’t`} been sent yet. They stay on this phone, out of sight, and send the next time you sign in here.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirm(false)}>
              Stay signed in
            </Button>
            <Button variant="destructive" onClick={vroom.logout}>
              Sign out anyway
            </Button>
          </>
        }
      />
    </header>
  );
}
