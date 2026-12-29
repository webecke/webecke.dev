import { Alert, AlertDescription, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Dialog, Input, Label, Textarea } from '@webecke/ui';
import { Check, LoaderCircle } from 'lucide-react';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { matchYarn, nextUnmarkedEntry, rangeLabel, type DayEntry, type ProjectState } from '../../shared/looplog';
import { formatDay, todayLocal } from '../dates';
import { BlanketPreview } from './BlanketPreview';
import { YarnSwatch } from './YarnSwatch';

type Filter = 'all' | 'queued' | 'done';

export function BlanketTab({
  state,
  saving,
  onSaveDay,
  onToggle,
  onUpdateDay,
  onRemoveDay,
}: {
  state: ProjectState;
  saving: boolean;
  onSaveDay: (input: { entryDate: string; highTemp: number; rowsCount: number; crocheted: boolean; notes: string | null }) => Promise<void>;
  onToggle: (entry: DayEntry, crocheted: boolean) => Promise<void>;
  onUpdateDay: (id: string, input: { entryDate: string; highTemp: number; rowsCount: number; crocheted: boolean; notes: string | null }) => Promise<void>;
  onRemoveDay: (id: string) => Promise<void>;
}) {
  const { project, ranges, entries, stats } = state;
  const [filter, setFilter] = useState<Filter>('all');
  const [expanded, setExpanded] = useState(false);
  const [date, setDate] = useState(todayLocal);
  const [temp, setTemp] = useState('');
  const [rows, setRows] = useState(String(project.rowsPerDay));
  const [already, setAlready] = useState(false);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [editing, setEditing] = useState<DayEntry | null>(null);
  const [suggestingFor, setSuggestingFor] = useState<DayEntry | null>(null);
  const [saved, setSaved] = useState(false);

  const previewTemp = temp.trim() === '' ? null : Number(temp);
  const previewYarn = previewTemp !== null && Number.isInteger(previewTemp) ? matchYarn(previewTemp, ranges) : null;
  const queued = stats.daysQueued;

  const oldestFirst = useMemo(() => [...entries].sort((a, b) => a.entryDate.localeCompare(b.entryDate)), [entries]);
  const nextUnmarked = useMemo(() => nextUnmarkedEntry(entries), [entries]);
  const nextYarn = nextUnmarked ? matchYarn(nextUnmarked.highTemp, ranges) : null;

  const shown = useMemo(() => {
    const newestFirst = [...entries].sort((a, b) => b.entryDate.localeCompare(a.entryDate));
    if (filter === 'queued') return newestFirst.filter((e) => !e.crocheted);
    if (filter === 'done') return newestFirst.filter((e) => e.crocheted);
    return newestFirst;
  }, [entries, filter]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const highTemp = Number(temp);
    const rowsCount = rows.trim() === '' ? project.rowsPerDay : Number(rows);
    if (!Number.isInteger(highTemp)) {
      setFormError("Enter the day's high as a whole number.");
      return;
    }
    try {
      await onSaveDay({
        entryDate: date,
        highTemp,
        rowsCount,
        crocheted: already,
        notes: notes.trim() ? notes.trim() : null,
      });
      setTemp('');
      setNotes('');
      setAlready(false);
      setRows(String(project.rowsPerDay));
      setDate(todayLocal());
      setSaved(true);
    } catch (err) {
      setFormError((err as Error).message);
    }
  }

  function handleToggleClick(entry: DayEntry) {
    if (!entry.crocheted && nextUnmarked && entry.id !== nextUnmarked.id) {
      setSuggestingFor(entry);
      return;
    }
    void onToggle(entry, !entry.crocheted);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Rows crocheted" value={String(stats.rowsCrocheted)} hint={stats.rowsQueued ? `${stats.rowsQueued} queued` : 'caught up'} />
        <Stat label="Stitches" value={stats.stitchesCrocheted.toLocaleString()} hint={`${project.stitchesPerRow} per row`} />
        <Stat label="Days logged" value={String(stats.daysLogged)} hint={`${stats.daysCrocheted} crocheted`} />
        <Stat label="To crochet" value={String(queued)} hint={queued === 1 ? 'day waiting' : 'days waiting'} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>The blanket so far</CardTitle>
              <CardDescription>Each stripe is one logged day, oldest at the top. Days you still need to crochet sit at the bottom.</CardDescription>
            </CardHeader>
            <CardContent>
              <BlanketPreview entries={oldestFirst} ranges={ranges} expanded={expanded} onToggle={() => setExpanded((v) => !v)} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Log a high</CardTitle>
              <CardDescription>Save today's temperature now and crochet later, or mark it done if the row is already on the hook.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={submit} className="flex flex-col gap-3">
                {formError && (
                  <Alert variant="destructive">
                    <AlertDescription>{formError}</AlertDescription>
                  </Alert>
                )}
                {saved && (
                  <Alert className="bg-highlight text-highlight-foreground border-transparent">
                    <AlertDescription>Day saved. You can crochet it now or later.</AlertDescription>
                  </Alert>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="log-date">Date</Label>
                    <Input id="log-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="log-temp">High °F</Label>
                    <Input id="log-temp" inputMode="numeric" value={temp} onChange={(e) => { setTemp(e.target.value); setSaved(false); }} placeholder="72" required />
                  </div>
                </div>
                <div className="bg-muted flex items-center gap-3 rounded-lg px-3 py-2">
                  <YarnSwatch color={previewYarn?.colorHex ?? '#c4b8aa'} className="size-11" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{previewYarn ? previewYarn.yarnName : temp ? 'No matching yarn' : 'Yarn preview'}</p>
                    <p className="text-muted-foreground truncate text-sm">
                      {previewYarn ? rangeLabel(previewYarn.minTemp, previewYarn.maxTemp) : 'Type a high to see the yarn.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="log-rows">Rows</Label>
                  <Input id="log-rows" inputMode="numeric" value={rows} onChange={(e) => setRows(e.target.value)} />
                </div>
                <CrochetChoice crocheted={already} onChange={setAlready} />
                {already && nextUnmarked && nextUnmarked.entryDate < date && (
                  <p className="text-muted-foreground text-sm">
                    {formatDay(nextUnmarked.entryDate)} is the oldest unmarked day — saving as crocheted will also catch up earlier waiting days.
                  </p>
                )}
                <div className="flex flex-col gap-2">
                  <Label htmlFor="log-notes">Notes (optional)</Label>
                  <Textarea id="log-notes" value={notes} maxLength={280} onChange={(e) => setNotes(e.target.value)} placeholder="Worked on the porch…" />
                </div>
                <Button type="submit" className="w-full sm:w-auto" disabled={saving || !temp.trim()}>
                  {saving && <LoaderCircle className="animate-spin" />}
                  Save this day
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-3">
          {nextUnmarked && (
            <Card className="border-primary/40">
              <CardHeader className="pb-2">
                <p className="text-primary text-xs font-semibold tracking-wide uppercase">Next up · oldest unmarked day</p>
                <CardTitle>Next row to crochet</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <YarnSwatch color={nextYarn?.colorHex ?? '#c4b8aa'} className="size-12" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {formatDay(nextUnmarked.entryDate)} · {nextUnmarked.highTemp}°F
                    </p>
                    <p className="text-muted-foreground truncate text-sm">
                      {nextYarn ? nextYarn.yarnName : 'No matching yarn'} · {nextUnmarked.rowsCount} {nextUnmarked.rowsCount === 1 ? 'row' : 'rows'}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  className="w-full sm:w-auto"
                  disabled={saving}
                  onClick={() => onToggle(nextUnmarked, true)}
                >
                  Mark crocheted
                </Button>
              </CardContent>
            </Card>
          )}

          <div className="flex flex-wrap gap-2">
            <FilterPill pressed={filter === 'all'} onClick={() => setFilter('all')}>
              All
            </FilterPill>
            <FilterPill pressed={filter === 'queued'} onClick={() => setFilter('queued')}>
              To crochet
              {queued > 0 && (
                <Badge variant="highlight" className="ml-1">
                  {queued}
                </Badge>
              )}
            </FilterPill>
            <FilterPill pressed={filter === 'done'} onClick={() => setFilter('done')}>
              Crocheted
            </FilterPill>
          </div>

          {shown.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center">{entries.length === 0 ? 'No days logged yet.' : 'Nothing in this filter.'}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {shown.map((entry) => {
                const yarn = matchYarn(entry.highTemp, ranges);
                return (
                  <li key={entry.id} className="bg-card shadow-card flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center">
                    <button type="button" className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setEditing(entry)}>
                      <YarnSwatch color={yarn?.colorHex ?? '#c4b8aa'} className="size-12" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">
                          {formatDay(entry.entryDate)} · {entry.highTemp}°F
                        </span>
                        <span className="text-muted-foreground block truncate text-sm">
                          {yarn ? `${yarn.yarnName} · ${rangeLabel(yarn.minTemp, yarn.maxTemp)}` : 'No matching yarn'} · {entry.rowsCount} {entry.rowsCount === 1 ? 'row' : 'rows'}
                        </span>
                      </span>
                    </button>
                    <Button
                      type="button"
                      variant={entry.crocheted ? 'secondary' : 'default'}
                      className="w-full sm:w-auto"
                      disabled={saving}
                      onClick={() => handleToggleClick(entry)}
                    >
                      {entry.crocheted ? (
                        <>
                          <Check /> Crocheted
                        </>
                      ) : (
                        'Mark crocheted'
                      )}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {suggestingFor && nextUnmarked && (
        <Dialog
          open
          onClose={() => setSuggestingFor(null)}
          title={`Check off ${formatDay(nextUnmarked.entryDate)} next?`}
          description={`${formatDay(nextUnmarked.entryDate)} (${nextUnmarked.highTemp}°F · ${nextYarn ? nextYarn.yarnName : 'No matching yarn'}) is the oldest day you haven't marked yet. Since rows stay in date order, want to check off ${formatDay(nextUnmarked.entryDate)} instead?`}
          footer={
            <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:justify-end">
              <Button type="button" variant="ghost" onClick={() => setSuggestingFor(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={async () => {
                  const target = suggestingFor;
                  await onToggle(target, true);
                  setSuggestingFor(null);
                }}
              >
                Mark through {formatDay(suggestingFor.entryDate)}
              </Button>
              <Button
                type="button"
                disabled={saving}
                onClick={async () => {
                  await onToggle(nextUnmarked, true);
                  setSuggestingFor(null);
                }}
              >
                {saving && <LoaderCircle className="animate-spin" />}
                Mark {formatDay(nextUnmarked.entryDate)}
              </Button>
            </div>
          }
        >
          <div className="bg-muted flex items-center gap-3 rounded-lg px-3 py-2.5">
            <YarnSwatch color={nextYarn?.colorHex ?? '#c4b8aa'} className="size-12" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {formatDay(nextUnmarked.entryDate)} · {nextUnmarked.highTemp}°F
              </p>
              <p className="text-muted-foreground truncate text-sm">
                {nextYarn ? nextYarn.yarnName : 'No matching yarn'} · {nextUnmarked.rowsCount} {nextUnmarked.rowsCount === 1 ? 'row' : 'rows'}
              </p>
            </div>
          </div>
        </Dialog>
      )}

      {editing && (
        <DayDialog
          entry={editing}
          ranges={ranges}
          defaultRows={project.rowsPerDay}
          saving={saving}
          onClose={() => setEditing(null)}
          onSave={async (input) => {
            await onUpdateDay(editing.id, input);
            setEditing(null);
          }}
          onRemove={async () => {
            await onRemoveDay(editing.id);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}


function CrochetChoice({ crocheted, onChange }: { crocheted: boolean; onChange: (crocheted: boolean) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">Crochet status</p>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Crochet status">
        <CrochetChoiceButton pressed={!crocheted} onClick={() => onChange(false)}>
          Need to crochet
        </CrochetChoiceButton>
        <CrochetChoiceButton pressed={crocheted} onClick={() => onChange(true)}>
          Already crocheted
        </CrochetChoiceButton>
      </div>
    </div>
  );
}

function CrochetChoiceButton({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`relative inline-flex min-h-11 items-center justify-center rounded-md border px-2 text-center text-sm leading-tight font-semibold whitespace-nowrap ${
        pressed ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-foreground'
      }`}
    >
      {pressed && (
        <span
          aria-hidden="true"
          className="bg-primary-foreground text-primary absolute top-1 right-1 flex size-3.5 items-center justify-center rounded-full"
        >
          <Check className="size-2.5" strokeWidth={3} />
        </span>
      )}
      <span>{children}</span>
    </button>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="bg-card shadow-card rounded-xl border px-3 py-3">
      <p className="text-muted-foreground text-xs font-medium">{label}</p>
      <p className="text-xl font-bold tabular-nums">{value}</p>
      <p className="text-muted-foreground text-xs">{hint}</p>
    </div>
  );
}

function FilterPill({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold ${pressed ? 'bg-primary text-primary-foreground border-primary' : 'bg-card'}`}
    >
      {children}
    </button>
  );
}

function DayDialog({
  entry,
  ranges,
  defaultRows,
  saving,
  onClose,
  onSave,
  onRemove,
}: {
  entry: DayEntry;
  ranges: ProjectState['ranges'];
  defaultRows: number;
  saving: boolean;
  onClose: () => void;
  onSave: (input: { entryDate: string; highTemp: number; rowsCount: number; crocheted: boolean; notes: string | null }) => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  const [date, setDate] = useState(entry.entryDate);
  const [temp, setTemp] = useState(String(entry.highTemp));
  const [rows, setRows] = useState(String(entry.rowsCount));
  const [crocheted, setCrocheted] = useState(entry.crocheted);
  const [notes, setNotes] = useState(entry.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const high = Number(temp);
  const yarn = Number.isInteger(high) ? matchYarn(high, ranges) : null;

  return (
    <Dialog
      open
      onClose={onClose}
      title="Edit this day"
      description="Change the high, rows, or whether it's already crocheted."
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={async () => {
              setError(null);
              const highTemp = Number(temp);
              const rowsCount = rows.trim() === '' ? defaultRows : Number(rows);
              if (!Number.isInteger(highTemp) || !Number.isInteger(rowsCount)) {
                setError('Use whole numbers for the high and the rows.');
                return;
              }
              try {
                await onSave({ entryDate: date, highTemp, rowsCount, crocheted, notes: notes.trim() ? notes.trim() : null });
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            {saving && <LoaderCircle className="animate-spin" />}
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="edit-date">Date</Label>
            <Input id="edit-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="edit-temp">High °F</Label>
            <Input id="edit-temp" inputMode="numeric" value={temp} onChange={(e) => setTemp(e.target.value)} />
          </div>
        </div>
        <div className="bg-muted flex items-center gap-3 rounded-lg px-3 py-2">
          <YarnSwatch color={yarn?.colorHex ?? '#c4b8aa'} className="size-11" />
          <p className="min-w-0 truncate font-semibold">{yarn ? `${yarn.yarnName} · ${rangeLabel(yarn.minTemp, yarn.maxTemp)}` : 'No matching yarn'}</p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="edit-rows">Rows</Label>
          <Input id="edit-rows" inputMode="numeric" value={rows} onChange={(e) => setRows(e.target.value)} />
        </div>
        <CrochetChoice crocheted={crocheted} onChange={setCrocheted} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="edit-notes">Notes</Label>
          <Textarea id="edit-notes" value={notes} maxLength={280} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {confirm ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm">Remove this day from the blanket?</p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setConfirm(false)}>
                Keep it
              </Button>
              <Button type="button" variant="destructive" className="flex-1" disabled={saving} onClick={() => onRemove()}>
                Remove
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirm(true)}>
            Remove this day
          </Button>
        )}
      </div>
    </Dialog>
  );
}
