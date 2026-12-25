/**
 * Undertow's maps as pictures: the small one that's always on your phone while you play
 * (`MiniMap`), the big one it opens (`StationMap`), and the host's picker (`MapPicker`).
 * They only ever show you, never anyone else. The TV's map is in TvGame.tsx.
 */
import { cn } from '@webecke/ui';
import { Dices } from 'lucide-react';
import { useEffect, useRef, type MutableRefObject, type ReactNode } from 'react';
import { roomParts, type GameMap, type RoomDef } from '../../../shared/undertow/map';
import { MAPS, mapOf, type MapChoice } from '../../../shared/undertow/maps';
import { MAP_CHOICES, type GameView } from '../../../shared/undertow/online';
import { fixNeeded } from '../../../shared/undertow/game';
import type { Me } from './Stage';

/** A room's floor in one color, with a line round the whole of it (not round each part). */
export function RoomShape({ room, fill, line, stroke, className }: { room: RoomDef; fill: string; line: string; stroke: number; className?: string }) {
  const parts = roomParts(room);
  return (
    <g className={className}>
      {parts.map((p, i) => (
        <rect key={i} x={p.x - stroke / 2} y={p.y - stroke / 2} width={p.w + stroke} height={p.h + stroke} rx={0.3} fill={line} />
      ))}
      {parts.map((p, i) => (
        <rect key={i} x={p.x + stroke / 2} y={p.y + stroke / 2} width={p.w - stroke} height={p.h - stroke} fill={fill} />
      ))}
      {/* Where two parts meet, no line between them. */}
      {parts.slice(1).map((p, i) => {
        const x0 = Math.max(p.x, room.x);
        const x1 = Math.min(p.x + p.w, room.x + room.w);
        const y0 = Math.max(p.y, room.y);
        const y1 = Math.min(p.y + p.h, room.y + room.h);
        const s = stroke / 2;
        // A little over, so no hairline is left.
        const e = s + 0.06;
        // Side by side, or one above the other: open the edge they share.
        const [x, y, w, h] = x1 > x0 ? [x0 + s, Math.min(y0, y1) - e, x1 - x0 - stroke, Math.abs(y1 - y0) + e * 2] : [Math.min(x0, x1) - e, y0 + s, Math.abs(x1 - x0) + e * 2, y1 - y0 - stroke];
        return w > 0 && h > 0 ? <rect key={i} x={x} y={y} width={w} height={h} fill={fill} /> : null;
      })}
    </g>
  );
}

/** A map's rooms and corridors, in an <svg> laid out in tiles. `here` (a room's name) is lit up. */
export function MapShape({ map, names, here, stroke = 0.15 }: { map: GameMap; names?: boolean; here?: string | null; stroke?: number }) {
  return (
    <>
      {map.shells.map((s, i) => (
        <polygon key={i} points={s.map((p) => p.join(',')).join(' ')} fill={map.look.wall[1]} opacity={0.45} />
      ))}
      {map.halls.map((h, i) => (
        <rect key={i} x={h.x} y={h.y} width={h.w} height={h.h} fill={map.look.wall[0]} />
      ))}
      {map.rooms.map((r) => (
        <g key={r.id}>
          <RoomShape room={r} fill={here === r.name ? `color-mix(in srgb, ${r.tint} 70%, white)` : r.tint} line={here === r.name ? '#fff' : map.look.face[0]} stroke={here === r.name ? stroke * 1.5 : stroke} />
          {names && (
            <text x={r.x + r.w / 2} y={r.y + r.h / 2 + 0.4} textAnchor="middle" fontSize={1.1} fontWeight={700} fill="rgba(255,255,255,0.8)">
              {r.name}
            </text>
          )}
        </g>
      ))}
    </>
  );
}

/** Keeps a circle where you are: you move outside React (Stage.tsx), so it's followed a few times a second. */
function useFollow(me: MutableRefObject<Me>) {
  const dot = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const t = setInterval(() => {
      dot.current?.setAttribute('cx', me.current.x.toFixed(2));
      dot.current?.setAttribute('cy', me.current.y.toFixed(2));
    }, 100);
    return () => clearInterval(t);
  }, [me]);
  return dot;
}

/** What you may know of the map right now: your jobs still to do, and what needs fixing. */
function marks(game: GameView, map: GameMap) {
  const jobs = (game.you?.tasks ?? []).flatMap((t) => (t.done ? [] : (map.spot(t.id) ?? [])));
  return { jobs, fixes: map.fixes.filter((f) => fixNeeded(game, f.id)) };
}

