/** Quick Draw on the phones and the TV (shared/quest/minigames/quickdraw.ts). */
import { Avatar, cn } from '@webecke/ui';
import { Crown, Zap } from 'lucide-react';
import type { DrawView } from '../../../../shared/quest/minigames/quickdraw';
import { RulesPractice } from '../kits/practice';
import { nameOf, type MinigameProps, type MinigameScreens } from './types';


function DrawPhone(p: MinigameProps) {
  const v = p.view as DrawView;
  const early = p.you !== null && v.early.includes(p.you);
  const tap = v.taps.findIndex((t) => t.seat === p.you);
  if (v.phase === 'shown' || v.phase === 'done')
    return (
      <div className="flex flex-col gap-3">
        <p className="font-heading text-center text-3xl font-bold" role="status">
          {tap === 0 ? 'You were first!' : tap > 0 ? `You came #${tap + 1}` : early ? 'Too soon!' : 'You didn’t tap'}
        </p>
        <DrawResult p={p} v={v} />
      </div>
    );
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
      {[...p.players.filter((k) => !v.early.includes(k) && !v.taps.some((t) => t.seat === k)), ...v.early].map((k) => (
        <li key={k} className="flex items-center gap-3 rounded-2xl px-4 py-2 opacity-60">
          <span className="w-8">✗</span>
          <span className="flex-1 truncate">{nameOf(p, k)}</span>
          <span>{v.early.includes(k) ? 'too soon' : 'no tap'}</span>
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
  // Sized so everyone fits the TV's card (about 73 × 45 rem), the time under each face too.
  const size = duel ? 'size-64' : n <= 4 ? 'size-44' : n <= 8 ? 'size-24' : n <= 12 ? 'size-16' : 'size-14';
  // Even rows: one row up to 4, two rows up to 12, then three.
  const cols = n <= 4 ? n : n <= 12 ? Math.ceil(n / 2) : Math.ceil(n / 3);
  const crowd = n > 4;
  const packed = n > 12;
  const title = over ? (winner ? `${nameOf(p, winner)} wins!` : 'Nobody tapped!') : go ? 'GO!' : 'Fingers ready…';
  const line = over
    ? winner
      ? `${(v.taps[0]!.ms / 1000).toFixed(2)} seconds after GO`
      : 'Everyone jumped the gun.'
    : go
      ? 'Tap your phone now!'
      : 'Wait for green. Tap too soon and you lose.';
  return (
    <div className={cn('relative flex h-full flex-col items-center justify-center overflow-hidden px-8 pb-8 transition-colors duration-150', packed ? 'pt-14' : crowd ? 'pt-20' : 'pt-24', over ? (crowd ? 'gap-8' : 'gap-16') : 'gap-6', go ? 'bg-emerald-600' : over ? 'bg-slate-900' : 'quest-qd-wait bg-rose-950')}>
      {go && <div key="flash" className="quest-qd-flash pointer-events-none absolute inset-0 bg-white" aria-hidden />}
      <div className="relative flex flex-col items-center gap-2 text-center" role="status" aria-live="assertive">
        <p className={cn('font-heading leading-none font-bold drop-shadow-lg', go ? (packed ? 'quest-qd-pop text-[5.5rem]' : crowd ? 'quest-qd-pop text-[6.5rem]' : 'quest-qd-pop text-[8.5rem]') : packed ? 'text-6xl' : crowd ? 'text-7xl' : 'text-8xl', !go && !over && 'quest-qd-beat')}>{title}</p>
        <p className={cn('opacity-90', packed ? 'text-2xl' : 'text-3xl')}>{line}</p>
      </div>
      <ul className={cn('relative grid items-start justify-center', duel ? 'gap-x-40' : packed ? 'gap-x-4 gap-y-3' : 'gap-x-8 gap-y-5')} style={{ gridTemplateColumns: `repeat(${cols}, auto)` }}>
        {p.players.map((k) => {
          const at = v.taps.findIndex((t) => t.seat === k);
          const tap = at >= 0 ? v.taps[at]! : null;
          const early = v.early.includes(k);
          const won = over && k === winner;
          const color = p.colors?.[k] ?? '#64748b';
          const person = p.people[k];
          return (
            <li key={k} className={cn('flex flex-col items-center transition-all duration-300', crowd ? 'gap-2' : 'gap-3', over && !won && 'scale-90 opacity-60', won && 'scale-110')}>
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
                  <span className={cn('quest-qd-pop font-heading absolute -right-3 -bottom-2 flex items-center justify-center rounded-full bg-white font-bold text-slate-900 shadow-lg', n > 8 ? 'size-10 text-xl' : 'size-14 text-3xl')}>{at + 1}</span>
                )}
              </span>
              <span className={cn('font-heading truncate font-bold', duel ? 'max-w-56 text-5xl' : n <= 4 ? 'max-w-56 text-3xl' : n <= 8 ? 'max-w-48 text-2xl' : n <= 12 ? 'max-w-40 text-xl' : 'max-w-[7.5rem] text-lg')}>{nameOf(p, k)}</span>
              <span className={cn('rounded-full px-4 py-1 font-semibold tabular-nums', duel ? 'text-3xl' : n <= 12 ? 'text-xl' : 'text-lg', tap ? 'bg-white text-slate-900' : early ? 'bg-rose-600 text-white' : 'bg-black/25')}>
                {tap ? `${(tap.ms / 1000).toFixed(2)} s` : early ? 'Too soon!' : over ? 'No tap' : go ? '…' : 'Ready'}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Practice: the same wait and GO, on this phone only (GO shows on the phone as it does on the TV). */
const screens: MinigameScreens = { Phone: DrawPhone, Tv: DrawTv, Practice: (p) => <RulesPractice p={p} Phone={DrawPhone} /> };
export default screens;
