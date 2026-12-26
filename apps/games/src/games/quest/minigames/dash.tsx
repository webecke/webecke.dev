/**
 * Dash Race on the phones (shared/quest/minigames/dash.ts): Dungeon Dash's own rules
 * (shared/dash.ts) and board (src/games/dash/Board.tsx), from the race's seed. Going down
 * takes no pick. Moves: the pad (on touch, not release), a tap on the board, the arrow keys
 * or WASD, and Space to wait.
 *
 * Each phone streams where its hero is after every move (`DashAt`). The TV (`Field`) draws
 * the floors people are on from the seed (`dashFloor`), as big as the stage allows and
 * never overlapping, with everyone's picture and name on the square they stand on.
 */
import { cn } from '@webecke/ui';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Hourglass } from 'lucide-react';
import { useEffect, useId, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { H, W, act, score, type DashState, type Dir } from '../../../../shared/dash';
import { dashDown, dashFloor, dashRaceRun } from '../../../../shared/quest/minigames/dash';
import { keyDirection, useKeys } from '../../arcade/Arcade';
import { Board, DASH_CELL, Terrain } from '../../dash/Board';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, useBoxSize, type ScoreFieldProps, type ScoreRunProps } from '../kits/race';
import { inkOn } from '../props';
import { gridFit } from './field-layout';
import { RunHud } from './hud';

/** What a phone streams after each move: its floor, where it stands, its hearts, and 1 once it's out. */
type DashAt = [depth: number, x: number, y: number, hp: number, out?: 1];

const at = (s: DashState): DashAt => (s.phase === 'dead' ? [s.depth, s.player.x, s.player.y, s.player.hp, 1] : [s.depth, s.player.x, s.player.y, s.player.hp]);

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

function Run({ seed, playing, onScore, onOut, stream }: ScoreRunProps) {
  const [run, setRun] = useState(() => ({ seed, state: dashRaceRun(seed) }));
  const [facing, setFacing] = useState<1 | -1>(1);
  if (run.seed !== seed) setRun({ seed, state: dashRaceRun(seed) });
  const state = run.state;
  const sendTo = useRef(stream);
  sendTo.current = stream;

  // Where everyone starts, the moment the race does.
  useEffect(() => {
    if (playing) sendTo.current?.send(at(run.state));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, seed]);

  function move(action: Dir | 'wait') {
    if (!playing || state.phase !== 'play') return;
    if (action === 1) setFacing(1);
    if (action === 3) setFacing(-1);
    let next = act(state, action);
    if (next.events.some((e) => e.type === 'hurt')) haptic(next.phase === 'dead' ? 'buzz' : 'tick');
    if (next.phase === 'boon') next = dashDown(next, seed);
    setRun({ seed, state: next });
    onScore(score(next));
    if (next !== state) stream?.send(at(next));
    if (next.phase === 'dead') onOut();
  }

  useKeys((e) => {
    if (!playing) return;
    const dir = keyDirection(e.key);
    if (dir !== null) {
      e.preventDefault();
      move(dir);
    } else if (e.key === ' ' || e.key === '.') {
      e.preventDefault();
      move('wait');
    }
  });

  return (
    <div className="mx-auto flex flex-col gap-2" style={{ width: 'min(100%, calc((100svh - 22rem) * 7 / 9))' }}>
      <div className="aspect-[7/9] w-full">
        <Board state={state} facing={facing} onMove={move} />
      </div>
      <RunHud inline hearts={state.player.hp} max={state.player.maxHp} detail={`Floor ${state.depth}`} />
      <Pad onMove={move} disabled={!playing || state.phase !== 'play'} />
    </div>
  );
}

