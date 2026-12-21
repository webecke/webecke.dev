/**
 * Goat Sumo's pages (they load lazily):
 *
 * - /sumo: the front page: two players on one phone, or one against the computer.
 * - /sumo/play/friend: two players, the phone flat on the table between them. The bottom
 *   half of the screen is one player's button, the top half (upside down) the other's.
 *   On a keyboard: A for the bottom goat, L for the top.
 * - /sumo/play/<easy|medium|hard>: against the computer's goat. Hold anywhere (or Space).
 *
 * The rules are shared/sumo.ts; this runs the clock, draws the ring on a canvas every
 * frame, and passes in who's holding. Escape or P pauses.
 */
import { Button, ButtonLink, cn } from '@webecke/ui';
import { Bot, Pause, Play, RotateCcw, Trophy, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ARENA, CLOVER_R, COUNTDOWN, RING_START, TO_WIN, botHolds, newMatch, radiusOf, step, type SumoEvent, type SumoLevel, type SumoState } from '../../../shared/sumo';
import { FullScreenButton, useFullScreenPlay } from '../../components/PlayFrame';
import { Panel, TablePage } from '../../table/parts';
import { SumoIcon } from './SumoIcon';
import { usePlayStart } from '../../plays';

const NAME = 'Goat Sumo';
const LEVELS: Record<SumoLevel, string> = { easy: 'Clover', medium: 'Bramble', hard: 'Big Horn' };
/** Each goat's colors: coat, belt, arrow. */
const GOATS = [
  { coat: '#fbf6ec', shade: '#d9cdb6', belt: '#c2312b', arrow: '#e0473f', label: 'Red' },
  { coat: '#5a4132', shade: '#3c2a1f', belt: '#2d6fd1', arrow: '#3b82f6', label: 'Blue' },
] as const;

