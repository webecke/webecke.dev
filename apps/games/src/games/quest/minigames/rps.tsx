/**
 * Rock Paper Scissors on the phones and the TV (shared/quest/minigames/rps.ts).
 *
 * - **Phone:** who you're playing and the score in your match, the throw clock, three big
 *   buttons (Rock, Paper, Scissors; or R, P, S), then both hands thrown together. With a
 *   bye, or once you're out, it says so and shows who's still in.
 * - **TV:** the round's name on the way to the final, then every match this round: both
 *   faces, who has picked, the score, both hands thrown together at each reveal, and who
 *   goes through. Half against half it's one round, red against blue, with the sides' count.
 *   A final (or a duel) is one match, big. Then the winner.
 */
import { Avatar, cn } from '@webecke/ui';
import { Bot, Check, Crown, Hourglass } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BEATS, HANDS, RPS_COMPUTER, RPS_THROW_MS, type Hand, type RpsMatchView, type RpsThrow, type RpsView } from '../../../../shared/quest/minigames/rps';
import { screenTimeout } from '../../../party/clock';
import { PhoneSides, TvSides, sideBg } from '../kits/pairs';
import { HAND_NAMES, HandArt } from './rps-art';
import { nameOf, useSecondsLeft, type MinigameProps, type MinigameScreens } from './types';

/** The phone's buttons, each its own color (and its own hand and name, so never color alone). */
const BUTTON_COLORS: Record<Hand, string> = { rock: '#6b6157', paper: '#0369a1', scissors: '#be185d' };
/** Hands on the TV with no team color (a preview), and on the phone: you, then them. */
const FALLBACK = ['#fbbf24', '#38bdf8', '#fb7185', '#34d399', '#a78bfa', '#f97316'];
/** How long the fists pump before the hands open. */
const SHAKE_MS = 900;

const who = (p: MinigameProps, k: string) => (k === RPS_COMPUTER ? 'Computer' : nameOf(p, k));
const colorOf = (p: MinigameProps, k: string) => p.colors?.[k] ?? FALLBACK[Math.max(0, p.players.indexOf(k)) % FALLBACK.length]!;

/** A stage's name in a sentence: "the Final", "the Semi-final", but "Round 2". */
function theStage(label: string | undefined, round: number): string {
  if (!label) return `round ${round + 1}`;
  return label.startsWith('Round') ? label : `the ${label}`;
}

function reduceMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function Face({ p, k, className, ring, glow }: { p: MinigameProps; k: string; className?: string; ring?: string; glow?: boolean }) {
  const inner =
    k === RPS_COMPUTER ? (
      <span className={cn('bg-muted text-muted-foreground flex items-center justify-center rounded-full', className)}>
        <Bot className="size-1/2" aria-hidden />
      </span>
    ) : (
      <Avatar name={who(p, k)} src={p.people[k]?.picture ?? null} className={className} />
    );
  if (!ring) return inner;
  return (
    <span className="block rounded-full p-[0.3em] transition-shadow" style={{ background: ring, boxShadow: glow ? `0 0 0 0.25em #fff, 0 0 1.6em 0.4em ${ring}` : undefined }}>
      {inner}
    </span>
  );
}

/** A bar that empties over the throw's time, from what's left when the view came. */
function ThrowBar({ ms, className }: { ms: number | null; className?: string }) {
  if (ms === null) return <div className={cn('h-2 rounded-full bg-black/10 dark:bg-white/10', className)} />;
  return (
    <div className={cn('h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10', className)} role="timer" aria-label={`${Math.ceil(ms / 1000)} seconds to pick`}>
      <div
        key={ms}
        className={cn('quest-duel-clock h-full rounded-full', ms < 1600 ? 'bg-rose-500' : 'bg-(--brand-accent)')}
        style={{ width: `${Math.min(1, ms / RPS_THROW_MS) * 100}%`, animationDuration: `${ms}ms` }}
      />
    </div>
  );
}

/**
 * Whether a throw's hands are open yet: the fists pump for `SHAKE_MS` first. Used by a part
 * keyed by the throw, so it plays once for each; `instant` (a match already over when the
 * page came) and people who reduce motion get the hands at once.
 */
