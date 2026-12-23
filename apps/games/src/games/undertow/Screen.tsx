/**
 * A game, whatever phase it's in, for online and practice games alike: the lobby as a
 * page, then the dive full screen (the reveal, playing, meetings, the ending). A Webecke
 * Party room shows it too (src/games/undertow/Party.tsx): `inline` draws it in the room's
 * page instead, for someone watching and for the end.
 */
import { Alert, AlertDescription, Button, ButtonLink, cn } from '@webecke/ui';
import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, type MutableRefObject, type ReactNode } from 'react';
import type { ClientMessage, GameView, StoryLine } from '../../../shared/undertow/online';
import { DiverBadge } from './art';
import { Lobby } from './Lobby';
import { Meeting } from './Meeting';
import { UndertowPage } from './parts';
import { PlayField, type Moved } from './PlayField';
import type { Snap } from './Stage';

export function Screen({
  game,
  send,
  snaps,
  error,
  onLeave,
  onAgain,
  moved,
  inline = false,
  tvHref,
}: {
  game: GameView;
  send: (m: ClientMessage) => void;
  snaps: MutableRefObject<Snap[]>;
  error: string | null;
  onLeave: () => void;
  /** Practice: start a new game. Online games ask the host instead. */
  onAgain?: () => void;
  /** Where the game moved you since `game` came (a party room says so on its stream). */
  moved?: Moved | null;
  /** In the page, in a box, rather than over the whole screen. The end then has no Done: the page around it has its own way on. */
  inline?: boolean;
  /** Where someone watching can show it on a TV; null for nowhere. */
  tvHref?: string | null;
}) {
  // Each new state from the game: the countdowns count from here.
  const stamp = useStamp(game);
  const full = !inline && game.phase !== 'lobby' && game.phase !== 'cancelled';
  useEffect(() => {
    if (!full) return;
    document.documentElement.classList.add('overflow-hidden');
    return () => document.documentElement.classList.remove('overflow-hidden');
  }, [full]);

  if (game.phase === 'lobby') return <Lobby game={game} send={send} error={error} />;
  if (game.phase === 'cancelled')
    return (
      <UndertowPage title={`Game ${game.code}`}>
        <p className="text-lg">The host ended this game.</p>
        <ButtonLink href="/undertow">Back to Undertow</ButtonLink>
      </UndertowPage>
    );
  return (
    <div
      className={cn(
        'dive bg-[#020a14] text-white',
        !inline ? 'fixed inset-0 z-40' : cn('relative overflow-hidden rounded-2xl', game.phase === 'meeting' ? 'h-[75svh] min-h-96' : game.phase !== 'over' && 'h-72'),
      )}
    >
      {(game.phase === 'play' || game.phase === 'reveal') && <PlayField game={game} stamp={stamp} snaps={snaps} send={send} onLeave={onLeave} moved={moved} tvHref={tvHref} />}
      {game.phase === 'reveal' && <Reveal game={game} />}
      {game.phase === 'meeting' && <Meeting game={game} send={send} stamp={stamp} />}
      {game.phase === 'over' && <Ending game={game} send={send} onAgain={onAgain} onLeave={inline ? undefined : onLeave} />}
      {error && (
        <div className="pointer-events-none absolute inset-x-0 top-16 z-50 flex justify-center px-3">
          <Alert variant="destructive" className="max-w-sm shadow-lg">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </div>
      )}
    </div>
  );
}

function useStamp(game: GameView): number {
  const last = useRef<{ game: GameView; n: number }>({ game, n: 0 });
  if (last.current.game !== game) last.current = { game, n: last.current.n + 1 };
  return last.current.n;
}