export function SumoHome() {
  return (
    <TablePage title={NAME} back="/" backLabel="All games">
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_50%_120%,#e6c88f,transparent_70%)] p-5 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <SumoIcon className="size-24 shrink-0 sm:size-40" />
          <div className="flex flex-col gap-2">
            <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Two goats, one ring</p>
            <h1 className="font-heading text-5xl leading-none font-bold">Goat Sumo</h1>
            <p className="text-muted-foreground max-w-lg sm:text-lg">
              Lay the phone flat between you. Each goat’s arrow keeps turning: hold to wind up, let go to charge. Shove the other goat out of the ring. First to{' '}
              {TO_WIN} wins.
            </p>
          </div>
        </div>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Two players, one phone" icon={<Users className="text-primary size-5" />}>
          <p className="text-muted-foreground">Put the phone flat on the table between you. The bottom half is Red’s button, the top half Blue’s.</p>
          <ButtonLink href="/sumo/play/friend" size="lg">
            <Play /> Play a friend
          </ButtonLink>
          <p className="text-muted-foreground text-sm">On a computer: A for Red, L for Blue.</p>
        </Panel>
        <Panel title="Against the computer" icon={<Bot className="text-primary size-5" />}>
          <p className="text-muted-foreground">You’re Red, at the bottom. Hold anywhere (or Space) to wind up.</p>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(LEVELS) as SumoLevel[]).map((l) => (
              <ButtonLink key={l} href={`/sumo/play/${l}`} variant="outline" className="h-auto flex-col py-2">
                <span className="font-bold">{LEVELS[l]}</span>
                <span className="text-muted-foreground text-xs capitalize">{l}</span>
              </ButtonLink>
            ))}
          </div>
        </Panel>
      </div>
      <Panel title="Tips">
        <ul className="text-muted-foreground grid gap-2 sm:grid-cols-3">
          <li>A full wind-up hits hardest, but the arrow waits for nobody: let go when it points the right way.</li>
          <li>The arrow turns the other way after every charge. Use it to line up your next one.</li>
          <li>Eat the golden clover: you’ll be big and heavy for a few seconds, and hard to shift.</li>
        </ul>
      </Panel>
    </TablePage>
  );
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export function SumoPlay({ opponent }: { opponent: 'friend' | SumoLevel }) {
  const sim = useRef<SumoState>(newMatch(Math.floor(Math.random() * 2 ** 31)));
  const held = useRef<[boolean, boolean]>([false, false]);
  const pointers = useRef(new Map<number, 0 | 1>());
  const sparks = useRef<Spark[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [, setTick] = useState(0);
  // A go is a match: opening it, and each Again.
  const [match, setMatch] = useState(0);
  usePlayStart('sumo', match);
  const vsBot = opponent !== 'friend';
  // On a phone it fills the screen from the start (the header just takes room); the button by Pause switches.
  const play = useFullScreenPlay({ touchDefault: true });
  const names = useMemo(() => (vsBot ? ['You', LEVELS[opponent]] : ['Red', 'Blue']), [vsBot, opponent]);

  const restart = useCallback(() => {
    sim.current = newMatch(Math.floor(Math.random() * 2 ** 31));
    sparks.current = [];
    setPaused(false);
    setTick((t) => t + 1);
    setMatch((m) => m + 1);
  }, []);

  // The clock: step the rules, then draw.
  useEffect(() => {
    let raf = 0;
    let last: number | null = null;
    let phase = sim.current.phase;
    let scores = sim.current.scores.join();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = sim.current;
      if (!paused && document.visibilityState === 'visible') {
        // Small steps, so fast goats don't pass through each other.
        let left = dt;
        while (left > 0) {
          const d = Math.min(left, 1 / 120);
          const h: [boolean, boolean] = [held.current[0], vsBot ? botHolds(s, 1, opponent as SumoLevel, Math.random) : held.current[1]];
          step(s, d, h);
          effects(s.events, s, sparks.current);
          left -= d;
        }
      }
      draw(canvas.current, s, sparks.current, dt, names);
      // Tell React when the words around the ring change.
      if (s.phase !== phase || s.scores.join() !== scores) {
        phase = s.phase;
        scores = s.scores.join();
        setTick((t) => t + 1);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [paused, vsBot, opponent, names]);

  // Keys: A (or Space, against the computer) for Red, L for Blue; Escape or P pauses.
  useEffect(() => {
    const set = (e: KeyboardEvent, down: boolean) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (down && (k === 'escape' || k === 'p')) return setPaused((p) => !p);
      if (k === 'a' || (vsBot && (k === ' ' || k === 'enter'))) {
        held.current[0] = down;
        e.preventDefault();
      } else if (k === 'l' && !vsBot) {
        held.current[1] = down;
        e.preventDefault();
      }
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [vsBot]);

  // Touch (and the mouse): the bottom half is Red's button, the top half Blue's.
  const zoneOf = (e: ReactPointerEvent): 0 | 1 => {
    if (vsBot) return 0;
    const r = area.current!.getBoundingClientRect();
    return e.clientY > r.top + r.height / 2 ? 0 : 1;
  };
  const sync = () => {
    const zones = [...pointers.current.values()];
    held.current = [zones.includes(0), zones.includes(1)];
  };
  const onDown = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest('button,a')) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, zoneOf(e));
    sync();
  };
  const onUp = (e: ReactPointerEvent) => {
    pointers.current.delete(e.pointerId);
    sync();
  };

  const s = sim.current;
  return (
    <div
      ref={area}
      className={cn(
        'relative flex flex-1 touch-none flex-col items-center justify-between gap-2 overflow-hidden overscroll-none px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] select-none [-webkit-touch-callout:none]',
        play.on && 'bg-background fixed inset-0 z-40 pt-[max(0.75rem,env(safe-area-inset-top))]',
      )}
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Pad who={1} name={names[1]!} score={s.scores[1]} flipped={!vsBot} bot={vsBot} holding={!vsBot && held.current[1]} hint="Hold this half (or L) to wind up" />
      <div className="relative flex w-full flex-1 items-center justify-center">
        <canvas ref={canvas} className={cn('aspect-square max-h-full w-full rounded-full', play.on ? 'max-w-[min(100%,calc(100svh-11rem))]' : 'max-w-[min(100%,calc(100svh-15rem))]')} aria-label="The ring" role="img" />
        {s.phase === 'over' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="bg-card/95 shadow-card pop flex flex-col items-center gap-3 rounded-2xl border p-5 text-center backdrop-blur">
              <Trophy className="text-primary size-10" />
              <p className="font-heading text-3xl font-bold">{vsBot ? (s.winner === 0 ? 'You win!' : `${names[1]} wins`) : `${names[s.winner!]} wins!`}</p>
              <p className="text-muted-foreground tabular-nums">
                {s.scores[0]} – {s.scores[1]}
              </p>
              <div className="flex gap-2">
                <Button size="lg" onClick={restart}>
                  <RotateCcw /> Again
                </Button>
                <ButtonLink href="/sumo" variant="outline" size="lg">
                  Done
                </ButtonLink>
              </div>
            </div>
          </div>
        )}
        {paused && s.phase !== 'over' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Button size="lg" onClick={() => setPaused(false)}>
              <Play /> Carry on
            </Button>
          </div>
        )}
        <div className="absolute top-1/2 right-0 flex -translate-y-1/2 flex-col gap-2">
          <Button variant="outline" size="icon" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Carry on' : 'Pause'}>
            {paused ? <Play /> : <Pause />}
          </Button>
          <FullScreenButton play={play} variant="outline" />
        </div>
      </div>
      <Pad who={0} name={names[0]!} score={s.scores[0]} holding={held.current[0]} hint={vsBot ? 'Hold anywhere (or Space) to wind up' : 'Hold this half (or A) to wind up'} />
    </div>
  );
}

