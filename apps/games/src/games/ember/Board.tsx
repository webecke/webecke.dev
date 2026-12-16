/**
 * Emberwild's map: hexes drawn in SVG, that you drag to look around, pinch, scroll or
 * press + and − to zoom, and tap to pick a tile. With a keyboard: arrow keys move a
 * cursor, Enter picks the tile under it, Escape lets go.
 *
 * It shows what your tribe knows: land you've never seen is dark, land you've seen but
 * can't see now is dimmed (and its units hidden), and the rest is as it is.
 */
import { Button, cn } from '@webecke/ui';
import { Crosshair, Minus, Plus } from 'lucide-react';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { TRIBES, isWater } from '../../../shared/ember/data';
import { cityById, type Game } from '../../../shared/ember/game';
import { CORNERS, SQ3, center, colOf, edgeToward, extent, inside, neighbors, rowOf, tileAt, tileFromPoint } from '../../../shared/ember/hex';
import { BuildMark, CityMark, LAND, ResourceMark, TerrainMark, UnitGlyph, VillageMark } from './art';

const HEX = CORNERS.map(([x, y]) => `${(x * 1.01).toFixed(4)},${(y * 1.01).toFixed(4)}`).join(' ');
const RING = CORNERS.map(([x, y]) => `${(x * 0.9).toFixed(4)},${(y * 0.9).toFixed(4)}`).join(' ');

export interface Target {
  at: number;
  dealt: number;
  kills: boolean;
}

export interface BoardProps {
  g: Game;
  /** Whose eyes the map is seen through. */
  me: number;
  /** What it sees right now. */
  seen: Set<number>;
  selected: number | null;
  moves: number[];
  attacks: Target[];
  /** Your units with nothing left to do this turn: drawn faded. */
  spent: Set<number>;
  cursor: number;
  onTap: (t: number) => void;
  onCursor: (t: number) => void;
  onEscape: () => void;
  /** Bump `n` to move the view to `tile`. */
  focus: { tile: number; n: number };
  /** What the cursor is on, for screen readers. */
  cursorLabel: string;
  className?: string;
}

interface Camera {
  /** The view's middle, in hex units. */
  x: number;
  y: number;
  /** Pixels per hex unit. */
  ppu: number;
}

const MAX_PPU = 90;

