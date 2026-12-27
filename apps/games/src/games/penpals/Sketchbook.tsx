/** Every drawing two pen pals have finished, newest first: tap one to watch it drawn again, or delete it. */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button, Dialog } from '@webecke/ui';
import { LoaderCircle, RotateCcw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { PAGE, type BookView, type Invitation, type Page } from '../../../shared/penpals/game';
import { ApiError, api } from '../../api';
import { SketchView } from '../../sketch/SketchView';
import { Loading, NoBook } from './PenPalsPages';
import { Frame, Panel, SignIn, Thumb, nameOf, replayMs } from './parts';

export function Sketchbook({ id }: { id: string }) {
  const { user, loading } = useUser();
  const [pages, setPages] = useState<Page[] | null>(null);
  const [other, setOther] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Page | null>(null);
  const [replay, setReplay] = useState(0);
  const [sure, setSure] = useState(false);
  const { people } = usePeople(other ? [other] : []);
  const name = nameOf(people, other);

  const load = useCallback(
    async (before?: number) => {
      setBusy(true);
      setError(null);
      try {
        const got = await api<Page[]>(`/api/penpals/books/${id}/drawings${before ? `?before=${before}` : ''}`);
        setPages((was) => (before ? [...(was ?? []), ...got] : got));
        setMore(got.length === PAGE);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) setGone(true);
        else setError('Couldn’t get the drawings. Check your connection.');
      }
      setBusy(false);
    },
    [id],
  );
  useEffect(() => {
    if (!user) return;
    void load();
    api<BookView | Invitation>(`/api/penpals/books/${id}`).then((b) => 'other' in b && setOther(b.other), () => {});
  }, [user, id, load]);

  async function remove(p: Page) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/penpals/books/${id}/drawings/${p.n}`, { method: 'DELETE' });
      setPages((was) => (was ?? []).filter((x) => x.n !== p.n));
      setOpen(null);
    } catch (e) {
      // Deleted by the other person meanwhile: gone is what was asked for.
      if (e instanceof ApiError && e.status === 404) {
        setPages((was) => (was ?? []).filter((x) => x.n !== p.n));
        setOpen(null);
      } else setError('Couldn’t delete it. Try again in a moment.');
    }
    setSure(false);
    setBusy(false);
  }

  if (gone) return <NoBook />;
  const by = (p: Page) => (p.artist === user?.id ? 'you' : name);
  return (
    <Frame title={other ? `You & ${name}: sketchbook` : 'Sketchbook'} back={`/penpals/${id}`} backLabel="Back to the book">
      {!user ? (
        loading ? null : <SignIn>Sign in to see your sketchbook.</SignIn>
      ) : (
        <>
          {error && !open && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {!pages && !error && <Loading>Turning the pages…</Loading>}
          {pages?.length === 0 && !more && (
            <Panel>
              <p>Nothing here yet. Each drawing is added once it’s guessed, or given up on.</p>
            </Panel>
          )}
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-5">
            {pages?.map((p) => (
              <li key={p.n}>
                <button
                  type="button"
                  onClick={() => {
                    setSure(false);
                    setError(null);
                    setOpen(p);
                  }}
                  className="penpals-polaroid focus-visible:ring-ring flex w-full flex-col gap-2 p-2 pb-3 text-left focus-visible:ring-2 focus-visible:outline-none"
                  aria-label={`${p.word}, drawn by ${by(p)}. Watch it again`}
                >
                  <Thumb sketch={p.sketch} />
                  <span className="min-w-0">
                    <span className="font-heading block truncate font-bold">{p.word}</span>
                    <span className="block truncate text-sm opacity-75">
                      by {by(p)}
                      {p.solved ? '' : ' · not guessed'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {more && (
            <Button variant="outline" className="self-center" disabled={busy} onClick={() => void load(pages?.at(-1)?.n)}>
              {busy && <LoaderCircle className="animate-spin" />} Show older drawings
            </Button>
          )}
          <Dialog
            open={!!open}
            onClose={() => setOpen(null)}
            title={open?.word ?? ''}
            description={open ? `By ${by(open)}, ${new Date(open.doneAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}. ${open.solved ? `Guessed in ${open.guesses}.` : 'Not guessed.'}` : undefined}
            footer={
              open && (
                sure ? (
                  <>
                    <Button variant="outline" onClick={() => setSure(false)} disabled={busy}>
                      Keep it
                    </Button>
                    <Button variant="destructive" onClick={() => void remove(open)} disabled={busy}>
                      {busy && <LoaderCircle className="animate-spin" />} Delete it
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="ghost" onClick={() => setSure(true)}>
                      <Trash2 /> Delete
                    </Button>
                    <Button variant="outline" onClick={() => setReplay((r) => r + 1)}>
                      <RotateCcw /> Replay
                    </Button>
                  </>
                )
              )
            }
          >
            {open && <SketchView key={`${open.n}:${replay}`} sketch={open.sketch} playMs={replayMs(open.sketch)} label={`A drawing of ${open.word}`} className="mx-auto max-w-[min(100%,55svh)] border" />}
            {open?.note && (
              <p className="text-center break-words">
                <span className="text-muted-foreground">Clue: </span>
                {open.note}
              </p>
            )}
            {sure && <p role="alert">Delete this for both of you? It can’t be brought back.</p>}
            {error && open && <p className="text-destructive">{error}</p>}
          </Dialog>
        </>
      )}
    </Frame>
  );
}