/** A player's end of the phone: their name, score and a hint. The top one is upside down, for the player across the table. */
function Pad({ who, name, score, flipped, bot, holding, hint }: { who: 0 | 1; name: string; score: number; flipped?: boolean; bot?: boolean; holding?: boolean; hint?: string }) {
  const g = GOATS[who];
  return (
    <div className={cn('flex w-full max-w-xl items-center gap-3 rounded-2xl border px-4 py-3 transition-colors', flipped && 'rotate-180', holding && 'bg-muted')} style={{ borderColor: g.belt }}>
      <span className="size-4 shrink-0 rounded-full" style={{ background: g.belt }} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{name}</span>
        <span className="text-muted-foreground block text-sm">{bot ? 'The computer' : (hint ?? 'Hold this half to wind up')}</span>
      </span>
      <span className="flex gap-1" aria-label={`${name}: ${score} of ${TO_WIN}`}>
        {Array.from({ length: TO_WIN }, (_, i) => (
          <span key={i} className="size-4 rounded-full border-2" style={{ borderColor: g.belt, background: i < score ? g.belt : 'transparent' }} />
        ))}
      </span>
    </div>
  );
}

function effects(events: SumoEvent[], s: SumoState, sparks: Spark[]) {
  for (const e of events) {
    if (e.k === 'bump') {
      const n = Math.min(24, 6 + Math.floor(e.force / 20));
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 40 + Math.random() * 90;
        sparks.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5, color: i % 2 ? '#ffd36b' : '#fff7e0' });
      }
      if (e.force > 120) navigator.vibrate?.(30);
    } else if (e.k === 'dash') {
      const g = s.goats[e.goat]!;
      for (let i = 0; i < 8; i++) {
        const a = g.aim + Math.PI + (Math.random() - 0.5) * 1.2;
        const v = 30 + Math.random() * 40;
        sparks.push({ x: g.x, y: g.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6, color: '#c9a66b' });
      }
    } else if (e.k === 'out') {
      navigator.vibrate?.([60, 40, 60]);
    }
  }
}