function useOpen(t: RpsThrow | null, instant = false): boolean {
  const [open, setOpen] = useState(() => !t || instant || reduceMotion());
  useEffect(() => {
    if (open) return;
    return screenTimeout(() => setOpen(true), SHAKE_MS);
  }, [open]);
  return open;
}

/** The score before a throw, while its fists still pump, so the score doesn't give it away. */
const scoreBefore = (wins: [number, number], t: RpsThrow | null, open: boolean): [number, number] =>
  !t || open || t.win === null ? wins : t.win === 0 ? [wins[0] - 1, wins[1]] : [wins[0], wins[1] - 1];

/** Both hands thrown together: pumping fists, then what was picked. */
function Thrown({ t, open, colors, className, sized }: { t: RpsThrow | null; open: boolean; colors: [string, string]; className?: string; sized: string }) {
  const hands: [Hand, Hand] = t && open ? t.hands : ['rock', 'rock'];
  const shaking = !!t && !open;
  return (
    <div className={cn('flex items-center justify-center', className)}>
      {[0, 1].map((side) => {
        const lost = t && open && t.win !== null && t.win !== side;
        const won = t && open && t.win === side;
        return (
          <span key={side} className={cn('relative transition-all duration-300', lost && 'scale-90 opacity-55 grayscale-[0.6]', won && 'scale-110')}>
            <span key={open ? 'open' : 'fist'} className={cn('block', shaking && 'quest-rps-shake', t && open && 'quest-qd-pop', !t && 'opacity-80')}>
              <HandArt hand={hands[side]!} color={colors[side]!} dir={side === 0 ? 'right' : 'left'} className={cn(sized, won && 'drop-shadow-[0_0_18px_rgb(255_255_255/0.55)]')} />
            </span>
          </span>
        );
      })}
    </div>
  );
}

/** What a throw did, in words: "Paper beats Rock", "Tie!". */
function throwLine(p: MinigameProps, m: RpsMatchView, t: RpsThrow): string {
  if (t.coin) return `Tied again! A coin toss gives it to ${who(p, m.seats[t.win!]!)}`;
  if (t.win === null) return `Tie! Both ${HAND_NAMES[t.hands[0]]}. Throw again`;
  const w = t.hands[t.win]!;
  return `${HAND_NAMES[w]} beats ${HAND_NAMES[BEATS[w]]}`;
}

function Score({ wins, className }: { wins: [number, number]; className?: string }) {
  return (
    <span className={cn('font-heading font-bold tabular-nums', className)} aria-label={`${wins[0]} to ${wins[1]}`}>
      {wins[0]}
      <span className="mx-[0.25em] opacity-50">–</span>
      {wins[1]}
    </span>
  );
}

/** Faces, small, with names under: who's still in. */
function Faces({ p, keys, dim }: { p: MinigameProps; keys: string[]; dim?: boolean }) {
  return (
    <ul className="flex flex-wrap justify-center gap-x-3 gap-y-2">
      {keys.map((k) => (
        <li key={k} className={cn('flex w-14 flex-col items-center gap-1 text-center', dim && 'opacity-50 grayscale')}>
          <Face p={p} k={k} className="size-10" />
          <span className="w-full truncate text-xs">{k === p.you ? 'You' : who(p, k)}</span>
        </li>
      ))}
    </ul>
  );
}

// ——— The phone ———

