/**
 * Mafia's art: each role's icon, and the town itself, a skyline under the moon by night
 * and a sunrise by day. (Its icon on the games list is in MafiaIcon.tsx.)
 */
import { cn } from '@webecke/ui';
import { Crosshair, Crown, Drama, Axe, HeartPulse, Landmark, Search, Target, VenetianMask, Wheat, Wine, type LucideIcon } from 'lucide-react';
import { useMemo } from 'react';
import { ROLES, type RoleId, type Team } from '../../../shared/mafia/roles';

const ROLE_ICONS: Record<RoleId, LucideIcon> = {
  villager: Wheat,
  doctor: HeartPulse,
  detective: Search,
  vigilante: Crosshair,
  bartender: Wine,
  hunter: Target,
  mayor: Landmark,
  mafioso: VenetianMask,
  godfather: Crown,
  jester: Drama,
  killer: Axe,
};

export const TEAM_NAMES: Record<Team, string> = { town: 'Town', mafia: 'Mafia', neutral: 'Neutral' };

/** A role's icon in its side's color. */
export function RoleIcon({ role, className }: { role: RoleId; className?: string }) {
  const Icon = ROLE_ICONS[role];
  return <Icon className={cn(`team-${ROLES[role].team} text-(--team)`, className)} aria-hidden />;
}

/** A role's name as a small badge in its side's color. */
export function RoleBadge({ role, className }: { role: RoleId; className?: string }) {
  const r = ROLES[role];
  return (
    <span className={cn(`team-${r.team} inline-flex items-center gap-1 rounded-full border border-(--team)/40 bg-(--team)/10 px-2 py-0.5 text-xs font-semibold text-(--team)`, className)}>
      <RoleIcon role={role} className="size-3.5" />
      {r.name}
    </span>
  );
}

/** Just the side, when that's all anyone knows. */
export function TeamBadge({ team, className }: { team: Team; className?: string }) {
  return (
    <span className={cn(`team-${team} inline-flex items-center rounded-full border border-(--team)/40 bg-(--team)/10 px-2 py-0.5 text-xs font-semibold text-(--team)`, className)}>
      {TEAM_NAMES[team]}
    </span>
  );
}

/** A little random from a seed, so the skyline looks the same on every phone. */
function seeded(seed: number) {
  let s = seed || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

export type SceneTime = 'night' | 'day' | 'dusk';

/**
 * The town: a skyline of buildings with lit windows, under stars and a moon by night or
 * a rising sun by day. `children` go over the sky (the phase's title).
 */
export function Scene({ time, seed = 7, className, children }: { time: SceneTime; seed?: number; className?: string; children?: React.ReactNode }) {
  const { buildings, stars, windows } = useMemo(() => {
    const r = seeded(seed);
    const buildings: { x: number; w: number; h: number; roof: number }[] = [];
    for (let x = -10; x < 810; ) {
      const w = 40 + Math.floor(r() * 70);
      buildings.push({ x, w, h: 40 + Math.floor(r() * 100), roof: Math.floor(r() * 4) });
      x += w + Math.floor(r() * 6);
    }
    const stars = Array.from({ length: 46 }, () => ({ x: r() * 800, y: r() * 150, r: 0.6 + r() * 1.4, d: r() * 3 }));
    const windows: { x: number; y: number; lit: number }[] = [];
    for (const b of buildings)
      for (let wy = 260 - b.h + 14; wy < 250; wy += 16)
        for (let wx = b.x + 8; wx < b.x + b.w - 10; wx += 14) windows.push({ x: wx, y: wy, lit: r() });
    return { buildings, stars, windows };
  }, [seed]);

  const sky =
    time === 'night'
      ? ['#05050c', '#10112a', '#24163a']
      : time === 'dusk'
        ? ['#120a1f', '#4a1530', '#b0452e']
        : ['#2b3a6b', '#e2865a', '#ffd08a'];
  // By night few windows are lit; by day the town's awake.
  const litShare = time === 'night' ? 0.12 : time === 'dusk' ? 0.4 : 0.03;

  return (
    <div className={cn('relative isolate overflow-hidden rounded-2xl border', className)}>
      <svg viewBox="0 0 800 260" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 -z-10 size-full" aria-hidden>
        <defs>
          <linearGradient id={`sky-${time}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={sky[0]} />
            <stop offset="0.6" stopColor={sky[1]} />
            <stop offset="1" stopColor={sky[2]} />
          </linearGradient>
          <radialGradient id={`glow-${time}`}>
            <stop offset="0" stopColor={time === 'night' ? '#f6e7bf' : '#fff1c4'} stopOpacity="0.55" />
            <stop offset="1" stopColor={time === 'night' ? '#f6e7bf' : '#ffb347'} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="800" height="260" fill={`url(#sky-${time})`} />
        {time !== 'day' &&
          stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" className="twinkle" style={{ animationDelay: `${s.d}s` }} />)}
        {time === 'night' ? (
          <g className="rise" key="moon">
            <circle cx="640" cy="112" r="80" fill={`url(#glow-${time})`} />
            <circle cx="640" cy="112" r="34" fill="#f3e6c0" />
            <circle cx="656" cy="104" r="30" fill={sky[1]} opacity="0.92" />
          </g>
        ) : (
          <g className="rise" key="sun">
            <circle cx="400" cy={time === 'day' ? 190 : 240} r="140" fill={`url(#glow-${time})`} />
            <circle cx="400" cy={time === 'day' ? 190 : 240} r="46" fill={time === 'day' ? '#ffe29a' : '#ff8a4c'} />
          </g>
        )}
        <g className="drift" opacity={time === 'night' ? 0.25 : 0.15}>
          <ellipse cx="200" cy="200" rx="260" ry="18" fill="#c9c3d8" />
          <ellipse cx="620" cy="214" rx="220" ry="14" fill="#c9c3d8" />
        </g>
        {buildings.map((b, i) => (
          <g key={i} fill={time === 'day' ? '#1c1626' : '#07060b'}>
            <rect x={b.x} y={260 - b.h} width={b.w} height={b.h} />
            {b.roof === 1 && <rect x={b.x + b.w / 2 - 3} y={260 - b.h - 18} width="6" height="18" />}
            {b.roof === 2 && <path d={`M${b.x} ${260 - b.h}l${b.w / 2} -14l${b.w / 2} 14z`} />}
          </g>
        ))}
        {windows
          .filter((w) => w.lit < litShare)
          .map((w, i) => (
            <rect key={i} x={w.x} y={w.y} width="6" height="8" fill={time === 'day' ? '#ffd68a' : '#f3c96b'} opacity={0.85} />
          ))}
      </svg>
      {children}
    </div>
  );
}
