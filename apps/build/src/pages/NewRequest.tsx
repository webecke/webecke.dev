/** A new request: which app (or a new one), a name, what to build, and screenshots if they help. */
import { Alert, Button, Card, CardContent, Input, Label, NativeSelect, Textarea } from '@webecke/ui';
import { LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { MAX_MESSAGE, MAX_TITLE, NEW_APP, WEEKLY_REQUESTS } from '../../shared/build';
import { api } from '../api';
import { Attachments, useAttachments } from '../components/Attachments';
import { Link, navigate } from '../router';
import { withScreenshots } from '../screenshots';

export function NewRequest() {
  const apps = __BUILDER_APPS__;
  const [target, setTarget] = useState(apps[0]?.slug ?? NEW_APP);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shots = useAttachments();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const { id } = await api<{ id: string }>('/api/requests', { method: 'POST', body: withScreenshots({ target, title, body }, shots.blobs) });
      navigate(`/r/${id}`, true);
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold">&gt; new request</h2>
        <p className="text-muted-foreground">
          Say what you want like you’d tell a friend who codes. The bot reads it, asks if anything’s unclear, and says no to anything it isn’t allowed to
          change. Up to {WEEKLY_REQUESTS} a week.
        </p>
      </div>

      {error && <Alert variant="destructive">ERROR: {error}</Alert>}

      <Card>
        <CardContent>
          <form onSubmit={submit} className="flex flex-col gap-5" {...shots.dropProps}>
            <div className="flex flex-col gap-2">
              <Label htmlFor="target">app</Label>
              <NativeSelect id="target" value={target} onChange={(e) => setTarget(e.target.value)} className="w-full sm:w-auto">
                {apps.map((a) => (
                  <option key={a.slug} value={a.slug}>
                    {a.name}
                  </option>
                ))}
                <option value={NEW_APP}>A new app</option>
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="title">name it</Label>
              <Input
                id="title"
                value={title}
                maxLength={MAX_TITLE}
                autoComplete="off"
                placeholder={target === NEW_APP ? 'A chore chart for the cousins' : 'Add a timer to each round'}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="body">what should it do?</Label>
              <Textarea
                id="body"
                value={body}
                maxLength={MAX_MESSAGE}
                rows={7}
                placeholder="Who it’s for, what they do with it, and what it should look like. Don’t put anyone’s private details here."
                onChange={(e) => setBody(e.target.value)}
                onPaste={shots.onPaste}
              />
            </div>
            <Attachments state={shots} disabled={saving} />
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Link href="/" className="text-muted-foreground hover:text-foreground focus-visible:ring-ring self-center rounded-sm px-3 py-2 focus-visible:ring-2 focus-visible:outline-none">
                cancel
              </Link>
              <Button type="submit" disabled={saving || shots.preparing || !title.trim() || !body.trim()}>
                {saving && <LoaderCircle className="animate-spin" />}
                send to the bot
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
