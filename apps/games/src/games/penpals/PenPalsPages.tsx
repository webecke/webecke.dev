/**
 * Pen Pals' pages (they load lazily, from src/App.tsx):
 *
 * - /penpals                  your books, and starting one: with someone, or by a link.
 * - /penpals/<id>             the book: draw, or guess, or watch them draw (BookPage.tsx).
 *                             It's the invite link too, until someone joins.
 * - /penpals/<id>/sketchbook  every drawing you two have finished (Sketchbook.tsx).
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Avatar, Button } from '@webecke/ui';
import { ChevronRight, Flame, Link2, LoaderCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BOOK_ID, type BookCard } from '../../../shared/penpals/game';
import { api } from '../../api';
import { PlayWith, type Invitee } from '../../components/PlayWith';
import { TurnPings, useAskForTurns } from '../../components/TurnPings';
import { Link, navigate } from '../../router';
import { LetterArt } from './art';
import { BookPage } from './BookPage';
import { Frame, Panel, SignIn, nameOf } from './parts';
import { Sketchbook } from './Sketchbook';

export function PenPalsPages({ path }: { path: string }) {
  const [, , id, page] = path.split('/');
  if (!id) return <Home />;
  if (!BOOK_ID.test(id) || (page && page !== 'sketchbook')) return <NoBook />;
  return page ? <Sketchbook key={id} id={id} /> : <BookPage key={id} id={id} />;
}

export function NoBook() {
  return (
    <Frame title="Pen Pals" back="/penpals" backLabel="Your books">
      <Panel className="mx-auto w-full max-w-md items-center text-center">
        <LetterArt className="w-28 opacity-70" />
        <p className="font-heading text-xl font-bold">This book isn’t here</p>
        <p className="text-muted-foreground">The link may be cut short, or someone else joined it first.</p>
        <Link href="/penpals" className="text-primary font-semibold underline underline-offset-4">
          Your books
        </Link>
      </Panel>
    </Frame>
  );
}

function Home() {
  const { user, loading } = useUser();
  return (
    <Frame title="Pen Pals" back="/" backLabel="All games">
      <div className="penpals-mail grid grid-cols-[1fr_6rem] items-center gap-3 rounded-2xl p-5 sm:grid-cols-[1fr_11rem] sm:p-8">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-3xl leading-tight font-bold sm:text-5xl">Draw one for each other</h1>
          <p className="sm:text-lg">You draw a word, they guess it, then it’s their turn. Take a minute or a day. Every drawing is kept in your sketchbook.</p>
        </div>
        <LetterArt className="w-full" />
      </div>
      {!user ? (
        loading ? null : <SignIn>Sign in to start a sketchbook with someone.</SignIn>
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-2">
          <Books userId={user.id} />
          <Start />
        </div>
      )}
    </Frame>
  );
}

function Books({ userId }: { userId: string }) {
  const [books, setBooks] = useState<BookCard[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      api<BookCard[]>('/api/penpals/books').then(
        (b) => live && (setBooks(b), setError(false)),
        () => live && setError(true),
      );
    };
    load();
    document.addEventListener('visibilitychange', load);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', load);
    };
  }, [userId]);
  const { people, loading } = usePeople(useMemo(() => (books ?? []).flatMap((b) => b.other ?? []), [books]));
  return (
    <Panel title="Your books">
      {error && !books && (
        <Alert variant="destructive">
          <AlertDescription>Couldn’t get your books. Check your connection.</AlertDescription>
        </Alert>
      )}
      {!books && !error && <Loading>Finding your books…</Loading>}
      {books?.length === 0 && <p className="text-muted-foreground">None yet. Pick someone to start your first.</p>}
      {!!books?.length && (
        <ul className="flex flex-col gap-2">
          {books.map((b) => {
            const name = b.other ? nameOf(people, b.other) : null;
            const todo = { draw: 'Your turn to draw', guess: name ? `${name} sent you a drawing` : 'A drawing to guess' };
            return (
              <li key={b.id}>
                <Link href={`/penpals/${b.id}`} className="bg-muted/60 hover:bg-muted focus-visible:ring-ring flex min-h-16 items-center gap-3 rounded-xl px-3 py-2 focus-visible:ring-2 focus-visible:outline-none">
                  {name ? <Avatar name={name} src={people[b.other!]?.picture ?? null} className="size-11" /> : <Link2 className="text-muted-foreground mx-3 size-5" aria-hidden />}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-bold">{name ? (loading && !people[b.other!] ? '…' : name) : 'Waiting for someone to join'}</span>
                    <span className={b.yourTurn ? 'text-primary text-sm font-semibold' : 'text-muted-foreground text-sm'}>{b.todo ? todo[b.todo] : name ? `${name}’s turn` : 'Your drawing is ready for them'}</span>
                  </span>
                  {b.streak > 0 && (
                    <span className="flex items-center gap-1 font-bold tabular-nums" aria-label={`Streak of ${b.streak}`}>
                      <Flame className="text-primary size-4" aria-hidden /> {b.streak}
                    </span>
                  )}
                  <ChevronRight className="text-muted-foreground size-5" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {!!books?.length && <TurnPings />}
    </Panel>
  );
}

const open = async (invite?: Invitee[]) => {
  const { id } = await api<{ id: string }>('/api/penpals/books', { method: 'POST', body: JSON.stringify(invite ? { invite } : {}) });
  navigate(`/penpals/${id}`);
};

function Start() {
  const ask = useAskForTurns();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function link() {
    ask();
    setBusy(true);
    setError(null);
    try {
      await open();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Panel title="Start a book">
      <PlayWith max={1} id="penpals-with" onStart={open} />
      <div className="flex items-center gap-3" aria-hidden>
        <span className="bg-border h-px flex-1" />
        <span className="text-muted-foreground text-sm">or</span>
        <span className="bg-border h-px flex-1" />
      </div>
      <p className="text-muted-foreground text-sm">Send a link to anyone. You draw first, and they guess when they open it.</p>
      <Button variant="outline" className="sm:self-start" onClick={() => void link()} disabled={busy}>
        {busy ? <LoaderCircle className="animate-spin" /> : <Link2 />} Start with a link
      </Button>
      {error && <p className="text-destructive text-sm">{error}</p>}
    </Panel>
  );
}

export function Loading({ children }: { children: string }) {
  return (
    <p className="text-muted-foreground flex items-center gap-2 py-2" role="status">
      <LoaderCircle className="size-4 animate-spin" aria-hidden /> {children}
    </p>
  );
}
