import { Alert, Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@webecke/ui';
import { LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { LEVEL_COUNT } from '../../shared/levels';
import type { Progress } from '../../shared/progress';
import { api } from '../api';

export function ResultScreen({
  level,
  outcome,
  sliced,
  onSaved,
  onRetry,
  onNext,
  onLevels,
  onHome,
}: {
  level: number;
  outcome: 'won' | 'lost';
  sliced: number;
  onSaved: (levelsDone: number) => void;
  onRetry: () => void;
  onNext: () => void;
  onLevels: () => void;
  onHome: () => void;
}) {
  const won = outcome === 'won';
  const [saving, setSaving] = useState(won);
  const [saved, setSaved] = useState(!won);
  const [error, setError] = useState<string | null>(null);

  const save = useCallback(() => {
    setSaving(true);
    setError(null);
    api<Progress>('/api/progress', { method: 'POST', body: JSON.stringify({ level }) })
      .then((res) => {
        onSaved(res.levelsDone);
        setSaved(true);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setSaving(false));
  }, [level, onSaved]);

  useEffect(() => {
    if (won) save();
  }, [won, save]);

  return (
    <Card className="mx-auto my-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>{won ? `Level ${level} complete` : 'Try again'}</CardTitle>
        <CardDescription>
          {won ? `You sliced ${sliced}.` : 'A star fell, or a rock got sliced. Each level starts with 3 hearts.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {saving && (
          <p className="text-muted-foreground flex items-center gap-2">
            <LoaderCircle className="size-5 animate-spin" /> Saving…
          </p>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
        {won && level === LEVEL_COUNT && saved && <p>That was the last level.</p>}
      </CardContent>
      <CardFooter className="flex-col items-stretch sm:flex-row sm:flex-wrap">
        {won && level < LEVEL_COUNT && (
          <Button type="button" disabled={!saved || saving} onClick={onNext}>
            Next level
          </Button>
        )}
        <Button type="button" variant={won ? 'outline' : 'default'} onClick={onRetry}>
          {won ? 'Play again' : 'Try again'}
        </Button>
        {error && (
          <Button type="button" variant="outline" onClick={save}>
            Save again
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onLevels}>
          Levels
        </Button>
        <Button type="button" variant="ghost" onClick={onHome}>
          Home
        </Button>
      </CardFooter>
    </Card>
  );
}
