/**
 * Rune Duel's arena: every wizard's card (health, mana, chills, whether they've picked),
 * the round going off (each wizard's rune flares over their card and the hits land), your
 * hand of runes and Cast, and what happened each round. Works for 2 to 4 wizards: a duel
 * puts your foe across from you; a melee lays everyone out in a grid.
 */
import { Button, cn } from '@webecke/ui';
import { Check, Droplet, Heart, Hourglass, Skull, Snowflake, Sparkles, Timer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_HP, MAX_MANA, RUNES, RUNE_IDS, canCast, type Options, type Pick, type RoundLog, type RuneId, type View, type WizardView } from '../../../shared/runes';
import type { SeatView, TableView } from '../../../shared/table/online';
import { SeatFace } from '../../table/parts';
import type { BoardProps } from '../../table/pages';
import { RUNE_COLORS, RuneGlyph, Sigil } from './art';

/** How long a round's reveal stays on the cards. */
const REVEAL_MS = 2600;

/** `fresh`: play the last round's reveal as soon as it shows (after passing the phone round). */
export function Arena({ t: table, onMove, stamp, fresh }: BoardProps<View, Options>) {
  const t = table as TableView<View>;
  const onCast = onMove as ((p: Pick) => void) | undefined;
  const v = t.state!;
  const you = t.you;
  const me = you !== null ? v.wizards[you] : null;
  const [rune, setRune] = useState<RuneId | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const reveal = useReveal(v.log, !!fresh);

  const foes = useMemo(() => v.wizards.flatMap((w, i) => (i !== you && w.fell === null ? [i] : [])), [v.wizards, you]);
  // A new round: start the pick afresh.
  useEffect(() => {
    setRune(null);
    setTarget(null);
  }, [v.round]);
  // One foe left: every attack is at them.
  const aim = rune && RUNES[rune].attack ? (foes.length === 1 ? foes[0]! : target) : null;
  const picking = !!onCast && !!me && me.fell === null && !v.yourPick && !v.places;
  const ready = !!rune && (!RUNES[rune].attack || aim !== null);

  const order = useMemo(() => {
    // You at the bottom in a duel; in a melee, you first.
    const all = v.wizards.map((_, i) => i);
    if (you === null) return all;
    return v.wizards.length === 2 ? [1 - you, you] : [you, ...all.filter((i) => i !== you)];
  }, [v.wizards, you]);

  const choosingTarget = picking && rune !== null && RUNES[rune].attack && foes.length > 1;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <div className="flex flex-col gap-4">
        <div className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_center,var(--arena-glow),transparent_70%)] p-3 sm:p-5">
          <Sigil className="text-primary/15 absolute top-1/2 left-1/2 size-[130%] max-w-[46rem] -translate-x-1/2 -translate-y-1/2 sm:size-[90%]" />
          <div className="relative flex items-center justify-between gap-2 pb-3">
            <span className="font-heading text-lg font-bold">{v.places ? 'The duel is over' : `Round ${v.round}`}</span>
            <RoundClock timeLeft={v.timeLeft} stamp={stamp} />
          </div>
          <div className={cn('relative grid gap-3', v.wizards.length === 2 ? 'grid-cols-1' : 'grid-cols-2')}>
            {order.map((i) => (
              <WizardCard
                key={i}
                w={v.wizards[i]!}
                seat={t.seats[i]!}
                you={i === you}
                reveal={reveal}
                index={i}
                seats={t.seats}
                targetable={choosingTarget && foes.includes(i)}
                targeted={choosingTarget && target === i}
                onTarget={() => setTarget(i)}
                duel={v.wizards.length === 2}
              />
            ))}
          </div>
        </div>

        {picking && (
          <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-3 sm:p-4" aria-label="Your runes">
            <div className="flex items-center gap-2">
              <h3 className="flex-1 text-lg font-bold">Pick your rune</h3>
              <span className="text-muted-foreground flex items-center gap-1 text-sm">
                <Droplet className="size-4 text-(--mana)" /> {me!.mana} mana
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {RUNE_IDS.map((r) => (
                <RuneCard key={r} rune={r} picked={rune === r} disabled={!canCast(me!, r)} onPick={() => (setRune(r), setTarget(null))} />
              ))}
            </div>
            {choosingTarget && <p className="text-primary font-semibold">{target === null ? 'Now tap a wizard to aim at.' : `Aimed at ${t.seats[target]!.name}.`}</p>}
            <Button size="lg" disabled={!ready} onClick={() => rune && onCast!({ rune, target: RUNES[rune].attack ? aim : null })}>
              <Sparkles />
              {rune ? `Cast ${RUNES[rune].name}${aim !== null ? ` at ${t.seats[aim]!.name}` : ''}` : 'Pick a rune'}
            </Button>
          </section>
        )}
        {!picking && me && me.fell === null && v.yourPick && !v.places && (
          <section className="bg-card shadow-card flex items-center gap-3 rounded-2xl border p-4">
            <RuneGlyph rune={v.yourPick.rune} className="size-12 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">
                {RUNES[v.yourPick.rune].name}
                {v.yourPick.target !== null && ` at ${t.seats[v.yourPick.target]!.name}`}, ready.
              </p>
              <p className="text-muted-foreground flex items-center gap-1 text-sm">
                <Hourglass className="size-4" /> Waiting for {waitingFor(t)}…
              </p>
            </div>
          </section>
        )}
        {me && me.fell !== null && !v.places && <p className="text-muted-foreground text-center">You’re out. Watch the rest fight it out.</p>}
      </div>

      <History log={v.log} seats={t.seats} />
    </div>
  );
}

