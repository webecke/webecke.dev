/**
 * Bannerfall's battle screen: the field on a canvas (draw.ts), and a bar of troop cards
 * for each player on this device. A player drags a troop card onto their own side of the
 * river and lets go to drop it there. Or they tap a card to pick it, then tap the field:
 * picked, a card stays picked, so more taps drop more. Several players on one device can
 * drag at once (each finger is its own drag). Troops hold the bank until the player taps
 * Charge (and Hold calls them back). The catapult button arms an aim: tap the field to
 * throw. The rally horn sounds at once.
 *
 * Players on Red sitting at the far end get their bar turned round, at the top. With a
 * keyboard (one player): 1 to 5 pick a troop, then click the field or press Q W E to drop
 * it at a crossing (left to right); A charges, S holds, C aims the catapult, V sounds the
 * horn, Esc lets go or pauses.
 */
import { cn } from '@webecke/ui';
import { Coins, Flag, Swords, Users } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { H, W, canPlace, type Side, type Stance } from '../../../shared/bannerfall/game';
import { DEPLOY_Y, onOwnSide } from '../../../shared/bannerfall/maps';
import type { Ask, Scene } from '../../../shared/bannerfall/online';
import { TROOPS, type TroopId } from '../../../shared/bannerfall/troops';
import { CatapultArt, HornArt, TroopArt } from './art';
import { drawGround, drawScene, SIDE_COLORS, toField, type Fx, type Ghost, type Marks } from './draw';
import type { Engine } from './engine';

export interface Human {
  /** Their player in the game. */
  player: number;
  /** Where their bar goes: under the field, or over it turned round. */
  bar: 'bottom' | 'top';
  name?: string;
}

const SPOT_KEYS = ['q', 'w', 'e', 'r'];
/** How far (CSS pixels) a finger has to move on a card before it's a drag, not a tap. */
const DRAG_PX = 8;

interface Drag {
  i: number;
  troop: TroopId;
  sx: number;
  sy: number;
  moved: boolean;
  /** Where on the field it would land now, or null while off the field. */
  at: { x: number; y: number } | null;
}
const FX_KEEP = 1000;

interface Hud {
  gold: number;
  ready: Partial<Record<TroopId, number>>;
  troops: TroopId[];
  powers: ('catapult' | 'rally')[];
  cd: { catapult: number; rally: number };
  side: Side;
  stance: Stance;
  army: number;
  cap: number;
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
    stance: p.stance,
    army: p.army,
    cap: p.cap,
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
  const state = useRef({
    picked,
    aiming,
    paused,
    humans,
    aim: null as { side: Side; x: number; y: number } | null,
    drags: new Map<number, Drag>(),
    /** A mouse over the field: where, for showing the picked troop there. */
    hover: null as { x: number; y: number } | null,
    /** A drag just ended on a card: the click that follows isn't a tap. */
    dragged: false,
  });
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
      const marks: Marks = { zones: [], ghosts: [], spots: [], aim: st.aim, aiming: st.aiming.some(Boolean) };
      const ghost = (i: number, troop: TroopId, at: { x: number; y: number }): Ghost | null => {
        const p = scene.players[st.humans[i]?.player ?? -1];
        return p ? { troop, side: p.side, x: at.x, y: at.y, ok: canPlace(scene, p.side, at.x, at.y) } : null;
      };
      for (const d of st.drags.values()) {
        const p = scene.players[st.humans[d.i]?.player ?? -1];
        if (!p || !d.moved) continue;
        marks.zones.push({ side: p.side, dim: true });
        const gh = d.at && ghost(d.i, d.troop, d.at);
        if (gh) marks.ghosts.push(gh);
      }
      st.humans.forEach((h, i) => {
        const p = scene.players[h.player];
        const troop = st.picked[i];
        if (!p || !troop) return;
        marks.zones.push({ side: p.side, dim: false });
        if (st.hover && st.humans.length === 1 && !st.drags.size) {
          const gh = ghost(i, troop, st.hover);
          if (gh) marks.ghosts.push(gh);
        }
        if (st.humans.length === 1) spotsFor(scene, p.side).forEach((sp, k) => marks.spots.push({ ...sp, label: SPOT_KEYS[k]!.toUpperCase() }));
      });
      drawScene(ctx, scene, { s, flip, now, t: scene.t, ground, fx, marks, keys: window.matchMedia('(pointer: fine)').matches });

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

  /** Player i's troops charge, or hold the bank. */
  const stance = (i: number, to: Stance) => {
    const hud = huds[i];
    if (!hud || hud.stance === to) return;
    ask(i, { kind: 'stance', stance: to });
  };

