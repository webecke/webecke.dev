import { Button, Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@webecke/ui';
import { Heart, Pause, Play } from 'lucide-react';
import { useState } from 'react';
import { HEARTS, levelConfig } from '../../shared/levels';
import { PlayField } from './PlayField';

export function PlayScreen({
  level,
  seed,
  onDone,
  onExit,
}: {
  level: number;
  seed: number;
  onDone: (outcome: 'won' | 'lost', sliced: number) => void;
  onExit: () => void;
}) {
  const cfg = levelConfig(level)!;
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState({ hearts: HEARTS, sliced: 0 });

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col pb-[env(safe-area-inset-bottom)]">
      <div className="flex shrink-0 items-center gap-2 px-3 py-2">
        <div className="flex shrink-0" aria-label={`${hud.hearts} of ${HEARTS} hearts left`}>
          {Array.from({ length: HEARTS }, (_, i) => (
            <Heart key={i} aria-hidden className={i < hud.hearts ? 'fill-destructive text-destructive' : 'text-muted-foreground'} />
          ))}
        </div>
        <p className="min-w-0 flex-1 truncate text-center text-base font-semibold">
          Level {level}
          <span className="text-muted-foreground font-medium">
            {' '}
            · {hud.sliced}/{cfg.target}
          </span>
        </p>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="shrink-0"
          aria-label={paused ? 'Resume' : 'Pause'}
          aria-pressed={paused}
          onClick={() => setPaused((on) => !on)}
        >
          {paused ? <Play /> : <Pause />}
        </Button>
      </div>
      <div className="relative min-h-0 flex-1">
        <PlayField level={level} seed={seed} paused={paused} onHud={setHud} onEnd={onDone} />
        {paused && (
          <div className="bg-background/80 absolute inset-0 z-10 flex items-center justify-center p-4">
            <Card className="w-full max-w-xs">
              <CardHeader>
                <CardTitle>Paused</CardTitle>
                <CardDescription>The stars will wait.</CardDescription>
              </CardHeader>
              <CardFooter className="flex-col items-stretch">
                <Button type="button" onClick={() => setPaused(false)}>
                  Resume
                </Button>
                <Button type="button" variant="outline" onClick={onExit}>
                  Levels
                </Button>
              </CardFooter>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