/** The arrows, with Wait in the middle: each moves the moment it's touched. */
function Pad({ onMove, disabled }: { onMove: (a: Dir | 'wait') => void; disabled: boolean }) {
  const button = (action: Dir | 'wait', label: string, icon: ReactNode) => (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onPointerDown={(e) => {
        e.preventDefault();
        onMove(action);
      }}
      onKeyDown={(e) => {
        // The page's keys move already; Enter or Space on a focused arrow presses it.
        if (e.key === 'Enter') {
          e.preventDefault();
          onMove(action);
        }
      }}
      className="bg-card shadow-card focus-visible:ring-ring active:bg-muted flex h-12 touch-none items-center justify-center rounded-xl border disabled:opacity-50 focus-visible:ring-2 focus-visible:outline-none"
    >
      {icon}
    </button>
  );
  return (
    <div className="grid w-full touch-none grid-cols-5 gap-2 select-none" role="group" aria-label="Move">
      {button(3, 'Left', <ArrowLeft className="size-6" />)}
      {button(0, 'Up', <ArrowUp className="size-6" />)}
      {button('wait', 'Wait a turn', <Hourglass className="size-5" />)}
      {button(2, 'Down', <ArrowDown className="size-6" />)}
      {button(1, 'Right', <ArrowRight className="size-6" />)}
    </div>
  );
}

/** Someone on the TV, from their phone's stream. */
interface Delver {
  depth: number;
  x: number;
  y: number;
  hp: number;
  out: boolean;
  /** Hearts lost so far, so each loss flashes once. */
  hurts: number;
}

/** The most floors on the TV at once; anyone further up is listed under them. */
const MAX_FLOORS = 4;
const BOARD_W = W * DASH_CELL;
const BOARD_H = H * DASH_CELL;
/** Room round a board in its own units, for its frame. */
const PAD = 14;

const rem = () => (typeof document === 'undefined' ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);

/**
 * The race on the TV: the floors people are on, from the seed, as big as the stage allows
 * and never over one another (in a row, or in rows; the deepest last, its name in gold),
 * and everyone's picture on the square they stand on, ringed in their team's color, with
 * their name on the square under it. A hit flashes red; someone out stays where they fell,
 * in grey.
 */
