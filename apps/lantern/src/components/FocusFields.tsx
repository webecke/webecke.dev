/** One main focus with a when and where, and up to two loose extras. */
import { Button, Checkbox, Input, Label } from '@webecke/ui';
import { Plus, X } from 'lucide-react';
import { useId } from 'react';
import { MAX, type FocusInput } from '../../shared/types';

/** The main one is first. Extras left blank are dropped by `filled()`. */
export const EMPTY: FocusInput[] = [{ body: '' }];
export const filled = (list: FocusInput[]) => list.filter((f, i) => i === 0 || f.body.trim());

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
        <Input id={`${id}-0`} value={value[0]!.body} maxLength={MAX.body} autoComplete="off" placeholder="Run twice" onChange={(e) => set(0, { body: e.target.value })} />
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
