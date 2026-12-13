/** A quiet button for things that can't be undone: the first tap arms it, a second tap within a few seconds confirms. */
import { Button, cn } from '@webecke/ui';
import { useEffect, useState } from 'react';

export function TapAgain({ label, armedLabel, onConfirm, className }: { label: string; armedLabel: string; onConfirm: () => void; className?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      variant="ghost"
      className={cn('text-muted-foreground underline underline-offset-4', armed && 'text-destructive font-bold', className)}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? armedLabel : label}
    </Button>
  );
}
