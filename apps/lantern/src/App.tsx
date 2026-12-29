/**
 * Lantern: big themes, short weeks. The rule behind every screen: nothing here can ever
 * say you're behind. No streaks, percentages, overdue items or gaps.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, cn, Container } from '@webecke/ui';
import { LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import appJson from '../app.json';
import { AnchorsPage, ReadAnchors } from './components/Anchors';
import { CheckIn } from './components/CheckIn';
import { Header, type Page } from './components/Header';
import { ThemesPage } from './components/Themes';
import { WeekPage } from './components/Week';
import { useJournal } from './journal';

export function App() {
  const { user } = useUser();
  const { journal, error, today, change, reload } = useJournal(user?.id);
  const [page, setPage] = useState<Page>('week');
  const [checkingIn, setCheckingIn] = useState<string | null>(null);

  /** The theme to open Themes at, when they tapped one. */
  const [themeAt, setThemeAt] = useState<string>();
  const [reading, setReading] = useState(false);

  const go = (p: Page, theme?: string) => {
    setThemeAt(theme);
    setCheckingIn(null);
    setReading(false);
    setPage(p);
    window.scrollTo(0, 0);
  };

  const read = () => {
    setReading(true);
    window.scrollTo(0, 0);
  };

  return (
    <div className="flex min-h-svh flex-col">
      <Header appName={appJson.name} page={page} onPage={(p) => go(p)} />
      <main className={cn('flex-1 pb-[max(1.5rem,env(safe-area-inset-bottom))]', reading && 'bg-header text-header-foreground flex flex-col')}>
        {error && (
          <Container className="pt-6">
            <Alert variant="destructive">{error}</Alert>
            {!journal && <Button variant="outline" className="mt-3" onClick={reload}>Try again</Button>}
          </Container>
        )}
        {!journal ? (
          !error && (
            <p className="text-muted-foreground flex items-center justify-center gap-2 py-20">
              <LoaderCircle className="size-5 animate-spin" /> Loading…
            </p>
          )
        ) : reading ? (
          <ReadAnchors journal={journal} today={today} change={change} onClose={() => go(page)} />
        ) : checkingIn ? (
          <CheckIn key={checkingIn} journal={journal} start={checkingIn} today={today} change={change} onClose={() => go('week')} />
        ) : page === 'themes' ? (
          <ThemesPage at={themeAt} journal={journal} today={today} change={change} />
        ) : page === 'anchors' ? (
          <AnchorsPage journal={journal} today={today} change={change} onRead={read} />
        ) : (
          <WeekPage journal={journal} today={today} change={change} onCheckIn={setCheckingIn} onRead={read} onThemes={(id) => go('themes', id)} />
        )}
      </main>
    </div>
  );
}
