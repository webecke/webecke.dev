/**
 * The page. The example keeps each person's own notes: replace it with your app.
 * Who's signed in comes from useUser(); this app is family-only (app.json), so the
 * gate has already signed everyone in.
 *
 * Built for phones first: one column, full-width controls on small screens, nothing
 * that needs hover. Check it at 375px wide before anything else.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Container, Input, Label } from '@webecke/ui';
import { LoaderCircle, NotebookPen, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import appJson from '../app.json';
import { MAX_NOTE_LENGTH, type Note } from '../shared/notes';
import { api } from './api';
import { Header } from './components/Header';

export function App() {
  const { user, loading } = useUser();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    api<{ notes: Note[] }>('/api/notes')
      .then((r) => setNotes(r.notes))
      .catch((e: Error) => setError(e.message));
  }, [user]);

  async function add(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const { note } = await api<{ note: Note }>('/api/notes', { method: 'POST', body: JSON.stringify({ body: draft }) });
      setNotes((n) => [note, ...(n ?? [])]);
      setDraft('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    setError(null);
    try {
      await api(`/api/notes/${id}`, { method: 'DELETE' });
      setNotes((n) => (n ?? []).filter((x) => x.id !== id));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const waiting = loading || (user && notes === null && !error);

  return (
    <div className="flex min-h-svh flex-col">
      <Header appName={appJson.name} />
      <Container className="flex flex-1 flex-col gap-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-6 sm:py-10">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-bold">Your notes</h2>
          <p className="text-muted-foreground">Only you can see them{user ? `, ${user.name.split(' ')[0]}` : ''}.</p>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Add a note</CardTitle>
            <CardDescription>Saved in this app’s own database.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={add} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex flex-1 flex-col gap-2">
                <Label htmlFor="note">Note</Label>
                <Input id="note" value={draft} maxLength={MAX_NOTE_LENGTH} enterKeyHint="done" autoComplete="off" onChange={(e) => setDraft(e.target.value)} placeholder="Something to remember" />
              </div>
              <Button type="submit" className="w-full sm:w-auto" disabled={!draft.trim() || saving}>
                {saving && <LoaderCircle className="animate-spin" />}
                Save
              </Button>
            </form>
          </CardContent>
        </Card>

        {waiting ? (
          <p className="text-muted-foreground flex items-center justify-center gap-2 py-10">
            <LoaderCircle className="size-5 animate-spin" /> Loading…
          </p>
        ) : notes?.length === 0 ? (
          <div className="text-muted-foreground flex flex-col items-center gap-2 py-10 text-center">
            <NotebookPen className="size-8" />
            <p>No notes yet. Add your first one above.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {notes?.map((n) => (
              <li key={n.id} className="bg-card shadow-card flex items-center gap-2 rounded-lg border py-1 pr-1 pl-4">
                <p className="flex-1 py-2 break-words">{n.body}</p>
                <Button variant="ghost" size="icon" aria-label="Delete note" onClick={() => remove(n.id)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Container>
    </div>
  );
}
