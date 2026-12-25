/**
 * Mahjong's board: the table seen from your seat (you at the bottom, the others round the
 * felt with their melds, flowers and thrown tiles), the tile on offer in the middle, what
 * you can do now (throw, claim, win, kong), your hand, the end of each hand, and beside it
 * the scores and what happened. Thrown tiles that came in together land one after another.
 */
import { Button, cn } from '@webecke/ui';
import { Crown, Hourglass, Timer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FAAN, LENGTHS, LIMIT, WIND_NAMES, basePoints, tileName, type LogEntry, type MeldView, type Move, type Options, type PlayerView, type View } from '../../../shared/mahjong';
import type { TableView } from '../../../shared/table/online';
import type { BoardProps } from '../../table/pages';
import { Panel, SeatFace } from '../../table/parts';
import { short, Tile } from './Tile';

/** How long between thrown tiles landing, when several came in at once. */
const STEP_MS = 420;
const WIND_GLYPHS = ['東', '南', '西', '北'];

const POND = 'w-[15px] sm:w-[21px] lg:w-[23px]';
const SMALL = 'w-[12px] sm:w-[16px]';
const MINE = 'w-[24px] sm:w-[30px]';

export function MahjongBoard({ t: table, onMove }: BoardProps<View, Options>) {
  const t = table as TableView<View, Options>;
  const v = t.state!;
  const me = t.you ?? 0;
  const name = (i: number) => (t.you === i ? 'You' : (t.seats[i]?.name ?? `Seat ${i + 1}`));
  const fresh = useFresh(v);
  const settled = useSettled(fresh.size * STEP_MS, v.turns);
  const canAct = !!onMove && t.you !== null && settled;
  const send = (m: Move) => onMove?.(m);
  const at = (d: number) => (me + d) % 4;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_19rem]">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="mj-felt grid grid-cols-[1fr_1.2fr_1fr] gap-1.5 rounded-3xl p-2 sm:gap-3 sm:p-4">
          <SeatArea className="row-span-3" t={t} seat={at(3)} name={name(at(3))} fresh={fresh} side="left" />
          <SeatArea t={t} seat={at(2)} name={name(at(2))} fresh={fresh} side="top" />
          <SeatArea className="row-span-3" t={t} seat={at(1)} name={name(at(1))} fresh={fresh} side="right" />
          <Centre v={v} me={me} name={name} />
          <SeatArea t={t} seat={me} name={name(me)} fresh={fresh} side="bottom" />
        </div>
        {v.result && (v.phase === 'scored' || v.phase === 'done') ? (
          <HandOver t={t} v={v} name={name} canAct={!!onMove && t.you !== null} send={send} />
        ) : (
          <Actions t={t} v={v} name={name} canAct={canAct} send={send} />
        )}
        {t.you !== null && v.phase !== 'scored' && v.phase !== 'done' && <YourHand v={v} me={me} canAct={canAct} send={send} />}
      </div>
      <aside className="flex flex-col gap-4">
        <Scores t={t} v={v} name={name} />
        <Log v={v} name={name} />
        <FaanList opts={v.opts} />
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// Tiles landing one after another.

/** Thrown tiles new since the last view: `<seat>:<index>` → their place in line. */
function useFresh(v: View): Map<string, number> {
  const seen = useRef<{ turns: number; counts: number[] } | null>(null);
  const fresh = useMemo(() => {
    const out = new Map<string, number>();
    const prev = seen.current;
    if (!prev || v.turns <= prev.turns) return out;
    const newEntries = v.log.slice(Math.max(0, v.log.length - (v.turns - prev.turns)));
    const next = [...prev.counts];
    let order = 0;
    for (const e of newEntries) {
      if (e.t === 'deal') next.fill(0);
      if (e.t !== 'discard') continue;
      out.set(`${e.seat}:${next[e.seat]}`, order++);
      next[e.seat]! += 1;
    }
    return out;
  }, [v.turns, v.log]);
  useEffect(() => {
    seen.current = { turns: v.turns, counts: v.players.map((p) => p.discards.length) };
  }, [v.turns, v.players]);
  return fresh;
}

