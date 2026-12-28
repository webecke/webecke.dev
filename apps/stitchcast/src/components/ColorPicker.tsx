import { Input, Label } from '@webecke/ui';
import { YARN_PRESETS, normalizeHex } from '../../shared/stitchcast';
import { YarnSwatch } from './YarnSwatch';

export function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (hex: string) => void;
}) {
  const current = normalizeHex(value) ?? value;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
        {YARN_PRESETS.map((preset) => {
          const selected = current === preset.hex;
          return (
            <button
              key={preset.hex}
              type="button"
              aria-label={preset.name}
              aria-pressed={selected}
              className={`flex min-h-11 items-center justify-center rounded-lg p-1 ${selected ? 'ring-primary ring-2 ring-offset-2 ring-offset-background' : ''}`}
              onClick={() => onChange(preset.hex)}
            >
              <YarnSwatch color={preset.hex} className="size-9" title={preset.name} />
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="yarn-hex">Custom hex</Label>
        <div className="flex items-center gap-2">
          <YarnSwatch color={normalizeHex(value) ?? '#c4b8aa'} className="size-11" />
          <Input
            id="yarn-hex"
            value={value}
            autoComplete="off"
            spellCheck={false}
            placeholder="#C46B4A"
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
