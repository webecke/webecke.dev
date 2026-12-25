/**
 * Quest's minigames on a phone and the TV (shared/quest/minigames/). Each gets its own
 * view, everyone's names and pictures, and `send` for its messages (Quest wraps them as
 * `{ t: 'mg', m }`).
 */
import { Avatar, Button, Input, cn } from '@webecke/ui';
import { Check, Crown, Lock, LockOpen, Radio, Zap } from 'lucide-react';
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
  /** Each player's team color, on the TV (their goat's). */
  colors?: Record<string, string>;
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

/**
 * Quick Draw on the TV: a stage of the players' faces. Red while everyone waits, a green
 * flash on GO, and each face lights up as its tap lands, with its time; a tap too soon
 * greys it out. Two players (a duel) face each other, big.
 */
function DrawTv(p: MinigameProps) {
  const v = p.view as DrawView;
  const go = v.phase === 'go';
  const over = v.phase === 'shown' || v.phase === 'done';
  const winner = v.taps[0]?.seat ?? null;
  const duel = p.players.length === 2;
  const n = p.players.length;
  const size = duel ? 'size-64' : n <= 4 ? 'size-44' : n <= 8 ? 'size-28' : n <= 12 ? 'size-24' : 'size-16';
  // Even rows: one row up to 4, two rows up to 10, then three.
  const cols = n <= 4 ? n : n <= 10 ? Math.ceil(n / 2) : Math.ceil(n / 3);
  const title = over ? (winner ? `${nameOf(p, winner)} wins!` : 'Nobody tapped!') : go ? 'GO!' : 'Fingers ready…';
  const line = over
    ? winner
      ? `${(v.taps[0]!.ms / 1000).toFixed(2)} seconds after GO`
      : 'Everyone jumped the gun.'
    : go
      ? 'Tap your phone now!'
      : 'Wait for green. Tap too soon and you lose.';
  return (
    <div className={cn('relative flex h-full flex-col items-center justify-center overflow-hidden px-8 pt-24 pb-8 transition-colors duration-150', over ? 'gap-16' : 'gap-6', go ? 'bg-emerald-600' : over ? 'bg-slate-900' : 'quest-qd-wait bg-rose-950')}>
      {go && <div key="flash" className="quest-qd-flash pointer-events-none absolute inset-0 bg-white" aria-hidden />}
      <div className="relative flex flex-col items-center gap-2 text-center" role="status" aria-live="assertive">
        <p className={cn('font-heading leading-none font-bold drop-shadow-lg', go ? 'quest-qd-pop text-[8.5rem]' : 'text-8xl', !go && !over && 'quest-qd-beat')}>{title}</p>
        <p className="text-3xl opacity-90">{line}</p>
      </div>
      <ul className={cn('relative grid items-start justify-center', duel ? 'gap-x-40' : 'gap-x-8 gap-y-5')} style={{ gridTemplateColumns: `repeat(${cols}, auto)` }}>
        {p.players.map((k) => {
          const at = v.taps.findIndex((t) => t.seat === k);
          const tap = at >= 0 ? v.taps[at]! : null;
          const early = v.early.includes(k);
          const won = over && k === winner;
          const color = p.colors?.[k] ?? '#64748b';
          const person = p.people[k];
          return (
            <li key={k} className={cn('flex flex-col items-center gap-3 transition-all duration-300', over && !won && 'scale-90 opacity-60', won && 'scale-110')}>
              <span className="relative">
                {won && <Crown className="text-(--brand-accent) absolute -top-16 left-1/2 size-16 -translate-x-1/2 drop-shadow-lg" aria-hidden />}
                <span
                  key={tap ? 'tapped' : early ? 'early' : 'waiting'}
                  className={cn('block overflow-hidden rounded-full p-2 shadow-2xl', size, tap && 'quest-qd-pop', early && 'grayscale', !tap && !early && !go && 'quest-qd-beat')}
                  style={{ background: early ? '#52525b' : color, boxShadow: tap ? `0 0 0 6px #fff, 0 0 48px 12px ${color}` : undefined }}
                >
                  {person?.picture ? (
                    <img src={person.picture} alt="" draggable={false} className="size-full rounded-full object-cover" />
                  ) : (
                    <span className="font-heading flex size-full items-center justify-center rounded-full bg-black/25 text-5xl font-bold">{nameOf(p, k).charAt(0).toUpperCase()}</span>
                  )}
                </span>
                {tap && (
                  <span className="quest-qd-pop font-heading absolute -right-3 -bottom-2 flex size-14 items-center justify-center rounded-full bg-white text-3xl font-bold text-slate-900 shadow-lg">{at + 1}</span>
                )}
              </span>
              <span className={cn('font-heading max-w-56 truncate font-bold', duel ? 'text-5xl' : n <= 8 ? 'text-3xl' : 'text-xl')}>{nameOf(p, k)}</span>
              <span className={cn('rounded-full px-4 py-1 font-semibold tabular-nums', duel ? 'text-3xl' : 'text-xl', tap ? 'bg-white text-slate-900' : early ? 'bg-rose-600 text-white' : 'bg-black/25')}>
                {tap ? `${(tap.ms / 1000).toFixed(2)} s` : early ? 'Too soon!' : over ? 'No tap' : go ? '…' : 'Ready'}
              </span>
            </li>
          );
        })}
      </ul>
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
