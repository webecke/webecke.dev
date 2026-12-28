/** A few options side by side, one picked. Native radios, so arrow keys and screen readers work. */
import { cn } from '@webecke/ui';
import { useId } from 'react';

export function Choice<T extends string>({ legend, options, value, onChange, hideLegend }: {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
  hideLegend?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={cn('mb-2 text-sm font-medium', hideLegend && 'sr-only')}>{legend}</legend>
      <div className="flex flex-wrap gap-1.5 sm:gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="border-input bg-card has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-ring/50 flex h-11 cursor-pointer items-center rounded-full border px-3 font-medium whitespace-nowrap sm:px-4 transition-colors has-focus-visible:ring-[3px]"
          >
            <input type="radio" className="sr-only" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
