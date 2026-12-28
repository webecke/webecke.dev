/**
 * Lantern: big themes, short weeks. The rule behind every screen: nothing here can ever
 * say you're behind. No streaks, percentages, overdue items or gaps.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, Container } from '@webecke/ui';
import { LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import appJson from '../app.json';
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

  const go = (p: Page) => {
    setCheckingIn(null);
    setPage(p);
    window.scrollTo(0, 0);
  };

  return (
    <div className="flex min-h-svh flex-col">
      <Header appName={appJson.name} page={page} onPage={go} />
      <main className="flex-1 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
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
        ) : checkingIn ? (
          <CheckIn key={checkingIn} journal={journal} start={checkingIn} today={today} change={change} onClose={() => go('week')} />
        ) : page === 'themes' ? (
          <ThemesPage journal={journal} today={today} change={change} />
        ) : (
          <WeekPage journal={journal} today={today} change={change} onCheckIn={setCheckingIn} />
        )}
      </main>
    </div>
  );
}
