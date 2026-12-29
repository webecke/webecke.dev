/**
 * Dungeon Dash's board: the floor, the stairs, gold and potions, the monsters and you, as
 * SVG. A swipe on it is one step that way, the moment the finger has moved far enough; a
 * tap steps toward where you tapped (or waits, on yourself) as the finger lifts
 * (`controls.ts`). Its page and Quest's Dash Race both draw with it.
 */
import { cn } from '@webecke/ui';
import { useRef, type PointerEvent, type ReactNode } from 'react';
import { H, KINDS, W, type DashEvent, type DashState, type Dir } from '../../../shared/dash';
import { swipeDir, tapDir } from './controls';
import { Gold, Hero, Monster, Potion, Stairs } from './Sprites';

const CELL = 100;

export function Board({ state, facing, onMove }: { state: DashState; facing: 1 | -1; onMove: (action: Dir | 'wait') => void }) {
  /** The finger on the board: where it went down, and whether it has swiped yet. */
  const touch = useRef<{ id: number; x: number; y: number; swiped: boolean } | null>(null);

  function down(e: PointerEvent<SVGSVGElement>) {
    if (state.phase !== 'play' || touch.current) return;
    touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY, swiped: false };
    // Keep hearing the finger if it slides off the board.
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function drag(e: PointerEvent<SVGSVGElement>) {
    const t = touch.current;
    if (!t || t.id !== e.pointerId || t.swiped) return;
    const dir = swipeDir(e.clientX - t.x, e.clientY - t.y);
    if (dir === null) return;
    t.swiped = true;
    onMove(dir);
  }

  function up(e: PointerEvent<SVGSVGElement>) {
    const t = touch.current;
    if (!t || t.id !== e.pointerId) return;
    touch.current = null;
    if (t.swiped || state.phase !== 'play') return;
    const box = e.currentTarget.getBoundingClientRect();
    onMove(tapDir(((t.x - box.left) / box.width) * W - 0.5 - state.player.x, ((t.y - box.top) / box.height) * H - 0.5 - state.player.y));
  }

  function cancel(e: PointerEvent<SVGSVGElement>) {
    if (touch.current?.id === e.pointerId) touch.current = null;
  }

  const hurt = state.events.some((e) => e.type === 'hurt');
  const p = state.player;
  return (
    <svg
      viewBox={`0 0 ${W * CELL} ${H * CELL}`}
      className="block size-full touch-none rounded-2xl bg-[#262a35] shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
      onPointerDown={down}
      onPointerMove={drag}
      onPointerUp={up}
      onPointerCancel={cancel}
      role="img"
      aria-label={`Floor ${state.depth}. You have ${p.hp} of ${p.maxHp} hearts, ${state.enemies.length} ${state.enemies.length === 1 ? 'monster' : 'monsters'} left.`}
    >
      <Floor state={state} />
      <Thing x={state.stairs.x} y={state.stairs.y}>
        <Stairs />
      </Thing>
      {state.items.map((it) => (
        <Thing key={it.id} x={it.x} y={it.y}>
          {it.kind === 'gold' ? <Gold /> : <Potion />}
        </Thing>
      ))}
      {state.enemies.map((e) => (
        <Thing key={e.id} x={e.x} y={e.y} className={cn(state.events.some((ev) => ev.type === 'hit' && ev.x === e.x && ev.y === e.y) && 'dash-flash')} flashKey={state.turns}>
          <Monster kind={e.kind} resting={KINDS[e.kind].slow && e.resting} />
          {e.maxHp > 1 && <HpBar hp={e.hp} max={e.maxHp} />}
        </Thing>
      ))}
      <Thing x={p.x} y={p.y}>
        <Hero facing={facing} dead={state.phase === 'dead'} />
      </Thing>
      <Popups events={state.events} turn={state.turns} />
      {hurt && <rect key={`hurt-${state.turns}`} className="dash-hurt" width={W * CELL} height={H * CELL} rx="40" fill="none" stroke="#e5484d" strokeWidth="40" pointerEvents="none" />}
    </svg>
  );
}

/**
 * A floor's ground alone, its tiles, walls and stairs, in a `W` by `H` grid of `CELL` units,
 * with nothing on it: what Quest's Dash Race draws everyone, their monsters and gold on, on the TV.
 */
export function Terrain({ state }: { state: Pick<DashState, 'walls' | 'stairs'> }) {
  return (
    <g>
      <rect width={W * CELL} height={H * CELL} rx="28" fill="#262a35" />
      <Floor state={state} />
      <Thing x={state.stairs.x} y={state.stairs.y}>
        <Stairs />
      </Thing>
    </g>
  );
}

export const DASH_CELL = CELL;

/** The floor: checkered tiles, and walls as raised blocks. */
function Floor({ state }: { state: Pick<DashState, 'walls'> }) {
  const tiles: ReactNode[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const wall = state.walls[y * W + x];
      tiles.push(
        wall ? (
          <g key={`${x},${y}`}>
            <rect x={x * CELL} y={y * CELL} width={CELL} height={CELL} fill="#14161d" />
            <rect x={x * CELL + 4} y={y * CELL + 4} width={CELL - 8} height={CELL - 14} rx="8" fill="#3b4150" />
            <rect x={x * CELL + 4} y={y * CELL + 4} width={CELL - 8} height="8" rx="4" fill="#4d5466" />
          </g>
        ) : (
          (x + y) % 2 === 0 && <rect key={`${x},${y}`} x={x * CELL} y={y * CELL} width={CELL} height={CELL} fill="#2d313d" />
        ),
      );
    }
  }
  return <g>{tiles}</g>;
}

/** Something on the board, sliding from square to square. */
export function Thing({ x, y, children, className, flashKey }: { x: number; y: number; children: ReactNode; className?: string; flashKey?: number }) {
  return (
    <g className="dash-slide" style={{ transform: `translate(${x * CELL}px, ${y * CELL}px)` }}>
      <g className={className} key={className ? flashKey : undefined}>
        {children}
      </g>
    </g>
  );
}

function HpBar({ hp, max }: { hp: number; max: number }) {
  const w = 60 / max;
  return (
    <g>
      {Array.from({ length: max }, (_, i) => (
        <rect key={i} x={20 + i * w + 1} y="4" width={w - 2} height="7" rx="2" fill={i < hp ? '#e5484d' : '#4b5563'} />
      ))}
    </g>
  );
}

/** Little numbers that float up from where something happened. */
function Popups({ events, turn }: { events: DashEvent[]; turn: number }) {
  const pops = events.flatMap((e, i) => {
    if (e.type === 'gold' || e.type === 'kill') return e.gold ? [{ i, x: e.x, y: e.y, text: `+${e.gold}`, color: '#f5c542' }] : [];
    if (e.type === 'potion') return [{ i, x: e.x, y: e.y, text: '+2♥', color: '#ff8a8f' }];
    if (e.type === 'hit') return [{ i, x: e.x, y: e.y, text: `-${e.damage}`, color: '#ffffff' }];
    return [];
  });
  return (
    <g pointerEvents="none">
      {pops.map((p) => (
        <text
          key={`${turn}-${p.i}`}
          className="dash-pop"
          x={p.x * CELL + CELL / 2}
          y={p.y * CELL + 30}
          textAnchor="middle"
          fontSize="30"
          fontWeight="800"
          fontFamily="Inter, sans-serif"
          fill={p.color}
          stroke="#111827"
          strokeWidth="5"
          paintOrder="stroke"
        >
          {p.text}
        </text>
      ))}
    </g>
  );
}