function waitingFor(t: TableView<View>): string {
  const names = t.seats.filter((s, i) => i !== t.you && s.toAct).map((s) => s.name);
  return names.length ? names.join(', ') : 'the round to go off';
}

/** The last round, shown on the cards for a moment after it goes off. */
function useReveal(log: RoundLog[], fresh: boolean): RoundLog | null {
  const last = log.at(-1) ?? null;
  const seen = useRef(fresh ? log.length - 1 : log.length);
  const [shown, setShown] = useState<RoundLog | null>(null);
  useEffect(() => {
    // Only a round that goes off while the page is open plays; one already played on load doesn't.
    if (log.length > seen.current && last) {
      setShown(last);
      const t = setTimeout(() => setShown(null), REVEAL_MS);
      seen.current = log.length;
      return () => clearTimeout(t);
    }
    seen.current = log.length;
  }, [log.length, last]);
  return shown;
}

function WizardCard({
  w,
  seat,
  you,
  reveal,
  index,
  seats,
  targetable,
  targeted,
  onTarget,
  duel,
}: {
  w: WizardView;
  seat: SeatView;
  you: boolean;
  reveal: RoundLog | null;
  index: number;
  seats: SeatView[];
  targetable: boolean;
  targeted: boolean;
  onTarget: () => void;
  duel: boolean;
}) {
  const cast = reveal?.cast[index] ?? null;
  const taken = reveal ? reveal.hits.filter((h) => (h.how === 'reflected' ? h.from : h.to) === index) : [];
  const damage = taken.reduce((a, h) => a + h.damage, 0) + (reveal && cast ? reveal.decay : 0);
  const healed = reveal?.healed[index] ?? 0;
  const blocked = reveal?.hits.some((h) => h.to === index && (h.how === 'blocked' || h.how === 'reflected'));
  const out = w.fell !== null;
  const Tag = targetable ? 'button' : 'div';
  return (
    <Tag
      {...(targetable ? { type: 'button' as const, onClick: onTarget, 'aria-pressed': targeted, 'aria-label': `Aim at ${seat.name}` } : {})}
      className={cn(
        'bg-card/90 relative flex flex-col gap-2 rounded-2xl border p-3 text-left backdrop-blur transition',
        you && 'border-primary/60',
        out && 'opacity-55 grayscale',
        targetable && 'focus-visible:ring-ring hover:border-primary cursor-pointer focus-visible:ring-2 focus-visible:outline-none active:scale-[0.99]',
        targeted && 'border-primary ring-primary ring-2',
        damage > 0 && 'jolt',
        duel && 'sm:p-4',
      )}
    >
      <div className="flex items-center gap-3">
        <SeatFace seat={seat} className={cn(duel ? 'size-12 sm:size-14' : 'size-10')} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1.5 font-bold">
            <span className="truncate">{seat.name}</span>
            {you && <span className="text-muted-foreground text-xs font-normal">(you)</span>}
          </span>
          <span className="text-muted-foreground flex items-center gap-2 text-sm">
            {out ? (
              <span className="flex items-center gap-1">
                <Skull className="size-4" /> Out in round {w.fell}
              </span>
            ) : seat.place ? null : w.picked ? (
              <span className="text-primary flex items-center gap-1 font-semibold">
                <Check className="size-4" /> Ready
              </span>
            ) : (
              <span className="flex items-center gap-1">
                <Hourglass className="size-4" /> Choosing…
              </span>
            )}
            {w.chill > 0 && !out && (
              <span className="flex items-center gap-1 text-(--frost)" title="Chilled: 2 less mana next round">
                <Snowflake className="size-4" /> Chilled
              </span>
            )}
          </span>
        </div>
        {cast && (
          <span key={reveal!.round} className="flare relative flex shrink-0 flex-col items-center" aria-label={`Cast ${RUNES[cast].name}`}>
            <RuneGlyph rune={cast} className={duel ? 'size-14' : 'size-11'} />
            <span className="text-xs font-bold" style={{ color: RUNE_COLORS[cast] }}>
              {RUNES[cast].name}
            </span>
          </span>
        )}
      </div>
      <Bar value={w.hp} max={MAX_HP} label="Health" icon={<Heart className="size-4 text-(--hp)" />} className="bg-(--hp)" />
      <Pips value={w.mana} />
      {reveal && (damage > 0 || healed > 0 || blocked) && (
        <span key={`n${reveal.round}`} className="float-up pointer-events-none absolute top-2 right-3 flex flex-col items-end text-xl font-black drop-shadow">
          {damage > 0 && <span className="text-(--hp)">−{damage}</span>}
          {healed > 0 && <span className="text-(--mend)">+{healed}</span>}
          {blocked && damage === 0 && <span className="text-(--ward)">Blocked!</span>}
        </span>
      )}
      {reveal && taken.length > 0 && (
        <ul className="text-muted-foreground text-xs">
          {taken.map((h, k) => (
            <li key={k}>
              {h.how === 'reflected' ? 'Own Storm thrown back' : `${RUNES[h.rune].name} from ${seats[h.from]!.name}`}
              {h.how === 'broke' ? ', ward broken' : ''}: {h.damage}
            </li>
          ))}
        </ul>
      )}
    </Tag>
  );
}

