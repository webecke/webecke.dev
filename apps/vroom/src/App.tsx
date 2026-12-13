/**
 * Vroom: cars, fill-ups and maintenance, shared with the people who drive them.
 *
 * Screens: your cars (/), and one car (/cars/<id>). Fill-ups and maintenance save on the
 * phone first and send when there's signal (lib/useVroom.ts); the rest needs a connection.
 */
import { login } from '@webecke/sdk/react';
import { Alert, Button, Container, Sherryl } from '@webecke/ui';
import { CloudOff, LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { OutboxItem } from '../shared/outbox';
import { CarDialog } from './components/CarDialog';
import { CarPage, type Open } from './components/CarPage';
import { Header } from './components/Header';
import { Home } from './components/Home';
import { Status } from './components/Status';
import { useVroom } from './lib/useVroom';

const carFromPath = (path: string) => path.match(/^\/cars\/([0-9a-f-]{36})\/?$/)?.[1] ?? null;

export function App() {
  const vroom = useVroom();
  const [carId, setCarId] = useState(() => carFromPath(location.pathname));
  const [open, setOpen] = useState<Open>(null);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const go = useCallback((id: string | null) => {
    history.pushState(null, '', id ? `/cars/${id}` : '/');
    setCarId(id);
    setOpen(null);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPop = () => setCarId(carFromPath(location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const toast = useCallback((m: string) => {
    setMessage(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 4000);
  }, []);

  /** "Fix it" on an entry the server turned down: open its form with what was saved. */
  const fix = (item: OutboxItem) => {
    if (carId !== item.body.carId) go(item.body.carId);
    setOpen(item.kind === 'fillup' ? { kind: 'fillup', draft: { id: item.id, body: item.body } } : { kind: 'service', draft: { id: item.id, body: item.body } });
  };

  const car = carId ? vroom.data?.cars.find((c) => c.id === carId) : undefined;

  let body;
  if (vroom.signedOut) {
    body = (
      <div className="flex flex-col items-center gap-4 py-10 text-center">
        <Sherryl pose="waving" size="lg" />
        <p className="text-lg">Sign in to see your cars.</p>
        <Button size="lg" onClick={() => login()}>
          Sign in
        </Button>
      </div>
    );
  } else if (!vroom.me && vroom.connection === 'offline') {
    body = (
      <div className="text-muted-foreground flex flex-col items-center gap-3 py-10 text-center">
        <CloudOff className="size-8" />
        <p>No signal. Open Vroom once with a connection, and after that it works offline too.</p>
      </div>
    );
  } else if (!vroom.data) {
    body = vroom.loadError ? (
      <Alert variant="destructive">{vroom.loadError}</Alert>
    ) : (
      <p className="text-muted-foreground flex items-center justify-center gap-2 py-10">
        <LoaderCircle className="size-5 animate-spin" /> Loading…
      </p>
    );
  } else if (carId && !car) {
    body = (
      <div className="flex flex-col items-center gap-4 py-10 text-center">
        <Sherryl pose="thinking" />
        <p>That car isn’t here. It may have been deleted, or unshared with you.</p>
        <Button variant="outline" onClick={() => go(null)}>
          Your cars
        </Button>
      </div>
    );
  } else if (car) {
    body = <CarPage vroom={vroom} car={car} stations={vroom.data.stations} open={open} setOpen={setOpen} onBack={() => go(null)} toast={toast} />;
  } else {
    body = <Home data={vroom.data} offline={vroom.connection === 'offline'} onOpen={go} onAdd={() => setAdding(true)} />;
  }

  return (
    <div className="flex min-h-svh flex-col">
      <Header vroom={vroom} onHome={() => go(null)} />
      <Container className="flex flex-1 flex-col gap-4 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-6 sm:py-8">
        <Status vroom={vroom} onEdit={fix} />
        {vroom.loadError && vroom.data && <Alert variant="destructive">{vroom.loadError}</Alert>}
        {body}
      </Container>
      <CarDialog
        vroom={vroom}
        open={adding}
        onClose={() => setAdding(false)}
        onSaved={(c) => {
          setAdding(false);
          go(c.id);
        }}
      />
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {message && <p className="bg-foreground text-background shadow-card max-w-md rounded-lg px-4 py-3 text-center text-sm font-medium">{message}</p>}
      </div>
    </div>
  );
}
