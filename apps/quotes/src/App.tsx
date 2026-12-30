/**
 * Quote Board: pin a quote and who said it as sticky notes on a cork board.
 * Anyone in the family can read the board; you can only edit or unpin notes you added.
 *
 * Built for phones first: one column, 16px fields, 44px tap targets. Check it at
 * 375px and about 1280px, in light and dark mode.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Container, Dialog } from '@webecke/ui';
import { LoaderCircle, Pencil, Share, StickyNote, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import appJson from '../app.json';
import type { Board, Quote, QuoteInput, QuotePart } from '../shared/quotes';
import { api } from './api';
import { Header } from './components/Header';
import { PeopleDialog } from './components/PeopleDialog';
import { PeopleFilter } from './components/PeopleFilter';
import { QuoteForm } from './components/QuoteForm';
import { ShareDialog } from './components/ShareDialog';
import { quoteDate } from './dates';
import { useNamedPeople } from './people';
import { drawPicture } from './picture';
import { shareMessage } from './share';

/** A small, stable tilt from the quote id, between -2° and +2°. */
export function noteTilt(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  const unit = (((hash % 401) + 401) % 401) / 100;
  return unit - 2;
}

/** CSS class for that tilt. Inline styles are blocked by the app's CSP. */
export function noteTiltClass(id: string): string {
  const step = Math.max(-2, Math.min(2, Math.round(noteTilt(id))));
  if (step === -2) return 'tilt-n2';
  if (step === -1) return 'tilt-n1';
  if (step === 1) return 'tilt-p1';
  if (step === 2) return 'tilt-p2';
  return 'tilt-0';
}

const NO_PEOPLE: Board['people'] = [];

