import { Alert, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@webecke/ui';
import { LoaderCircle, Star } from 'lucide-react';
import { LEVEL_COUNT } from '../../shared/levels';

export function HomeScreen({
  levelsDone,
  error,
  onPlay,
  onLevels,
  onBoard,
  onRetry,
}: {
  levelsDone: number | null;
  error: string | null;
  onPlay: (level: number) => void;
  onLevels: () => void;
  onBoard: () => void;
  onRetry: () => void;
}) {
  const next = levelsDone === null ? 1 : Math.min(levelsDone + 1, LEVEL_COUNT);
  const waiting = levelsDone === null && !error;

  return (
    <div className="my-auto flex flex-col gap-6 md:grid md:grid-cols-2 md:items-center">
      <div className="flex flex-col gap-2">
        <Star className="text-primary size-8" aria-hidden />
        <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Star Slice</h2>
        <p className="text-muted-foreground text-base">
          Stars fly up from the night sky. Drag or tap to slice them before they fall. Leave the grumpy rocks alone. A moon or a comet counts extra.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Your sky</CardTitle>
          <CardDescription>
            {waiting ? 'Checking how far you have got…' : levelsDone === LEVEL_COUNT ? 'You finished every level.' : `Next up is level ${next}.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {error && (
            <div className="flex flex-col gap-3">
              <Alert variant="destructive">{error}</Alert>
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={onRetry}>
                Try again
              </Button>
            </div>
          )}
          {waiting ? (
            <p className="text-muted-foreground flex items-center gap-2">
              <LoaderCircle className="size-5 animate-spin" /> Loading…
            </p>
          ) : (
            <p className="text-lg font-semibold">{levelsDone === null ? 'Ready when you are.' : levelsPhrase(levelsDone)}</p>
          )}
          <div className="flex flex-col gap-3">
            <Button type="button" size="lg" className="w-full" disabled={waiting} onClick={() => onPlay(next)}>
              Play
            </Button>
            <Button type="button" size="lg" variant="outline" className="w-full" onClick={onLevels}>
              Levels
            </Button>
            <Button type="button" size="lg" variant="secondary" className="w-full" onClick={onBoard}>
              Leaderboard
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function levelsPhrase(n: number): string {
  if (n === 0) return 'No levels done yet.';
  if (n === 1) return '1 level done.';
  return `${n} levels done.`;
}
