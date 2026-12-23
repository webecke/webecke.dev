/**
 * Bannerfall's battle screen: the field on a canvas (draw.ts), and a bar of troop cards
 * for each player on this device. A player picks a troop card, then taps one of their
 * gates (they glow) to send it; picked, a card stays picked, so more taps send more. The
 * farmhand goes at once from the keep. The catapult button arms an aim: tap the field to
 * throw. The rally horn sounds at once.
 *
 * Players on Red sitting at the far end get their bar turned round, at the top. With a
 * keyboard (one player): 1 to 5 pick a troop, F sends a farmhand, Q W E R send from the
 * gates (left to right), C aims the catapult, V sounds the horn, Esc lets go or pauses.
 */
import { cn } from '@webecke/ui';
import { Coins } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { H, W, type Side } from '../../../shared/bannerfall/game';
import type { Ask, Scene } from '../../../shared/bannerfall/online';
import { TROOPS, type TroopId } from '../../../shared/bannerfall/troops';
import { CatapultArt, HornArt, TroopArt } from './art';
import { SIDE_COLORS, drawGround, drawScene, toField, type Fx, type Marks } from './draw';
import type { Engine } from './engine';

export interface Human {
  /** Their player in the game. */
  player: number;
  /** Where their bar goes: under the field, or over it turned round. */
  bar: 'bottom' | 'top';
  name?: string;
}

const GATE_KEYS = ['q', 'w', 'e', 'r'];
const FX_KEEP = 1000;

interface Hud {
  gold: number;
  ready: Partial<Record<TroopId, number>>;
  troops: TroopId[];
  powers: ('catapult' | 'rally')[];
  cd: { catapult: number; rally: number };
  side: Side;
}

function hudFor(scene: Scene, player: number): Hud | null {
  const p = scene.players[player];
  if (!p) return null;
  const sd = scene.sides[p.side]!;
  return {
    gold: Math.floor(p.gold),
    ready: { ...p.ready },
    troops: p.troops,
    powers: p.powers,
    cd: { catapult: sd.cd.catapult, rally: sd.cd.rally },
    side: p.side,
  };
}