function RpsPhone(p: MinigameProps) {
  const v = p.view as RpsView;
  const stage = v.stages[v.round];
  const m = v.mine !== null ? v.matches[v.mine]! : null;
  const side = v.side;
  const you = p.you;

  const wrap = (body: ReactNode) => (
    <div className="flex flex-col gap-4">
      {v.pairs && <PhoneSides p={p} pairs={v.pairs} />}
      <p className="text-muted-foreground text-center text-sm font-semibold tracking-wide uppercase">
        {v.pairs || p.players.length <= 2 ? (
          'Best of 3'
        ) : (
          <>
            {stage?.label ?? 'Final'}
            <span className="font-normal normal-case"> · best of 3</span>
          </>
        )}
      </p>
      {body}
    </div>
  );

  if (!v.pairs && (v.phase === 'shown' || v.phase === 'done')) {
    const champ = v.champion;
    const mine = champ !== null && champ === you;
    const out = you ? v.out.find((o) => o.seat === you) : undefined;
    return wrap(
      <div className="flex flex-col items-center gap-3 text-center" role="status">
        <span className="relative mt-6">
          <Crown className="text-(--brand-accent) absolute -top-9 left-1/2 size-10 -translate-x-1/2" aria-hidden />
          {champ ? <Face p={p} k={champ} className="size-24" /> : null}
        </span>
        <p className="font-heading text-3xl font-bold">{mine ? 'You win!' : champ ? `${who(p, champ)} wins!` : 'Nobody’s left!'}</p>
        {out && <p className="text-muted-foreground">You went out in {theStage(v.stages[out.round]?.label, out.round)}.</p>}
      </div>,
    );
  }

  if (!m || side === null) {
    const bye = you !== null && v.bye === you;
    const out = you ? v.out.find((o) => o.seat === you) : undefined;
    if (!bye && !out) return wrap(<p className="text-muted-foreground text-center text-lg">Watch the TV!</p>);
    return wrap(
      <div className="flex flex-col items-center gap-4 text-center">
        {bye ? (
          <>
            <p className="font-heading text-3xl font-bold">You have a bye</p>
            <p className="text-muted-foreground">An odd number this round: you go straight through.</p>
          </>
        ) : (
          <>
            <p className="font-heading text-3xl font-bold">You’re out</p>
            <p className="text-muted-foreground">Out in {theStage(v.stages[out!.round]?.label, out!.round)}. Watch the TV to see who wins!</p>
          </>
        )}
        <div className="flex w-full flex-col gap-2">
          <p className="text-sm font-semibold">Still in ({v.in.length})</p>
          <Faces p={p} keys={v.in} />
        </div>
      </div>,
    );
  }

  return wrap(<PhoneMatch key={`${v.round}:${v.mine}:${m.throws.length}:${m.phase === 'pick' ? 'p' : 'r'}`} p={p} v={v} m={m} side={side} />);
}

/** Your match: who you're playing and the score, then the buttons, the throw, or how it ended. Keyed by the throw. */
function PhoneMatch({ p, v, m, side }: { p: MinigameProps; v: RpsView; m: RpsMatchView; side: 0 | 1 }) {
  const you = p.you;
  const them = m.seats[1 - side]!;
  const last = m.throws.at(-1) ?? null;
  const showing = m.phase === 'pick' || m.left ? null : last;
  const open = useOpen(showing, m.phase === 'over');
  const wins = scoreBefore(m.wins, showing, open);
  const mineWins: [number, number] = side === 0 ? wins : [wins[1], wins[0]];
  const flip = (t: RpsThrow): RpsThrow => (side === 0 ? t : { ...t, hands: [t.hands[1], t.hands[0]], win: t.win === null ? null : t.win === 0 ? 1 : 0, auto: [t.auto[1], t.auto[0]] });
  // Two sides: the hands are the sides' colors, as on the TV.
  const colors: [string, string] = sidesOn(p) ? [seatColor(p, m, side), seatColor(p, m, side === 0 ? 1 : 0)] : [FALLBACK[0]!, FALLBACK[1]!];
  const hands = (t: RpsThrow) => <Thrown t={flip(t)} open={open} colors={colors} sized="w-32" className="gap-2" />;

  const header = (
    <div className="bg-muted/60 flex items-center gap-3 rounded-2xl p-3">
      <Face p={p} k={them} className="size-14" />
      <div className="min-w-0 flex-1">
        <p className="text-muted-foreground text-sm">You’re playing</p>
        <p className="font-heading truncate text-xl font-bold">{who(p, them)}</p>
      </div>
      <div className="text-right">
        <p className="text-muted-foreground text-xs">You – {who(p, them).split(' ')[0]}</p>
        <Score wins={mineWins} className="text-3xl" />
      </div>
    </div>
  );

  let body: ReactNode;
  if (m.phase === 'over' || v.phase === 'through') {
    const won = m.winner === you;
    const after = v.stages[v.round + 1];
    body = (
      <div className="flex flex-col items-center gap-3 text-center" role="status">
        {showing && hands(showing)}
        <p className="font-heading text-3xl font-bold">
          {m.left && m.left !== you ? `${who(p, them)} left: ${v.pairs ? 'you win' : 'you go through'}` : won ? `You won ${mineWins[0]}–${mineWins[1]}!` : `${who(p, them)} won ${mineWins[1]}–${mineWins[0]}`}
        </p>
        <p className="text-muted-foreground">{v.pairs ? (won ? 'That’s a match won for your side!' : v.pairs.won ? 'That’s one for the other side.' : 'Watch the TV and cheer on your side!') : won ? (after ? `Through to ${theStage(after.label, v.round + 1)}. Waiting for the others…` : 'You’re the winner!') : 'You’re out. Watch the TV to see who wins!'}</p>
      </div>
    );
  } else if (v.phase === 'round') {
    body = (
      <div className="flex flex-col items-center gap-2 py-6 text-center">
        <p className="font-heading text-3xl font-bold">Get ready…</p>
        <p className="text-muted-foreground">First to 2 wins. A tie doesn’t count.</p>
      </div>
    );
  } else if (m.phase === 'reveal' && showing) {
    const t = flip(showing);
    const headline = t.win === null ? 'Tie! Throw again' : t.coin ? (t.win === 0 ? 'Tied again: the coin says you!' : `Tied again: the coin says ${who(p, them)}`) : t.win === 0 ? 'You win that one!' : `${who(p, them)} wins that one`;
    body = (
      <div className="flex flex-col items-center gap-3 text-center" role="status" aria-live="polite">
        {hands(showing)}
        <div className="text-muted-foreground flex w-full max-w-xs justify-between px-2 text-sm">
          <span>You{t.auto[0] ? ' (out of time)' : ''}</span>
          <span>{who(p, them)}</span>
        </div>
        {open ? (
          <div className="quest-qd-pop">
            <p className="font-heading text-3xl font-bold">{headline}</p>
            <p className="text-muted-foreground">{throwLine(p, m, showing)}</p>
          </div>
        ) : (
          <p className="font-heading text-3xl font-bold">Rock, paper, scissors…</p>
        )}
      </div>
    );
  } else {
    body = <Picker p={p} m={m} side={side} them={them} pick={v.pick} />;
  }
  return (
    <>
      {header}
      {body}
    </>
  );
}