/** False for `ms` after `key` changes: buttons wait until the tiles have landed. */
function useSettled(ms: number, key: unknown): boolean {
  const [done, setDone] = useState(true);
  useEffect(() => {
    if (ms <= 0) return setDone(true);
    setDone(false);
    const id = setTimeout(() => setDone(true), ms);
    return () => clearTimeout(id);
  }, [ms, key]);
  return done;
}

// ---------------------------------------------------------------------------------------
// The felt.

function WindBadge({ wind, className }: { wind: number; className?: string }) {
  return (
    <span className={cn('mj-wind inline-flex size-6 shrink-0 items-center justify-center rounded-md text-sm font-bold', wind === 0 && 'mj-wind-east', className)} title={`${WIND_NAMES[wind]} seat`}>
      {WIND_GLYPHS[wind]}
    </span>
  );
}

function Melds({ melds, size, className }: { melds: MeldView[]; size: string; className?: string }) {
  if (!melds.length) return null;
  return (
    <div className={cn('flex flex-wrap gap-1.5', className)}>
      {melds.map((m, i) => (
        <span key={i} className="flex gap-px" title={m.kind === 'chow' ? 'Chow' : m.kind === 'pung' ? 'Pung' : m.concealed ? 'Concealed kong' : 'Kong'}>
          {m.tiles.map((k, j) => (
            <Tile key={j} k={k} className={size} />
          ))}
        </span>
      ))}
    </div>
  );
}

function Flowers({ flowers, size }: { flowers: number[]; size: string }) {
  if (!flowers.length) return null;
  return (
    <span className="flex gap-px" aria-label={`Flowers: ${flowers.map(tileName).join(', ')}`}>
      {flowers.map((k, i) => (
        <Tile key={i} k={k} className={size} />
      ))}
    </span>
  );
}

function SeatArea({ t, seat, name, fresh, side, className }: { t: TableView<View>; seat: number; name: string; fresh: Map<string, number>; side: 'left' | 'top' | 'right' | 'bottom'; className?: string }) {
  const v = t.state!;
  const p = v.players[seat]!;
  const s = t.seats[seat]!;
  const turn = v.phase === 'turn' && v.turn === seat;
  const last = v.offer && v.offer.seat === seat ? p.discards.length - 1 : -1;
  return (
    <section className={cn('mj-seat flex min-w-0 flex-col gap-1.5 rounded-2xl p-1.5 sm:p-2.5', turn && 'mj-seat-turn', className)} aria-label={`${name}${turn ? (name === 'You' ? ', your turn' : ', their turn') : ''}`}>
      {side !== 'bottom' && (
        <>
          <div className="flex min-w-0 items-center gap-1.5">
            <SeatFace seat={s} className="hidden size-7 sm:inline-flex" />
            <WindBadge wind={p.wind} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
          </div>
          <div className="flex items-center justify-between gap-1 text-xs">
            <span className="tabular-nums opacity-80">{p.count} tiles</span>
            <span className={cn('font-semibold tabular-nums', p.score > 0 ? 'text-emerald-300' : p.score < 0 ? 'text-rose-300' : 'opacity-80')}>{p.score > 0 ? `+${p.score}` : p.score}</span>
          </div>
          <Melds melds={p.melds} size={SMALL} />
          <Flowers flowers={p.flowers} size={SMALL} />
        </>
      )}
      {/* Side columns are narrow on a phone: five thrown tiles a row there, six everywhere else. */}
      <div className={cn('grid w-fit gap-px', side === 'top' || side === 'bottom' ? 'mx-auto grid-cols-6' : 'grid-cols-5 sm:grid-cols-6')} aria-label={`${name} threw ${p.discards.length} tiles`}>
        {p.discards.map((d, i) => {
          const order = fresh.get(`${seat}:${i}`);
          return (
            <span key={i} className={cn(order !== undefined && 'mj-land', i === last && 'mj-last rounded-[3px]')} style={order !== undefined ? { animationDelay: `${order * STEP_MS}ms` } : undefined}>
              <Tile k={d.t} className={POND} faded={d.taken} />
            </span>
          );
        })}
      </div>
    </section>
  );
}

