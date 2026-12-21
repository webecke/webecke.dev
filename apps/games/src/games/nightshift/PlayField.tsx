/**
 * Night Shift's tower, on a canvas. The rules (shared/nightshift/game.ts) run on a fixed
 * clock here; draw.ts paints them each frame. Keys: ← → (A D) walk, ↑ (W) jumps, goes
 * into a lit door or rides up, ↓ (S) ducks or rides down, Space (J, F) shoots. On a phone,
 * the pad under the tower (`Pad`) does the same. The first key or tap starts the tower.
 */
import { cn } from '@webecke/ui';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Zap } from 'lucide-react';
import { useEffect, useRef, type MutableRefObject, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { IDLE, TICK, createGame, filesLeft, step, type Game, type Input } from '../../../shared/nightshift/game';
import type { TowerPlan } from '../../../shared/nightshift/tower';
import { trackPlay } from '../../plays';
import { COLORS, POP_MS, cameraTarget, drawGame, viewHeight, type Camera, type Pop } from './draw';

export interface Hud {
  score: number;
  lives: number;
  files: number;
  started: boolean;
}

export function PlayField({
  plan,
  score,
  lives,
  first,
  paused,
  pad,
  onHud,
  onCleared,
  onOver,
}: {
  plan: TowerPlan;
  score: number;
  lives: number;
  /** The run's first tower: starting it counts a play. */
  first: boolean;
  paused: boolean;
  pad: MutableRefObject<Input>;
  onHud: (hud: Hud) => void;
  onCleared: (end: { score: number; lives: number; bonus: number }) => void;
  onOver: (end: { score: number }) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  const cb = useRef({ onHud, onCleared, onOver });
  pausedRef.current = paused;
  cb.current = { onHud, onCleared, onOver };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game: Game = createGame(plan, { score, lives, seed: Math.floor(Math.random() * 1e9) + 1 });
    const keys: Input = { ...IDLE };
    const pops: Pop[] = [];
    const cam: Camera = { y: -1 };
    let banner: { text: string; until: number } | null = null;
    let started = false;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let endTimer = 0;
    const seen = { score: -1, lives: -1, files: -1, started: false };
    const buzz = (ms: number) => {
      if (window.matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(ms);
    };

    const start = () => {
      if (started || pausedRef.current) return;
      started = true;
      if (first) trackPlay('nightshift');
    };

    const map: Record<string, keyof Input> = {
      arrowleft: 'left',
      a: 'left',
      arrowright: 'right',
      d: 'right',
      arrowup: 'up',
      w: 'up',
      arrowdown: 'down',
      s: 'down',
      ' ': 'fire',
      j: 'fire',
      f: 'fire',
      x: 'fire',
    };
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = map[e.key.toLowerCase()];
      if (!k) return;
      // Leave Space and Enter alone on buttons (the pause card's, say).
      if (e.target instanceof HTMLElement && e.target.closest('button,a,input') && k === 'fire') return;
      e.preventDefault();
      keys[k] = down;
      if (down) start();
    };
    const keyDown = onKey(true);
    const keyUp = onKey(false);
    const blur = () => Object.assign(keys, IDLE);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', blur);

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const p = pad.current;
      const input: Input = { left: keys.left || p.left, right: keys.right || p.right, up: keys.up || p.up, down: keys.down || p.down, fire: keys.fire || p.fire };
      if (!started && (p.left || p.right || p.up || p.down || p.fire)) start();
      if (started && !pausedRef.current) {
        acc += dt;
        while (acc >= TICK) {
          step(game, input);
          acc -= TICK;
        }
      } else acc = 0;

      for (const ev of game.events) {
        if (ev.kind === 'bot-down') pops.push({ text: `+${ev.points}`, color: ev.by === 'lamp' ? COLORS.gold : '#ffffff', x: ev.x, floor: ev.floor, at: now });
        else if (ev.kind === 'file') {
          pops.push({ text: '+500', color: COLORS.teal, x: ev.x, floor: ev.floor, at: now });
          banner = { text: ev.left ? `Blueprint! ${ev.left} to go` : 'Every blueprint! Get to the street door', until: now + 1800 };
          buzz(20);
        } else if (ev.kind === 'lamp') banner = { text: 'Lights out!', until: now + 1200 };
        else if (ev.kind === 'locked') banner = { text: `Locked: ${ev.left} ${ev.left === 1 ? 'blueprint' : 'blueprints'} still upstairs`, until: now + 2000 };
        else if (ev.kind === 'hurt') buzz(60);
        else if (ev.kind === 'life') banner = { text: 'Extra life!', until: now + 1500 };
      }
      game.events.length = 0;
      while (pops.length && now - pops[0]!.at > POP_MS) pops.shift();

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const bw = Math.max(1, Math.round(rect.width * dpr));
      const bh = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      const ctx = canvas.getContext('2d');
      if (ctx && rect.width > 0 && rect.height > 0) {
        const want = cameraTarget(game, viewHeight(rect.width, rect.height));
        cam.y = cam.y < 0 ? want : cam.y + (want - cam.y) * Math.min(1, dt * 6);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawGame(ctx, game, rect.width, rect.height, now, cam, pops, banner);
        if (!started) readyHint(ctx, rect.width, rect.height, plan.tower);
      }

      const files = filesLeft(game);
      if (seen.score !== game.score || seen.lives !== game.lives || seen.files !== files || seen.started !== started) {
        Object.assign(seen, { score: game.score, lives: game.lives, files, started });
        cb.current.onHud({ score: game.score, lives: game.lives, files, started });
      }
      if (!endTimer && game.phase === 'cleared') {
        const end = { score: game.score, lives: game.lives, bonus: game.bonus };
        endTimer = window.setTimeout(() => cb.current.onCleared(end), 700);
      } else if (!endTimer && game.phase === 'over') {
        const end = { score: game.score };
        endTimer = window.setTimeout(() => cb.current.onOver(end), 500);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(endTimer);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', blur);
    };
    // A new tower is a new PlayField (keyed), so score and lives are only read at the start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full touch-none rounded-2xl select-none"
      aria-label="The tower. Walk with the arrow keys, up to jump or go into a lit door, down to duck, Space to shoot. Ride elevators with up and down."
    />
  );
}

/** Before the first key or tap: how to start. */
function readyHint(ctx: CanvasRenderingContext2D, w: number, h: number, tower: number) {
  const y = h * 0.5;
  const bw = Math.min(w * 0.86, 300);
  ctx.fillStyle = 'rgba(10,12,30,0.78)';
  ctx.beginPath();
  ctx.roundRect(w / 2 - bw / 2, y - 44, bw, 88, 16);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.min(24, w * 0.065)}px "Space Grotesk", system-ui, sans-serif`;
  ctx.fillText(`Tower ${tower}`, w / 2, y - 16);
  ctx.font = `500 ${Math.min(14, w * 0.04)}px Inter, system-ui, sans-serif`;
  ctx.fillText('Move or press a button to drop in', w / 2, y + 16);
}

/**
 * The buttons for a phone: walk on the left; up, down and shoot on the right. Each one
 * holds while it's pressed (several at once), and writes into `pad`.
 */
export function Pad({ pad, className }: { pad: MutableRefObject<Input>; className?: string }) {
  return (
    <div className={cn('flex items-end justify-between gap-3 select-none', className)}>
      <div className="flex gap-2">
        <Hold pad={pad} k="left" label="Walk left">
          <ArrowLeft className="size-7" />
        </Hold>
        <Hold pad={pad} k="right" label="Walk right">
          <ArrowRight className="size-7" />
        </Hold>
      </div>
      <div className="flex items-end gap-2">
        <div className="flex flex-col gap-2">
          <Hold pad={pad} k="up" label="Jump, go in a lit door, or ride up" small>
            <ArrowUp className="size-6" />
          </Hold>
          <Hold pad={pad} k="down" label="Duck, or ride down" small>
            <ArrowDown className="size-6" />
          </Hold>
        </div>
        <Hold pad={pad} k="fire" label="Shoot" fire>
          <Zap className="size-8" />
        </Hold>
      </div>
    </div>
  );
}

function Hold({ pad, k, label, children, small, fire }: { pad: MutableRefObject<Input>; k: keyof Input; label: string; children: ReactNode; small?: boolean; fire?: boolean }) {
  const ids = useRef(new Set<number>());
  const set = (on: boolean) => {
    pad.current = { ...pad.current, [k]: on };
  };
  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    ids.current.add(e.pointerId);
    set(true);
  };
  const up = (e: ReactPointerEvent<HTMLButtonElement>) => {
    ids.current.delete(e.pointerId);
    if (!ids.current.size) set(false);
  };
  // Let go if the button goes away mid-press.
  useEffect(() => () => set(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button
      type="button"
      aria-label={label}
      tabIndex={-1}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        'flex touch-none items-center justify-center rounded-2xl border-b-4 font-bold shadow-md active:translate-y-0.5 active:border-b-2',
        fire ? 'size-24 rounded-full border-[#a8430f] bg-[#f07a2b] text-white' : 'border-[#151a33] bg-[#2b3360] text-white',
        small ? 'h-14 w-16' : !fire && 'size-[4.5rem]',
      )}
    >
      {children}
    </button>
  );
}
