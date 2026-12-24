/**
 * An old game link with a code (`/mafia/<CODE>`), for a game that now plays in party
 * rooms: asks which game has the code (/api/codes/<code>) and goes there, so a link or a
 * home-screen shortcut from before still lands in the room. A code that's gone, or one
 * whose game no longer has a page of its own, says so.
 */
import { ButtonLink, Container } from '@webecke/ui';
import { LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { normalizeCode, type CodeLookup } from '../../shared/venue';
import { ApiError, api } from '../api';
import { GAMES } from '../games';
import { navigate } from '../router';

/** Where a code's game is, or null when it's this page (an old game nobody can play now). */
export function pathFor(found: CodeLookup, here: string): string | null {
  const page = GAMES.find((g) => g.id === found.game);
  const to = `/${page?.slug ?? found.game}/${found.code}`;
  return to === here ? null : to;
}

export function CodeForward({ code, back }: { code: string; back: string }) {
  const [state, setState] = useState<'looking' | 'gone' | 'failed'>('looking');
  useEffect(() => {
    let live = true;
    const c = normalizeCode(code);
    api<CodeLookup>(`/api/codes/${c}`)
      .then((found) => {
        if (!live) return;
        const to = pathFor(found, location.pathname);
        if (to) navigate(to, true);
        else setState('gone');
      })
      .catch((e: unknown) => live && setState(e instanceof ApiError && e.status === 404 ? 'gone' : 'failed'));
    return () => {
      live = false;
    };
  }, [code]);

  return (
    <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
      {state === 'looking' ? (
        <p className="text-muted-foreground flex items-center gap-2">
          <LoaderCircle className="size-4 animate-spin" /> Finding the game…
        </p>
      ) : (
        <>
          <p className="text-lg">
            {state === 'gone' ? `There’s no game with the code ${normalizeCode(code)} now.` : 'Couldn’t check that code. Check your connection and try again.'}
          </p>
          <ButtonLink href={back}>Back</ButtonLink>
        </>
      )}
    </Container>
  );
}
