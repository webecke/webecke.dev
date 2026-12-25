/**
 * Quest's minigames on a phone and the TV (shared/quest/minigames/). Each gets its own
 * view, everyone's names and pictures, and `send` for its messages (Quest wraps them as
 * `{ t: 'mg', m }`).
 */
import { Avatar, Button, Input, cn } from '@webecke/ui';
import { Check, Lock, LockOpen, Radio, Zap } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { MinigameId } from '../../../shared/quest/minigame';
import type { DialView } from '../../../shared/quest/minigames/dial';
import type { DrawView } from '../../../shared/quest/minigames/quickdraw';
import { CLUE_MAX, DIAL_MAX, tidyClue } from '../../../shared/tuned/online';
import { Dial, NEEDLE_COLORS } from '../tuned/Dial';

export interface MinigameProps {
  view: unknown;
  people: Record<string, { name: string; picture: string | null }>;
  /** Who's playing, in order. */
  players: string[];
  you: string | null;
  send: (m: unknown) => void;
  disabled: boolean;
}

export interface MinigameScreens {
  Phone(props: MinigameProps): ReactNode;
  Tv(props: MinigameProps): ReactNode;
  /** A small picture for its intro card. */
  Icon(props: { className?: string }): ReactNode;
}

const nameOf = (p: MinigameProps, k: string) => p.people[k]?.name ?? 'Someone';

/** Seconds left, counting down on the page between updates. */
export function useSecondsLeft(ms: number | null): number | null {
  const [at] = useState(() => Date.now());
  const [now, setNow] = useState(at);
  const [base, setBase] = useState({ ms, at });
  if (base.ms !== ms) setBase({ ms, at: Date.now() });
  useEffect(() => {
    if (ms === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [ms]);
  return base.ms === null ? null : Math.max(0, Math.ceil((base.ms - (now - base.at)) / 1000));
}

// ---------- Dial ----------

function DialPhone(p: MinigameProps) {
  const v = p.view as DialView;
  const giving = p.you === v.giver;
  const left = useSecondsLeft(v.endsIn);
  const [clue, setClue] = useState('');
  const [needle, setNeedle] = useState(DIAL_MAX / 2);
  const locked = v.needle !== null;
  const giver = nameOf(p, v.giver);

  if (v.phase === 'clue') {
    if (!giving)
      return (
        <Panel>
          <Dial signal={null} needle={null} left={v.card.left} right={v.card.right} />
          <p className="text-center text-lg">{giver} is thinking of a clue…</p>
        </Panel>
      );
    const submit = (e: FormEvent) => {
      e.preventDefault();
      if (tidyClue(clue)) p.send({ t: 'clue', text: clue });
    };
    return (
      <Panel>
        <p className="text-center font-semibold">You see the signal. Give a clue that points to it.</p>
        <Dial signal={v.signal} needle={null} left={v.card.left} right={v.card.right} />
        <form onSubmit={submit} className="flex gap-2">
          <Input value={clue} onChange={(e) => setClue(e.target.value)} maxLength={CLUE_MAX} placeholder="Your clue" aria-label="Your clue" autoFocus />
          <Button type="submit" disabled={p.disabled || !tidyClue(clue)}>
            Send
          </Button>
        </form>
        {left !== null && <p className="text-muted-foreground text-center text-sm">{left} seconds · no numbers</p>}
      </Panel>
    );
  }

  if (v.phase === 'tune') {
    if (giving)
      return (
        <Panel>
          <Clue v={v} giver={giver} />
          <Dial signal={v.signal} known needle={null} left={v.card.left} right={v.card.right} />
          <p className="text-center">
            {v.locked.length} of {p.players.length - 1} locked in
          </p>
        </Panel>
      );
    return (
      <Panel>
        <Clue v={v} giver={giver} />
        <Dial signal={null} needle={locked ? v.needle : needle} onTune={locked ? undefined : setNeedle} left={v.card.left} right={v.card.right} />
        {locked ? (
          <Button size="lg" variant="outline" onClick={() => p.send({ t: 'unlock' })} disabled={p.disabled}>
            <LockOpen /> Unlock
          </Button>
        ) : (
          <Button size="lg" onClick={() => p.send({ t: 'lock', at: Math.round(needle) })} disabled={p.disabled}>
            <Lock /> Lock it in
          </Button>
        )}
        {left !== null && <p className="text-muted-foreground text-center text-sm">{left} seconds</p>}
      </Panel>
    );
  }

  return (
    <Panel>
      <Clue v={v} giver={giver} />
      <Dial signal={v.signal} known={giving} needle={v.needle} needles={needlesOf(p, v)} left={v.card.left} right={v.card.right} />
    </Panel>
  );
}

const needlesOf = (p: MinigameProps, v: DialView) =>
  (v.needles ?? []).map((n, i) => ({ key: n.seat, name: nameOf(p, n.seat), at: n.at, points: n.points, color: NEEDLE_COLORS[i % NEEDLE_COLORS.length]!, picture: p.people[n.seat]?.picture ?? null }));

function Clue({ v, giver, big }: { v: DialView; giver: string; big?: boolean }) {
  return (
    <div className="text-center">
      <p className={cn('opacity-75', big ? 'text-2xl' : 'text-sm')}>{giver}’s clue</p>
      <p className={cn('font-heading font-bold text-balance', big ? 'text-6xl' : 'text-3xl')}>{v.clue ? `“${v.clue}”` : 'No clue!'}</p>
    </div>
  );
}

function DialTv(p: MinigameProps) {
  const v = p.view as DialView;
  const left = useSecondsLeft(v.endsIn);
  const giver = nameOf(p, v.giver);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 p-8 text-center">
      {v.phase === 'clue' ? (
        <p className="font-heading text-6xl font-bold">{giver} is giving a clue…</p>
      ) : (
        <Clue v={v} giver={giver} big />
      )}
      <Dial
        big
        bands={v.phase === 'reveal' || v.phase === 'done'}
        signal={v.phase === 'reveal' || v.phase === 'done' ? v.signal : null}
        needle={null}
        needles={v.phase === 'reveal' || v.phase === 'done' ? needlesOf(p, v) : undefined}
        left={v.card.left}
        right={v.card.right}
        className="w-full max-w-5xl"
      />
      {v.phase === 'tune' && (
        <ul className="flex flex-wrap justify-center gap-3">
          {p.players
            .filter((k) => k !== v.giver)
            .map((k) => (
              <li key={k} className={cn('flex items-center gap-2 rounded-full px-4 py-2 text-2xl', v.locked.includes(k) ? 'bg-emerald-500/25' : 'bg-white/10 opacity-70')}>
                <Avatar name={nameOf(p, k)} src={p.people[k]?.picture ?? null} className="size-10" />
                {nameOf(p, k)}
                {v.locked.includes(k) && <Check className="size-6" />}
              </li>
            ))}
        </ul>
      )}
      {left !== null && v.phase !== 'reveal' && v.phase !== 'done' && <p className="text-3xl tabular-nums opacity-80">{left}</p>}
    </div>
  );
}

// ---------- Quick Draw ----------

function DrawPhone(p: MinigameProps) {
  const v = p.view as DrawView;
  const early = p.you !== null && v.early.includes(p.you);
  const tap = v.taps.findIndex((t) => t.seat === p.you);
  if (v.phase === 'shown' || v.phase === 'done') return <DrawResult p={p} v={v} />;
  const go = v.phase === 'go';
  return (
    <button
      type="button"
      disabled={p.disabled || v.done}
      onPointerDown={() => !v.done && p.send({ t: 'tap' })}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !v.done && p.send({ t: 'tap' })}
      className={cn(
        'flex min-h-[60svh] w-full touch-manipulation flex-col items-center justify-center gap-4 rounded-3xl text-white transition-colors select-none focus-visible:ring-4 focus-visible:outline-none',
        early ? 'bg-zinc-600' : v.done ? 'bg-emerald-600' : go ? 'bg-emerald-500' : 'bg-rose-700',
      )}
    >
      <Zap className="size-20" aria-hidden />
      <span className="font-heading text-6xl font-bold">{early ? 'Too soon!' : v.done ? `#${tap + 1}` : go ? 'TAP!' : 'Wait…'}</span>
      <span className="text-lg opacity-90">{early ? 'You jumped the gun.' : v.done ? 'Tapped' : go ? 'Now!' : 'Tap the moment it turns green'}</span>
    </button>
  );
}