/** Who you are, for five seconds before the dive. */
function Reveal({ game }: { game: GameView }) {
  const you = game.you;
  const n = game.settings.mimics;
  const mates = game.players.filter((p) => you?.mates.includes(p.key));
  const mine = game.players.find((p) => p.key === you?.key);
  const mimic = you?.role === 'mimic';
  return (
    <div className={cn('reveal-in absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 p-6 text-center', mimic ? 'bg-[radial-gradient(circle_at_50%_40%,#4a0b26,#09020a)]' : 'bg-[radial-gradient(circle_at_50%_40%,#0f4a6b,#020a14)]')}>
      {you ? (
        <>
          <p className="text-sm font-semibold tracking-[0.3em] text-white/70 uppercase">You are a</p>
          <h1 className={cn('font-heading text-6xl font-bold', mimic ? 'text-(--mimic)' : 'text-(--glow)')}>{mimic ? 'Mimic' : 'Diver'}</h1>
          <DiverBadge suit={mine?.suit ?? 0} className="size-28" />
          <p className="max-w-sm text-lg text-white/85">
            {mimic
              ? 'Pick the divers off one by one, without being seen. Slip through the pipes, sabotage the station, and blend in at the meetings.'
              : `${n === 1 ? 'There is 1 Mimic' : `There are ${n} Mimics`} among you. Do your jobs, stay in the light, and find ${n === 1 ? 'it' : 'them'}.`}
          </p>
          {mates.length > 0 && (
            <div className="flex flex-col items-center gap-2">
              <p className="text-sm text-white/70">Your fellow {mates.length === 1 ? 'Mimic' : 'Mimics'}:</p>
              <div className="flex gap-3">
                {mates.map((m) => (
                  <span key={m.key} className="flex flex-col items-center gap-1">
                    <DiverBadge suit={m.suit} className="size-12" />
                    <span className="text-(--mimic) text-sm font-semibold">{m.name}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <h1 className="font-heading text-4xl font-bold">The dive begins…</h1>
      )}
    </div>
  );
}

/** Why a game was won, for the ending here and on a TV (TvGame.tsx). */
export const WHY = {
  caught: 'Every Mimic was found.',
  tasks: 'The divers finished every job.',
  outnumber: 'The Mimics outnumbered the divers.',
  breach: 'The hull gave way.',
} as const;

function Ending({ game, send, onAgain, onLeave }: { game: GameView; send: (m: ClientMessage) => void; onAgain?: () => void; onLeave?: () => void }) {
  const w = game.winner!;
  const divers = w.side === 'diver';
  const youWon = game.you?.role === w.side;
  const byKey = new Map(game.players.map((p) => [p.key, p]));
  const name = (k?: string) => (k ? (byKey.get(k)?.name ?? '?') : '');
  return (
    <div className="h-full overflow-y-auto p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-8">
      <div className="mx-auto flex max-w-4xl flex-col gap-5">
        <div className={cn('glow-win rounded-3xl border p-6 text-center', divers ? 'border-(--glow)/40 bg-(--glow)/10' : 'border-(--mimic)/40 bg-(--mimic)/10')}>
          <p className="text-sm font-semibold tracking-[0.3em] text-white/70 uppercase">{game.you ? (youWon ? 'You won' : 'You lost') : 'Game over'}</p>
          <h1 className={cn('font-heading text-5xl font-bold', divers ? 'text-(--glow)' : 'text-(--mimic)')}>{divers ? 'The divers win!' : 'The Mimics win!'}</h1>
          <p className="mt-2 text-lg text-white/85">{WHY[w.why]}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <h2 className="mb-3 font-bold">Who was who</h2>
            <ul className="grid grid-cols-2 gap-2">
              {game.players.map((p) => (
                <li key={p.key} className="flex items-center gap-2">
                  <DiverBadge suit={p.suit} ghost={!p.alive} className="size-10" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className={cn('text-xs font-semibold', p.role === 'mimic' ? 'text-(--mimic)' : 'text-(--glow)')}>
                      {p.role === 'mimic' ? 'Mimic' : 'Diver'}
                      {p.left ? ' · left' : !p.alive ? ' · gone' : ''}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <h2 className="mb-3 font-bold">What happened</h2>
            <ol className="flex flex-col gap-1.5 text-sm">
              {(game.story ?? []).map((s, i) => (
                <li key={i} className="flex gap-2">
                  <span className="w-12 shrink-0 font-mono text-white/50">
                    {Math.floor(s.at / 60)}:{String(s.at % 60).padStart(2, '0')}
                  </span>
                  <span>{storyText(s, name)}</span>
                </li>
              ))}
              {!game.story?.length && <li className="text-white/60">A quiet dive.</li>}
            </ol>
          </section>
        </div>
        <div className="flex flex-wrap gap-2">
          {onAgain ? (
            <Button size="lg" onClick={onAgain}>
              <RotateCcw /> Play again
            </Button>
          ) : game.host ? (
            <Button size="lg" onClick={() => send({ t: 'again' })}>
              <RotateCcw /> Back to the lobby
            </Button>
          ) : (
            <p className="text-white/70">Waiting for {game.hostName} to start another.</p>
          )}
          {onLeave && (
            <Button size="lg" variant="outline" onClick={onLeave}>
              Done
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function storyText(s: StoryLine, name: (k?: string) => string): ReactNode {
  switch (s.k) {
    case 'taken':
      return (
        <>
          <b className="text-(--mimic)">{name(s.by)}</b> ambushed {name(s.who)}.
        </>
      );
    case 'report':
      return `${name(s.by)} found ${name(s.who)}’s helmet and called a meeting.`;
    case 'bell':
      return `${name(s.by)} rang the bell.`;
    case 'surfaced':
      return `${name(s.who)} was sent up to the surface.`;
    case 'spared':
      return 'Nobody was sent up.';
    case 'sabotage':
      return s.by ? `${name(s.by)} ${s.kind === 'lights' ? 'cut the lights' : 'cracked the hull'}.` : 'The hull gave way.';
    case 'fixed':
      return `${name(s.by)} ${s.kind === 'lights' ? 'got the lights back on' : 'sealed the hull'}.`;
    case 'left':
      return `${name(s.who)} left the game.`;
  }
}
