import { usePeople } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Dialog, Input, Label, NativeSelect, Textarea } from '@webecke/ui';
import { LoaderCircle, Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { ProjectState, ProjectSummary } from '../../shared/stitchcast';
import { currentYear } from '../dates';

export function ProjectTab({
  projects,
  state,
  saving,
  onSwitch,
  onCreate,
  onSave,
  onDelete,
}: {
  projects: ProjectSummary[];
  state: ProjectState;
  saving: boolean;
  onSwitch: (id: string) => void;
  onCreate: (input: { name: string; year: number }) => Promise<void>;
  onSave: (input: {
    name: string;
    year: number;
    stitchesPerRow: number;
    rowsPerDay: number;
    yarnWeight: string | null;
    hookSize: string | null;
    notes: string | null;
  }) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const { project } = state;
  const { people } = usePeople([project.createdBy]);
  const starter = people[project.createdBy]?.name ?? 'Someone';
  const [name, setName] = useState(project.name);
  const [year, setYear] = useState(String(project.year));
  const [stitches, setStitches] = useState(String(project.stitchesPerRow));
  const [rows, setRows] = useState(String(project.rowsPerDay));
  const [yarnWeight, setYarnWeight] = useState(project.yarnWeight ?? '');
  const [hookSize, setHookSize] = useState(project.hookSize ?? '');
  const [notes, setNotes] = useState(project.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setName(project.name);
    setYear(String(project.year));
    setStitches(String(project.stitchesPerRow));
    setRows(String(project.rowsPerDay));
    setYarnWeight(project.yarnWeight ?? '');
    setHookSize(project.hookSize ?? '');
    setNotes(project.notes ?? '');
    setError(null);
    setConfirmDelete(false);
    setSaved(false);
  }, [project.id]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onSave({
        name,
        year: Number(year),
        stitchesPerRow: Number(stitches),
        rowsPerDay: Number(rows),
        yarnWeight: yarnWeight.trim() ? yarnWeight.trim() : null,
        hookSize: hookSize.trim() ? hookSize.trim() : null,
        notes: notes.trim() ? notes.trim() : null,
      });
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Blankets</CardTitle>
          <CardDescription>Everyone in the family can work on these projects together.</CardDescription>
        </CardHeader>
        <CardContent className="flex max-w-2xl flex-col gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="project-switch">Current blanket</Label>
            <NativeSelect id="project-switch" className="w-full" value={project.id} onChange={(e) => onSwitch(e.target.value)}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.year})
                </option>
              ))}
            </NativeSelect>
          </div>
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setCreating(true)}>
            <Plus /> New blanket
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Project details</CardTitle>
          <CardDescription>Started by {starter}.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="flex max-w-2xl flex-col gap-3">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {saved && (
              <Alert className="bg-highlight text-highlight-foreground border-transparent">
                <AlertDescription>Project details saved.</AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="project-name">Name</Label>
              <Input id="project-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="project-year">Year</Label>
                <Input id="project-year" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} required />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="project-stitches">Stitches per row</Label>
                <Input id="project-stitches" inputMode="numeric" value={stitches} onChange={(e) => setStitches(e.target.value)} required />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="project-rows">Rows per day</Label>
              <Input id="project-rows" inputMode="numeric" value={rows} onChange={(e) => setRows(e.target.value)} required />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="project-weight">Yarn weight</Label>
                <Input id="project-weight" value={yarnWeight} maxLength={40} onChange={(e) => setYarnWeight(e.target.value)} placeholder="Worsted #4" />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="project-hook">Hook size</Label>
                <Input id="project-hook" value={hookSize} maxLength={40} onChange={(e) => setHookSize(e.target.value)} placeholder="5.0 mm (H)" />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="project-notes">Notes</Label>
              <Textarea id="project-notes" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="Shared temperature blanket" />
            </div>
            <Button type="submit" className="w-full sm:w-auto" disabled={saving}>
              {saving && <LoaderCircle className="animate-spin" />}
              Save details
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Remove this blanket</CardTitle>
          <CardDescription>Deletes the yarn key and every logged day for {project.name}.</CardDescription>
        </CardHeader>
        <CardContent>
          {confirmDelete ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm">This cannot be undone.</p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setConfirmDelete(false)}>
                  Keep it
                </Button>
                <Button type="button" variant="destructive" className="flex-1" disabled={saving} onClick={() => onDelete()}>
                  Delete blanket
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" variant="outline" className="text-destructive w-full sm:w-auto" onClick={() => setConfirmDelete(true)}>
              Delete this blanket
            </Button>
          )}
        </CardContent>
      </Card>

      {creating && (
        <CreateDialog
          saving={saving}
          onClose={() => setCreating(false)}
          onCreate={async (input) => {
            await onCreate(input);
            setCreating(false);
          }}
        />
      )}
    </div>
  );
}

export function CreateDialog({
  saving,
  onClose,
  onCreate,
}: {
  saving: boolean;
  onClose: () => void;
  onCreate: (input: { name: string; year: number }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [year, setYear] = useState(String(currentYear()));
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog
      open
      onClose={onClose}
      title="New blanket"
      description="We'll start you with a 10-band yarn key you can change."
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving || !name.trim()}
            onClick={async () => {
              setError(null);
              try {
                await onCreate({ name: name.trim(), year: Number(year) });
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            {saving && <LoaderCircle className="animate-spin" />}
            Create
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
          <Label htmlFor="new-name">Name</Label>
          <Input id="new-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Porch temperature blanket" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="new-year">Year</Label>
          <Input id="new-year" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} />
        </div>
      </div>
    </Dialog>
  );
}