function draw(c: HTMLCanvasElement | null, s: SumoState, sparks: Spark[], dt: number, names: string[]) {
  if (!c) return;
  const size = c.clientWidth;
  if (!size) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (c.width !== Math.round(size * dpr)) {
    c.width = Math.round(size * dpr);
    c.height = Math.round(size * dpr);
  }
  const ctx = c.getContext('2d')!;
  const k = (size * dpr) / ARENA;
  ctx.setTransform(k, 0, 0, k, (size * dpr) / 2, (size * dpr) / 2);
  ctx.clearRect(-ARENA / 2, -ARENA / 2, ARENA, ARENA);

  // The floor: packed sand, and the ring's starting line.
  const floor = ctx.createRadialGradient(0, 0, 10, 0, 0, ARENA / 2);
  floor.addColorStop(0, '#ecd3a0');
  floor.addColorStop(1, '#b98c55');
  ctx.fillStyle = floor;
  ctx.beginPath();
  ctx.arc(0, 0, ARENA / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,30,0.25)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, RING_START, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // The ring now: a straw rope.
  ctx.fillStyle = 'rgba(255,240,205,0.35)';
  ctx.beginPath();
  ctx.arc(0, 0, s.ring, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#d8b86a';
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#a57d33';
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  // The two starting lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 2.5;
  for (const y of [-12, 12]) {
    ctx.beginPath();
    ctx.moveTo(-9, y);
    ctx.lineTo(9, y);
    ctx.stroke();
  }

  // The clover, bobbing and glowing.
  if (s.clover) {
    const t = performance.now() / 1000;
    const { x, y } = s.clover;
    const glow = ctx.createRadialGradient(x, y, 1, x, y, CLOVER_R * 2.4);
    glow.addColorStop(0, 'rgba(255,215,80,0.8)');
    glow.addColorStop(1, 'rgba(255,215,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, CLOVER_R * 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 2) * 0.3);
    ctx.fillStyle = '#e8b923';
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 3.2, Math.sin(a) * 3.2, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // The goats, from above.
  s.goats.forEach((g, i) => drawGoat(ctx, g, i as 0 | 1, s));

  // Sparks and dust.
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i]!;
    p.life -= dt;
    if (p.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    ctx.globalAlpha = Math.min(1, p.life * 2);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Words in the middle: the countdown, the round's end.
  let word: string | null = null;
  if (s.phase === 'countdown') {
    const left = COUNTDOWN - s.t;
    word = left > COUNTDOWN * 0.66 ? '3' : left > COUNTDOWN * 0.33 ? '2' : '1';
    if (s.round > 1 && left > COUNTDOWN * 0.66) word = `Round ${s.round}`;
  } else if (s.phase === 'fight' && s.t < 0.6) word = 'Shove!';
  else if (s.phase === 'point' && s.winner === null) word = s.lastWinner === null ? 'Both out!' : `${names[s.lastWinner]} ${names[s.lastWinner] === 'You' ? 'win' : 'wins'} the round`;
  if (word) {
    ctx.font = `bold ${word.length > 3 ? 13 : 30}px "Space Grotesk", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(60,35,15,0.8)';
    ctx.strokeText(word, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillText(word, 0, 0);
  }
}

function drawGoat(ctx: CanvasRenderingContext2D, g: SumoState['goats'][number], i: 0 | 1, s: SumoState) {
  const look = GOATS[i];
  const r = radiusOf(g);
  // Falling out: shrink away.
  const scale = g.out ? Math.max(0.2, 1 - s.t * 1.5) : 1;
  ctx.save();
  ctx.translate(g.x, g.y);
  // The arrow and the wind-up, under the goat.
  if (!g.out && s.phase !== 'point') {
    const len = r + 10 + g.charge * 16;
    ctx.save();
    ctx.rotate(g.aim);
    ctx.strokeStyle = look.arrow;
    ctx.fillStyle = look.arrow;
    ctx.lineWidth = 2.5 + g.charge * 2;
    ctx.globalAlpha = g.holding ? 1 : 0.75;
    ctx.beginPath();
    ctx.moveTo(r * 0.6, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(len + 6, 0);
    ctx.lineTo(len - 2, -5);
    ctx.lineTo(len - 2, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (g.holding) {
      ctx.strokeStyle = look.arrow;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.charge);
      ctx.stroke();
    }
  }
  if (g.heavy > 0) {
    ctx.fillStyle = 'rgba(255,210,70,0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.scale(scale, scale);
  // The goat faces where its arrow points (or where it's going, once out).
  ctx.rotate(g.aim);
  // Shadow.
  ctx.fillStyle = 'rgba(60,35,10,0.25)';
  ctx.beginPath();
  ctx.ellipse(2, 3, r * 1.05, r * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  ctx.fillStyle = look.coat;
  ctx.strokeStyle = look.shade;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(-2, 0, r * 1.05, r * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // The belt.
  ctx.fillStyle = look.belt;
  ctx.fillRect(-4.5, -r * 0.78, 4, r * 1.56);
  // Head.
  ctx.fillStyle = look.coat;
  ctx.beginPath();
  ctx.ellipse(r * 0.85, 0, r * 0.48, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Horns.
  ctx.strokeStyle = '#8a7356';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(r * 0.7, side * r * 0.25);
    ctx.quadraticCurveTo(r * 0.45, side * r * 0.75, r * 0.05, side * r * 0.62);
    ctx.stroke();
  }
  // Ears.
  ctx.fillStyle = look.shade;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(r * 0.75, side * r * 0.55, 2.6, 1.4, side * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