function DrawResult({ p, v, big }: { p: MinigameProps; v: DrawView; big?: boolean }) {
  return (
    <ol className={cn('flex flex-col', big ? 'gap-3 text-3xl' : 'gap-2')}>
      {v.taps.map((t, i) => (
        <li key={t.seat} className={cn('flex items-center gap-3 rounded-2xl px-4 py-2', i === 0 ? 'bg-(--brand-accent)/25 font-bold' : 'bg-muted/60')}>
          <span className="w-8 tabular-nums">{i + 1}</span>
          <Avatar name={nameOf(p, t.seat)} src={p.people[t.seat]?.picture ?? null} className={big ? 'size-12' : 'size-8'} />
          <span className="flex-1 truncate">{nameOf(p, t.seat)}</span>
          <span className="tabular-nums opacity-80">{(t.ms / 1000).toFixed(2)} s</span>
        </li>
      ))}
      {v.early.map((k) => (
        <li key={k} className="flex items-center gap-3 rounded-2xl px-4 py-2 opacity-60">
          <span className="w-8">✗</span>
          <span className="flex-1 truncate">{nameOf(p, k)}</span>
          <span>too soon</span>
        </li>
      ))}
    </ol>
  );
}

function DrawTv(p: MinigameProps) {
  const v = p.view as DrawView;
  if (v.phase === 'shown' || v.phase === 'done')
    return (
      <div className="mx-auto flex h-full w-full max-w-3xl flex-col justify-center gap-6 p-8">
        <p className="font-heading text-center text-6xl font-bold">{v.taps[0] ? `${nameOf(p, v.taps[0].seat)} was quickest!` : 'Nobody tapped!'}</p>
        <DrawResult p={p} v={v} big />
      </div>
    );
  const go = v.phase === 'go';
  return (
    <div className={cn('flex h-full flex-col items-center justify-center gap-6 transition-colors', go ? 'bg-emerald-500/80' : 'bg-rose-800/70')}>
      <Zap className="size-40" aria-hidden />
      <p className="font-heading text-[10rem] leading-none font-bold">{go ? 'GO!' : 'Wait…'}</p>
      <p className="text-3xl opacity-90">{go ? `${v.taps.length} tapped` : `Fingers ready. Tap too soon and you’re last.${v.early.length ? ` (${v.early.map((k) => nameOf(p, k)).join(', ')} jumped the gun!)` : ''}`}</p>
    </div>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-4">{children}</div>;
}

export const MINIGAME_SCREENS: Record<MinigameId, MinigameScreens> = {
  dial: { Phone: DialPhone, Tv: DialTv, Icon: ({ className }) => <Radio className={className} aria-hidden /> },
  quickdraw: { Phone: DrawPhone, Tv: DrawTv, Icon: ({ className }) => <Zap className={className} aria-hidden /> },
};
