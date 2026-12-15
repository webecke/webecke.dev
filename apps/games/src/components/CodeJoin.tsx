/**
 * Joining by code: one code means one game, whatever kind, so every join box asks
 * /api/codes/<code> which game has it and goes there (`/<game>/<CODE>`). A Mafia code
 * typed into Chess's box still takes you to the Mafia game. The front page's box and
 * each game's use this.
 */
import { Alert, AlertDescription, Button, Input } from '@webecke/ui';
import { LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CODE_LENGTH, isCode, normalizeCode, type CodeLookup } from '../../shared/venue';
import { ApiError, api } from '../api';
import { GAMES } from '../games';
import { navigate } from '../router';

/** A code box's state, for a box drawn its own way. `notFound` is what to say when no game has the code. */
export function useCodeJoin(notFound: string) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join(e: FormEvent) {
    e.preventDefault();
    const c = normalizeCode(code);
    if (!isCode(c)) return setError(`A code is ${CODE_LENGTH} letters, like BRKT.`);
    setBusy(true);
    setError(null);
    try {
      const { game } = await api<CodeLookup>(`/api/codes/${c}`);
      navigate(`/${GAMES.find((g) => g.id === game)?.slug ?? game}/${c}`);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? notFound : 'Couldn’t check that code. Try again.');
      setBusy(false);
    }
  }

  return {
    code,
    setCode: (typed: string) => setCode(normalizeCode(typed).slice(0, CODE_LENGTH)),
    busy,
    error,
    join,
    ready: code.length === CODE_LENGTH,
  };
}

/** The code box: big letters and Join, and what went wrong under it. */
export function CodeJoin({ label = 'Game code', notFound = 'There’s no game with that code. Check it with whoever sent it.' }: { label?: string; notFound?: string }) {
  const box = useCodeJoin(notFound);
  return (
    <form onSubmit={box.join} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input
          value={box.code}
          onChange={(e) => box.setCode(e.target.value)}
          placeholder="CODE"
          aria-label={label}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="font-heading h-13 min-w-0 flex-1 text-center text-2xl font-bold tracking-[0.4em] uppercase"
        />
        <Button type="submit" size="lg" disabled={box.busy || !box.ready}>
          {box.busy ? <LoaderCircle className="animate-spin" /> : 'Join'}
        </Button>
      </div>
      {box.error && <Alert variant="destructive"><AlertDescription>{box.error}</AlertDescription></Alert>}
    </form>
  );
}
