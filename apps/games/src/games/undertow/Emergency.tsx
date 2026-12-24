/**
 * Sabotage as an emergency, on the phones (PlayField.tsx) and the TV (TvGame.tsx). A
 * cracked hull is a red alarm, cut lights an amber power failure:
 *
 * - `EmergencyFrame`: light pulsing in from the screen's edges, a beacon sweeping round
 *   (the hull) and hazard tape along the top and bottom, while it lasts. It never takes a
 *   tap: play goes on under it.
 * - `EmergencySplash`: a banner that slams in when a sabotage starts ("HULL BREACH"), and
 *   a green one when it's fixed ("HULL SEALED"), for a few seconds.
 * - `FixList`: what needs fixing and where, each with a light: blinking until it's done.
 *
 * The look is in styles.css (`.siren…`, `.hazard-tape`): nothing flashes more than twice a
 * second, and people who reduce motion get it without the flashing.
 */
import { cn } from '@webecke/ui';
import { Check, Siren, ZapOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FixId, GameMap } from '../../../shared/undertow/map';
import { mapOf } from '../../../shared/undertow/maps';
import type { GameView, Phase, SabotageKind } from '../../../shared/undertow/online';

/** How long a banner stays, in step with `.siren-splash`. */
export const SPLASH_MS = 2800;
/** Seconds left on a cracked hull when the alarm speeds up. */
export const URGENT_SECS = 10;

export const SABOTAGE_WORDS: Record<SabotageKind, { title: string; fixed: string; tone: string }> = {
  breach: { title: 'Hull breach', fixed: 'Hull sealed', tone: 'siren' },
  lights: { title: 'Power failure', fixed: 'Power restored', tone: 'siren siren-lights' },
};

/** What to do about it, on this map. */
export function sabotageLine(kind: SabotageKind, map: GameMap): string {
  if (kind === 'breach') return 'Shut both valves before the sea gets in!';
  return `Reset the fuse box in the ${map.roomName(map.spot('fuse')?.room ?? '')}!`;
}

export const FIX_NAMES: Record<FixId, string> = { fuse: 'Fuse box', 'valve-west': 'West valve', 'valve-east': 'East valve' };

export function SabotageIcon({ kind, className }: { kind: SabotageKind; className?: string }) {
  return kind === 'breach' ? <Siren className={className} aria-hidden /> : <ZapOff className={className} aria-hidden />;
}

export interface SabotageEvent {
  what: 'start' | 'fixed';
  kind: SabotageKind;
  map: GameMap;
  /** Counts up, so the same banner twice in a row plays again. */
  n: number;
}

/**
 * A sabotage starting, or being fixed, for SPLASH_MS. Nothing on the first state a page
 * gets (it joined part way through), and no "fixed" when a meeting or the end cleared it.
 */
export function useSabotageEvent(game: GameView): SabotageEvent | null {
  const kind = game.phase === 'play' ? (game.sabotage?.kind ?? null) : null;
  const before = useRef<{ kind: SabotageKind | null; phase: Phase } | null>(null);
  const count = useRef(0);
  const [event, setEvent] = useState<SabotageEvent | null>(null);
  useEffect(() => {
    const was = before.current;
    before.current = { kind, phase: game.phase };
    if (!was) return;
    if (kind && kind !== was.kind) setEvent({ what: 'start', kind, map: mapOf(game.map), n: ++count.current });
    else if (!kind && was.kind && was.phase === 'play' && game.phase === 'play') setEvent({ what: 'fixed', kind: was.kind, map: mapOf(game.map), n: ++count.current });
  }, [kind, game.phase, game.map]);
  useEffect(() => {
    if (!event) return;
    const t = setTimeout(() => setEvent(null), SPLASH_MS);
    return () => clearTimeout(t);
  }, [event]);
  return game.phase === 'play' ? event : null;
}

/** The alarm round the edges of whatever it sits in (absolute: its parent needs a position). */
export function EmergencyFrame({ kind, urgent = false, tv = false }: { kind: SabotageKind; urgent?: boolean; tv?: boolean }) {
  return (
    <div className={cn(SABOTAGE_WORDS[kind].tone, urgent && 'siren-urgent', 'pointer-events-none absolute inset-0 overflow-hidden')} aria-hidden>
      {kind === 'breach' && <div className="siren-sweep absolute -inset-1/2" />}
      <div className="siren-vignette absolute inset-0" />
      <div className={cn('hazard-tape absolute inset-x-0 top-0', tv ? 'h-4' : 'h-1.5')} />
      <div className={cn('hazard-tape absolute inset-x-0 bottom-0', tv ? 'h-4' : 'h-1.5')} />
    </div>
  );
}

/** The banner as a sabotage starts or is fixed. Fills what it sits in, and never takes a tap. */
export function EmergencySplash({ event, tv = false }: { event: SabotageEvent; tv?: boolean }) {
  const words = SABOTAGE_WORDS[event.kind];
  const fixed = event.what === 'fixed';
  return (
    <div className={cn(fixed ? 'siren siren-fixed' : words.tone, 'pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden')} role="alert">
      <div className="siren-flash absolute inset-0 bg-(--siren)" aria-hidden />
      <div className="siren-splash flex w-full flex-col items-stretch">
        <div className={cn('hazard-tape', tv ? 'h-6' : 'h-3')} aria-hidden />
        <div className={cn('flex flex-col items-center gap-1 bg-black/85 text-center', tv ? 'px-8 py-8' : 'px-4 py-4')}>
          <p className={cn('font-heading siren-glow flex items-center gap-3 font-bold tracking-[0.12em] text-(--siren) uppercase', tv ? 'text-7xl xl:text-8xl' : 'text-4xl')}>
            {fixed ? <Check className={tv ? 'size-16' : 'size-9'} aria-hidden /> : <SabotageIcon kind={event.kind} className={cn('siren-blink', tv ? 'size-16' : 'size-9')} />}
            {fixed ? words.fixed : words.title}
          </p>
          <p className={cn('font-semibold text-white', tv ? 'text-3xl' : 'text-base')}>{fixed ? 'Back to work. The station holds… for now.' : sabotageLine(event.kind, event.map)}</p>
        </div>
        <div className={cn('hazard-tape', tv ? 'h-6' : 'h-3')} aria-hidden />
      </div>
    </div>
  );
}

/** Each thing that needs fixing for this sabotage, where it is, and whether it's done. */
export function FixList({ map, kind, fixed, className }: { map: GameMap; kind: SabotageKind; fixed: FixId[]; className?: string }) {
  const fixes = map.fixes.filter((f) => (kind === 'lights' ? f.id === 'fuse' : f.id !== 'fuse'));
  return (
    <ul className={cn('flex flex-col gap-1.5', className)}>
      {fixes.map((f) => {
        const done = fixed.includes(f.id);
        return (
          <li key={f.id} className="flex items-center gap-2">
            <span
              className={cn('flex size-[1.1em] shrink-0 items-center justify-center rounded-full', done ? 'bg-(--glow) text-[#02201b]' : 'siren-blink bg-(--siren) shadow-[0_0_0.6em_var(--siren)]')}
              aria-hidden
            >
              {done && <Check className="size-[0.8em]" strokeWidth={3} />}
            </span>
            <span className={cn('font-semibold', done && 'text-white/60 line-through')}>{FIX_NAMES[f.id]}</span>
            <span className="text-white/70">· {map.roomName(f.room)}</span>
            <span className="sr-only">{done ? 'done' : 'not done yet'}</span>
          </li>
        );
      })}
    </ul>
  );
}