function Picker({ p, m, side, them, pick }: { p: MinigameProps; m: RpsMatchView; side: 0 | 1; them: string; pick: Hand | null }) {
  const left = useSecondsLeft(m.endsIn);
  const send = (hand: Hand) => {
    if (pick || p.disabled) return;
    p.send({ t: 'pick', hand });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const hand = ({ r: 'rock', p: 'paper', s: 'scissors' } as const)[e.key.toLowerCase() as 'r' | 'p' | 's'];
      if (hand) send(hand);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const theyPicked = m.picked[1 - side];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-heading text-2xl font-bold" role="status" aria-live="polite">
          {pick ? `Waiting for ${who(p, them)}…` : m.throws.at(-1)?.win === null ? 'Tie! Pick again' : 'Pick one!'}
        </p>
        <span className="text-muted-foreground tabular-nums">{left !== null ? `${left}s` : ''}</span>
      </div>
      <ThrowBar ms={m.endsIn} />
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {HANDS.map((h) => {
          const chosen = pick === h;
          return (
            <button
              key={h}
              type="button"
              disabled={p.disabled || (!!pick && !chosen)}
              aria-pressed={chosen}
              onClick={() => send(h)}
              className={cn(
                'relative flex min-h-36 touch-manipulation flex-col items-center justify-center gap-2 rounded-2xl px-1 pt-3 pb-2 text-white shadow-md transition select-none focus-visible:ring-4 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-95 sm:min-h-44',
                chosen && 'ring-(--brand-accent) ring-offset-background ring-4 ring-offset-2',
                pick && !chosen && 'opacity-35',
              )}
              style={{ background: BUTTON_COLORS[h] }}
            >
              <HandArt hand={h} color="#ffffff" dir="up" className="h-20 w-auto sm:h-24" />
              <span className="text-lg font-bold">{HAND_NAMES[h]}</span>
              {chosen && <Check className="absolute top-2 right-2 size-5" aria-hidden />}
            </button>
          );
        })}
      </div>
      <p className="text-muted-foreground flex items-center justify-center gap-1.5 text-sm">
        {theyPicked ? (
          <>
            <Check className="size-4" aria-hidden /> {who(p, them)} has picked
          </>
        ) : (
          <>
            <Hourglass className="size-4" aria-hidden /> {who(p, them)} is picking…
          </>
        )}
      </p>
    </div>
  );
}

// ——— The TV ———

