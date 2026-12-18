/**
 * Small pieces Beacon's pages share: the spark mark, stat tiles, gear and shade icons,
 * star rows, and a hook that keeps the save fresh when another tab or a run changes it.
 */
import { cn } from '@webecke/ui';
import { Bolt, Bomb, BrickWall, CloudLightning, Crosshair, Flame, HeartPulse, Hourglass, Orbit, RadioTower, ShieldCheck, Shrub, Snowflake, Sparkles, Star, Target, TowerControl, Waves, Wind, Zap } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { GEAR, type GearId } from '../../../shared/beacon/gear';
import { KIND_INFO, type Kind } from '../../../shared/beacon/rules';
import { SHADE_COLORS } from './draw';
import { loadSave, type Save } from './storage';

/** A spark: the little star the game counts in. */
export function Spark({ className }: { className?: string }) {
  return (
    <span className={cn('text-amber-500', className)} aria-hidden>
      ✦
    </span>
  );
}

export function Stat({ label, value, spark }: { label: string; value: string; spark?: boolean }) {
  return (
    <div className="bg-card/70 rounded-xl border px-2 py-2">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="font-heading text-2xl font-bold tabular-nums">
        {spark && <Spark className="text-lg" />} {value}
      </dd>
    </div>
  );
}

const GEAR_ICONS: Record<GearId, (cls: string) => ReactNode> = {
  bolt: (c) => <Bolt className={c} />,
  chain: (c) => <Zap className={c} />,
  frost: (c) => <Snowflake className={c} />,
  ember: (c) => <Flame className={c} />,
  lance: (c) => <Crosshair className={c} />,
  flare: (c) => <Sparkles className={c} />,
  storm: (c) => <CloudLightning className={c} />,
  tide: (c) => <Waves className={c} />,
  ward: (c) => <ShieldCheck className={c} />,
  surge: (c) => <Hourglass className={c} />,
  kindle: (c) => <HeartPulse className={c} />,
  sentry: (c) => <TowerControl className={c} />,
  thorns: (c) => <Shrub className={c} />,
  halo: (c) => <Orbit className={c} />,
  kite: (c) => <Wind className={c} />,
  seawall: (c) => <BrickWall className={c} />,
  mines: (c) => <Bomb className={c} />,
  mortar: (c) => <Target className={c} />,
  spire: (c) => <RadioTower className={c} />,
};

const KIND_TONE = { lens: 'text-amber-500', ability: 'text-sky-500', augment: 'text-violet-500' } as const;

/** A piece of gear's icon, colored by its kind. */
export function GearIcon({ id, className }: { id: GearId; className?: string }) {
  return <>{GEAR_ICONS[id](cn('size-5 shrink-0', KIND_TONE[GEAR[id].kind], className))}</>;
}

/** A shade's color dot and name. */
export function KindChip({ kind, className }: { kind: Kind; className?: string }) {
  return (
    <span className={cn('bg-muted/70 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold', className)}>
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: SHADE_COLORS[kind].body }} aria-hidden />
      {KIND_INFO[kind].name}
    </span>
  );
}

/** A row of three stars, the earned ones filled. */
export function Stars({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn('inline-flex gap-0.5', className)} role="img" aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <Star key={i} className={cn('size-4', i < n ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground/40')} aria-hidden />
      ))}
    </span>
  );
}

/** The save, read again when this tab gets focus or another tab changes it. */
export function useSave(): [Save, (s: Save) => void] {
  const [save, setSave] = useState(loadSave);
  useEffect(() => {
    const on = () => setSave(loadSave());
    window.addEventListener('storage', on);
    window.addEventListener('focus', on);
    return () => {
      window.removeEventListener('storage', on);
      window.removeEventListener('focus', on);
    };
  }, []);
  return [save, setSave];
}