function Field({ view, stream, players, colors, people }: ScoreFieldProps) {
  const ids = useId().replace(/:/g, '');
  const [box, size] = useBoxSize<HTMLDivElement>();
  const px = useMemo(() => rem(), [size]);
  const delvers = useRef(new Map<string, Delver>());
  const seedRef = useRef(view.seed);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  if (seedRef.current !== view.seed) {
    seedRef.current = view.seed;
    delvers.current.clear();
  }
  const floors = useMemo(() => {
    const cache = new Map<number, DashState>();
    return (d: number) => {
      let f = cache.get(d);
      if (!f) cache.set(d, (f = dashFloor(view.seed, d)));
      return f;
    };
  }, [view.seed]);

  useEffect(() => {
    if (!stream) return;
    return stream.listen((from, raw) => {
      if (!from || !Array.isArray(raw)) return;
      const [depth, x, y, hp, out] = raw as DashAt;
      if (![depth, x, y, hp].every((n) => typeof n === 'number' && Number.isFinite(n))) return;
      if (depth < 1 || depth > 99 || x < 0 || x >= W || y < 0 || y >= H) return;
      const was = delvers.current.get(from);
      if (was?.out) return;
      const hurts = (was?.hurts ?? 0) + (was && hp < was.hp && depth === was.depth ? 1 : 0);
      delvers.current.set(from, { depth, x, y, hp, out: out === 1, hurts });
      redraw();
    });
  }, [stream]);

  const start = floors(1).player;
  const outInView = new Set(view.scores.filter((r) => r.finished !== null && r.finished < view.runMs).map((r) => r.seat));
  const everyone = players.map((k) => {
    const d = delvers.current.get(k) ?? { depth: 1, x: start.x, y: start.y, hp: 5, out: false, hurts: 0 };
    return { key: k, ...d, out: d.out || outInView.has(k) };
  });

  // The floors to show: everyone still in's, deepest first if there are too many, then
  // the floors people fell on while there's room.
  const live = [...new Set(everyone.filter((d) => !d.out).map((d) => d.depth))].sort((a, b) => b - a);
  const shown = live.slice(0, MAX_FLOORS);
  for (const d of [...new Set(everyone.filter((p) => p.out).map((p) => p.depth))].sort((a, b) => b - a)) if (shown.length < MAX_FLOORS && !shown.includes(d)) shown.push(d);
  shown.sort((a, b) => a - b);
  const deepest = Math.max(...shown);
  const left = everyone.filter((d) => !d.out && !shown.includes(d.depth));

  const n = Math.max(1, shown.length);
  const gap = Math.round(px * 1);
  const label = Math.round(px * 2.4);
  const below = left.length ? Math.round(px * 2.4) : 0;
  // In a row, or in rows, whichever gives the biggest boards, each with its name above it.
  const { cols, width: boardW } = gridFit(n, size.w, size.h - below, { aspect: (BOARD_W + PAD * 2) / (BOARD_H + PAD * 2), gap, extra: label });
  const boardH = Math.floor((boardW * (BOARD_H + PAD * 2)) / (BOARD_W + PAD * 2));
  // Board units to screen pixels: names on the squares stay readable at any size.
  const unit = boardW / (BOARD_W + PAD * 2);
  const tagPx = Math.min(px * 0.95, Math.max(14, DASH_CELL * unit * 0.34));
  const font = tagPx / unit;
  const tagH = font * 1.4;

  return (
    <div ref={box} className="flex size-full flex-col items-center justify-center" role="img" aria-label={`Everyone in the dungeon: ${shown.map((d) => `floor ${d}`).join(', ')}`}>
      <svg width="0" height="0" className="absolute" aria-hidden>
        <filter id={`${ids}-grey`}>
          <feColorMatrix type="saturate" values="0" />
        </filter>
      </svg>
      {boardW > 0 && (
        <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, ${boardW}px)`, gap: `${gap}px` }}>
          {shown.map((depth) => {
            const gold = depth === deepest && n > 1;
            const here = everyone.filter((d) => d.depth === depth).sort((a, z) => Number(!a.out) - Number(!z.out));
            // Who's on each square: a few on one share it, their pictures smaller and around
            // its middle, and one name tag (those still in first).
            const bySquare = new Map<number, typeof here>();
            for (const d of here) bySquare.set(d.y * W + d.x, [...(bySquare.get(d.y * W + d.x) ?? []), d]);
            const tags: { key: string; x: number; y: number; w: number; text: string; color: string; out: boolean }[] = [];
            for (const group of [...bySquare.values()].sort((a, b) => a[0]!.y - b[0]!.y || a[0]!.x - b[0]!.x)) {
              const ins = group.filter((d) => !d.out);
              const lead = ins[0] ?? group[0]!;
              // Two names at most, so a crowd's tag stays about its square's size (the list has everyone).
              const names = (ins.length ? ins : group).map((d) => firstName(people[d.key]?.name ?? 'Someone'));
              const text = names.length > 2 ? `${names[0]} +${names.length - 1}` : names.join(' · ');
              const w = text.length * font * 0.6 + font;
              const x = Math.min(BOARD_W - w, Math.max(0, (lead.x + 0.5) * DASH_CELL - w / 2));
              // On the bottom of its square, under the picture; nudged down (or up, at the
              // bottom of the board) past any tag it would cover.
              let y = (lead.y + 1) * DASH_CELL - tagH;
              const hits = (yy: number) => tags.some((o) => Math.abs(o.y - yy) < tagH + 2 && x < o.x + o.w + 4 && o.x < x + w + 4);
              for (let i = 1; hits(y) && i < 12; i++) {
                const down = y + tagH + 4;
                y = down + tagH <= BOARD_H ? down : (lead.y + 1) * DASH_CELL - tagH - i * (tagH + 4);
              }
              tags.push({ key: lead.key, x, y, w, text, color: colors?.[lead.key] ?? '#64748b', out: lead.out });
            }
            return (
              <div key={depth} className="flex flex-col items-center">
                <p className={cn('font-heading flex items-center font-bold', gold ? 'text-amber-300' : 'text-white')} style={{ height: `${label}px`, fontSize: `${Math.min(px * 1.6, label * 0.7)}px` }}>
                  Floor {depth}
                </p>
                <svg viewBox={`${-PAD} ${-PAD} ${BOARD_W + PAD * 2} ${BOARD_H + PAD * 2}`} width={boardW} height={boardH} className="block">
                  <rect x={-PAD + 3} y={-PAD + 3} width={BOARD_W + PAD * 2 - 6} height={BOARD_H + PAD * 2 - 6} rx="36" fill="#0b0d12" stroke={gold ? '#f5c542' : '#ffffff'} strokeOpacity={gold ? 0.9 : 0.35} strokeWidth="6" />
                  {/* The dungeon's own colors are dark for a phone in the hand: lighter on a TV across the room. */}
                  <g style={{ filter: 'brightness(1.45)' }}>
                    <Terrain state={floors(depth)} />
                  </g>
                  {here.map((d) => {
                    const same = bySquare.get(d.y * W + d.x)!;
                    const j = same.indexOf(d);
                    const m = same.length;
                    const spread = m === 1 ? 0 : 22;
                    const a = (j / m) * Math.PI * 2 + Math.PI;
                    const r = m === 1 ? 36 : Math.max(20, 36 - 6 * (m - 1));
                    const cx = (d.x + 0.5) * DASH_CELL + Math.cos(a) * spread;
                    const cy = (d.y + 0.42) * DASH_CELL + Math.sin(a) * spread;
                    const color = colors?.[d.key] ?? '#64748b';
                    const pic = people[d.key]?.picture;
                    const clip = `${ids}-c-${depth}-${d.key.replace(/[^a-z0-9]/gi, '')}`;
                    return (
                      <g key={d.key} className="dash-slide" style={{ transform: `translate(${cx}px, ${cy}px)` }} opacity={d.out ? 0.55 : 1}>
                        <clipPath id={clip}>
                          <circle r={r} />
                        </clipPath>
                        <circle r={r + 6} fill={color} />
                        {pic ? (
                          <image href={pic} x={-r} y={-r} width={r * 2} height={r * 2} clipPath={`url(#${clip})`} preserveAspectRatio="xMidYMid slice" filter={d.out ? `url(#${ids}-grey)` : undefined} />
                        ) : (
                          <>
                            <circle r={r} fill="#1f2937" />
                            <text y={r * 0.36} textAnchor="middle" fontSize={r} fontWeight="800" fontFamily="Inter, sans-serif" fill="#ffffff">
                              {(people[d.key]?.name ?? '?').trim().charAt(0).toUpperCase()}
                            </text>
                          </>
                        )}
                        {d.out && <path d={`M${-r * 0.7},${-r * 0.7} L${r * 0.7},${r * 0.7} M${r * 0.7},${-r * 0.7} L${-r * 0.7},${r * 0.7}`} stroke="#e5484d" strokeWidth="9" strokeLinecap="round" />}
                        {d.hurts > 0 && !d.out && <circle key={d.hurts} className="dash-hurt" r={r + 10} fill="none" stroke="#e5484d" strokeWidth="14" />}
                      </g>
                    );
                  })}
                  {/* Each name slides with its picture. */}
                  {tags.map((t) => (
                    <g key={t.key} className="dash-slide" style={{ transform: `translate(${t.x}px, ${t.y}px)` }} opacity={t.out ? 0.65 : 1}>
                      <rect width={t.w} height={tagH} rx={tagH / 2} fill={t.color} stroke="#0b0d12" strokeOpacity="0.5" strokeWidth={font * 0.08} />
                      <text x={t.w / 2} y={tagH / 2} dominantBaseline="central" textAnchor="middle" fontSize={font} fontWeight="700" fontFamily="Inter, sans-serif" fill={inkOn(t.color)}>
                        {t.text}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            );
          })}
        </div>
      )}
      {left.length > 0 && (
        <p className="flex items-end text-center font-semibold text-slate-300" style={{ height: `${below}px`, fontSize: `${px * 1.1}px` }}>
          {[...new Set(left.map((d) => d.depth))]
            .sort((a, b) => b - a)
            .map((d) => `Floor ${d}: ${left.filter((p) => p.depth === d).map((p) => firstName(people[p.key]?.name ?? 'Someone')).join(', ')}`)
            .join('   ·   ')}
        </p>
      )}
    </div>
  );
}

export default scoreRaceScreens({ Run, Field });
