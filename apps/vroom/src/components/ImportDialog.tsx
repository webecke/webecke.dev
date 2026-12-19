/**
 * Import fill-ups from a spreadsheet: pick a CSV (or paste the rows), check what Vroom
 * found, sort out the station names, then save it all at once. Needs a connection.
 *
 * Reading the file happens here on the phone (shared/importCsv.ts), so nothing is sent
 * until the person taps Import.
 */
import { Alert, AlertDescription, Button, Dialog, Input, Label, NativeSelect, Textarea, buttonVariants, cn } from '@webecke/ui';
import { CircleAlert, FileUp, LoaderCircle, MapPin } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { defaultChoice, groupStations, planImport, readFillUps, stationsUsedBefore, type CsvFillUp, type CsvSkipped, type StationChoice, type StationGroup } from '../../shared/importCsv';
import type { Car, Station } from '../../shared/types';
import { MAX_STATION_NAME } from '../../shared/validate';
import { day } from '../lib/format';
import type { Vroom } from '../lib/useVroom';

type Read = { rows: CsvFillUp[]; skipped: CsvSkipped[]; groups: StationGroup[] };

const NEW = 'new';
const NONE = 'none';

/** A choice as one <select> value: "new", "none", "existing:<id>" or "same:<key>". */
const toValue = (c: StationChoice) => (c.kind === 'existing' ? `existing:${c.stationId}` : c.kind === 'same' ? `same:${c.key}` : c.kind);