export function App() {
  const { user, loading } = useUser();
  const [board, setBoard] = useState<Board | null>(null);
  const [filter, setFilter] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<Quote | null>(null);
  const [managing, setManaging] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [sharing, setSharing] = useState<{ id: string; code: string | null; error: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const people = useNamedPeople(board?.people ?? NO_PEOPLE);
  const byId = new Map(people.map((p) => [p.id, p]));

  useEffect(() => {
    if (!user) return;
    api<Board>('/api/quotes')
      .then(setBoard)
      .catch((e: Error) => setError(e.message));
  }, [user]);

  /** Every change answers with the whole board. */
  async function change(method: string, path: string, body?: object) {
    const next = await api<Board & { id?: string }>(path, { method, body: body && JSON.stringify(body) });
    setBoard(next);
    return next;
  }

  async function add(input: QuoteInput) {
    const next = await change('POST', '/api/quotes', input);
    // Don't let the filter hide what was just pinned.
    const saved = next.quotes.find((q) => q.id === next.id);
    if (!saved?.parts.some((p) => p.person && filter.has(p.person))) setFilter(new Set());
  }

  async function edit(input: QuoteInput) {
    await change('PUT', `/api/quotes/${editing!.id}`, input);
    setEditing(null);
  }

  async function remove(id: string) {
    setError(null);
    setRemoving(id);
    try {
      await change('DELETE', `/api/quotes/${id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRemoving(null);
    }
  }

  async function share(id: string) {
    setSharing({ id, code: null, error: null });
    // Only if that quote's dialog is still the one open.
    const update = (result: { code: string | null; error: string | null }) => setSharing((now) => (now?.id === id ? { id, ...result } : now));
    try {
      const { code, pictured, ...next } = await api<Board & { code: string; pictured: boolean }>(`/api/quotes/${id}/share`, { method: 'POST' });
      setBoard(next);
      const quote = next.quotes.find((q) => q.id === id);
      if (!pictured && quote) {
        // Before the link can be sent: chats fetch the picture right away, once. Without
        // one they show the app's icon, so a problem here doesn't stop the share.
        const typedName = (part: QuotePart) => part.saidBy ?? next.people.find((p) => p.id === part.person)?.name ?? null;
        await drawPicture(quote.parts.map((p) => ({ text: p.text, name: typedName(p) })), quote.color)
          .then((body) => api(`/api/quotes/${id}/share/picture`, { method: 'PUT', body, headers: { 'content-type': 'image/png' } }))
          .catch(() => {});
      }
      update({ code, error: null });
    } catch (err) {
      update({ code: null, error: (err as Error).message });
    }
  }

  async function turnOffLink(id: string) {
    await change('DELETE', `/api/quotes/${id}/share`);
    setSharing(null);
  }

  const waiting = loading || (user && board === null && !error);
  // Someone picked in the filter may have lost their last quote, or been linked, since.
  const selected = new Set([...filter].filter((id) => byId.get(id)?.quotes));
  const shown = board?.quotes.filter((q) => selected.size === 0 || q.parts.some((p) => p.person && selected.has(p.person))) ?? [];
  const whoSaid = (part: QuotePart) => part.saidBy ?? byId.get(part.person!)?.label ?? 'Someone';
  const sharedQuote = board?.quotes.find((q) => q.id === sharing?.id);

  return (
    <div className="quote-page flex min-h-svh flex-col">
      <Header appName={appJson.name} />
      <Container wide className="flex flex-1 flex-col gap-4 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-6 sm:py-8">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-bold text-[#2a2118] dark:text-[#f4ead8]">The board</h2>
          <p className="text-[#4a3b2c] dark:text-[#d8c7b0]">Pin a quote, who said it and when. Everyone in the family can read the board.</p>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="cork-frame">
          <div className="cork-board flex flex-col gap-5 sm:gap-6">
            <Card className="border-[#e4d3b4] bg-[#fffaf0] dark:border-[#5a4330] dark:bg-[#2a2118]">
              <CardHeader>
                <CardTitle>Add a quote</CardTitle>
                <CardDescription>Type what was said, then pick who said it. Add a reply if it takes two.</CardDescription>
              </CardHeader>
              <CardContent>
                <QuoteForm people={people} onSave={add} />
              </CardContent>
            </Card>

            {board && board.people.length > 0 && <PeopleFilter people={people} selected={selected} onChange={setFilter} onManage={() => setManaging(true)} />}

            {waiting ? (
              <p className="flex items-center justify-center gap-2 py-10 text-[#3d2c1c] dark:text-[#eadcc8]">
                <LoaderCircle className="size-5 animate-spin" /> Loading…
              </p>
            ) : board?.quotes.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center text-[#3d2c1c] dark:text-[#eadcc8]">
                <StickyNote className="size-8" />
                <p>No quotes yet. Pin the first one above.</p>
              </div>
            ) : (
              <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {shown.map((item) => (
                  <li key={item.id} className="min-w-0 px-1 pt-2">
                    <article className={`sticky-note ${noteTiltClass(item.id)}`} data-color={item.color}>
                      <span className="sticky-pin" aria-hidden="true" />
                      {item.mine && (
                        <div className="absolute top-1 right-1 flex">
                          <Button type="button" variant="ghost" size="icon" className="text-[#2a2118] hover:bg-black/10 hover:text-[#2a2118]" aria-label="Edit quote" disabled={removing === item.id} onClick={() => setEditing(item)}>
                            <Pencil />
                          </Button>
                          <Button type="button" variant="ghost" size="icon" className="text-[#2a2118] hover:bg-black/10 hover:text-[#2a2118]" aria-label="Remove quote" disabled={removing === item.id} onClick={() => remove(item.id)}>
                            {removing === item.id ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
                          </Button>
                        </div>
                      )}
                      <div className={`sticky-parts${item.mine ? ' sticky-parts-owned' : ''}`}>
                        {item.parts.map((part, i) => (
                          <div key={i} className="sticky-part">
                            <p className="sticky-quote">{part.text}</p>
                            <p className="sticky-who">— {whoSaid(part)}</p>
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="sticky-date">
                          {quoteDate(item)}
                          {item.shared && ' · Has a public link'}
                        </p>
                        <Button type="button" variant="ghost" size="icon" className="-mr-2 -mb-2 shrink-0 text-[#2a2118] hover:bg-black/10 hover:text-[#2a2118]" aria-label="Share quote" disabled={removing === item.id} onClick={() => share(item.id)}>
                          <Share />
                        </Button>
                      </div>
                    </article>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Container>

      <Dialog open={editing !== null} onClose={() => setEditing(null)} title="Edit quote">
        {editing && <QuoteForm key={editing.id} people={people} editing={editing} onSave={edit} />}
      </Dialog>
      <ShareDialog
        open={sharing !== null}
        onClose={() => setSharing(null)}
        message={sharing?.code && sharedQuote ? shareMessage(sharedQuote.parts.map((p) => ({ text: p.text, name: whoSaid(p) })), sharing.code, location.origin) : null}
        error={sharing?.error ?? null}
        onTurnOff={sharedQuote?.mine ? () => turnOffLink(sharedQuote.id) : undefined}
      />
      <PeopleDialog
        open={managing}
        onClose={() => setManaging(false)}
        people={people}
        change={async (method, path, body) => {
          await change(method, path, body);
        }}
      />
    </div>
  );
}