export function Battle({
  engine,
  humans,
  flip,
  fieldMax,
  paused,
  onOver,
  onPause,
  onScene,
}: {
  engine: Engine;
  humans: Human[];
  /** Draw Red at the bottom (an online player on Red). */
  flip: boolean;
  /** The most the field may be wide (CSS), so it fits the screen's height. */
  fieldMax?: string;
  paused: boolean;
  onOver?: (winner: Side) => void;
  onPause?: () => void;
  /** Each tenth of a second, the scene, for the page's own status line. */
  onScene?: (scene: Scene) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [huds, setHuds] = useState<(Hud | null)[]>(() => humans.map((h) => hudFor(engine.scene(performance.now()), h.player)));
  // What each player on this page has picked, and whether they're aiming the catapult.
  const [picked, setPicked] = useState<(TroopId | null)[]>(() => humans.map(() => null));
  const [aiming, setAiming] = useState<boolean[]>(() => humans.map(() => false));
  const [hint, setHint] = useState<string | null>(null);
  const state = useRef({ picked, aiming, paused, humans, aim: null as { side: Side; x: number; y: number } | null });
  state.current.picked = picked;
  state.current.aiming = aiming;
  state.current.paused = paused;
  state.current.humans = humans;
  const cb = useRef({ onOver, onPause, onScene });
  cb.current = { onOver, onPause, onScene };

  const ask = (i: number, a: Ask) => {
    const h = humans[i];
    if (h) engine.ask(h.player, a);
  };

  // The frame loop: run the battle, draw it, and tell the bars about gold and timers.
  useEffect(() => {
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!canvas || !box) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    let lastHud = 0;
    let ended = false;
    let ground: HTMLCanvasElement | null = null;
    let groundFor = '';
    const fx: Fx[] = [];

    const fit = () => {
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(box.clientWidth * dpr));
      canvas.width = w;
      canvas.height = Math.round((w * H) / W);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!state.current.paused) engine.advance(dt);
      const scene = engine.scene(now);
      for (const ev of engine.drain()) {
        fx.push({ ev, at: now });
        if (ev.kind === 'send' && humans.some((h) => scene.players[h.player]?.side === ev.side) && window.matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(8);
      }
      while (fx.length && now - fx[0]!.at > FX_KEEP) fx.shift();

      const s = canvas.width / W;
      const key = `${engine.map.id}:${canvas.width}`;
      if (groundFor !== key) {
        ground = document.createElement('canvas');
        ground.width = canvas.width;
        ground.height = canvas.height;
        const gctx = ground.getContext('2d');
        if (gctx) drawGround(gctx, engine.map, s);
        else ground = null;
        groundFor = key;
      }
      const st = state.current;
      const marks: Marks = { gates: [], aim: st.aim, aiming: st.aiming.some(Boolean) };
      st.humans.forEach((h, i) => {
        const p = scene.players[h.player];
        if (!p || !st.picked[i]) return;
        for (const g of p.gates) marks.gates.push({ side: p.side, index: g, color: SIDE_COLORS[p.side].light });
      });
      const labels = new Map<string, string>();
      if (st.humans.length === 1) {
        const p = scene.players[st.humans[0]!.player];
        if (p) [...p.gates].sort((a, b) => (flip ? b - a : a - b) * (p.side === 0 ? 1 : -1)).forEach((g, i) => labels.set(`${p.side}:${g}`, GATE_KEYS[i]!.toUpperCase()));
      }
      drawScene(ctx, scene, { s, flip, now, t: scene.t, ground, fx, marks, labels: window.matchMedia('(pointer: fine)').matches ? labels : new Map() });

      if (now - lastHud > 100) {
        lastHud = now;
        setHuds(st.humans.map((h) => hudFor(scene, h.player)));
        // A new object each time, so the page sees the clock and keeps change.
        cb.current.onScene?.({ ...scene, buildings: scene.buildings.map((b) => ({ ...b })) });
      }
      if (scene.winner !== null && !ended) {
        ended = true;
        cb.current.onOver?.(scene.winner);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // The engine and flip don't change for a battle; the page keys a new one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, flip]);

  // A hint says why a tap did nothing, for a moment.
  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(null), 1400);
    return () => clearTimeout(t);
  }, [hint]);

  const pick = (i: number, troop: TroopId) => {
    const hud = huds[i];
    if (!hud) return;
    if (troop === 'farmhand') {
      if (hud.gold < TROOPS.farmhand.cost) return setHint('Not enough gold yet');
      if ((hud.ready.farmhand ?? 0) > 0) return setHint('Farmhand isn’t ready yet');
      const p = engine.scene(performance.now()).players[humans[i]!.player];
      ask(i, { kind: 'send', troop, gate: p?.gates[0] ?? 0 });
      return;
    }
    setAiming((a) => a.map((v, j) => (j === i ? false : v)));
    setPicked((list) => list.map((v, j) => (j === i ? (v === troop ? null : troop) : v)));
  };

  const power = (i: number, which: 'catapult' | 'rally') => {
    const hud = huds[i];
    if (!hud || hud.cd[which] > 0) return;
    if (which === 'rally') return ask(i, { kind: 'rally' });
    setPicked((list) => list.map((v, j) => (j === i ? null : v)));
    setAiming((a) => a.map((v, j) => (j === i ? !v : v)));
  };

  /** Sends player i's picked troop from a gate, or says why not. */
  const sendFrom = (i: number, gate: number) => {
    const troop = state.current.picked[i];
    const hud = huds[i];
    if (!troop || !hud) return;
    const scene = engine.scene(performance.now());
    const b = scene.buildings.find((x) => x.kind === 'gate' && x.side === hud.side && x.index === gate);
    if (b && b.down > 0) return setHint('That gate is down. It’s being rebuilt.');
    if ((hud.ready[troop] ?? 0) > 0) return setHint(`${TROOPS[troop].name} isn’t ready yet`);
    if (hud.gold < TROOPS[troop].cost) return setHint('Not enough gold yet');
    ask(i, { kind: 'send', troop, gate });
  };

  const onPointer = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const p = toField(e.clientX - rect.left, e.clientY - rect.top, rect.width, flip);
    const scene = engine.scene(performance.now());
    const st = state.current;
    // Aiming the catapult: the aiming player nearest the tap's end of the screen throws.
    const aimers = st.humans.map((h, i) => ({ h, i })).filter(({ i }) => st.aiming[i]);
    if (aimers.length) {
      const lower = e.clientY - rect.top > rect.height / 2;
      const who = aimers.find(({ h }) => (h.bar === 'bottom') === lower) ?? aimers[0]!;
      ask(who.i, { kind: 'catapult', x: p.x, y: p.y });
      state.current.aim = { side: scene.players[who.h.player]?.side ?? 0, x: p.x, y: p.y };
      setTimeout(() => (state.current.aim = null), 600);
      setAiming((a) => a.map((v, j) => (j === who.i ? false : v)));
      return;
    }
    // A gate: whichever of this page's players holds it.
    let best: { i: number; gate: number; d: number } | null = null;
    st.humans.forEach((h, i) => {
      const pl = scene.players[h.player];
      if (!pl) return;
      for (const g of pl.gates) {
        const b = scene.buildings.find((x) => x.kind === 'gate' && x.side === pl.side && x.index === g);
        if (!b) continue;
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        if (d < 9 && (!best || d < best.d)) best = { i, gate: g, d };
      }
    });
    if (!best) return;
    const { i, gate } = best;
    if (!st.picked[i]) return setHint('Pick a troop card first, then tap a gate');
    sendFrom(i, gate);
  };

  // Keys, for one player on a keyboard.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.target instanceof HTMLElement && e.target.closest('input,select,textarea')) return;
      const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'p') {
        const st = state.current;
        if (k === 'escape' && (st.picked.some(Boolean) || st.aiming.some(Boolean))) {
          setPicked((l) => l.map(() => null));
          setAiming((a) => a.map(() => false));
        } else cb.current.onPause?.();
        e.preventDefault();
        return;
      }
      if (humans.length !== 1 || state.current.paused) return;
      const hud = huds[0];
      if (!hud) return;
      const fighters = hud.troops.filter((t) => t !== 'farmhand');
      const n = Number(k);
      if (n >= 1 && n <= fighters.length) {
        e.preventDefault();
        pick(0, fighters[n - 1]!);
      } else if (k === 'f') {
        e.preventDefault();
        pick(0, 'farmhand');
      } else if (GATE_KEYS.includes(k)) {
        const scene = engine.scene(performance.now());
        const p = scene.players[humans[0]!.player];
        if (!p) return;
        const order = [...p.gates].sort((a, b) => (flip ? b - a : a - b) * (p.side === 0 ? 1 : -1));
        const gate = order[GATE_KEYS.indexOf(k)];
        if (gate === undefined) return;
        e.preventDefault();
        if (!state.current.picked[0]) setHint('Pick a troop first (1 to 5)');
        else sendFrom(0, gate);
      } else if (k === 'c' && hud.powers.includes('catapult')) {
        e.preventDefault();
        power(0, 'catapult');
      } else if (k === 'v' && hud.powers.includes('rally')) {
        e.preventDefault();
        power(0, 'rally');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const bar = (where: 'bottom' | 'top') => {
    const list = humans.map((h, i) => ({ h, i })).filter(({ h }) => h.bar === where);
    if (!list.length) return null;
    return (
      <div className={cn('flex gap-2', where === 'top' && 'rotate-180')}>
        {list.map(({ h, i }) => (
          <PlayerBar key={i} human={h} hud={huds[i] ?? null} picked={picked[i] ?? null} aiming={aiming[i] ?? false} compact={list.length > 1} onPick={(t) => pick(i, t)} onPower={(w) => power(i, w)} />
        ))}
      </div>
    );
  };

  return (
    <div className="flex min-h-0 w-full flex-col gap-1.5">
      {bar('top')}
      <div ref={boxRef} className="relative mx-auto w-full overflow-hidden rounded-xl shadow-md" style={{ aspectRatio: `${W} / ${H}`, maxWidth: fieldMax }}>
        <canvas ref={canvasRef} className="block h-full w-full touch-none" onPointerDown={onPointer} aria-label="The battlefield" />
        {hint && <p className="pointer-events-none absolute inset-x-2 bottom-2 rounded-lg bg-black/70 px-3 py-1.5 text-center text-sm font-medium text-white">{hint}</p>}
      </div>
      {bar('bottom')}
    </div>
  );
}

