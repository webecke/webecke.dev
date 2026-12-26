/** Bits of Turkey Trot's page that Quest's race uses too: the hint before a run, and the Duck and Jump buttons. */
import { Button } from '@webecke/ui';
import { ArrowDown, ArrowUp } from 'lucide-react';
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

/**
 * Duck on the left and Jump on the right, side by side under the field, held like the field and
 * the keys: Jump is the same as a tap (hold it to go higher), Duck the same as a swipe down or ↓.
 */
export function TrotButtons({ controls, jumping, ducking, disabled }: { controls: ReturnType<typeof useTrotControls>; jumping?: boolean; ducking: boolean; disabled?: boolean }) {
  const look = 'h-14 flex-1 touch-none text-lg select-none data-[on=true]:bg-muted';
  return (
    <div className="mx-auto flex w-full max-w-sm gap-3">
      <Button type="button" variant="outline" size="lg" className={look} data-on={ducking} aria-pressed={ducking} disabled={disabled} {...controls.duckButton}>
        <ArrowDown /> Duck
      </Button>
      <Button type="button" variant="outline" size="lg" className={look} data-on={!!jumping} aria-pressed={!!jumping} disabled={disabled} {...controls.jumpButton}>
        <ArrowUp /> Jump
      </Button>
    </div>
  );
}
