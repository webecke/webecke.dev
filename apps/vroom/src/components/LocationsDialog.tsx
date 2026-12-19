/**
 * Import station locations: a spreadsheet of station names and where they are, for
 * stations that don't know yet (ones imported with fill-ups). The phone reads the file
 * (shared/importLocations.ts) and shows which stations it places before anything saves.
 * A station that already has a location keeps it. Needs a connection.
 */
import { Alert, AlertDescription, Button, Dialog, Label, Textarea, buttonVariants, cn } from '@webecke/ui';
import { CircleAlert, FileUp, LoaderCircle, MapPin } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CsvSkipped } from '../../shared/importCsv';
import { planLocations, readLocations, type LocationRow } from '../../shared/importLocations';
import type { Station } from '../../shared/types';
import type { Vroom } from '../lib/useVroom';

type Read = { rows: LocationRow[]; skipped: CsvSkipped[] };

const mapLink = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

export function LocationsDialog({ vroom, stations, open, onClose, onDone }: { vroom: Vroom; stations: Station[]; open: boolean; onClose: () => void; onDone: (message: string) => void }) {
  const [pasted, setPasted] = useState('');
  const [read, setRead] = useState<Read | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPasted('');
    setRead(null);
    setError(null);
  }, [open]);

  function take(text: string) {
    const r = readLocations(text);
    if (!r.ok) return setError(r.error);
    if (!r.rows.length) return setError(`Vroom couldn’t read any of those rows. ${r.skipped[0] ? `Row ${r.skipped[0].line}: ${r.skipped[0].reason}.` : ''}`);
    setError(null);
    setRead({ rows: r.rows, skipped: r.skipped });
  }

  async function pickFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 1024 * 1024) return setError('That file is too big. Export just the stations as CSV.');
    take(await file.text());
  }

  const plan = useMemo(() => (read ? planLocations(read.rows, stations) : null), [read, stations]);
  const count = plan?.input.locations.length ?? 0;
  const toPlace = plan?.matches.filter((m) => m.place.length) ?? [];
  const already = plan?.matches.filter((m) => !m.place.length) ?? [];
  const left = [...(read?.skipped ?? []), ...(plan?.unmatched ?? [])].sort((a, b) => a.line - b.line);
  const offline = vroom.connection !== 'online';

  async function save() {
    if (!plan || !count) return;
    setBusy(true);
    setError(null);
    try {
      const n = await vroom.placeStations(plan.input);
      onDone(`Placed ${n} station${n === 1 ? '' : 's'} on the map.`);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={read ? 'Check the locations' : 'Import station locations'} description={read ? undefined : 'Tell Vroom where your gas stations are, so it can pick the one you’re at.'}>
      {!read ? (
        <div className="flex flex-col gap-4">
          <p className="text-muted-foreground text-sm">
            Save a spreadsheet as CSV with a <strong className="text-foreground">Station</strong> column, named as in Vroom, and either <strong className="text-foreground">Latitude</strong> and <strong className="text-foreground">Longitude</strong> or a <strong className="text-foreground">Location</strong> column with a Google Maps link. Only stations that don’t have a location yet get one.
          </p>
          <label className={cn(buttonVariants({ size: 'lg' }), 'has-[:focus-visible]:ring-ring/40 cursor-pointer has-[:focus-visible]:ring-3')}>
            <FileUp /> Choose a CSV file
            <input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values" className="sr-only" onChange={(e) => void pickFile(e.target.files?.[0])} />
          </label>
          <div className="flex flex-col gap-2">
            <Label htmlFor="locations-paste">Or paste the rows, with the header</Label>
            <Textarea id="locations-paste" rows={4} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={'Station, Latitude, Longitude\nOrem Costco, 40.29671, -111.69411'} className="font-mono text-sm" />
            <Button type="button" variant="outline" disabled={!pasted.trim()} onClick={() => take(pasted)}>
              Read these rows
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="font-heading text-lg font-bold">
            {count} station{count === 1 ? '' : 's'} to place
          </p>

          {toPlace.length > 0 && (
            <ul className="flex flex-col gap-2">
              {toPlace.map((m) => (
                <li key={m.row.line} className="bg-card shadow-card flex items-center gap-3 rounded-lg border px-3 py-2">
                  <MapPin className="text-muted-foreground size-5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold break-words">{m.row.name}</p>
                    <p className="text-muted-foreground text-sm tabular-nums">
                      {+m.row.lat.toFixed(5)}, {+m.row.lng.toFixed(5)}
                      {m.place.length > 1 ? ` · ${m.place.length} stations by this name` : ''}
                    </p>
                  </div>
                  <a href={mapLink(m.row.lat, m.row.lng)} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: 'ghost' }), 'shrink-0')} aria-label={`Check ${m.row.name} on a map`}>
                    Map
                  </a>
                </li>
              ))}
            </ul>
          )}

          {already.length > 0 && (
            <p className="text-muted-foreground text-sm">
              {already.length} already {already.length === 1 ? 'has a location' : 'have locations'}, which {already.length === 1 ? 'stays' : 'stay'} as {already.length === 1 ? 'it is' : 'they are'}: {already.map((m) => m.row.name).join(', ')}.
            </p>
          )}

          {left.length > 0 && (
            <details className="bg-muted rounded-lg px-3 py-2">
              <summary className="min-h-11 cursor-pointer content-center font-semibold">
                {left.length} row{left.length === 1 ? '' : 's'} left out
              </summary>
              <ul className="flex flex-col gap-2 pb-2 text-sm">
                {left.map((s) => (
                  <li key={`${s.line}-${s.reason}`}>
                    <span className="font-semibold">
                      Row {s.line}: {s.reason}
                    </span>
                    <br />
                    <span className="text-muted-foreground break-words">{s.text}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {offline && (
            <Alert>
              <CircleAlert />
              <AlertDescription>Saving needs a connection. Try again when you’re back online.</AlertDescription>
            </Alert>
          )}
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <Button size="lg" onClick={save} disabled={!count || busy || offline}>
            {busy && <LoaderCircle className="animate-spin" />} Save {count} location{count === 1 ? '' : 's'}
          </Button>
          <Button variant="ghost" className="self-center" onClick={() => setRead(null)} disabled={busy}>
            Choose another file
          </Button>
        </div>
      )}
    </Dialog>
  );
}
