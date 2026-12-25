/**
 * Dash Race on the phones (shared/quest/minigames/dash.ts): Dungeon Dash's own rules
 * (shared/dash.ts) and board (src/games/dash/Board.tsx), from the race's seed. Going down
 * takes no pick. Moves: the pad (on touch, not release), a tap on the board, the arrow keys
 * or WASD, and Space to wait.
 *
 * Each phone streams where its hero is after every move (`DashAt`). The TV (`Field`) draws
 * the floors people are on from the seed (`dashFloor`), side by side going down like
 * stairs, with everyone's picture on the square they stand on.
 */
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Hourglass } from 'lucide-react';
import { useEffect, useId, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { H, W, act, score, type DashState, type Dir } from '../../../../shared/dash';
import { dashDown, dashFloor, dashRaceRun } from '../../../../shared/quest/minigames/dash';
import { keyDirection, useKeys } from '../../arcade/Arcade';
import { Board, DASH_CELL, Terrain } from '../../dash/Board';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, type ScoreFieldProps, type ScoreRunProps } from '../kits/race';
import { inkOn } from '../props';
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

/** The most floors side by side; anyone further up is listed under them. */
const MAX_FLOORS = 4;
const VIEW_W = 1600;
const VIEW_H = 1000;
const TOP = 74;
const GAP = 64;
const STEP_DOWN = 44;
const BOARD_W = W * DASH_CELL;
const BOARD_H = H * DASH_CELL;

/**
 * The race on the TV: the floors people are on, from the seed, side by side and stepping
 * down like stairs (the deepest on the right, its name in gold), and everyone's picture on
 * the square they stand on, ringed in their team's color. A hit flashes red; someone out
 * stays where they fell, in grey.
 */