/** Always in the corner while you play: roughly where you are, your jobs and any alarm. Tap for the big one. */
export function MiniMap({ game, me, room, onOpen }: { game: GameView; me: MutableRefObject<Me>; room: string | null; onOpen: () => void }) {
  const map = mapOf(game.map);
  const { jobs, fixes } = marks(game, map);
  const dot = useFollow(me);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Map (M). You’re ${room ? `in the ${room}` : 'in a corridor'}.`}
      title="Map (M)"
      className="block w-34 rounded-xl border border-white/15 bg-black/60 p-1.5 backdrop-blur-sm hover:border-white/40 focus-visible:ring-2 focus-visible:ring-(--glow) focus-visible:outline-none sm:w-52 lg:w-60"
    >
      <svg viewBox={`0 0 ${map.w} ${map.h}`} className="block w-full" aria-hidden>
        <MapShape map={map} here={room} stroke={0.3} />
        {jobs.map((s) => (
          <circle key={s.id} cx={s.x} cy={s.y} r={0.95} fill="#ffe066" stroke="#000" strokeWidth={0.25} />
        ))}
        {fixes.map((f) => (
          <circle key={f.id} cx={f.x} cy={f.y} r={1.6} fill="#ff5050" stroke="#fff" strokeWidth={0.3} className="alarm" />
        ))}
        <circle ref={dot} cx={me.current.x} cy={me.current.y} r={1.35} fill="#fff" stroke="#0aa39c" strokeWidth={0.7} />
      </svg>
    </button>
  );
}

/** The big map: rooms by name, you, your jobs, and what needs fixing. */
export function StationMap({ game, me }: { game: GameView; me: MutableRefObject<Me> }) {
  const map = mapOf(game.map);
  const { jobs, fixes } = marks(game, map);
  const dot = useFollow(me);
  const mimic = game.you?.role === 'mimic';
  return (
    <div>
      <svg viewBox={`0 0 ${map.w} ${map.h}`} className="w-full rounded-xl" style={{ background: map.look.sea[1] }} role="img" aria-label={`Map of ${map.name}`}>
        <MapShape map={map} names />
        <rect x={map.bell.x - 0.5} y={map.bell.y - 0.5} width={1} height={1} rx={0.2} fill="#ff9a2e" />
        {mimic && game.you?.alive && map.pipes.map((p) => <circle key={p.id} cx={p.x} cy={p.y} r={0.4} fill="none" stroke="#ff6b8f" strokeWidth={0.15} />)}
        {jobs.map((s) => (
          <circle key={s.id} cx={s.x} cy={s.y} r={0.55} fill="#ffe066" stroke="#000" strokeWidth={0.1} />
        ))}
        {fixes.map((f) => (
          <circle key={f.id} cx={f.x} cy={f.y} r={0.8} fill="#ff5050" className="alarm" />
        ))}
        <circle ref={dot} cx={me.current.x} cy={me.current.y} r={0.7} fill="#fff" stroke="#22c7c0" strokeWidth={0.25} />
      </svg>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/70">
        <span>⚪ You</span>
        <span className="text-[#ffe066]">● Your jobs</span>
        {fixes.length > 0 && <span className="text-[#ff5050]">● Fix this</span>}
        <span className="text-[#ff9a2e]">■ The bell</span>
        {mimic && <span className="text-[#ff6b8f]">○ Pipes</span>}
      </p>
    </div>
  );
}

/** Which map to dive on, each with its picture, or a different one each time. */
export function MapPicker({ value, disabled, onChange }: { value: MapChoice; disabled?: boolean; onChange: (m: MapChoice) => void }) {
  const about = value === 'random' ? 'A map drawn at random for each dive.' : MAPS[value].about;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">Map</span>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Map">
        {MAP_CHOICES.map((id) => {
          const map = id === 'random' ? null : MAPS[id];
          return (
            <Pick key={id} on={value === id} disabled={disabled} onClick={() => onChange(id)} name={map?.name ?? 'Surprise me'}>
              {map ? (
                <svg viewBox={`0 0 ${map.w} ${map.h}`} className="h-full w-full" aria-hidden>
                  <MapShape map={map} stroke={0.3} />
                </svg>
              ) : (
                <Dices className="size-9 text-white/80" aria-hidden />
              )}
            </Pick>
          );
        })}
      </div>
      <p className="text-muted-foreground text-sm">{about}</p>
    </div>
  );
}

function Pick({ on, disabled, onClick, name, children }: { on: boolean; disabled?: boolean; onClick: () => void; name: string; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'focus-visible:ring-ring flex flex-col items-stretch gap-1 rounded-xl border-2 p-1.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60',
        on ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted',
      )}
    >
      <span className="flex h-20 items-center justify-center rounded-lg bg-[#04121f] p-1.5">{children}</span>
      {name}
    </button>
  );
}
