/**
 * One request: the conversation with the bot as a terminal log, screenshots in line
 * (the bot's on their own, a person's under the message they came with), the pull
 * request, and the builder's buttons (reply, Ship it, close). Admins can write on
 * anyone's request and close it too, but only the person who asked can ship. Each
 * message shows who wrote it; an admin's is marked (admin).
 * Checks for news every 8 seconds while the page is on screen.
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Alert, Button, Dialog, Label, Textarea } from '@webecke/ui';
import { ExternalLink, LoaderCircle, Rocket, X } from 'lucide-react';
import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { isClosed, MAX_MESSAGE, prUrl, type Message, type ProgressNote, type RequestDetail, type Screenshot } from '../../shared/build';
import { Attachments, useAttachments } from '../components/Attachments';
import { StatusTrack } from '../components/StatusTrack';
import { api } from '../api';
import { threadKey } from '../keys';
import { Link } from '../router';
import { withScreenshots } from '../screenshots';
import { ago, botActive, closedLine, STATUS_LABEL, statusClass, targetLabel, turnLine, turnOf } from '../status';
import { useNow, usePolling } from '../usePolling';

type Entry =
  | { kind: 'message'; at: string; message: Message }
  | { kind: 'shot'; at: string; shot: Screenshot }
  | { kind: 'progress'; at: string; note: ProgressNote };

export function Thread({ id }: { id: string }) {
  const { data, setData, error, refresh } = usePolling(() => api<RequestDetail>(`/api/requests/${id}`), 8_000, threadKey(id));
  const now = useNow();
  const latest = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<'send' | 'ship' | 'close' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const shots = useAttachments();
  const { user } = useUser();
  const owner = data && !data.mine ? data.request.userId : null;
  const closer = data?.request.closedBy && data.request.closedBy !== user?.id ? data.request.closedBy : null;
  // Everyone named on the page: the asker, whoever closed it, and whoever wrote in it.
  const writers = (data?.messages ?? []).map((m) => m.userId).filter((p) => p !== null && p !== user?.id);
  const { people } = usePeople([...new Set([owner, closer, ...writers].filter((p): p is string => p !== null))]);

  if (!data) {
    return error ? (
      <div className="flex flex-col gap-4">
        <Alert variant="destructive">ERROR: {error}</Alert>
        <BackLink />
      </div>
    ) : (
      <p className="text-muted-foreground py-10">loading<span className="cursor" aria-hidden="true" /></p>
    );
  }

  // Older pages of the API had no progress; treat a missing list as empty.
  const { request, messages, screenshots, mine } = data;
  const progress = data.progress ?? [];
  const closed = isClosed(request.status);
  // The asker can close their own; an admin can close anyone's without shipping it.
  const isAdmin = user?.role === 'admin';
  const canClose = !closed && (mine || isAdmin);
  // The asker can write; so can an admin, on anyone's. Their message doesn't change Ship it.
  const canWrite = !closed && (mine || isAdmin);
  const ownerName = people[request.userId]?.name.split(' ')[0];
  const line =
    request.status === 'cancelled'
      ? closedLine(request, user?.id, request.closedBy ? people[request.closedBy]?.name.split(' ')[0] : undefined)
      : turnLine(request, mine);
  const firstName = (id: string) => people[id]?.name.split(' ')[0].toLowerCase();
  const asker = mine ? 'you' : (firstName(request.userId) ?? 'builder');
  /** Who wrote a message, as the log shows it: bot, you, the asker, or an admin (marked). */
  const sender = (m: Message) => {
    if (m.author === 'bot') return 'bot';
    if (m.userId !== null && m.userId === user?.id) return 'you';
    if (m.userId === null || m.userId === request.userId) return asker;
    return `${firstName(m.userId) ?? 'someone'} (admin)`;
  };
  // A person's screenshots show under their message; the bot's stand on their own.
  const shotsOf = (messageId: string) => screenshots.filter((s) => s.messageId === messageId);
  const entries: Entry[] = [
    ...messages.map((m): Entry => ({ kind: 'message', at: m.createdAt, message: m })),
    ...screenshots.filter((s) => !s.messageId).map((s): Entry => ({ kind: 'shot', at: s.createdAt, shot: s })),
    ...progress.map((p): Entry => ({ kind: 'progress', at: p.createdAt, note: p })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const active = botActive(request.status, request.botTurn);
  const lastNote = progress.at(-1);
  // The newest note shows by the cursor while the bot is busy, so it isn't in the log twice.
  const live = active && lastNote && entries.at(-1)?.kind === 'progress' ? lastNote : null;

  async function act(kind: 'send' | 'ship' | 'close', run: () => Promise<void>) {
    setActionError(null);
    setBusy(kind);
    try {
      await run();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  // The reply shows in the log straight away, and the turn goes to the bot, as the server
  // will have it; if sending fails, the text goes back in the box. With screenshots, the
  // reply stays in the box, spinner on, until they're uploaded, and clears once they are.
  const send = (e?: FormEvent) => {
    e?.preventDefault();
    const body = draft.trim();
    if ((!body && !shots.items.length) || busy || shots.preparing) return;
    if (shots.items.length) {
      void act('send', async () => {
        await api(`/api/requests/${id}/messages`, { method: 'POST', body: withScreenshots({ body }, shots.blobs) });
        setDraft('');
        shots.clear();
        await refresh();
      });
      return;
    }
    const before = data;
    const pending: Message = { id: `sending-${Date.now()}`, author: 'person', userId: user?.id ?? null, body, createdAt: new Date().toISOString() };
    setDraft('');
    // Only the asker's own message takes back Ship it; an admin's leaves it as it was.
    setData({
      ...data,
      request: { ...data.request, botTurn: true, status: mine && data.request.status === 'shipping' ? 'review' : data.request.status },
      messages: [...data.messages, pending],
    });
    void act('send', async () => {
      try {
        await api(`/api/requests/${id}/messages`, { method: 'POST', body: JSON.stringify({ body }) });
      } catch (err) {
        setData(before);
        setDraft((typed) => typed || body);
        throw err;
      }
      await refresh();
    });
  };
  // Ctrl/Cmd+Enter sends; plain Enter makes a new line, as people expect in a big box.
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send();
  };
  // Said above the box before sending, since sending can't be taken back.
  const replyNote = !mine
    ? `${ownerName ?? 'The builder'} and the bot see this with your name. It doesn’t change their Ship it.`
    : request.status === 'shipping'
      ? 'It’s shipping. Sending a message takes back your Ship it, and the bot stops until you say it again.'
      : null;
  const ship = () => act('ship', async () => setData(await api<RequestDetail>(`/api/requests/${id}/ship`, { method: 'POST' })));
  const close = () =>
    act('close', async () => {
      try {
        setData(await api<RequestDetail>(`/api/requests/${id}/close`, { method: 'POST' }));
      } finally {
        setConfirmClose(false);
      }
    });

  return (
    <>
      <BackLink />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <p className="text-muted-foreground text-sm">
              {targetLabel(request.target, __BUILDER_APPS__)} · started {ago(request.createdAt, now)}
              {!mine && <> · {people[request.userId]?.name ?? 'Someone'}’s request</>}
            </p>
            <h2 className="text-2xl font-bold break-words">{request.title}</h2>
            {/* On phones the status card is at the bottom, by the reply box; show where it is here too. */}
            <div className="mt-1 flex flex-col gap-1 lg:hidden">
              <StatusTrack status={request.status} compact />
              <span className={`text-sm ${turnOf(request) === 'you' ? 'amber' : 'text-muted-foreground'}`}>{line}</span>
            </div>
            {entries.length > 4 && (
              <button
                type="button"
                onClick={() => latest.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-ring min-h-11 self-start rounded-sm text-sm underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none"
              >
                jump to latest ↓
              </button>
            )}
          </div>

          <ol className="flex flex-col gap-4" aria-label="Conversation">
            {entries.map((e) =>
              e.kind === 'progress' ? (
                e.note === live ? null : (
                  <li key={e.note.id} className="text-muted-foreground flex gap-2 text-sm">
                    <span aria-hidden="true">·</span>
                    <span className="break-words">
                      {e.note.body} <span className="opacity-60">{ago(e.note.createdAt, now)}</span>
                    </span>
                  </li>
                )
              ) : e.kind === 'message' ? (
                <li key={e.message.id} className="flex flex-col gap-1">
                  <span className={`text-sm ${e.message.author === 'bot' ? 'amber' : 'text-muted-foreground'}`}>
                    {sender(e.message)}&gt; <span className="text-muted-foreground">{ago(e.message.createdAt, now)}</span>
                  </span>
                  {e.message.body && <p className="border-border border-l-2 pl-3 break-words whitespace-pre-wrap">{e.message.body}</p>}
                  {shotsOf(e.message.id).length > 0 && (
                    <ul className="border-border flex flex-wrap gap-2 border-l-2 pl-3" aria-label="Screenshots sent with this message">
                      {shotsOf(e.message.id).map((s, i) => (
                        <li key={s.id}>
                          <a
                            href={`/api/requests/${id}/screenshots/${s.id}`}
                            target="_blank"
                            rel="noopener"
                            aria-label={`Open screenshot ${i + 1} full size`}
                            className="focus-visible:ring-ring block rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                          >
                            <img
                              src={`/api/requests/${id}/screenshots/${s.id}`}
                              alt={`Screenshot ${i + 1} from ${asker}`}
                              loading="lazy"
                              className="border-border max-h-72 w-auto max-w-full rounded-sm border sm:max-h-96"
                            />
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ) : (
                <li key={e.shot.id} className="flex flex-col gap-2">
                  <span className="amber text-sm">
                    bot&gt; screenshot <span className="text-muted-foreground">{ago(e.shot.createdAt, now)}</span>
                  </span>
                  <figure className="border-border bg-card flex flex-col gap-2 rounded-md border p-2">
                    <a
                      href={`/api/requests/${id}/screenshots/${e.shot.id}`}
                      target="_blank"
                      rel="noopener"
                      aria-label={`Open screenshot full size${e.shot.caption ? `: ${e.shot.caption}` : ''}`}
                      className="focus-visible:ring-ring rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <img
                        src={`/api/requests/${id}/screenshots/${e.shot.id}`}
                        alt={e.shot.caption || 'Screenshot from the bot'}
                        loading="lazy"
                        className="mx-auto max-h-[70svh] w-auto max-w-full rounded-sm"
                      />
                    </a>
                    {e.shot.caption && <figcaption className="text-muted-foreground px-1 text-sm">{e.shot.caption}</figcaption>}
                  </figure>
                </li>
              ),
            )}
            {active && (
              // Read out when the bot says what it's doing next.
              <li className="amber text-sm" aria-live="polite">
                bot&gt;{' '}
                {live ? (
                  <>
                    <span className="text-foreground break-words">{live.body}</span> <span className="text-muted-foreground">{ago(live.createdAt, now)}</span>{' '}
                  </>
                ) : null}
                <span className="cursor" aria-label={live ? undefined : 'The bot is on it'} aria-hidden={live ? true : undefined} />
              </li>
            )}
          </ol>
          <div ref={latest} />

          {actionError && <Alert variant="destructive">ERROR: {actionError}</Alert>}
          {error && <Alert variant="destructive">Lost the connection: {error}. Trying again…</Alert>}

          {canWrite && (
            <form onSubmit={send} className="flex flex-col gap-2" {...shots.dropProps}>
              <Label htmlFor="reply">{mine ? 'reply' : 'reply as admin'}</Label>
              {replyNote && (
                <p id="reply-note" className={`text-sm ${mine ? 'amber' : 'text-muted-foreground'}`}>
                  {replyNote}
                </p>
              )}
              <Textarea
                id="reply"
                rows={3}
                value={draft}
                maxLength={MAX_MESSAGE}
                aria-describedby={replyNote ? 'reply-note' : undefined}
                placeholder={
                  !mine
                    ? `Tell the bot something, or say something to ${ownerName ?? 'the builder'}.`
                    : request.status === 'review'
                      ? 'What should change? Or Ship it if it’s right.'
                      : 'Answer the bot, or add something.'
                }
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKey}
                onPaste={shots.onPaste}
              />
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <Attachments state={shots} disabled={busy !== null} />
                <Button type="submit" className="self-end sm:self-start" disabled={(!draft.trim() && !shots.items.length) || shots.preparing || busy !== null}>
                  {busy === 'send' && <LoaderCircle className="animate-spin" />}
                  send
                </Button>
              </div>
            </form>
          )}
        </div>

        <aside className="bg-card shadow-card flex flex-col gap-4 rounded-md border p-4 lg:sticky lg:top-20" aria-label="Status">
          <div className="flex flex-col gap-1">
            <span className={`text-lg ${statusClass(request.status)}`}>[{STATUS_LABEL[request.status]}]</span>
            <p className={`text-sm ${turnOf(request) === 'you' ? 'amber' : 'text-muted-foreground'}`}>{line}</p>
          </div>
          <StatusTrack status={request.status} />
          {request.prNumber !== null && (
            <a
              href={prUrl(request.prNumber)}
              target="_blank"
              rel="noopener"
              className="focus-visible:ring-ring inline-flex items-center gap-2 self-start rounded-sm py-2 underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none"
            >
              pull request #{request.prNumber} <ExternalLink className="size-4" />
            </a>
          )}
          {mine && request.status === 'review' && (
            <Button onClick={() => void ship()} disabled={busy !== null}>
              {busy === 'ship' ? <LoaderCircle className="animate-spin" /> : <Rocket />}
              ship it
            </Button>
          )}
          {canClose && (
            <Button variant="outline" onClick={() => setConfirmClose(true)} disabled={busy !== null}>
              <X /> close without shipping
            </Button>
          )}
        </aside>
      </div>

      <Dialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        title="Close without shipping?"
        description={closeWarning(request, mine ? null : (ownerName ?? 'the builder'))}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmClose(false)}>
              keep it open
            </Button>
            <Button variant="destructive" onClick={() => void close()} disabled={busy !== null}>
              {busy === 'close' && <LoaderCircle className="animate-spin" />}
              close request
            </Button>
          </>
        }
      />
    </>
  );
}

/** What closing does to this request, said before it happens. `forName`: an admin closing someone else's. */
function closeWarning(r: RequestDetail['request'], forName: string | null): string {
  const parts: string[] = [];
  if (r.status === 'shipping') parts.push('It’s shipping, so the bot may already be merging it. If it already merged, the change still goes live.');
  parts.push(
    r.prNumber !== null
      ? `The bot closes pull request #${r.prNumber} without merging it, and deletes its branch.`
      : r.branch !== null || (r.botTurn && r.status !== 'queued')
        ? 'The bot stops and deletes anything it started. Nothing gets merged.'
        : 'Nothing gets merged.',
  );
  if (forName) parts.push(`This closes it for ${forName}, who sees who closed it.`);
  parts.push('You can’t reopen it; start a new request instead.');
  return parts.join(' ');
}

function BackLink() {
  return (
    <Link href="/" className="text-muted-foreground hover:text-foreground focus-visible:ring-ring self-start rounded-sm py-2 focus-visible:ring-2 focus-visible:outline-none">
      &lt; cd ..
    </Link>
  );
}