function Field({ view, stream, players, colors, people }: ScoreFieldProps) {
  const ids = useId().replace(/:/g, '');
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
  const k = Math.min((VIEW_W - 40 - GAP * (n - 1)) / (n * BOARD_W), (VIEW_H - TOP - 20 - (left.length ? 50 : 0) - STEP_DOWN * (n - 1)) / BOARD_H);
  const span = n * BOARD_W * k + GAP * (n - 1);
  const x0 = (VIEW_W - span) / 2;
  const place = (i: number) => ({ x: x0 + i * (BOARD_W * k + GAP), y: TOP + i * STEP_DOWN });

  // Everyone's spot in the view, a few on one square sharing it.
  const R = 40;
  const tokens = shown.flatMap((depth, i) => {
    const b = place(i);
    const here = everyone.filter((d) => d.depth === depth).sort((a, z) => Number(!a.out) - Number(!z.out));
    const bySquare = new Map<number, typeof here>();
    for (const d of here) bySquare.set(d.y * W + d.x, [...(bySquare.get(d.y * W + d.x) ?? []), d]);
    return here.map((d) => {
      const same = bySquare.get(d.y * W + d.x)!;
      const j = same.indexOf(d);
      const m = same.length;
      const spread = m === 1 ? 0 : 22;
      const a = (j / m) * Math.PI * 2 - Math.PI / 2;
      const cx = (d.x + 0.5) * DASH_CELL + Math.cos(a) * spread;
      const cy = (d.y + 0.5) * DASH_CELL + Math.sin(a) * spread;
      const r = m === 1 ? R : Math.max(22, R - 7 * (m - 1));
      return { d, board: i, cx, cy, r, sx: b.x + cx * k, sy: b.y + (cy + r) * k };
    });
  });

  // Names under the pictures, in the view's own size so they read at any scale, nudged
  // down past one another.
  const TAG_H = 34;
  const tags: { key: string; x: number; y: number; w: number; text: string; color: string; out: boolean; from: { x: number; y: number } }[] = [];
  // People on one square share a tag, the ones still in first.
  const squares = new Map<string, typeof tokens>();
  for (const t of tokens) {
    const key = `${t.board}:${t.d.x}:${t.d.y}`;
    squares.set(key, [...(squares.get(key) ?? []), t]);
  }
  const groups = [...squares.values()].map((g) => {
    const ins = g.filter((t) => !t.d.out);
    const lead = ins[0] ?? g[0]!;
    const names = (ins.length ? ins : g).map((t) => firstName(people[t.d.key]?.name ?? 'Someone'));
    const b = place(lead.board);
    // Just under the square, so it covers nobody standing on it.
    return { lead, text: names.join(' · '), sx: b.x + (lead.d.x + 0.5) * DASH_CELL * k, sy: b.y + ((lead.d.y + 1) * DASH_CELL - 4) * k };
  });
  for (const g of groups.sort((a, b) => a.sy - b.sy || a.sx - b.sx)) {
    const w = g.text.length * 14.5 + 22;
    let y = g.sy;
    const x = Math.min(VIEW_W - w - 4, Math.max(4, g.sx - w / 2));
    while (tags.some((o) => Math.abs(o.y - y) < TAG_H + 2 && x < o.x + o.w + 4 && o.x < x + w + 4)) y += TAG_H + 4;
    tags.push({ key: g.lead.d.key, x, y, w, text: g.text, color: colors?.[g.lead.d.key] ?? '#64748b', out: g.lead.d.out, from: { x: g.sx, y: g.sy } });
  }

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="block"
      // Wide: well under half the TV, so the places beside it have room for their bars.
      style={{ aspectRatio: `${VIEW_W} / ${VIEW_H}`, width: `min(42vw, calc((100svh - 9rem) * ${VIEW_W} / ${VIEW_H}))` }}
      role="img"
      aria-label={`Everyone in the dungeon: ${shown.map((d) => `floor ${d}`).join(', ')}`}
    >
      <defs>
        <filter id={`${ids}-grey`}>
          <feColorMatrix type="saturate" values="0" />
        </filter>
      </defs>
      {shown.map((depth, i) => {
        const b = place(i);
        return (
          <g key={depth} className="dash-slide" style={{ transform: `translate(${b.x}px, ${b.y}px)` }}>
            <text x={(BOARD_W * k) / 2} y={-16} textAnchor="middle" fontSize="40" fontWeight="800" fontFamily="'Space Grotesk', Inter, sans-serif" fill={depth === deepest && n > 1 ? '#f5c542' : '#ffffff'}>
              Floor {depth}
            </text>
            <g transform={`scale(${k})`}>
              <rect x={-10} y={-10} width={BOARD_W + 20} height={BOARD_H + 20} rx="36" fill="#0b0d12" stroke={depth === deepest && n > 1 ? '#f5c542' : '#ffffff'} strokeOpacity={depth === deepest && n > 1 ? 0.8 : 0.25} strokeWidth="6" />
              <Terrain state={floors(depth)} />
              {tokens
                .filter((t) => t.board === i)
                .map((t) => {
                  const color = colors?.[t.d.key] ?? '#64748b';
                  const pic = people[t.d.key]?.picture;
                  const clip = `${ids}-c-${t.d.key.replace(/[^a-z0-9]/gi, '')}`;
                  return (
                    <g key={t.d.key} className="dash-slide" style={{ transform: `translate(${t.cx}px, ${t.cy}px)` }} opacity={t.d.out ? 0.55 : 1}>
                      <clipPath id={clip}>
                        <circle r={t.r} />
                      </clipPath>
                      <circle r={t.r + 6} fill={color} />
                      {pic ? (
                        <image href={pic} x={-t.r} y={-t.r} width={t.r * 2} height={t.r * 2} clipPath={`url(#${clip})`} preserveAspectRatio="xMidYMid slice" filter={t.d.out ? `url(#${ids}-grey)` : undefined} />
                      ) : (
                        <>
                          <circle r={t.r} fill="#1f2937" />
                          <text y={t.r * 0.36} textAnchor="middle" fontSize={t.r} fontWeight="800" fontFamily="Inter, sans-serif" fill="#ffffff">
                            {(people[t.d.key]?.name ?? '?').trim().charAt(0).toUpperCase()}
                          </text>
                        </>
                      )}
                      {t.d.out && <path d={`M${-t.r * 0.7},${-t.r * 0.7} L${t.r * 0.7},${t.r * 0.7} M${t.r * 0.7},${-t.r * 0.7} L${-t.r * 0.7},${t.r * 0.7}`} stroke="#e5484d" strokeWidth="9" strokeLinecap="round" />}
                      {t.d.hurts > 0 && !t.d.out && <circle key={t.d.hurts} className="dash-hurt" r={t.r + 10} fill="none" stroke="#e5484d" strokeWidth="14" />}
                    </g>
                  );
                })}
            </g>
          </g>
        );
      })}
      {tags.map((t) => (
        <g key={t.key} opacity={t.out ? 0.6 : 1}>
          {t.y > t.from.y + 12 && <line x1={t.from.x} y1={t.from.y} x2={t.x + t.w / 2} y2={t.y} stroke={t.color} strokeWidth="3" />}
          <rect x={t.x} y={t.y} width={t.w} height={TAG_H} rx={TAG_H / 2} fill={t.color} />
          <text x={t.x + t.w / 2} y={t.y + TAG_H / 2 + 9} textAnchor="middle" fontSize="25" fontWeight="700" fontFamily="Inter, sans-serif" fill={inkOn(t.color)}>
            {t.text}
          </text>
        </g>
      ))}
      {left.length > 0 && (
        <text x={VIEW_W / 2} y={VIEW_H - 16} textAnchor="middle" fontSize="30" fontWeight="600" fontFamily="Inter, sans-serif" fill="#cbd5e1">
          {[...new Set(left.map((d) => d.depth))]
            .sort((a, b) => b - a)
            .map((d) => `Floor ${d}: ${left.filter((p) => p.depth === d).map((p) => firstName(people[p.key]?.name ?? 'Someone')).join(', ')}`)
            .join('   ·   ')}
        </text>
      )}
    </svg>
  );
}

export default scoreRaceScreens({ Run, Field });