function Bar({ value, max, label, icon, className }: { value: number; max: number; label: string; icon: React.ReactNode; className?: string }) {
  return (
    <div className="flex items-center gap-2" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      {icon}
      <span className="bg-muted relative h-3 flex-1 overflow-hidden rounded-full">
        <span className={cn('absolute inset-y-0 left-0 rounded-full transition-[width] duration-700', className)} style={{ width: `${(value / max) * 100}%` }} />
      </span>
      <span className="w-12 text-right text-sm font-bold tabular-nums">
        {value}/{max}
      </span>
    </div>
  );
}

function Pips({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-2" role="meter" aria-label="Mana" aria-valuemin={0} aria-valuemax={MAX_MANA} aria-valuenow={value}>
      <Droplet className="size-4 text-(--mana)" />
      <span className="flex flex-1 gap-1">
        {Array.from({ length: MAX_MANA }, (_, i) => (
          <span key={i} className={cn('h-2.5 flex-1 rounded-full transition-colors duration-500', i < value ? 'bg-(--mana)' : 'bg-muted')} />
        ))}
      </span>
      <span className="w-12 text-right text-sm font-bold tabular-nums">{value}</span>
    </div>
  );
}

function RuneCard({ rune, picked, disabled, onPick }: { rune: RuneId; picked: boolean; disabled: boolean; onPick: () => void }) {
  const r = RUNES[rune];
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      aria-pressed={picked}
      className={cn(
        'bg-muted/40 focus-visible:ring-ring relative flex min-h-24 flex-col items-start gap-1 rounded-xl border p-2 text-left transition focus-visible:ring-2 focus-visible:outline-none active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35',
        picked && 'ring-2',
      )}
      style={picked ? { borderColor: RUNE_COLORS[rune], boxShadow: `0 0 18px -4px ${RUNE_COLORS[rune]}`, ['--tw-ring-color' as string]: RUNE_COLORS[rune] } : undefined}
    >
      <span className="flex w-full items-center gap-2">
        <RuneGlyph rune={rune} className="size-8 shrink-0" />
        <span className="flex-1 font-bold">{r.name}</span>
        <span className="flex items-center gap-0.5 text-sm font-bold text-(--mana)" aria-label={`${r.cost} mana`}>
          {r.cost}
          <Droplet className="size-3.5" />
        </span>
      </span>
      <span className="text-muted-foreground text-xs leading-snug">{r.text}</span>
    </button>
  );
}