export function ImportDialog({ vroom, car, stations, open, onClose, onDone }: { vroom: Vroom; car: Car; stations: Station[]; open: boolean; onClose: () => void; onDone: (message: string) => void }) {
  const [pasted, setPasted] = useState('');
  const [read, setRead] = useState<Read | null>(null);
  const [choices, setChoices] = useState<Map<string, StationChoice>>(new Map());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof planImport>> | null>(null);

  useEffect(() => {
    if (!open) return;
    setPasted('');
    setRead(null);
    setChoices(new Map());
    setError(null);
    setPlan(null);
  }, [open]);

  async function take(text: string) {
    const r = readFillUps(text);
    if (!r.ok) return setError(r.error);
    if (!r.rows.length) return setError(`Vroom couldn’t import any of those rows. ${r.skipped[0] ? `Row ${r.skipped[0].line}: ${r.skipped[0].reason}.` : ''}`);
    const groups = groupStations(r.rows, stations, await stationsUsedBefore(car.id, r.rows, car.fillups));
    setError(null);
    setRead({ rows: r.rows, skipped: r.skipped, groups });
    setChoices(new Map(groups.map((g) => [g.key, defaultChoice(g)])));
  }

  async function pickFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return setError('That file is too big. Export just the fill-ups as CSV.');
    await take(await file.text());
  }

  // What would be sent, worked out again whenever a choice changes.
  useEffect(() => {
    if (!read) return;
    let live = true;
    void planImport(car.id, read.rows, choices, car.fillups).then((p) => live && setPlan(p));
    return () => {
      live = false;
    };
  }, [read, choices, car.id, car.fillups]);

  const setChoice = (key: string, c: StationChoice) => setChoices((m) => new Map(m).set(key, c));
  const offline = vroom.connection !== 'online';
  const count = plan?.input.fillups.length ?? 0;
  const gaps = plan?.input.fillups.filter((f) => f.missedBefore).length ?? 0;
  const left = [...(read?.skipped ?? []), ...(plan?.alreadyLogged ?? [])].sort((a, b) => a.line - b.line);
  const knownByName = useMemo(() => [...stations].sort((a, b) => a.name.localeCompare(b.name)), [stations]);

  async function save() {
    if (!plan || !count) return;
    setBusy(true);
    setError(null);
    try {
      const n = await vroom.importFillUps(car.id, plan.input);
      onDone(`Imported ${n} fill-up${n === 1 ? '' : 's'}.`);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={read ? 'Check the import' : 'Import fill-ups'} description={read ? undefined : `Add fill-ups to ${car.name} from a spreadsheet.`}>
      {!read ? (
        <div className="flex flex-col gap-4">
          <p className="text-muted-foreground text-sm">
            Save your spreadsheet as CSV. Its first row should name the columns: <strong className="text-foreground">Date, Odometer, Gallons, Cost</strong> and, if you have one, <strong className="text-foreground">Station</strong>. Other columns, like MPG, are left out: Vroom works those out.
          </p>
          {/* A label opens the file picker; on phones it offers Files and Drive. */}
          <label className={cn(buttonVariants({ size: 'lg' }), 'has-[:focus-visible]:ring-ring/40 cursor-pointer has-[:focus-visible]:ring-3')}>
            <FileUp /> Choose a CSV file
            <input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values" className="sr-only" onChange={(e) => void pickFile(e.target.files?.[0])} />
          </label>
          <div className="flex flex-col gap-2">
            <Label htmlFor="import-paste">Or paste the rows, with the header</Label>
            <Textarea id="import-paste" rows={4} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={'Date, Odometer, Cost, Gallons, Station\nAug 3 2024, 32290, $54.03, 15.012, Costco'} className="font-mono text-sm" />
            <Button type="button" variant="outline" disabled={!pasted.trim()} onClick={() => void take(pasted)}>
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
          <div>
            <p className="font-heading text-lg font-bold">
              {count} fill-up{count === 1 ? '' : 's'} to import
            </p>
            {plan && count > 0 && (
              <p className="text-muted-foreground text-sm">
                {day(plan.input.fillups[0]!.at)} to {day(plan.input.fillups[count - 1]!.at)}
                {plan.updates ? ` · ${plan.updates} imported before, which this updates` : ''}
              </p>
            )}
          </div>

          {gaps > 0 && (
            <p className="text-muted-foreground text-sm">
              {gaps} {gaps === 1 ? 'follows a row' : 'follow rows'} that couldn’t be imported, so a fill-up is probably missing there. MPG skips those stretches.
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

          {read.groups.length > 0 && (
            <section className="flex flex-col gap-3">
              <div>
                <h3 className="font-semibold">Gas stations</h3>
                <p className="text-muted-foreground text-sm">Names that are the same place can share one station: pick “Same as” for those. New ones learn where they are the first time you pick them at the pump, or from Import station locations after this.</p>
              </div>
              <ul className="flex flex-col gap-3">
                {read.groups.map((g) => (
                  <StationRow key={g.key} group={g} groups={read.groups} choices={choices} known={knownByName} onChange={(c) => setChoice(g.key, c)} />
                ))}
              </ul>
            </section>
          )}

          {offline && (
            <Alert>
              <CircleAlert />
              <AlertDescription>Importing needs a connection. Try again when you’re back online.</AlertDescription>
            </Alert>
          )}
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <Button size="lg" onClick={save} disabled={!count || busy || offline}>
            {busy && <LoaderCircle className="animate-spin" />} Import {count} fill-up{count === 1 ? '' : 's'}
          </Button>
          <Button variant="ghost" className="self-center" onClick={() => setRead(null)} disabled={busy}>
            Choose another file
          </Button>
        </div>
      )}
    </Dialog>
  );
}

function StationRow({ group, groups, choices, known, onChange }: { group: StationGroup; groups: StationGroup[]; choices: Map<string, StationChoice>; known: Station[]; onChange: (c: StationChoice) => void }) {
  const choice = choices.get(group.key) ?? defaultChoice(group);
  const id = `station-${group.key.replace(/\W+/g, '-')}`;
  // Fold only into names that stand on their own, so choices never chain.
  const others = groups.filter((g) => g.key !== group.key && choices.get(g.key)?.kind !== 'same');
  const label = (g: StationGroup) => {
    const c = choices.get(g.key);
    return c?.kind === 'new' ? c.name : g.name;
  };

  function pick(value: string) {
    if (value === NEW) onChange({ kind: 'new', name: group.name });
    else if (value === NONE) onChange({ kind: 'none' });
    else if (value.startsWith('existing:')) onChange({ kind: 'existing', stationId: value.slice(9) });
    else if (value.startsWith('same:')) onChange({ kind: 'same', key: value.slice(5) });
  }

  return (
    <li className="bg-card shadow-card flex flex-col gap-2 rounded-lg border p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="min-w-0 font-semibold break-words">{group.name}</p>
        <p className="text-muted-foreground shrink-0 text-sm">
          {group.count} fill-up{group.count === 1 ? '' : 's'}
        </p>
      </div>
      {group.spellings.length > 1 && <p className="text-muted-foreground -mt-1 text-sm break-words">Also written: {group.spellings.slice(1).join(', ')}</p>}
      <Label htmlFor={id} className="sr-only">
        Station for {group.name}
      </Label>
      <NativeSelect id={id} className="w-full" value={toValue(choice)} onChange={(e) => pick(e.target.value)}>
        <option value={NEW}>New station</option>
        {others.length > 0 && (
          <optgroup label="Same as, in this file">
            {others.map((g) => (
              <option key={g.key} value={`same:${g.key}`}>
                Same as {label(g)}
              </option>
            ))}
          </optgroup>
        )}
        {known.length > 0 && (
          <optgroup label="Same as, a station you have">
            {known.map((s) => (
              <option key={s.id} value={`existing:${s.id}`}>
                {s.name}
              </option>
            ))}
          </optgroup>
        )}
        <option value={NONE}>Leave the station off</option>
      </NativeSelect>
      {choice.kind === 'new' && <Input aria-label={`Name for ${group.name}`} value={choice.name} maxLength={MAX_STATION_NAME} onChange={(e) => onChange({ kind: 'new', name: e.target.value })} autoComplete="off" />}
      {choice.kind === 'existing' && (
        <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
          <MapPin className="size-4" /> Uses your station {known.find((s) => s.id === choice.stationId)?.name ?? ''}
        </p>
      )}
    </li>
  );
}
