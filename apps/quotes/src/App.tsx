/**
 * Quote Board: pin a quote and who said it as sticky notes on a cork board.
 * Anyone in the family can read the board; you can only unpin notes you added.
 *
 * Built for phones first: one column, 16px fields, 44px tap targets. Check it at
 * 375px and about 1280px, in light and dark mode.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Container, Input, Label, Textarea } from '@webecke/ui';
import { LoaderCircle, Pin, StickyNote, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import appJson from '../app.json';
import {
  COLOR_LABELS,
  MAX_QUOTE_LENGTH,
  MAX_SAID_BY_LENGTH,
  QUOTE_COLORS,
  type Quote,
  type QuoteColor,
} from '../shared/quotes';
import { api } from './api';
import { Header } from './components/Header';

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

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function App() {
  const { user, loading } = useUser();
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [quote, setQuote] = useState('');
  const [saidBy, setSaidBy] = useState('');
  const [color, setColor] = useState<QuoteColor>('yellow');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    api<{ quotes: Quote[] }>('/api/quotes')
      .then((r) => setQuotes(r.quotes))
      .catch((e: Error) => setError(e.message));
  }, [user]);

  async function add(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const { quote: saved } = await api<{ quote: Quote }>('/api/quotes', {
        method: 'POST',
        body: JSON.stringify({ quote, saidBy, color }),
      });
      setQuotes((q) => [saved, ...(q ?? [])]);
      setQuote('');
      setSaidBy('');
      setColor('yellow');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    setError(null);
    setRemoving(id);
    try {
      await api(`/api/quotes/${id}`, { method: 'DELETE' });
      setQuotes((q) => (q ?? []).filter((x) => x.id !== id));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRemoving(null);
    }
  }

  const waiting = loading || (user && quotes === null && !error);
  const canPin = quote.trim().length > 0 && saidBy.trim().length > 0 && !saving;

  return (
    <div className="quote-page flex min-h-svh flex-col">
      <Header appName={appJson.name} />
      <Container wide className="flex flex-1 flex-col gap-4 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-6 sm:py-8">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-bold text-[#2a2118] dark:text-[#f4ead8]">The board</h2>
          <p className="text-[#4a3b2c] dark:text-[#d8c7b0]">Pin a quote, and who said it. Everyone in the family can read the board.</p>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="cork-frame">
          <div className="cork-board flex flex-col gap-5 sm:gap-6">
            <Card className="border-[#e4d3b4] bg-[#fffaf0] dark:border-[#5a4330] dark:bg-[#2a2118]">
              <CardHeader>
                <CardTitle>Add a quote</CardTitle>
                <CardDescription>Type what was said, who said it, and pick a note color.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={add} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="quote">Quote</Label>
                    <Textarea
                      id="quote"
                      className="text-base"
                      value={quote}
                      maxLength={MAX_QUOTE_LENGTH}
                      required
                      rows={3}
                      autoComplete="off"
                      placeholder="What was said?"
                      onChange={(e) => setQuote(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="said-by">Who said it</Label>
                    <Input
                      id="said-by"
                      className="text-base"
                      value={saidBy}
                      maxLength={MAX_SAID_BY_LENGTH}
                      required
                      autoComplete="off"
                      enterKeyHint="done"
                      placeholder="Who said it?"
                      onChange={(e) => setSaidBy(e.target.value)}
                    />
                  </div>
                  <fieldset className="flex flex-col gap-3">
                    <legend className="mb-2 text-sm leading-snug font-medium">Note color</legend>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {QUOTE_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className="color-swatch focus-visible:ring-ring/60 focus-visible:ring-[3px] focus-visible:outline-none"
                          data-color={c}
                          aria-label={`${COLOR_LABELS[c]} sticky note`}
                          aria-pressed={color === c}
                          onClick={() => setColor(c)}
                        />
                      ))}
                    </div>
                  </fieldset>
                  <div className="flex sm:justify-end">
                    <Button type="submit" className="w-full sm:w-auto" disabled={!canPin}>
                      {saving ? <LoaderCircle className="animate-spin" /> : <Pin />}
                      {saving ? 'Pinning…' : 'Pin quote'}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {waiting ? (
              <p className="flex items-center justify-center gap-2 py-10 text-[#3d2c1c] dark:text-[#eadcc8]">
                <LoaderCircle className="size-5 animate-spin" /> Loading…
              </p>
            ) : quotes?.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center text-[#3d2c1c] dark:text-[#eadcc8]">
                <StickyNote className="size-8" />
                <p>No quotes yet. Pin the first one above.</p>
              </div>
            ) : (
              <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {quotes?.map((item) => (
                  <li key={item.id} className="min-w-0 px-1 pt-2">
                    <article className={`sticky-note ${noteTiltClass(item.id)}`} data-color={item.color}>
                      <span className="sticky-pin" aria-hidden="true" />
                      {item.canDelete && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="absolute top-1 right-1 text-[#2a2118] hover:bg-black/10 hover:text-[#2a2118]"
                          aria-label="Remove quote"
                          disabled={removing === item.id}
                          onClick={() => remove(item.id)}
                        >
                          {removing === item.id ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
                        </Button>
                      )}
                      <p className={`sticky-quote${item.canDelete ? ' sticky-quote-owned' : ''}`}>{item.quote}</p>
                      <p className="sticky-who">— {item.saidBy}</p>
                      <p className="sticky-date">{formatDate(item.createdAt)}</p>
                    </article>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Container>
    </div>
  );
}