export function Board(props: BoardProps) {
  const { g, focus, cursor, onTap, onCursor, onEscape } = props;
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [cam, setCam] = useState<Camera | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  const ext = useMemo(() => extent(g), [g.w, g.h]); // eslint-disable-line react-hooks/exhaustive-deps

  // The board's size on screen.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const minPpu = size.w && size.h ? Math.min(size.w / (ext.w + 1), size.h / (ext.h + 1)) : 10;
  const clamp = useCallback(
    (c: Camera): Camera => {
      const ppu = Math.min(MAX_PPU, Math.max(minPpu, c.ppu));
      return { ppu, x: Math.min(ext.w, Math.max(0, c.x)), y: Math.min(ext.h, Math.max(0, c.y)) };
    },
    [minPpu, ext.w, ext.h],
  );

  // Start on your capital, about eight tiles across; later, wherever we're asked to look.
  const lastFocus = useRef(-1);
  useEffect(() => {
    if (!size.w || !size.h) return;
    if (focus.n === lastFocus.current && cam) return;
    lastFocus.current = focus.n;
    const p = center(g, focus.tile);
    setCam((c) => clamp({ x: p.x, y: p.y, ppu: c?.ppu ?? Math.min(42, Math.max(26, size.w / (8 * SQ3))) }));
  }, [focus, size.w, size.h, g, clamp, cam]);

  // Keep the camera inside the map when the board changes size.
  useEffect(() => {
    setCam((c) => (c ? clamp(c) : c));
  }, [clamp]);

  const view = cam && size.w ? { x: cam.x - size.w / 2 / cam.ppu, y: cam.y - size.h / 2 / cam.ppu, w: size.w / cam.ppu, h: size.h / cam.ppu } : null;

  /** A point on screen, in hex units. */
  const toWorld = useCallback(
    (clientX: number, clientY: number) => {
      const r = svg.current!.getBoundingClientRect();
      if (!view || !cam) return { x: 0, y: 0 };
      return { x: view.x + (clientX - r.left) / cam.ppu, y: view.y + (clientY - r.top) / cam.ppu };
    },
    [view, cam],
  );

  /** Zooms by `k`, keeping the point under (clientX, clientY) still. */
  const zoomAt = useCallback(
    (k: number, clientX?: number, clientY?: number) => {
      setCam((c) => {
        if (!c || !svg.current) return c;
        const r = svg.current.getBoundingClientRect();
        const sx = clientX === undefined ? r.width / 2 : clientX - r.left;
        const sy = clientY === undefined ? r.height / 2 : clientY - r.top;
        const wx = c.x + (sx - r.width / 2) / c.ppu;
        const wy = c.y + (sy - r.height / 2) / c.ppu;
        const ppu = Math.min(MAX_PPU, Math.max(minPpu, c.ppu * k));
        return clamp({ ppu, x: wx - (sx - r.width / 2) / ppu, y: wy - (sy - r.height / 2) / ppu });
      });
    },
    [clamp, minPpu],
  );

  // Scrolling zooms (a listener of our own, so it can stop the page scrolling).
  const shown = !!view;
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)), e.clientX, e.clientY);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoomAt, shown]);

  // Dragging pans; two fingers pinch; a tap that didn't move picks a tile.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ x: number; y: number; cam: Camera; moved: boolean; pinch?: { d: number; mx: number; my: number } } | null>(null);

  const startGesture = () => {
    const pts = [...pointers.current.values()];
    if (!cam || !pts.length) return;
    if (pts.length === 1) gesture.current = { x: pts[0]!.x, y: pts[0]!.y, cam, moved: gesture.current?.moved ?? false };
    else {
      const [a, b] = pts as [{ x: number; y: number }, { x: number; y: number }];
      gesture.current = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, cam, moved: true, pinch: { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 } };
    }
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    setKeyboard(false);
    svg.current?.setPointerCapture?.(e.pointerId);
    if (!pointers.current.size) gesture.current = null;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    startGesture();
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gs = gesture.current;
    if (!gs || !svg.current) return;
    const pts = [...pointers.current.values()];
    if (gs.pinch && pts.length >= 2) {
      const [a, b] = pts as [{ x: number; y: number }, { x: number; y: number }];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const r = svg.current.getBoundingClientRect();
      const ppu = Math.min(MAX_PPU, Math.max(minPpu, (gs.cam.ppu * d) / gs.pinch.d));
      // The world point under the fingers' first middle stays under their middle now.
      const wx = gs.cam.x + (gs.pinch.mx - r.left - r.width / 2) / gs.cam.ppu;
      const wy = gs.cam.y + (gs.pinch.my - r.top - r.height / 2) / gs.cam.ppu;
      setCam(clamp({ ppu, x: wx - (mx - r.left - r.width / 2) / ppu, y: wy - (my - r.top - r.height / 2) / ppu }));
      return;
    }
    const dx = e.clientX - gs.x;
    const dy = e.clientY - gs.y;
    if (!gs.moved && Math.hypot(dx, dy) < 8) return;
    gs.moved = true;
    setCam(clamp({ ppu: gs.cam.ppu, x: gs.cam.x - dx / gs.cam.ppu, y: gs.cam.y - dy / gs.cam.ppu }));
  };

  const onPointerUp = (e: PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    const gs = gesture.current;
    const wasTap = pointers.current.size === 1 && gs && !gs.moved && e.type === 'pointerup';
    pointers.current.delete(e.pointerId);
    if (wasTap) {
      const p = toWorld(e.clientX, e.clientY);
      const t = tileFromPoint(g, p.x, p.y);
      if (t !== null) {
        onCursor(t);
        onTap(t);
      }
    }
    if (pointers.current.size) startGesture();
  };

  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    const col = colOf(g, cursor);
    const row = rowOf(g, cursor);
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (step[e.key]) {
      e.preventDefault();
      setKeyboard(true);
      const [dc, dr] = step[e.key]!;
      // Up and down zigzag with the rows; keep to the same column on screen as best we can.
      const nc = col + dc;
      const nr = row + dr;
      if (!inside(g, nc, nr)) return;
      const t = tileAt(g, nc, nr);
      onCursor(t);
      // Keep the cursor in view.
      const p = center(g, t);
      setCam((c) => {
        if (!c || !size.w) return c;
        const hw = size.w / 2 / c.ppu - 1.2;
        const hh = size.h / 2 / c.ppu - 1.2;
        const x = Math.abs(p.x - c.x) > hw ? p.x - Math.sign(p.x - c.x) * hw : c.x;
        const y = Math.abs(p.y - c.y) > hh ? p.y - Math.sign(p.y - c.y) * hh : c.y;
        return clamp({ ...c, x, y });
      });
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setKeyboard(true);
      onTap(cursor);
    } else if (e.key === 'Escape') {
      setKeyboard(true);
      onEscape();
    } else if (e.key === '+' || e.key === '=') {
      zoomAt(1.25);
    } else if (e.key === '-') {
      zoomAt(0.8);
    }
  };

  const recenter = () => {
    const p = center(g, props.selected ?? focus.tile);
    setCam((c) => (c ? clamp({ ...c, x: p.x, y: p.y }) : c));
  };

  return (
    <div ref={box} className={cn('bg-[#1b1714] relative min-h-0 overflow-hidden rounded-xl', props.className)}>
      {view ? (
        <svg
          ref={svg}
          className="focus-visible:ring-ring absolute inset-0 size-full touch-none select-none focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          role="application"
          aria-label="Map. Arrow keys move the cursor, Enter picks a tile, Escape lets go, plus and minus zoom."
          aria-describedby="ember-cursor"
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
          onBlur={() => setKeyboard(false)}
        >
          <MapLayers {...props} />
          <Marks g={props.g} selected={props.selected} moves={props.moves} attacks={props.attacks} />
          {keyboard ? (
            <g transform={`translate(${center(g, cursor).x} ${center(g, cursor).y})`} pointerEvents="none">
              <polygon points={RING} fill="none" stroke="#ffd36e" strokeWidth="0.12" strokeDasharray="0.25 0.15" />
            </g>
          ) : null}
        </svg>
      ) : null}
      <p id="ember-cursor" className="sr-only" aria-live="polite">
        {keyboard ? props.cursorLabel : ''}
      </p>
      <div className="absolute right-2 bottom-2 flex flex-col gap-1.5">
        <Button variant="outline" size="icon" className="bg-card/90 shadow" aria-label="Zoom in" title="Zoom in" onClick={() => zoomAt(1.3)}>
          <Plus />
        </Button>
        <Button variant="outline" size="icon" className="bg-card/90 shadow" aria-label="Zoom out" title="Zoom out" onClick={() => zoomAt(1 / 1.3)}>
          <Minus />
        </Button>
        <Button variant="outline" size="icon" className="bg-card/90 shadow" aria-label="Center the map" title="Center the map" onClick={recenter}>
          <Crosshair />
        </Button>
      </div>
    </div>
  );
}

