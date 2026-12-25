/** Bits of Turkey Trot's page that Quest's race uses too: the hint before a run, and the Duck button. */
import { Button } from '@webecke/ui';
import { ArrowDown } from 'lucide-react';
import type { useTrotControls } from './controls';

/** Over the field before the first tap. */
export function ReadyHint({ text = 'Tap to run' }: { text?: string }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[24%] flex flex-col items-center gap-1 text-center" aria-hidden>
      <p className="rounded-full bg-white/85 px-4 py-1.5 text-lg font-bold text-[#7a3a12] shadow-md">{text}</p>
      <p className="rounded-full bg-white/70 px-3 py-0.5 text-xs font-semibold text-[#7a3a12]">then tap to jump · hold to go higher</p>
    </div>
  );
}

/** Hold to duck: the same as a swipe down or ↓, for anyone who'd rather press. */
export function DuckButton({ pressed, disabled, ...handlers }: { pressed: boolean; disabled?: boolean } & ReturnType<typeof useTrotControls>['duckButton']) {
  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="mx-auto w-full max-w-xs touch-none select-none data-[on=true]:bg-muted"
      data-on={pressed}
      aria-pressed={pressed}
      disabled={disabled}
      {...handlers}
    >
      <ArrowDown /> Duck
    </Button>
  );
}
