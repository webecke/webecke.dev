import { Button } from '@webecke/ui';
import { ChevronLeft } from 'lucide-react';
import { LEVELS } from '../../shared/levels';

export function LevelsScreen({
  levelsDone,
  onBack,
  onPlay,
}: {
  levelsDone: number;
  onBack: () => void;
  onPlay: (level: number) => void;
}) {
  const unlocked = levelsDone + 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Button type="button" variant="ghost" className="w-fit px-2" onClick={onBack}>
          <ChevronLeft />
          Back
        </Button>
        <h2 className="text-2xl font-bold">Levels</h2>
        <p className="text-muted-foreground">Play the next level, or any you already finished.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {LEVELS.map((level) => {
          const locked = level.level > unlocked;
          const done = level.level <= levelsDone;
          const current = level.level === unlocked;
          const status = done ? 'Done' : current ? 'Play' : 'Locked';
          return (
            <Button
              key={level.level}
              type="button"
              variant={current ? 'default' : 'outline'}
              className="h-16 w-full text-lg"
              disabled={locked}
              onClick={() => onPlay(level.level)}
            >
              <span className="flex flex-col items-center leading-tight">
                <span>Level {level.level}</span>
                <span className="text-sm font-medium opacity-80">{status}</span>
              </span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}