type Size = 'xl' | 'lg' | 'md' | 'sm';

const SIZES: Record<Size, { face: string; name: string; chip: string; hand: string; score: string; line: string; card: string }> = {
  xl: { face: 'size-52 text-[1.6rem]', name: 'text-5xl max-w-[22rem]', chip: 'text-2xl px-5 py-1.5', hand: 'w-72', score: 'text-9xl', line: 'text-4xl', card: 'gap-8 px-10 py-12' },
  lg: { face: 'size-24 text-xl', name: 'text-3xl max-w-[14rem]', chip: 'text-lg px-3 py-1', hand: 'w-32', score: 'text-5xl', line: 'text-xl', card: 'gap-5 px-6 py-4' },
  md: { face: 'size-16 text-base', name: 'text-xl max-w-[9rem]', chip: 'text-sm px-2.5 py-0.5', hand: 'w-24', score: 'text-4xl', line: 'text-base', card: 'gap-3 px-4 py-3' },
  sm: { face: 'size-14 text-base', name: 'text-lg max-w-[7.5rem]', chip: 'text-sm px-2 py-0.5', hand: 'w-20', score: 'text-3xl', line: 'text-sm', card: 'gap-2 px-3 py-2.5' },
};

/** Half against half, everyone's ring and hand are their side's color. */
const sidesOn = (p: MinigameProps) => !!(p.view as RpsView).pairs;
const seatColor = (p: MinigameProps, m: RpsMatchView, side: 0 | 1) => (sidesOn(p) ? sideBg(side === 0 ? 'a' : 'b') : colorOf(p, m.seats[side]));

function TvSide({ p, m, side, size }: { p: MinigameProps; m: RpsMatchView; side: 0 | 1; size: Size }) {
  const k = m.seats[side]!;
  const s = SIZES[size];
  const over = m.phase === 'over';
  const won = over && m.winner === k;
  const lost = over && m.winner !== k;
  const [through, out] = sidesOn(p) ? ['Won!', 'Lost'] : ['Through!', 'Out'];
  const picked = m.phase === 'pick' && m.picked[side];
  const chip = over
    ? m.left === k
      ? { text: 'Left', cls: 'bg-white/15' }
      : won
        ? { text: through!, cls: 'bg-emerald-500 text-white' }
        : { text: out!, cls: 'bg-rose-600 text-white' }
    : m.phase === 'pick'
      ? picked
        ? { text: 'Picked', cls: 'bg-white text-slate-900' }
        : { text: 'Picking…', cls: 'bg-black/30' }
      : { text: '\u00a0', cls: 'bg-transparent' };
  return (
    <div className={cn('flex min-w-0 flex-col items-center gap-2 transition-opacity duration-500', lost && 'opacity-45 grayscale')}>
      <span className="relative">
        {won && <Crown className={cn('text-(--brand-accent) absolute left-1/2 -translate-x-1/2 drop-shadow-lg', size === 'xl' ? '-top-14 size-14' : size === 'lg' ? '-top-8 size-9' : '-top-6 size-6')} aria-hidden />}
        <span key={picked ? 'picked' : 'not'} className={cn('block', picked && 'quest-qd-pop')}>
          <Face p={p} k={k} className={s.face} ring={seatColor(p, m, side)} glow={picked || won} />
        </span>
        {picked && (
          <span className="absolute -right-1 -bottom-1 flex items-center justify-center rounded-full bg-emerald-500 p-1 text-white shadow-lg">
            <Check className={size === 'xl' ? 'size-8' : size === 'lg' ? 'size-5' : 'size-3.5'} aria-hidden />
          </span>
        )}
      </span>
      <span className={cn('font-heading truncate font-bold', s.name)}>{who(p, k)}</span>
      <span className={cn('rounded-full font-semibold whitespace-nowrap', s.chip, chip.cls)}>{chip.text}</span>
    </div>
  );
}

function TvMatch({ p, m, size }: { p: MinigameProps; m: RpsMatchView; size: Size }) {
  // Keyed by the throw, so each reveal pumps the fists once.
  return <TvMatchCard key={`${m.throws.length}:${m.phase === 'pick' ? 'p' : 'r'}`} p={p} m={m} size={size} />;
}