  /** Drops a troop for player i at a spot on the field, or says why not. */
  const drop = (i: number, troop: TroopId, at: { x: number; y: number }) => {
    const hud = huds[i];
    if (!hud) return;
    const scene = engine.scene(performance.now());
    if (!canPlace(scene, hud.side, at.x, at.y)) return setHint(onOwnSide(hud.side, at.y) ? 'Troops can’t stand there' : 'Drop troops on your side of the river');
    if ((hud.ready[troop] ?? 0) > 0) return setHint(`${TROOPS[troop].name} isn’t ready yet`);
    if (hud.gold < TROOPS[troop].cost) return setHint('Not enough gold yet');
    if (hud.army + TROOPS[troop].supply > hud.cap) return setHint('Your army is full. Charge, or wait for room.');
    ask(i, { kind: 'send', troop, x: at.x, y: at.y });
  };

  /** Where on the field a pointer is (field units), or null if it's off the field. */
  const fieldAt = (clientX: number, clientY: number) => {
    const c = canvasRef.current;
    if (!c) return null;
    const rect = c.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    if (px < 0 || py < 0 || px > rect.width || py > rect.height) return null;
    return toField(px, py, rect.width, flip);
  };

  // Dragging a card onto the field. Each finger (pointer) is its own drag.
  const cardDown = (i: number, troop: TroopId, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button > 0 || state.current.paused) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    state.current.drags.set(e.pointerId, { i, troop, sx: e.clientX, sy: e.clientY, moved: false, at: null });
  };
  const cardMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = state.current.drags.get(e.pointerId);
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > DRAG_PX) d.moved = true;
    d.at = d.moved ? fieldAt(e.clientX, e.clientY) : null;
  };
  const cardUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = state.current.drags.get(e.pointerId);
    if (!d) return;
    state.current.drags.delete(e.pointerId);
    if (!d.moved) return;
    // The click that follows a drag isn't a tap (some browsers send none, so it lapses).
    state.current.dragged = true;
    setTimeout(() => (state.current.dragged = false), 400);
    const at = fieldAt(e.clientX, e.clientY);
    if (at) drop(d.i, d.troop, at);
  };
  const cardCancel = (e: ReactPointerEvent<HTMLButtonElement>) => {
    state.current.drags.delete(e.pointerId);
  };
  const cardClick = (i: number, troop: TroopId) => {
    if (state.current.dragged) {
      state.current.dragged = false;
      return;
    }
    pick(i, troop);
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
    // A tap on a side's ground drops that side's picked troop: with two players there, the one whose half it is.
    const here = st.humans
      .map((h, i) => ({ h, i, pl: scene.players[h.player] }))
      .filter(({ pl }) => pl && onOwnSide(pl.side, p.y));
    if (!here.length) {
      if (st.picked.some(Boolean)) setHint('Drop troops on your side of the river');
      return;
    }
    const holding = here.filter(({ i }) => st.picked[i]);
    if (!holding.length) return setHint('Drag a troop card onto your side, or tap a card and then here');
    // A side's own left is the screen's left for Blue, and the right for Red.
    const left = (side: Side) => (side === 0 ? p.x < W / 2 : p.x > W / 2);
    const who = holding.find(({ pl }) => holding.length === 1 || (pl!.slot === 0) === left(pl!.side)) ?? holding[0]!;
    drop(who.i, st.picked[who.i]!, p);
  };

  const onHover = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    state.current.hover = toField(e.clientX - rect.left, e.clientY - rect.top, rect.width, flip);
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
      const fighters = hud.troops;
      const n = Number(k);
      if (n >= 1 && n <= fighters.length) {
        e.preventDefault();
        pick(0, fighters[n - 1]!);
      } else if (k === 'a' || k === 's') {
        e.preventDefault();
        stance(0, k === 'a' ? 'charge' : 'hold');
      } else if (SPOT_KEYS.includes(k)) {
        const scene = engine.scene(performance.now());
        const spot = spotsFor(scene, hud.side)[SPOT_KEYS.indexOf(k)];
        if (!spot) return;
        e.preventDefault();
        const troop = state.current.picked[0];
        if (!troop) setHint('Pick a troop first (1 to 5)');
        else drop(0, troop, spot);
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
          <PlayerBar
            key={i}
            human={h}
            hud={huds[i] ?? null}
            picked={picked[i] ?? null}
            aiming={aiming[i] ?? false}
            compact={list.length > 1}
            onPick={(t) => cardClick(i, t)}
            onDown={(t, e) => cardDown(i, t, e)}
            onMove={cardMove}
            onUp={cardUp}
            onCancel={cardCancel}
            onPower={(w) => power(i, w)}
            onStance={(to) => stance(i, to)}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="flex min-h-0 w-full flex-col gap-1.5">
      {bar('top')}
      <div ref={boxRef} className="relative mx-auto w-full overflow-hidden rounded-xl shadow-md" style={{ aspectRatio: `${W} / ${H}`, maxWidth: fieldMax }}>
        <canvas
          ref={canvasRef}
          className="block h-full w-full touch-none"
          onPointerDown={onPointer}
          onPointerMove={onHover}
          onPointerLeave={() => (state.current.hover = null)}
          aria-label="The battlefield: drop troops on your side of the river"
        />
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
  onDown,
  onMove,
  onUp,
  onCancel,
  onPower,
  onStance,
}: {
  human: Human;
  hud: Hud | null;
  picked: TroopId | null;
  aiming: boolean;
  compact: boolean;
  onPick: (t: TroopId) => void;
  onDown: (t: TroopId, e: ReactPointerEvent<HTMLButtonElement>) => void;
  onMove: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  onUp: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  onCancel: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  onPower: (w: 'catapult' | 'rally') => void;
  onStance: (to: Stance) => void;
}) {
  if (!hud) return <div className="flex-1" />;
  const c = SIDE_COLORS[hud.side];
  return (
    <div className="bg-card min-w-0 flex-1 rounded-xl border p-1.5" style={{ borderColor: c.main }}>
      <div className="mb-1 flex items-center gap-2 px-1 text-sm">
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: c.main }} aria-hidden />
        <span className="min-w-0 flex-1 truncate font-semibold">{human.name || (hud.side === 0 ? 'Blue' : 'Red')}</span>
        <span className={cn('flex items-center gap-1 font-bold tabular-nums', hud.army >= hud.cap && 'text-[#e5483b]')} aria-label={`Army ${hud.army} of ${hud.cap}`} title="Your army: how much room your troops take, of the most you can have">
          <Users className="size-4 opacity-70" aria-hidden />
          {hud.army}/{hud.cap}
        </span>
        <span className="flex items-center gap-1 font-bold tabular-nums" aria-label={`${hud.gold} gold`}>
          <Coins className="size-4 text-[#d9a521]" aria-hidden />
          {hud.gold}
        </span>
      </div>
      <div className={cn('grid gap-1', compact ? 'grid-cols-4' : 'grid-cols-8')}>
        {hud.troops.map((t) => {
          const tr = TROOPS[t];
          const wait = hud.ready[t] ?? 0;
          const poor = hud.gold < tr.cost;
          return (
            <button
              key={t}
              type="button"
              onClick={() => onPick(t)}
              onPointerDown={(e) => onDown(t, e)}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onCancel}
              onContextMenu={(e) => e.preventDefault()}
              aria-pressed={picked === t}
              aria-label={`${tr.name}, ${tr.cost} gold, army ${tr.supply}: drag onto your side or tap to pick`}
              title={`${tr.name} (${tr.cost} gold, ${tr.supply} army): ${tr.blurb}`}
              className={cn(
                'relative flex h-12 min-w-0 touch-none flex-col items-center justify-end overflow-hidden rounded-lg border bg-white/60 pb-0.5 transition-colors select-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none dark:bg-white/10',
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
        <button
          type="button"
          onClick={() => onStance(hud.stance === 'charge' ? 'hold' : 'charge')}
          aria-pressed={hud.stance === 'charge'}
          aria-label={hud.stance === 'charge' ? 'Charging. Tap to fall back and hold your bank' : 'Holding your bank. Tap to charge the enemy keep'}
          title={hud.stance === 'charge' ? 'Your troops are charging. Tap to fall back and hold your bank (S)' : 'Your troops hold your bank. Tap to charge the enemy keep (A)'}
          className={cn(
            'relative flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border text-[11px] leading-tight font-bold select-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none',
            hud.stance === 'charge' ? 'border-transparent text-white' : 'bg-card text-foreground border-2',
          )}
          style={hud.stance === 'charge' ? { background: c.main } : { borderColor: c.main }}
        >
          {hud.stance === 'charge' ? <Flag className="size-5" aria-hidden /> : <Swords className="size-5" aria-hidden />}
          {hud.stance === 'charge' ? 'Hold' : 'Charge'}
        </button>
      </div>
    </div>
  );
}

/** How far behind the deploy line the keys' spots are: below the towers, so their labels don't cover them. */
const SPOT_BACK = 16;

/** The spots the keys drop a picked troop at: behind the bank at each crossing, left to right as the side sees it. */
function spotsFor(scene: Pick<Scene, 'map'>, side: Side): { x: number; y: number }[] {
  return scene.map.lanes.map((x) => (side === 0 ? { x, y: DEPLOY_Y + SPOT_BACK } : { x: W - x, y: H - DEPLOY_Y - SPOT_BACK }));
}