function PlayerBar({
  human,
  hud,
  picked,
  aiming,
  compact,
  onPick,
  onPower,
}: {
  human: Human;
  hud: Hud | null;
  picked: TroopId | null;
  aiming: boolean;
  compact: boolean;
  onPick: (t: TroopId) => void;
  onPower: (w: 'catapult' | 'rally') => void;
}) {
  if (!hud) return <div className="flex-1" />;
  const c = SIDE_COLORS[hud.side];
  return (
    <div className="bg-card min-w-0 flex-1 rounded-xl border p-1.5" style={{ borderColor: c.main }}>
      <div className="mb-1 flex items-center gap-2 px-1 text-sm">
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: c.main }} aria-hidden />
        <span className="min-w-0 flex-1 truncate font-semibold">{human.name || (hud.side === 0 ? 'Blue' : 'Red')}</span>
        <span className="flex items-center gap-1 font-bold tabular-nums" aria-label={`${hud.gold} gold`}>
          <Coins className="size-4 text-[#d9a521]" aria-hidden />
          {hud.gold}
        </span>
      </div>
      <div className={cn('grid gap-1', compact ? 'grid-cols-4' : hud.troops.length + hud.powers.length > 7 ? 'grid-cols-8' : 'grid-cols-7')}>
        {hud.troops.map((t) => {
          const tr = TROOPS[t];
          const wait = hud.ready[t] ?? 0;
          const poor = hud.gold < tr.cost;
          return (
            <button
              key={t}
              type="button"
              onClick={() => onPick(t)}
              aria-pressed={t === 'farmhand' ? undefined : picked === t}
              aria-label={`${tr.name}, ${tr.cost} gold${t === 'farmhand' ? ', sends at once' : ''}`}
              title={`${tr.name} (${tr.cost}): ${tr.blurb}`}
              className={cn(
                'relative flex h-12 min-w-0 flex-col items-center justify-end overflow-hidden rounded-lg border bg-white/60 pb-0.5 transition-colors select-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none dark:bg-white/10',
                picked === t ? 'border-transparent ring-2 ring-offset-1' : 'border-border',
                poor && 'opacity-55',
              )}
              style={picked === t ? { ['--tw-ring-color' as string]: c.main, background: c.light } : undefined}
            >
              <TroopArt troop={t} color={c.main} className="absolute inset-x-0 top-0 mx-auto h-9 w-9" />
              <span className="relative rounded bg-black/55 px-1 text-[11px] leading-tight font-bold text-white tabular-nums">{tr.cost}</span>
              {wait > 0 && <span className="absolute inset-x-0 bottom-0 bg-black/45" style={{ height: `${Math.min(100, (wait / tr.recharge) * 100)}%` }} aria-hidden />}
            </button>
          );
        })}
        {hud.powers.map((w) => {
          const cd = hud.cd[w];
          return (
            <button
              key={w}
              type="button"
              onClick={() => onPower(w)}
              disabled={cd > 0}
              aria-pressed={w === 'catapult' ? aiming : undefined}
              aria-label={w === 'catapult' ? (cd > 0 ? `Catapult, ready in ${Math.ceil(cd)} seconds` : 'Catapult: then tap the field') : cd > 0 ? `Rally horn, ready in ${Math.ceil(cd)} seconds` : 'Rally horn'}
              title={w === 'catapult' ? 'Catapult: hurl a boulder anywhere' : 'Rally horn: your whole side moves and hits harder for a while'}
              className={cn(
                'relative flex h-12 min-w-0 flex-col items-center justify-end overflow-hidden rounded-lg border bg-amber-50 pb-0.5 select-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none disabled:cursor-default dark:bg-amber-950/40',
                aiming && w === 'catapult' ? 'border-transparent ring-2 ring-[#ff5a3c] ring-offset-1' : 'border-amber-300',
              )}
            >
              {w === 'catapult' ? <CatapultArt className="absolute inset-x-0 top-0 mx-auto h-9 w-9" /> : <HornArt className="absolute inset-x-0 top-0 mx-auto h-9 w-9" />}
              {cd > 0 ? (
                <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-sm font-bold text-white tabular-nums">{Math.ceil(cd)}</span>
              ) : (
                <span className="relative rounded bg-amber-600 px-1 text-[10px] leading-tight font-bold text-white">{w === 'catapult' ? (aiming ? 'Aim' : 'Fire') : 'Rally'}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
