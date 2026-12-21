/**
 * Dungeon Dash's page: the dungeon floor, the arrow pad, and the run's end. The rules
 * are in shared/dash.ts; this draws them and passes your moves in.
 *
 * Moves: arrow keys, WASD or hjkl (space waits), the pad under the board, or a tap on the
 * board, which steps toward where you tapped.
 */
import { cn } from '@webecke/ui';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Hourglass } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { newSeed } from '../../../shared/arcade';
import { BOONS, H, KINDS, W, act, choose, leechEvery, newRun, score, type BoonId, type DashEvent, type DashState, type Dir } from '../../../shared/dash';
import { Fit } from '../../components/PlayFrame';
import { ArcadePage, BoonPick, RunOver, RunStatus, finishRun, keyDirection, useKeys, type FinishedRun } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
import { Gold, Hero, Monster, Potion, Stairs } from './Sprites';
import { trackPlay } from '../../plays';

const CELL = 100;

export function DashPlay() {
  const [state, setState] = useState(() => newRun(newSeed()));
  const [facing, setFacing] = useState<1 | -1>(1);
  const [over, setOver] = useState<{ run: FinishedRun; newBest: boolean } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [best, setBest] = useState(() => loadBest('dash'));
  const started = useRef<number | null>(null);

  function move(action: Dir | 'wait') {
    if (state.phase !== 'play') return;
    // The first move starts the run (and the go); again() sets it back.
    if (started.current === null) {
      started.current = Date.now();
      trackPlay('dash');
    }
    if (action === 1) setFacing(1);
    if (action === 3) setFacing(-1);
    const next = act(state, action);
    if (next.events.some((e) => e.type === 'hurt')) haptic(next.phase === 'dead' ? 'buzz' : 'tick');
    setState(next);
  }

  // The run's over: keep it, queue it for the leaderboards, and show how it went.
  useEffect(() => {
    if (state.phase !== 'dead' || over) return;
    const run = { score: score(state), reached: state.depth, seconds: (Date.now() - (started.current ?? Date.now())) / 1000 };
    const newBest = finishRun('dash', run);
    setOver({ run, newBest });
    setBest(loadBest('dash'));
    setRefresh((n) => n + 1);
  }, [state, over]);

  function again() {
    started.current = null;
    setOver(null);
    setFacing(1);
    setState(newRun(newSeed()));
  }

  useKeys((e) => {
    // At the end of a run, the focused Play again button takes Enter.
    if (over || state.phase !== 'play') return;
    const dir = keyDirection(e.key);
    if (dir !== null) {
      e.preventDefault();
      move(dir);
    } else if (e.key === ' ' || e.key === '.') {
      e.preventDefault();
      move('wait');
    }
  });

  /** A tap on the board steps toward it, along whichever way is further. */
  function tap(e: PointerEvent<SVGSVGElement>) {
    if (state.phase !== 'play') return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W - 0.5 - state.player.x;
    const y = ((e.clientY - box.top) / box.height) * H - 0.5 - state.player.y;
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) return move('wait');
    move(Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y > 0 ? 2 : 0);
  }

  const hurt = state.events.some((e) => e.type === 'hurt');
  const p = state.player;
  const perks = [
    p.atk > 1 && `Sword ${p.atk}`,
    state.thorns > 0 && `Spikes ${state.thorns}`,
    state.greed > 0 && `Gold ×${1 + state.greed * 0.5}`,
    leechEvery(state) !== null && `Heal every ${leechEvery(state)} kills`,
  ].filter(Boolean);

  return (
    <ArcadePage
      game="dash"
      best={best}
      refresh={refresh}
      status={<RunStatus hearts={p.hp} maxHearts={p.maxHp} score={score(state)} detail={`Floor ${state.depth}`} />}
      stage={
        <>
          <Fit ratio={7 / 9} reserve="14rem" minWidth="16rem">
            <svg
              viewBox={`0 0 ${W * CELL} ${H * CELL}`}
              className="block size-full touch-none rounded-2xl bg-[#262a35] shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
              onPointerDown={tap}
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
            {state.phase === 'boon' && <BoonPick title={`Down to floor ${state.depth}. Pick one:`} boons={state.offer.map((id) => ({ id, ...BOONS[id] }))} onPick={(id) => setState(choose(state, id as BoonId))} />}
            {over && <RunOver game="dash" run={over.run} newBest={over.newBest} onAgain={again} />}
          </Fit>
          <p className="text-muted-foreground min-h-5 text-sm">{perks.length ? perks.join(' · ') : state.phase === 'dead' && state.killedBy ? `Done in by a ${KINDS[state.killedBy].name}.` : ' '}</p>
          <Pad onMove={move} disabled={state.phase !== 'play'} />
        </>
      }
      howTo={
        <>
          <p>
            Find the <b>stairs</b> down on every floor. Move with the arrow keys (or <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>), the pad, or tap the board. <kbd>Space</kbd> waits a turn.
          </p>
          <p>
            Step into a monster to <b>hit it</b>. Each time you move, every monster moves or hits you. Slimes, ogres and ghosts are slow: they rest (<b>z</b>) every other turn. Ghosts float through walls.
          </p>
          <p>
            Grab <b>gold</b> and <b>potions</b> (+2 hearts). Each time you go down, pick one of three boons.
          </p>
          <p>Score: your gold, plus 100 for each floor.</p>
        </>
      }
    />
  );
}

/** The floor: checkered tiles, and walls as raised blocks. */
function Floor({ state }: { state: DashState }) {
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
function Thing({ x, y, children, className, flashKey }: { x: number; y: number; children: ReactNode; className?: string; flashKey?: number }) {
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

/** The arrow buttons under the board, with Wait in the middle. */
function Pad({ onMove, disabled }: { onMove: (a: Dir | 'wait') => void; disabled: boolean }) {
  const button = (action: Dir | 'wait', label: string, icon: ReactNode) => (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={() => onMove(action)}
      className={cn(
        'bg-card shadow-card focus-visible:ring-ring active:bg-muted hover:bg-muted flex h-14 touch-none items-center justify-center rounded-xl border disabled:opacity-50 focus-visible:ring-2 focus-visible:outline-none',
      )}
    >
      {icon}
    </button>
  );
  return (
    <div className="mx-auto grid w-full max-w-sm touch-none grid-cols-5 gap-2 select-none" role="group" aria-label="Move">
      {button(3, 'Left', <ArrowLeft className="size-6" />)}
      {button(0, 'Up', <ArrowUp className="size-6" />)}
      {button('wait', 'Wait a turn', <Hourglass className="size-5" />)}
      {button(2, 'Down', <ArrowDown className="size-6" />)}
      {button(1, 'Right', <ArrowRight className="size-6" />)}
    </div>
  );
}