function Centre({ v, me, name }: { v: View; me: number; name: (i: number) => string }) {
  const rel = (v.turn - me + 4) % 4;
  const arrow = ['▼', '▶', '▲', '◀'][rel]!;
  const round = v.opts.length === 'one' ? 'One hand' : `${WIND_NAMES[v.prevailing]} round`;
  return (
    <div className="mj-centre flex flex-col items-center justify-center gap-1 rounded-2xl p-2 text-center">
      <span className="text-[0.65rem] font-semibold tracking-widest uppercase opacity-80">{round}</span>
      <span className="font-heading text-xl font-bold sm:text-2xl" aria-label={`${WIND_NAMES[v.prevailing]} round`}>
        {WIND_GLYPHS[v.prevailing]}
      </span>
      <span className="text-xs tabular-nums opacity-90">
        Hand {v.hand} · {v.wall} left
      </span>
      {v.offer && (v.phase === 'claim' || v.phase === 'rob') ? (
        <span className="flex flex-col items-center gap-0.5">
          <Tile k={v.offer.tile} className="mj-pulse w-[30px] sm:w-[40px]" />
          <span className="text-[0.7rem] leading-tight">{v.phase === 'rob' ? `${name(v.offer.seat)} added a kong` : `${name(v.offer.seat)} threw`}</span>
        </span>
      ) : (
        v.phase === 'turn' && (
          <span className="text-sm" aria-label={v.turn === me && v.you !== null ? 'Your turn' : `${name(v.turn)}’s turn`}>
            <span aria-hidden>{arrow}</span> {v.turn === me && v.you !== null ? 'Your turn' : name(v.turn)}
          </span>
        )
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// What you can do.

function Countdown({ deadline }: { deadline: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [deadline]);
  if (deadline === null) return null;
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  return (
    <span className={cn('inline-flex items-center gap-1 text-sm tabular-nums', left <= 5 ? 'text-destructive font-semibold' : 'text-muted-foreground')}>
      <Timer className="size-4" /> {left}s
    </span>
  );
}

function Prompt({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="bg-card shadow-card flex min-h-16 flex-wrap items-center gap-2 rounded-2xl border p-3" aria-live="polite">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</div>
      {aside}
    </div>
  );
}

function Actions({ t, v, name, canAct, send }: { t: TableView<View>; v: View; name: (i: number) => string; canAct: boolean; send: (m: Move) => void }) {
  const o = v.options;
  const clock = <Countdown deadline={v.deadline} />;
  if (canAct && o.claim && v.offer) {
    const tile = v.offer.tile;
    return (
      <Prompt aside={clock}>
        <span className="flex items-center gap-2 font-semibold">
          <Tile k={tile} className="w-[28px]" />
          {v.phase === 'rob' ? `Rob ${name(v.offer.seat)}’s kong?` : `${name(v.offer.seat)} threw ${short(tile)}`}
        </span>
        <span className="flex flex-wrap gap-2">
          {o.claim.win && (
            <Button size="lg" onClick={() => send({ t: 'win' })} autoFocus>
              <Crown /> Win!
            </Button>
          )}
          {o.claim.kong && (
            <Button size="lg" variant="secondary" onClick={() => send({ t: 'kong' })}>
              Kong
            </Button>
          )}
          {o.claim.pung && (
            <Button size="lg" variant="secondary" onClick={() => send({ t: 'pung' })}>
              Pung
            </Button>
          )}
          {o.claim.chows.map((low) => (
            <Button key={low} size="lg" variant="secondary" onClick={() => send({ t: 'chow', low })} aria-label={`Chow ${short(low)} to ${short(low + 2)}`}>
              Chow
              <span className="flex gap-px">
                {[low, low + 1, low + 2].map((k) => (
                  <Tile key={k} k={k} className="w-[14px]" />
                ))}
              </span>
            </Button>
          ))}
          <Button size="lg" variant="outline" onClick={() => send({ t: 'pass' })} autoFocus={!o.claim.win}>
            Pass
          </Button>
        </span>
      </Prompt>
    );
  }
  if (canAct && o.discard) {
    return (
      <Prompt aside={clock}>
        <span className="font-semibold">{o.win ? 'You can win!' : v.drawn === null ? 'Throw a tile to finish your claim.' : 'Your turn: throw a tile.'}</span>
        {o.win && (
          <Button size="lg" onClick={() => send({ t: 'win' })} autoFocus>
            <Crown /> Win (self-drawn)
          </Button>
        )}
        {o.kongs.map((k) => (
          <Button key={k} size="lg" variant="secondary" onClick={() => send({ t: 'kong', tile: k })} aria-label={`Kong of ${short(k)}`}>
            Kong <Tile k={k} className="w-[16px]" />
          </Button>
        ))}
        <span className="text-muted-foreground w-full text-sm">Tap a tile to pick it, then tap it again (or press Enter) to throw it.</span>
      </Prompt>
    );
  }
  const waiting =
    v.phase === 'claim' || v.phase === 'rob'
      ? v.deciding > 0
        ? 'Someone is deciding whether to claim…'
        : '…'
      : v.phase === 'turn'
        ? t.you === v.turn
          ? 'Your turn…'
          : `${name(v.turn)} is thinking…`
        : '…';
  return (
    <Prompt aside={clock}>
      <span className="text-muted-foreground inline-flex items-center gap-2">
        <Hourglass className="size-4" /> {waiting}
      </span>
    </Prompt>
  );
}

function YourHand({ v, me, canAct, send }: { v: View; me: number; canAct: boolean; send: (m: Move) => void }) {
  const p = v.players[me]!;
  const hand = p.hand ?? [];
  // The tile just drawn sits apart at the end.
  const drawnAt = v.drawn !== null ? hand.lastIndexOf(v.drawn) : -1;
  const rest = drawnAt >= 0 ? hand.filter((_, i) => i !== drawnAt) : hand;
  const tiles = drawnAt >= 0 ? [...rest, v.drawn!] : rest;
  const [picked, setPicked] = useState<number | null>(null);
  const canThrow = canAct && v.options.discard;
  useEffect(() => setPicked(null), [v.turns]);

  function tap(i: number) {
    if (!canThrow) return;
    if (picked === i) send({ t: 'discard', tile: tiles[i]! });
    else setPicked(i);
  }

  return (
    <section className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-2 sm:p-3" aria-label="Your hand">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <WindBadge wind={p.wind} />
        <span className="font-semibold">Your hand</span>
        <span className={cn('font-semibold tabular-nums', p.score > 0 ? 'text-emerald-600 dark:text-emerald-400' : p.score < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-muted-foreground')}>
          {p.score > 0 ? `+${p.score}` : p.score} points
        </span>
        <span className="flex-1" />
        <Flowers flowers={p.flowers} size="w-[18px] sm:w-[22px]" />
      </div>
      <Melds melds={p.melds} size={MINE} />
      <div className="flex items-end gap-0.5 pt-3 sm:gap-1">
        {tiles.map((k, i) => {
          const isDrawn = drawnAt >= 0 && i === tiles.length - 1;
          const up = picked === i;
          return (
            <button
              key={`${i}:${k}`}
              type="button"
              className={cn('mj-handtile max-w-[3.4rem] min-w-0 flex-1 rounded-[5px] transition-transform', isDrawn && 'ml-1.5 sm:ml-3', up && '-translate-y-3', !canThrow && 'cursor-default')}
              onClick={() => tap(i)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  e.preventDefault();
                  const next = (i + (e.key === 'ArrowRight' ? 1 : -1) + tiles.length) % tiles.length;
                  (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
                  if (canThrow) setPicked(next);
                }
              }}
              aria-pressed={up}
              aria-label={`${tileName(k)}${isDrawn ? ', just drawn' : ''}${up ? '. Tap again to throw it' : ''}`}
            >
              <Tile k={k} className="w-full" title={tileName(k)} />
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------
// The end of a hand.

function HandOver({ t, v, name, canAct, send }: { t: TableView<View>; v: View; name: (i: number) => string; canAct: boolean; send: (m: Move) => void }) {
  const r = v.result!;
  const w = r.winner;
  const headline = w === null ? 'Nobody won: the wall ran out' : w === t.you ? 'You win the hand!' : `${name(w)} wins the hand`;
  const how = w === null ? 'No points change hands.' : r.from === null ? 'Self-drawn: everyone else pays.' : `On ${r.from === t.you ? 'your' : `${name(r.from)}’s`} ${short(r.tile!)}: ${r.from === t.you ? 'you pay' : 'they pay'} double.`;
  const others = [0, 1, 2, 3].filter((i) => i !== w);
  return (
    <Panel className="pop">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-heading text-2xl font-bold">{headline}</p>
        <span className="text-muted-foreground text-sm">Hand {r.hand}</span>
      </div>
      <p className="text-muted-foreground">{how}</p>
      {w !== null && (
        <>
          <WinningHand hand={r.hands[w]!} melds={v.players[w]!.melds} tile={r.tile} />
          <ul className="divide-y rounded-xl border">
            {r.faan.map((f, i) => (
              <li key={i} className="flex items-center justify-between px-3 py-1.5">
                <span>{f.name}</span>
                <span className="font-semibold tabular-nums">{f.faan >= LIMIT ? 'Limit' : `${f.faan} faan`}</span>
              </li>
            ))}
            {!r.faan.length && <li className="text-muted-foreground px-3 py-1.5">A plain hand: no faan</li>}
            <li className="bg-muted/50 flex items-center justify-between px-3 py-1.5 font-semibold">
              <span>Total</span>
              <span className="tabular-nums">
                {r.total >= LIMIT ? 'Limit' : `${r.total} faan`} · {basePoints(r.total)} points
              </span>
            </li>
          </ul>
        </>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-muted/40 flex flex-col rounded-xl px-3 py-2">
            <span className="truncate text-sm">{name(i)}</span>
            <span className={cn('font-heading text-lg font-bold tabular-nums', r.delta[i]! > 0 ? 'text-emerald-600 dark:text-emerald-400' : r.delta[i]! < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-muted-foreground')}>
              {r.delta[i]! > 0 ? `+${r.delta[i]}` : r.delta[i] === 0 ? '±0' : r.delta[i]}
            </span>
          </div>
        ))}
      </div>
      <details className="rounded-xl border px-3 py-2">
        <summary className="cursor-pointer font-semibold">Everyone’s hands</summary>
        <div className="mt-2 flex flex-col gap-2">
          {others.map((i) => (
            <div key={i} className="flex flex-col gap-1">
              <span className="text-sm">{name(i)}</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="flex gap-px">
                  {r.hands[i]!.map((k, j) => (
                    <Tile key={j} k={k} className="w-[18px] sm:w-[22px]" />
                  ))}
                </span>
                <Melds melds={v.players[i]!.melds} size="w-[18px] sm:w-[22px]" />
              </div>
            </div>
          ))}
        </div>
      </details>
      {v.phase === 'scored' && (
        <div className="flex flex-wrap items-center gap-3">
          {canAct && v.options.next ? (
            <Button size="lg" onClick={() => send({ t: 'next' })} autoFocus>
              Next hand
            </Button>
          ) : (
            <span className="text-muted-foreground inline-flex items-center gap-2">
              <Hourglass className="size-4" /> Waiting for {4 - v.ready.length} to be ready…
            </span>
          )}
          <Countdown deadline={v.deadline} />
        </div>
      )}
    </Panel>
  );
}

function WinningHand({ hand, melds, tile }: { hand: number[]; melds: MeldView[]; tile: number | null }) {
  const winAt = tile === null ? -1 : hand.lastIndexOf(tile);
  return (
    <div className="flex flex-wrap items-end gap-2">
      <span className="flex gap-px">
        {hand.map((k, i) => (
          <span key={i} className={cn(i === winAt && 'mj-last rounded-[4px]')}>
            <Tile k={k} className="w-[22px] sm:w-[30px]" />
          </span>
        ))}
      </span>
      <Melds melds={melds} size="w-[22px] sm:w-[30px]" />
    </div>
  );
}

// ---------------------------------------------------------------------------------------
// Beside the table.

function Scores({ t, v, name }: { t: TableView<View>; v: View; name: (i: number) => string }) {
  const length = LENGTHS.find((l) => l.value === v.opts.length)!;
  return (
    <Panel title="Scores">
      <ol className="divide-y rounded-xl border">
        {[0, 1, 2, 3].map((i) => {
          const p: PlayerView = v.players[i]!;
          return (
            <li key={i} className="flex min-h-12 items-center gap-2 px-3 py-1.5">
              <WindBadge wind={p.wind} />
              <SeatFace seat={t.seats[i]!} className="size-7" />
              <span className="min-w-0 flex-1 truncate font-semibold">
                {name(i)}
                {i === v.dealer && <span className="text-muted-foreground text-xs font-normal"> · dealer</span>}
              </span>
              <span className="font-heading font-bold tabular-nums">{p.score}</span>
            </li>
          );
        })}
      </ol>
      <p className="text-muted-foreground text-sm">
        {length.label} · at least {v.opts.minFaan} faan to win{v.opts.flowers ? '' : ' · no flowers'}
      </p>
    </Panel>
  );
}

export function describe(e: LogEntry, name: (i: number) => string): string {
  switch (e.t) {
    case 'deal':
      return `Hand ${e.hand}: ${name(e.dealer)} deal${name(e.dealer) === 'You' ? '' : 's'}`;
    case 'discard':
      return `${name(e.seat)} threw ${short(e.tile)}`;
    case 'claim':
      return `${name(e.seat)} claimed ${short(e.tile)} for a ${e.kind}`;
    case 'kong':
      return `${name(e.seat)} made a kong of ${short(e.tile)}`;
    case 'flower':
      return `${name(e.seat)} set aside the ${tileName(e.tile)}`;
    case 'win':
      return e.from === null ? `${name(e.seat)} won, self-drawn` : `${name(e.seat)} won on ${name(e.from) === 'You' ? 'your' : `${name(e.from)}’s`} tile`;
    case 'draw':
      return 'The wall ran out';
  }
}

function Log({ v, name }: { v: View; name: (i: number) => string }) {
  const lines = v.log.filter((e) => e.t !== 'flower').slice(-8).reverse();
  return (
    <Panel title="What happened">
      <ol className="flex flex-col gap-1 text-sm">
        {lines.map((e, i) => (
          <li key={`${v.turns}:${i}`} className={cn(i === 0 ? 'font-semibold' : 'text-muted-foreground')}>
            {describe(e, name)}
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function FaanList({ opts }: { opts: Options }) {
  return (
    <details className="bg-card shadow-card rounded-2xl border p-4">
      <summary className="cursor-pointer font-semibold">Scoring (faan)</summary>
      <ul className="mt-3 grid gap-1 text-sm">
        {FAAN.filter((f) => opts.flowers || !/flower/i.test(f.name)).map((f) => (
          <li key={f.name} className="flex justify-between gap-2">
            <span>{f.name}</span>
            <span className="text-muted-foreground tabular-nums">{f.faan >= LIMIT ? 'Limit' : f.faan}</span>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground mt-3 text-sm">
        Points per faan: 0 → 1, 1 → 2, 2 → 4, 3 → 8, then up to {basePoints(LIMIT)} at the limit ({LIMIT} faan). The thrower of a winning tile pays double; a self-drawn win, everyone pays.
      </p>
    </details>
  );
}