/** The round's clock, counting down on the phone from what the table said was left. */
function RoundClock({ timeLeft, stamp }: { timeLeft: number | null; stamp: number }) {
  const [now, setNow] = useState(() => Date.now());
  const got = useRef({ stamp, at: Date.now() });
  if (got.current.stamp !== stamp) got.current = { stamp, at: Date.now() };
  useEffect(() => {
    if (timeLeft === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [timeLeft, stamp]);
  if (timeLeft === null) return null;
  const secs = Math.max(0, Math.ceil((got.current.at + timeLeft - now) / 1000));
  return (
    <span className={cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', secs <= 5 && 'text-(--hp)')} role="timer" aria-label={`${secs} seconds left`}>
      <Timer className="size-4" /> {secs}s
    </span>
  );
}

/** Every round so far, newest first, in words. */
function History({ log, seats }: { log: RoundLog[]; seats: SeatView[] }) {
  const name = (i: number) => seats[i]?.name ?? '?';
  return (
    <section className="bg-card shadow-card flex max-h-[32rem] flex-col gap-2 overflow-y-auto rounded-2xl border p-4" aria-label="What happened">
      <h3 className="text-lg font-bold">{seats.length > 2 ? 'The fight so far' : 'The duel so far'}</h3>
      {log.length === 0 && <p className="text-muted-foreground text-sm">Nothing yet. Every wizard picks a rune in secret; they all go off at once.</p>}
      <ol className="flex flex-col gap-3">
        {[...log].reverse().map((l) => (
          <li key={l.round} className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground font-semibold">Round {l.round}</span>
            <span className="flex flex-wrap gap-1.5">
              {l.cast.map((r, i) =>
                r ? (
                  <span key={i} className="bg-muted inline-flex items-center gap-1 rounded-full py-0.5 pr-2 pl-1">
                    <RuneGlyph rune={r} className="size-5" />
                    {name(i)}
                    {RUNES[r].attack && l.picks[i]!.target !== null && <span className="text-muted-foreground">→ {name(l.picks[i]!.target!)}</span>}
                  </span>
                ) : null,
              )}
            </span>
            <ul className="text-muted-foreground">
              {l.hits.map((h, k) => (
                <li key={k}>{hitLine(h, name)}</li>
              ))}
              {l.healed.map((x, i) => (x > 0 ? <li key={`h${i}`}>{name(i)} healed {x}.</li> : null))}
              {l.decay > 0 && <li>The arena bit everyone for {l.decay}.</li>}
              {l.fell.map((i) => (
                <li key={`f${i}`} className="text-foreground font-semibold">
                  {name(i)} fell.
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** “Ann’s”, or “Your” for the person playing on this phone. */
const whose = (n: string) => (n === 'You' ? 'Your' : `${n}’s`);

function hitLine(h: RoundLog['hits'][number], name: (i: number) => string): string {
  const what = RUNES[h.rune].name;
  switch (h.how) {
    case 'blocked':
      return `${whose(name(h.to))} Ward blocked ${whose(name(h.from)).replace(/^Your$/, 'your')} ${what}.`;
    case 'broke':
      return `${whose(name(h.from))} Storm broke ${whose(name(h.to)).replace(/^Your$/, 'your')} Ward: ${h.damage}.`;
    case 'reflected':
      return `${whose(name(h.to))} Mirror threw ${whose(name(h.from)).replace(/^Your$/, 'your')} Storm back: ${h.damage} to ${name(h.from)}.`;
    default:
      return `${whose(name(h.from))} ${what} hit ${name(h.to)}: ${h.damage}.`;
  }
}