function TvMatchCard({ p, m, size }: { p: MinigameProps; m: RpsMatchView; size: Size }) {
  const s = SIZES[size];
  const last = m.throws.at(-1) ?? null;
  const showing = m.phase === 'pick' || m.left ? null : last;
  const open = useOpen(showing, m.phase === 'over');
  const wins = scoreBefore(m.wins, showing, open);
  const colors: [string, string] = [seatColor(p, m, 0), seatColor(p, m, 1)];
  const line =
    m.phase === 'over'
      ? m.left
        ? `${who(p, m.left)} left`
        : `${who(p, m.winner ?? m.seats[0])} wins ${Math.max(...m.wins)}–${Math.min(...m.wins)}`
      : m.phase === 'reveal' && showing
        ? open
          ? throwLine(p, m, showing)
          : 'Rock, paper, scissors…'
        : last && last.win === null
          ? 'Tie! Throw again'
          : `Game ${Math.min(3, m.wins[0] + m.wins[1] + 1)}`;
  return (
    <div className={cn('grid grid-cols-[1fr_auto_1fr] items-center rounded-3xl bg-white/[0.06] ring-1 ring-white/10', s.card, m.phase === 'over' && 'bg-white/[0.03]')}>
      <TvSide p={p} m={m} side={0} size={size} />
      <div className="flex flex-col items-center gap-1">
        <Thrown t={showing} open={open} colors={colors} sized={s.hand} className={size === 'xl' ? 'gap-6' : 'gap-1'} />
        <Score wins={wins} className={cn('leading-none', s.score)} />
        <span className={cn('max-w-full text-center leading-tight opacity-85', s.line, size === 'sm' || size === 'md' ? 'w-44' : size === 'lg' ? 'w-64' : 'w-[36rem]')}>{line}</span>
        <ThrowBar ms={m.endsIn} className={cn('mt-1 w-full', size === 'xl' ? 'h-3' : 'h-1.5')} />
      </div>
      <TvSide p={p} m={m} side={1} size={size} />
    </div>
  );
}

function TvBye({ p, k, size }: { p: MinigameProps; k: string; size: Size }) {
  const s = SIZES[size];
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-white/25 text-center', s.card)}>
      <Face p={p} k={k} className={s.face} ring={colorOf(p, k)} />
      <span className={cn('font-heading truncate font-bold', s.name)}>{who(p, k)}</span>
      <span className={cn('opacity-80', s.line)}>Bye: straight through</span>
    </div>
  );
}

/**
 * The round's matches, in the room left under the title and over the tray: centred, and
 * shrunk to fit when they'd run over it (a TV beside Quest's standings is narrower and
 * shorter than the whole screen).
 */
