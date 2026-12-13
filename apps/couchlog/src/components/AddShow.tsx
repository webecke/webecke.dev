/**
 * Adding a show to the couch: search the shared catalog first (someone may have loaded it
 * already, episode titles and all). If it isn't there, look it up on TVmaze and add it in
 * one tap, or type it in.
 */
import { Alert, AlertDescription, Button, cn, Input, Label, Textarea } from '@webecke/ui';
import { Check, Globe, LoaderCircle, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { WebShow } from '../../shared/tvmaze';
import { PALETTE, type ShowSummary } from '../../shared/types';
import { api } from '../api';
import type { Actions } from '../lib/useCouchLog';
import { largeShowPoster, showPoster } from './Poster';
import { ColorPicker } from './ColorPicker';
import { PosterZoom } from './PosterZoom';
import { ShowEditor } from './ShowEditor';
import { WebResults } from './WebResults';

export function AddShow({
  first,
  onCouch,
  showCount,
  actions,
  onAdded,
  onCancel,
  toast,
  queued = false,
}: {
  first: boolean;
  onCouch: Set<string>;
  showCount: number;
  actions: Actions;
  onAdded: (showId: string) => void;
  onCancel?: () => void;
  toast: (m: string) => void;
  /** Put it on the couch's watchlist instead of starting it */
  queued?: boolean;
}) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<ShowSummary[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [color, setColor] = useState<string>(PALETTE[showCount % PALETTE.length]!.c);
  const [adding, setAdding] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [web, setWeb] = useState<string | null>(null);
  const [addingWeb, setAddingWeb] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    setWeb(null);
    setSearching(true);
    const t = setTimeout(() => {
      api<{ shows: ShowSummary[] }>(`/api/shows?q=${encodeURIComponent(q.trim())}`)
        .then((r) => live && (setResults(r.shows), setErr(null)))
        .catch((e: Error) => live && setErr(e.message))
        .finally(() => live && setSearching(false));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  async function add(s: { id: string; title: string }) {
    setAdding(s.id);
    const ok = await actions.addShow(s.id, color, queued);
    setAdding(null);
    if (ok) {
      toast(queued ? `${s.title} is on the watchlist` : `${s.title} added. Happy watching!`);
      onAdded(s.id);
    }
  }

  /** A TVmaze show: into the catalog if it isn't there yet, then onto the couch. */
  async function addWeb(w: WebShow) {
    setErr(null);
    setAddingWeb(w.tvmazeId);
    try {
      const showId = w.showId ?? (await api<{ show: ShowSummary }>(`/api/web/shows/${w.tvmazeId}`, { method: 'POST' })).show.id;
      if (await actions.addShow(showId, color, queued)) {
        toast(queued ? `${w.title} is on the watchlist, episode titles and all` : `${w.title} added, episode titles and all. Happy watching!`);
        onAdded(showId);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setAddingWeb(null);
    }
  }

  if (creating) {
    return <ShowEditor initialTitle={q.trim()} onCancel={() => setCreating(false)} onSaved={(show) => add(show)} onUseExisting={(s) => add(s)} />;
  }
  if (importing) return <ImportBackup actions={actions} toast={toast} onDone={() => setImporting(false)} />;

  return (
    <section className="cl-card bg-card shadow-card flex flex-col gap-4 rounded-xl border p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold">{queued ? 'Add a show to the watchlist' : first ? 'Start your first show' : 'Add a show'}</h2>
        <p className="text-muted-foreground">
          {queued
            ? 'It waits on the watchlist until you start it.'
            : first
              ? "Nothing's on this couch yet. Find a show, add it, then tap episodes as you watch them."
              : 'Find it in the catalog everyone shares, or add it if no one has yet.'}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="q">Find a show</Label>
        <div className="relative">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2" aria-hidden />
          <Input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Gilmore Girls" autoComplete="off" enterKeyHint="search" className="pl-10" autoFocus />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">Color on this couch</span>
        <ColorPicker value={color} onChange={setColor} />
      </div>

      {err && (
        <Alert variant="destructive">
          <AlertDescription>{err}</AlertDescription>
        </Alert>
      )}
      <div aria-live="polite" className="flex flex-col gap-2">
        {results === null ? (
          <p className="text-muted-foreground flex items-center gap-2 py-4">
            <LoaderCircle className="size-5 animate-spin" /> Looking…
          </p>
        ) : results.length === 0 ? (
          <p className="text-muted-foreground py-2">{q.trim() ? `No one has added “${q.trim()}” yet.` : 'The catalog is empty so far.'}</p>
        ) : (
          <>
            {!q.trim() && <p className="text-muted-foreground text-sm">Popular on Couch Log</p>}
            <ul className="flex flex-col gap-2">
              {results.map((s) => {
                const here = onCouch.has(s.id);
                const detail = [s.year, `${s.seasonCount} season${s.seasonCount === 1 ? '' : 's'}`, `${s.episodeCount} episodes`].filter(Boolean).join(' · ');
                // The row's button, also under the big poster (full width there, closing it first).
                const button = (big: boolean, close?: () => void) =>
                  here ? (
                    <span className={cn('text-muted-foreground flex items-center gap-1 px-2 text-sm', big && 'min-h-11 justify-center')}>
                      <Check className="size-4" /> On this couch
                    </span>
                  ) : (
                    <Button
                      variant={big ? 'default' : 'outline'}
                      className={cn(big && 'w-full')}
                      onClick={() => {
                        close?.();
                        add(s);
                      }}
                      disabled={adding !== null}
                      aria-label={`Add ${s.title}${s.year ? ` (${s.year})` : ''}`}
                    >
                      {adding === s.id ? <LoaderCircle className="animate-spin" /> : <Plus />} Add
                    </Button>
                  );
                return (
                  <li key={s.id} className="flex items-center gap-3 rounded-lg border p-2">
                    <PosterZoom src={showPoster(s.poster)} large={largeShowPoster(s.poster)} title={s.title} detail={detail} action={(close) => button(true, close)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{s.title}</p>
                      <p className="text-muted-foreground text-sm tabular-nums">{detail}</p>
                    </div>
                    {button(false)}
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {searching && results !== null && <span className="sr-only">Searching…</span>}
      </div>

      {q.trim() &&
        (web === null ? (
          <Button variant="secondary" className="self-start" onClick={() => setWeb(q.trim())}>
            <Globe /> Look up “{q.trim()}” online
          </Button>
        ) : (
          <div className="flex flex-col gap-2 border-t pt-4">
            <p className="font-semibold">On TVmaze</p>
            <WebResults query={web} action="Add" busy={addingWeb} onPick={addWeb} done={(s) => (s.showId && onCouch.has(s.showId) ? 'On this couch' : null)} />
          </div>
        ))}

      <div className="flex flex-col gap-2 border-t pt-4">
        <p className="text-muted-foreground">Can't find it?</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setCreating(true)}>
            <Plus /> Type in a show by hand
          </Button>
          {onCancel && (
            <Button variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
        {!queued && (
          <button type="button" className="text-muted-foreground min-h-11 self-start text-sm underline underline-offset-4" onClick={() => setImporting(true)}>
            Moving from the first Couch Log? Bring over a backup
          </button>
        )}
      </div>
    </section>
  );
}

function ImportBackup({ actions, toast, onDone }: { actions: Actions; toast: (m: string) => void; onDone: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setErr(null);
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return setErr("That isn't a backup. Paste the whole thing, starting with {.");
    }
    setBusy(true);
    try {
      const names = await actions.importBackup(data);
      toast(`Brought over ${names.join(', ')}`);
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="cl-card bg-card shadow-card flex flex-col gap-4 rounded-xl border p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold">Bring over a backup</h2>
        <p className="text-muted-foreground">Paste the first Couch Log's shows backup. Each show lands on this couch with its progress and Watch Plan.</p>
      </div>
      <Textarea aria-label="Backup" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder='{ "gilmore-girls": { "title": "Gilmore Girls", … } }' className="font-mono" />
      {err && (
        <Alert variant="destructive">
          <AlertDescription>{err}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={go} disabled={busy || !text.trim()}>
          {busy && <LoaderCircle className="animate-spin" />} Bring it over
        </Button>
        <Button variant="outline" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </section>
  );
}