/** The land, what's on it, borders, fog, cities and units. Redrawn only when the game or what you see changes. */
const MapLayers = memo(function MapLayers({ g, me, seen, spent }: Pick<BoardProps, 'g' | 'me' | 'seen' | 'spent'>) {
  const known = g.tribes[me]!.seen;
  const tiles = g.tiles.map((tile, t) => ({ tile, t, p: center(g, t), known: known[t] === 1, now: seen.has(t) }));
  const owner = (t: number) => cityById(g, g.tiles[t]!.land)?.tribe ?? -1;

  return (
    <g pointerEvents="none">
      {tiles.map(({ tile, t, p, known }) => (
        <g key={t} transform={`translate(${p.x} ${p.y})`}>
          <polygon points={HEX} fill={known ? LAND[tile.t] : '#1b1714'} />
          {known ? <TerrainMark t={tile.t} /> : <polygon points={RING} fill="#231d18" />}
        </g>
      ))}
      {/* Whose land: a tint, then a line along its edges. */}
      {tiles.map(({ t, p, known }) => {
        const o = owner(t);
        if (!known || o < 0) return null;
        const info = TRIBES[g.tribes[o]!.of]!;
        return (
          <g key={`l${t}`} transform={`translate(${p.x} ${p.y})`}>
            <polygon points={HEX} fill={info.color} opacity="0.2" />
            {neighbors(g, t)
              .filter((n) => owner(n) !== o)
              .map((n) => {
                const e = edgeToward(g, t, n);
                if (!e) return null;
                const [a, b] = [CORNERS[e[0]]!, CORNERS[e[1]]!];
                return <line key={n} x1={a[0] * 0.93} y1={a[1] * 0.93} x2={b[0] * 0.93} y2={b[1] * 0.93} stroke={info.color} strokeWidth="0.1" strokeLinecap="round" />;
              })}
          </g>
        );
      })}
      {tiles.map(({ tile, t, p, known }) => {
        if (!known || tile.city !== null) return null;
        return (
          <g key={`o${t}`} transform={`translate(${p.x} ${p.y})`}>
            {tile.build ? <BuildMark build={tile.build} /> : null}
            {tile.res ? <ResourceMark res={tile.res} /> : null}
            {tile.village ? <VillageMark /> : null}
          </g>
        );
      })}
      {/* Fog: seen before, not now. */}
      {tiles.map(({ t, p, known, now }) => (known && !now ? <polygon key={`f${t}`} points={HEX} transform={`translate(${p.x} ${p.y})`} fill="#140f0b" opacity="0.42" /> : null))}
      {g.cities.map((c) => {
        if (known[c.at] !== 1) return null;
        const p = center(g, c.at);
        const info = TRIBES[g.tribes[c.tribe]!.of]!;
        const label = `${c.name} ${c.level}`;
        const w = label.length * 0.15 + 0.3;
        return (
          <g key={`c${c.id}`} transform={`translate(${p.x} ${p.y})`}>
            <CityMark level={c.level} color={info.color} dark={info.dark} walls={c.walls} capital={c.capital} />
            <g transform="translate(0 -0.86)">
              <rect x={-w / 2} y="-0.2" width={w} height="0.38" rx="0.19" fill={info.dark} opacity="0.92" />
              <text x="0" y="0.07" textAnchor="middle" fontSize="0.26" fontWeight="700" fill="#fff" fontFamily="Inter, system-ui, sans-serif">
                {label}
              </text>
            </g>
          </g>
        );
      })}
      {g.units.map((u) => {
        if (u.tribe !== me && !seen.has(u.at)) return null;
        const p = center(g, u.at);
        const info = TRIBES[g.tribes[u.tribe]!.of]!;
        const water = isWater(g.tiles[u.at]!.t);
        const onCity = g.tiles[u.at]!.city !== null;
        const low = u.hp / u.max;
        return (
          <g key={`u${u.id}`} transform={`translate(${p.x} ${p.y + (onCity ? 0.18 : 0.04)})`} opacity={spent.has(u.id) ? 0.62 : 1}>
            {water ? <path d="M-0.55 0.12 h1.1 l-0.18 0.3 h-0.74z" fill="#7a4e2a" stroke="#4a2e17" strokeWidth="0.05" /> : null}
            <ellipse cx="0" cy="0.38" rx="0.36" ry="0.1" fill="#000" opacity="0.25" />
            <circle r="0.4" fill={info.color} stroke={info.dark} strokeWidth="0.07" />
            <g transform="scale(0.95)">
              <UnitGlyph kind={u.kind} />
            </g>
            <g transform="translate(0.34 0.28)">
              <circle r="0.17" fill={low > 0.66 ? '#fff' : low > 0.33 ? '#ffe08a' : '#ff9b8a'} stroke={info.dark} strokeWidth="0.04" />
              <text x="0" y="0.07" textAnchor="middle" fontSize="0.2" fontWeight="700" fill="#2a211b" fontFamily="Inter, system-ui, sans-serif">
                {u.hp}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
});

/** The selected tile, where the selected unit can go, and what it can hit (with the damage it would do). */
function Marks({ g, selected, moves, attacks }: Pick<BoardProps, 'g' | 'selected' | 'moves' | 'attacks'>) {
  return (
    <g pointerEvents="none">
      {moves.map((t) => {
        const p = center(g, t);
        return (
          <g key={`m${t}`} transform={`translate(${p.x} ${p.y})`}>
            <polygon points={RING} fill="#7fd6ff" opacity="0.22" />
            <circle r="0.16" fill="#e9f8ff" stroke="#2b7fb0" strokeWidth="0.05" />
          </g>
        );
      })}
      {selected !== null ? (
        <polygon points={RING} transform={`translate(${center(g, selected).x} ${center(g, selected).y})`} fill="none" stroke="#fff" strokeWidth="0.11" />
      ) : null}
      {attacks.map((a) => {
        const p = center(g, a.at);
        const text = a.kills ? `−${a.dealt}!` : `−${a.dealt}`;
        const w = text.length * 0.15 + 0.24;
        return (
          <g key={`a${a.at}`} transform={`translate(${p.x} ${p.y})`}>
            <polygon points={RING} fill="#ff4a3d" opacity="0.18" />
            <polygon points={RING} fill="none" stroke="#ff4a3d" strokeWidth="0.1" />
            <g transform="translate(0 -0.62)">
              <rect x={-w / 2} y="-0.19" width={w} height="0.36" rx="0.18" fill="#c4271d" />
              <text x="0" y="0.07" textAnchor="middle" fontSize="0.24" fontWeight="700" fill="#fff" fontFamily="Inter, system-ui, sans-serif">
                {text}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
}
