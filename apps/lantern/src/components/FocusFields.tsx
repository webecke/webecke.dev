/** One main focus with its concrete steps and a when and where, and up to two loose extras. */
import { Button, Checkbox, Input, Label, NativeSelect } from '@webecke/ui';
import { Plus, X } from 'lucide-react';
import { useId } from 'react';
import { MAX, type FocusInput, type StepInput } from '../../shared/types';

/** The main one is first. Extras left blank are dropped by `filled()`. */
export const EMPTY: FocusInput[] = [{ body: '' }];
export const filled = (list: FocusInput[]) =>
  list.filter((f, i) => i === 0 || f.body.trim()).map((f) => ({ ...f, steps: f.steps?.filter((s) => s.body.trim()) }));

const BLANK: StepInput = { body: '', times: 1 };
const STEP_EXAMPLES = ['Run', 'Buy running shoes'];

function StepFields({ value, onChange }: { value: StepInput[]; onChange: (v: StepInput[]) => void }) {
  // One empty line is always there to fill in; left blank, it's dropped.
  const steps = value.length ? value : [BLANK];
  const set = (i: number, patch: Partial<StepInput>) => onChange(steps.map((s, x) => (x === i ? { ...s, ...patch } : s)));
  return (
    <fieldset className="mt-2 flex min-w-0 flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">What will you actually do? (optional)</legend>
      {steps.map((s, i) => (
        <div key={i} className="flex items-center gap-1">
          <Input className="min-w-0 flex-1" aria-label={`Step ${i + 1}`} value={s.body} maxLength={MAX.step} autoComplete="off" placeholder={STEP_EXAMPLES[i]} onChange={(e) => set(i, { body: e.target.value })} />
          <NativeSelect className="w-auto shrink-0" aria-label={`Step ${i + 1}, how many times`} value={s.times} onChange={(e) => set(i, { times: Number(e.target.value) })}>
            {Array.from({ length: MAX.times }, (_, n) => <option key={n} value={n + 1}>{n + 1}×</option>)}
          </NativeSelect>
          {steps.length > 1 && (
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove step ${i + 1}`} onClick={() => onChange(steps.filter((_, x) => x !== i))}><X /></Button>
          )}
        </div>
      ))}
      {steps.length < MAX.steps && (
        <Button type="button" variant="ghost" className="text-muted-foreground -ml-3 self-start" onClick={() => onChange([...steps, BLANK])}><Plus /> Add a step</Button>
      )}
    </fieldset>
  );
}

export function FocusFields({ value, onChange, hasTheme }: { value: FocusInput[]; onChange: (v: FocusInput[]) => void; hasTheme: boolean }) {
  const id = useId();
  const set = (i: number, patch: Partial<FocusInput>) => onChange(value.map((f, x) => (x === i ? { ...f, ...patch } : f)));
  const outside = (i: number, f: FocusInput) =>
    hasTheme && (
      <Label className="text-muted-foreground min-h-11 font-normal">
        <Checkbox checked={!!f.offTheme} onChange={(e) => set(i, { offTheme: e.target.checked })} />
        This one’s outside my theme
      </Label>
    );
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-0`}>Main focus</Label>
        <Input id={`${id}-0`} value={value[0]!.body} maxLength={MAX.body} autoComplete="off" placeholder="Get running again" onChange={(e) => set(0, { body: e.target.value })} />
        <StepFields value={value[0]!.steps ?? []} onChange={(steps) => set(0, { steps })} />
        <Label htmlFor={`${id}-plan`} className="mt-2">When and where</Label>
        <Input id={`${id}-plan`} value={value[0]!.plan ?? ''} maxLength={MAX.plan} autoComplete="off" placeholder="Tue and Thu after work" onChange={(e) => set(0, { plan: e.target.value })} />
        {outside(0, value[0]!)}
      </div>
      {value.slice(1).map((f, n) => {
        const i = n + 1;
        return (
          <div key={i} className="flex flex-col gap-2">
            <Label htmlFor={`${id}-${i}`}>Extra, if there’s room</Label>
            <div className="flex gap-1">
              <Input id={`${id}-${i}`} value={f.body} maxLength={MAX.body} autoComplete="off" placeholder="Bed by 10:30" onChange={(e) => set(i, { body: e.target.value })} />
              <Button type="button" variant="ghost" size="icon" aria-label="Remove this extra" onClick={() => onChange(value.filter((_, x) => x !== i))}>
                <X />
              </Button>
            </div>
            {outside(i, f)}
          </div>
        );
      })}
      {value.length < MAX.focuses && (
        <Button type="button" variant="ghost" className="text-muted-foreground -ml-3 self-start" onClick={() => onChange([...value, { body: '' }])}>
          <Plus /> Add an extra
        </Button>
      )}
    </div>
  );
}
