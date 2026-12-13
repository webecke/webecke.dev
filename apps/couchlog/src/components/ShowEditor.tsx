/**
 * Adds a show to the shared catalog, or changes one you added. Episode counts are enough;
 * titles and special names are optional and can be added later, or filled in from TVmaze.
 */
import { Alert, AlertDescription, Button, Input, Label, Textarea } from '@webecke/ui';
import { ChevronRight, Globe, LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { fillSeasons, type WebShow } from '../../shared/tvmaze';
import { LIMITS, type Season, type Show, type ShowSummary } from '../../shared/types';
import { validateShow, type ShowInput } from '../../shared/validate';
import { api, ApiError } from '../api';
import { Poster, showPoster } from './Poster';
import { WebResults } from './WebResults';

interface Draft {
  /** TVmaze poster path, from the show or from Fill from TVmaze. */
  poster: string | null;
  title: string;
  year: string;
  counts: string;
  labels: string[];
  titles: string[];
}

function fromShow(show?: Pick<Show, 'title' | 'year' | 'seasons' | 'poster'> | null, title = ''): Draft {
  if (!show) return { poster: null, title, year: '', counts: '', labels: [], titles: [] };
  return {
    poster: show.poster,
    title: show.title,
    year: show.year ? String(show.year) : '',
    counts: show.seasons.map((s) => s.episodes.length).join(', '),
    labels: show.seasons.map((s) => s.label ?? ''),
    titles: show.seasons.map((s) => s.episodes.join('\n').replace(/\n+$/, '')),
  };
}

/** "21, 22, 22" → [21, 22, 22], or null if it isn't a list of whole numbers. */
function parseCounts(raw: string): number[] | null {
  const parts = raw.split(/[\s,]+/).filter(Boolean);
  if (!parts.length) return null;
  const n = parts.map(Number);
  return n.every((x) => Number.isInteger(x) && x >= 1 && x <= LIMITS.episodesPerSeason) && n.length <= LIMITS.seasons ? n : null;
}

function toSeasons(d: Draft, counts: number[]): Season[] {
  return counts.map((n, i) => {
    const lines = (d.titles[i] ?? '').split('\n').map((t) => t.trim());
    const s: Season = { episodes: Array.from({ length: n }, (_, k) => lines[k] ?? '') };
    if (d.labels[i]?.trim()) s.label = d.labels[i]!.trim();
    return s;
  });
}

export function ShowEditor({
  show,
  initialTitle,
  onSaved,
  onCancel,
  onUseExisting,
}: {
  show?: Show | null;
  initialTitle?: string;
  onSaved: (show: Show) => void | Promise<void>;
  onCancel: () => void;
  onUseExisting?: (s: ShowSummary) => void;
}) {
  const [d, setD] = useState<Draft>(() => fromShow(show, initialTitle));
  const [details, setDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [existing, setExisting] = useState<ShowSummary | null>(null);
  const [lookup, setLookup] = useState<string | null>(null);
  const [filling, setFilling] = useState<number | null>(null);
  const [filled, setFilled] = useState<string | null>(null);
  const counts = parseCounts(d.counts);

  function startLookup() {
    setErr(null);
    setFilled(null);
    if (!d.title.trim()) return setErr("Type the show's name first, then look it up.");
    setLookup(d.title.trim());
  }

  /** TVmaze's episode titles into the form. Nothing is saved until Save. */
  async function fill(w: WebShow) {
    setErr(null);
    setFilling(w.tvmazeId);
    try {
      const web = (await api<{ show: ShowInput }>(`/api/web/shows/${w.tvmazeId}`)).show;
      const { seasons, reshaped } = fillSeasons(counts ? toSeasons(d, counts) : [], web.seasons);
      setD(fromShow({ title: d.title.trim() || web.title, year: d.year ? Number(d.year) : web.year, seasons, poster: web.poster ?? d.poster }));
      setDetails(true);
      setLookup(null);
      const shape = `${seasons.length} season${seasons.length === 1 ? '' : 's'} (${seasons.map((s) => s.episodes.length).join(', ')} episodes)`;
      setFilled(
        reshaped && show
          ? `TVmaze lists ${shape}, so the seasons now match it. If a couch has marked episodes of this show, check them after you save.`
          : reshaped
            ? `Filled in ${shape} from TVmaze. Check it over, then add the show.`
            : `Filled in the episode titles from TVmaze. ${show ? 'Save to keep them.' : 'Check them over, then add the show.'}`,
      );
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setFilling(null);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setExisting(null);
    if (!counts) return setErr('List episodes per season as whole numbers, like 10, 12, 8.');
    const body = { title: d.title, year: d.year.trim() || null, seasons: toSeasons(d, counts), poster: d.poster };
    const checked = validateShow(body);
    if (!checked.ok) return setErr(checked.error);
    setSaving(true);
    try {
      const r = await api<{ show: Show }>(show ? `/api/shows/${encodeURIComponent(show.id)}` : '/api/shows', { method: show ? 'PUT' : 'POST', body: JSON.stringify(checked.value) });
      await onSaved(r.show);
    } catch (e) {
      setErr((e as Error).message);
      if (e instanceof ApiError && e.body.existing) setExisting(e.body.existing as ShowSummary);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="cl-card bg-card shadow-card flex flex-col gap-4 rounded-xl border p-4 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold">{show ? `Edit ${show.title}` : 'Add a show to the catalog'}</h2>
        <p className="text-muted-foreground">
          {show
            ? 'Changes here reach every couch watching this show.'
            : 'Once it\'s in, anyone on Couch Log can add it to their couch. Fill from TVmaze gets the seasons and titles for you.'}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <div className="flex flex-col gap-2">
          <Label htmlFor="s-title">Show name</Label>
          <Input id="s-title" value={d.title} maxLength={LIMITS.title} autoComplete="off" placeholder="e.g. Parks and Recreation" onChange={(e) => setD({ ...d, title: e.target.value })} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="s-year">First aired</Label>
          <Input id="s-year" value={d.year} inputMode="numeric" maxLength={4} placeholder="2009" autoComplete="off" onChange={(e) => setD({ ...d, year: e.target.value.replace(/\D/g, '') })} />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {lookup === null ? (
          <div className="flex items-center gap-3">
            {d.poster && <Poster src={showPoster(d.poster)} title={d.title} />}
            <Button type="button" variant="secondary" onClick={startLookup}>
              <Globe /> Fill from TVmaze
            </Button>
          </div>
        ) : (
          <div className="bg-muted flex flex-col gap-2 rounded-lg p-3">
            <div className="flex items-center justify-between gap-2">
              <b>Which one?</b>
              <Button type="button" variant="ghost" onClick={() => setLookup(null)}>
                Cancel
              </Button>
            </div>
            <WebResults query={lookup} action="Use" busy={filling} onPick={fill} />
          </div>
        )}
        {filled && (
          <Alert>
            <AlertDescription>{filled}</AlertDescription>
          </Alert>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="s-eps">Episodes per season</Label>
        <Input id="s-eps" value={d.counts} placeholder="6, 24, 16, 22, 22, 22, 13" inputMode="numeric" autoComplete="off" onChange={(e) => setD({ ...d, counts: e.target.value })} />
        <p className="text-muted-foreground text-sm">Separate seasons with commas, in order.</p>
      </div>

      <div className="flex flex-col gap-3">
        <button type="button" className="text-primary flex min-h-11 items-center gap-1.5 self-start font-semibold" aria-expanded={details} onClick={() => setDetails((x) => !x)}>
          <ChevronRight className={`size-4 transition-transform ${details ? 'rotate-90' : ''}`} aria-hidden />
          Episode titles and specials (optional)
        </button>
        {details &&
          (counts ? (
            counts.map((n, i) => {
              const lines = (d.titles[i] ?? '').split('\n').filter((l) => l.trim()).length;
              return (
                <div key={i} className="bg-muted flex flex-col gap-2 rounded-lg p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b>
                      Season {i + 1} · {n} episodes
                    </b>
                    <span className={`text-sm tabular-nums ${lines > n ? 'text-destructive' : 'text-muted-foreground'}`}>
                      {lines} of {n} titled{lines > n ? ' (extra lines are left out)' : ''}
                    </span>
                  </div>
                  <Input
                    aria-label={`Season ${i + 1} special name`}
                    placeholder="Special's name (leave empty for a season)"
                    value={d.labels[i] ?? ''}
                    maxLength={LIMITS.seasonLabel}
                    onChange={(e) => {
                      const labels = [...d.labels];
                      labels[i] = e.target.value;
                      setD({ ...d, labels });
                    }}
                  />
                  <Textarea
                    aria-label={`Season ${i + 1} episode titles, one per line`}
                    placeholder="Episode titles, one per line"
                    rows={4}
                    value={d.titles[i] ?? ''}
                    onChange={(e) => {
                      const titles = [...d.titles];
                      titles[i] = e.target.value;
                      setD({ ...d, titles });
                    }}
                  />
                </div>
              );
            })
          ) : (
            <p className="text-muted-foreground text-sm">Fill in the episodes per season first.</p>
          ))}
      </div>

      {err && (
        <Alert variant="destructive" className="flex flex-col items-start gap-2">
          <span>{err}</span>
          {existing && onUseExisting && (
            <Button type="button" variant="outline" onClick={() => onUseExisting(existing)}>
              Add {existing.title}
              {existing.year ? ` (${existing.year})` : ''} instead
            </Button>
          )}
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>
          {saving && <LoaderCircle className="animate-spin" />}
          {show ? 'Save changes' : 'Add show'}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
