import { Alert, AlertDescription, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Dialog, Input, Label } from '@webecke/ui';
import { LoaderCircle, Plus } from 'lucide-react';
import { useState } from 'react';
import { rangeLabel, type ProjectState, type YarnRange } from '../../shared/stitchcast';
import { ColorPicker } from './ColorPicker';
import { YarnSwatch } from './YarnSwatch';

export function YarnKeyTab({
  state,
  saving,
  onAdd,
  onUpdate,
  onRemove,
}: {
  state: ProjectState;
  saving: boolean;
  onAdd: (input: { minTemp: number | null; maxTemp: number | null; yarnName: string; colorHex: string }) => Promise<void>;
  onUpdate: (id: string, input: { minTemp: number | null; maxTemp: number | null; yarnName: string; colorHex: string }) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState<YarnRange | 'new' | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Yarn key</CardTitle>
          <CardDescription>Each day's high picks the first matching band, from the top of this list. Change names, colors, and ranges whenever the skeins change.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" className="w-full sm:w-auto" onClick={() => setEditing('new')}>
            <Plus /> Add a yarn
          </Button>
        </CardContent>
      </Card>

      {state.ranges.length === 0 ? (
        <p className="text-muted-foreground py-6 text-center">No yarn bands yet. Add the first one.</p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {state.ranges.map((range) => (
            <li key={range.id}>
              <button
                type="button"
                className="bg-card shadow-card flex min-h-16 w-full items-center gap-3 rounded-xl border p-3 text-left"
                onClick={() => setEditing(range)}
              >
                <YarnSwatch color={range.colorHex} className="size-12" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{range.yarnName}</span>
                  <span className="text-muted-foreground block text-sm">{rangeLabel(range.minTemp, range.maxTemp)}</span>
                </span>
                <span className="text-muted-foreground shrink-0 text-sm tabular-nums">
                  {range.dayCount} {range.dayCount === 1 ? 'day' : 'days'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <RangeDialog
          range={editing === 'new' ? null : editing}
          saving={saving}
          onClose={() => setEditing(null)}
          onSave={async (input) => {
            if (editing === 'new') await onAdd(input);
            else await onUpdate(editing.id, input);
            setEditing(null);
          }}
          onRemove={
            editing === 'new'
              ? undefined
              : async () => {
                  await onRemove(editing.id);
                  setEditing(null);
                }
          }
        />
      )}
    </div>
  );
}

function parseBound(value: string): number | null {
  if (!value.trim()) return null;
  return Number(value);
}

function RangeDialog({
  range,
  saving,
  onClose,
  onSave,
  onRemove,
}: {
  range: YarnRange | null;
  saving: boolean;
  onClose: () => void;
  onSave: (input: { minTemp: number | null; maxTemp: number | null; yarnName: string; colorHex: string }) => Promise<void>;
  onRemove?: () => Promise<void>;
}) {
  const [yarnName, setYarnName] = useState(range?.yarnName ?? '');
  const [minTemp, setMinTemp] = useState(range?.minTemp === null || range?.minTemp === undefined ? '' : String(range.minTemp));
  const [maxTemp, setMaxTemp] = useState(range?.maxTemp === null || range?.maxTemp === undefined ? '' : String(range.maxTemp));
  const [colorHex, setColorHex] = useState(range?.colorHex ?? '#C46B4A');
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  return (
    <Dialog
      open
      onClose={onClose}
      title={range ? 'Edit yarn' : 'Add a yarn'}
      description="Leave the low empty for an open start, or the high empty for an open end."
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
              const min = parseBound(minTemp);
              const max = parseBound(maxTemp);
              if ((minTemp.trim() && !Number.isInteger(min)) || (maxTemp.trim() && !Number.isInteger(max))) {
                setError('Temperatures must be whole degrees.');
                return;
              }
              try {
                await onSave({ yarnName, minTemp: min, maxTemp: max, colorHex });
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
        <div className="flex flex-col gap-2">
          <Label htmlFor="yarn-name">Yarn name</Label>
          <Input id="yarn-name" value={yarnName} maxLength={60} onChange={(e) => setYarnName(e.target.value)} placeholder="Terracotta Heather" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="yarn-min">Low °F</Label>
            <Input id="yarn-min" inputMode="numeric" value={minTemp} onChange={(e) => setMinTemp(e.target.value)} placeholder="open" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="yarn-max">High °F</Label>
            <Input id="yarn-max" inputMode="numeric" value={maxTemp} onChange={(e) => setMaxTemp(e.target.value)} placeholder="open" />
          </div>
        </div>
        <ColorPicker value={colorHex} onChange={setColorHex} />
        {onRemove &&
          (confirm ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm">Remove this yarn? Days stay logged and rematch to the remaining bands.</p>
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
              Remove this yarn
            </Button>
          ))}
      </div>
    </Dialog>
  );
}