function Fit({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = box.current;
    const kid = inner.current;
    if (!el || !kid) return;
    const fit = () => {
      const h = kid.offsetHeight;
      setScale(h > el.clientHeight ? el.clientHeight / h : 1);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    ro.observe(kid);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="relative min-h-0 flex-1">
      <div className="absolute inset-0 flex items-center justify-center">
        <div ref={inner} className="w-full shrink-0" style={{ transform: scale < 1 ? `scale(${scale})` : undefined, width: scale < 1 ? `${100 / scale}%` : undefined }}>
          {children}
        </div>
      </div>
    </div>
  );
}

function RpsTv(p: MinigameProps) {
  const v = p.view as RpsView;
  const stage = v.stages[v.round];
  const next = v.stages[v.round + 1];
  const duel = p.players.length === 2;

  if (!v.pairs && (v.phase === 'shown' || v.phase === 'done')) {
    const champ = v.champion;
    const final = v.matches.find((m) => m.winner === champ);
    const runner = final?.seats.find((k) => k !== champ);
    return (
      <div className="flex h-full flex-col items-center justify-center gap-6 px-10 pt-24 pb-10 text-center">
        <span className="relative mt-16">
          <Crown className="text-(--brand-accent) quest-sc-crown absolute -top-28 left-1/2 size-28 -translate-x-1/2 drop-shadow-2xl" aria-hidden />
          {champ && <Face p={p} k={champ} className="size-64 text-6xl" ring={colorOf(p, champ)} glow />}
        </span>
        <p className="font-heading text-8xl font-bold drop-shadow-lg">{champ ? `${who(p, champ)} wins!` : 'Nobody’s left!'}</p>
        {final && runner && !final.left && (
          <p className="text-4xl opacity-85">
            Beat {who(p, runner)} {Math.max(...final.wins)}–{Math.min(...final.wins)} {duel ? '' : 'in the final'}
          </p>
        )}
      </div>
    );
  }

  const cells = v.matches.length + (v.bye ? 1 : 0);
  const big = v.matches.length === 1 && !v.bye;
  // Two rows at most until there are more than 6, then rows of 4 (3 rows hold the most, 12).
  const size: Size = big ? 'xl' : cells <= 4 ? 'lg' : cells <= 6 ? 'md' : 'sm';
  const cols = big ? 1 : cells <= 4 ? 2 : cells <= 6 ? 3 : 4;
  // A duel is just the one match: no rounds to name.
  const label = duel ? 'Best of 3' : (stage?.label ?? 'Final');
  const title = v.phase === 'round' ? `${label}: get ready!` : v.phase === 'through' ? (next ? `On to ${theStage(next.label, v.round + 1)}!` : 'Done!') : label;
  const sub =
    v.phase === 'through'
      ? `${v.in.length} still in`
      : duel
        ? 'First to win 2 throws: pick Rock, Paper or Scissors on your phone'
        : 'Best of 3 · the winners play the winners';
  const out = v.out.map((o) => o.seat).filter((k) => p.people[k]);

  return (
    <div className={cn('flex h-full flex-col gap-5 px-10 pb-6', v.pairs ? 'pt-6' : 'pt-24')}>
      {v.pairs ? (
        <TvSides pairs={v.pairs}>
          <span className="font-heading text-4xl font-bold">{v.phase === 'round' ? 'Get ready!' : 'Best of 3'}</span>
          <span className="text-2xl opacity-85">The most matches wins</span>
        </TvSides>
      ) : (
      <div className="flex items-end justify-between gap-8">
        <div>
          <p className="font-heading text-5xl leading-none font-bold drop-shadow-lg" role="status" aria-live="polite">
            {title}
          </p>
          <p className="mt-2 text-xl opacity-80">{sub}</p>
        </div>
        {v.stages.length > 1 && (
          <ol className="flex items-center gap-2" aria-label="The rounds">
            {v.stages.map((st, i) => (
              <li key={i} className="flex items-center gap-2">
                <span
                  className={cn(
                    'flex flex-col items-center rounded-2xl px-4 py-2 leading-tight',
                    i === v.round ? 'bg-(--brand-accent) font-bold text-slate-950 shadow-lg' : i < v.round ? 'bg-white/10 opacity-60' : 'bg-white/5 opacity-80 ring-1 ring-white/15',
                  )}
                >
                  <span className="text-xl whitespace-nowrap">{st.label}</span>
                  <span className="text-sm opacity-80">{st.players} players</span>
                </span>
                <span className="text-2xl opacity-40" aria-hidden>
                  ›
                </span>
              </li>
            ))}
            <li>
              <Crown className="text-(--brand-accent) size-10" aria-label="The winner" />
            </li>
          </ol>
        )}
      </div>
      )}

      <Fit>
        <div className={cn('grid gap-x-4 gap-y-6 pt-4', big && 'mx-auto w-full max-w-[90rem]')} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {v.matches.map((m, i) => (
            <TvMatch key={`${v.round}:${i}`} p={p} m={m} size={size} />
          ))}
          {v.bye && <TvBye p={p} k={v.bye} size={size} />}
        </div>
      </Fit>

      {!duel && !v.pairs && (
        <div className="flex items-center gap-6 rounded-3xl bg-black/25 px-6 py-3">
          <span className="shrink-0 text-xl font-semibold">Still in · {v.in.length}</span>
          <ul className="flex min-w-0 flex-1 flex-wrap gap-1.5">
            {v.in.map((k) => (
              <li key={k}>
                <Face p={p} k={k} className="size-10 text-xs" />
              </li>
            ))}
          </ul>
          {out.length > 0 && (
            <>
              <span className="shrink-0 text-xl font-semibold opacity-70">Out · {out.length}</span>
              <ul className="flex min-w-0 flex-wrap gap-1.5 opacity-45 grayscale">
                {out.map((k) => (
                  <li key={k}>
                    <Face p={p} k={k} className="size-8 text-[0.6rem]" />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const screens: MinigameScreens = { Phone: RpsPhone, Tv: RpsTv };
export default screens;
