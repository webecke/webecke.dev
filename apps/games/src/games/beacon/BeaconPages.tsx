/**
 * Beacon's pages between runs:
 *
 * - /beacon            the hub: Campaign or Endless, your loadout, what's ready to buy
 * - /beacon/campaign   campaign levels in chapters, with a briefing for each; levels keep coming
 * - /beacon/armory     gear (lenses, abilities, augments) to buy, level up and equip
 * - /beacon/workshop   upgrades that make the beacon itself stronger
 *
 * A run is BeaconPlay.tsx. Sparks can only be spent here, between runs.
 */
import { Button, cn } from '@webecke/ui';
import { Backpack, ChevronRight, Flag, Flame, Gauge, Infinity as Endless, Lock, Map as MapIcon, Shield, Sparkles, Trophy, X, Zap } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { chapterName, levelAt, levelOpen, levelsListed, type Level } from '../../../shared/beacon/campaign';
import { GEAR, SLOTS, SLOT_IDS, gearCost, gearOf, isEquipped, isOpen, slotCount, type GearId, type GearKind, type SlotId } from '../../../shared/beacon/gear';
import { BRANCHES, BRANCH_NAMES, KIND_INFO, MIX_KINDS, UPGRADES, UPGRADE_IDS, costOf, fmt, isUnlocked, upgradesIn, type Branch, type Kind, type UpgradeId } from '../../../shared/beacon/rules';
import { navigate } from '../../router';
import { Panel, TablePage } from '../../table/parts';
import { haptic } from '../waddle/haptics';
import { BeaconIcon } from './art';
import { GearIcon, KindChip, Spark, Stars, Stat, useSave } from './parts';
import { buy, buyGear, buySlot, cleared, equipGear, gearOpen, progress, unequipGear, writeSave, type Save } from './storage';

const NAME = 'Beacon';

const openText = (o: { level: number; wave: number }) => `Opens after campaign level ${o.level}, or wave ${o.wave} in Endless`;

/** How many workshop upgrades you could buy now. */
const upgradesReady = (save: Save) =>
  UPGRADE_IDS.filter((id) => {
    const c = costOf(id, save.levels[id]);
    return c !== null && c <= save.sparks && isUnlocked(id, progress(save));
  }).length;

/** How many pieces of gear (or slots) you could buy or level now. */
function gearReady(save: Save): number {
  const g = (Object.keys(GEAR) as GearId[]).filter((id) => {
    const c = gearCost(id, save.gear[id]);
    return c !== null && c <= save.sparks && gearOpen(save, id);
  }).length;
  const s = SLOT_IDS.filter((id) => !save.slots.includes(id) && SLOTS[id].price <= save.sparks && isOpen(SLOTS[id].opens, cleared(save), save.bestWave)).length;
  return g + s;
}

/** Your next campaign level: the first without stars. There is no last level. */
const nextLevel = (save: Save) => {
  const i = save.stars.findIndex((s) => s === 0);
  return (i >= 0 ? i + 1 : save.stars.length + 1) as number;
};

/* ---------------------------------------------------------------------------------- */
/* /beacon                                                                             */
/* ---------------------------------------------------------------------------------- */

export function BeaconHome() {
  const [save] = useSave();
  const stars = save.stars.reduce((a, b) => a + b, 0);
  const next = nextLevel(save);
  const gReady = gearReady(save);
  const uReady = upgradesReady(save);

  return (
    <TablePage title={NAME} back="/" backLabel="All games">
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_50%_120%,var(--highlight),transparent_70%)] p-5 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-8">
          <BeaconIcon className="size-24 shrink-0 sm:size-36" />
          <div className="flex flex-1 flex-col gap-2">
            <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Keep the light burning</p>
            <h1 className="font-heading text-5xl leading-none font-bold">{NAME}</h1>
            <p className="text-muted-foreground max-w-lg sm:text-lg">
              A lighthouse on a rock in a storm. Shades come out of the dark from every side, and the light shoots them down. Each one drops sparks. Spend them between runs on gear and upgrades, pick a loadout for what's coming, and light it again.
            </p>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:max-w-2xl">
          <Button size="lg" className="h-16 justify-start px-5 text-left text-lg" onClick={() => navigate('/beacon/campaign')}>
            <MapIcon className="size-6" />
            <span className="flex flex-col leading-tight">
              <span>Campaign</span>
              <span className="text-xs font-normal opacity-80">{save.stars[0] ? `Next: level ${next}, ${levelAt(next)?.name ?? ''}` : 'Levels keep coming, in chapters'}</span>
            </span>
          </Button>
          <Button size="lg" variant="secondary" className="h-16 justify-start px-5 text-left text-lg" onClick={() => navigate('/beacon/play')}>
            <Endless className="size-6" />
            <span className="flex flex-col leading-tight">
              <span>Endless</span>
              <span className="text-xs font-normal opacity-80">{save.bestWave ? `Best: wave ${save.bestWave}` : 'Waves until the light goes out'}</span>
            </span>
          </Button>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2 text-center lg:max-w-2xl">
          <Stat label="Sparks" value={fmt(save.sparks)} spark />
          <Stat label="Stars" value={String(stars)} />
          <Stat label="Best wave" value={save.bestWave ? String(save.bestWave) : '–'} />
        </dl>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Panel title="Your loadout" icon={<Backpack className="text-primary size-5" />} action={<HubLink href="/beacon/armory" label="Change" />}>
          <LoadoutView save={save} compact />
        </Panel>
        <div className="grid gap-4 sm:grid-cols-2">
          <HubTile href="/beacon/armory" icon={<Backpack className="size-6 text-sky-500" />} title="Armory" text={gReady ? `${gReady} ready to buy` : 'Lenses, abilities and augments'} hot={gReady > 0} />
          <HubTile href="/beacon/workshop" icon={<Gauge className="size-6 text-amber-500" />} title="Workshop" text={uReady ? `${uReady} upgrade${uReady === 1 ? '' : 's'} ready` : 'Make the beacon stronger'} hot={uReady > 0} />
        </div>
      </div>

      <Panel title="How it works" icon={<Trophy className="text-primary size-5" />}>
        <div className="text-muted-foreground grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <p>
            <b className="text-foreground">The light aims itself</b> at the nearest shades in the dashed circle. Your lens decides how: bolts, chain lightning, frost, embers or a lance.
          </p>
          <p>
            <b className="text-foreground">Everything fights on its own.</b> Abilities go off when they'd help, and augments add sentries, rings, mines and more that shoot by themselves. You pick the loadout.
          </p>
          <p>
            <b className="text-foreground">Shades differ.</b> Husks shrug off bolts, Wardens shield their friends, Splitters burst, Spitters stay out of reach. Each level's briefing says what's coming and what suits it.
          </p>
          <p>
            <b className="text-foreground">Sparks are kept</b> as you earn them, win or lose. New stars and new Endless records pay extra. Spend them here, between runs.
          </p>
        </div>
      </Panel>
    </TablePage>
  );
}

function HubLink({ href, label }: { href: string; label: string }) {
  return (
    <Button variant="outline" size="sm" className="h-11" onClick={() => navigate(href)}>
      {label} <ChevronRight />
    </Button>
  );
}

function HubTile({ href, icon, title, text, hot }: { href: string; icon: ReactNode; title: string; text: string; hot: boolean }) {
  return (
    <button
      type="button"
      onClick={() => navigate(href)}
      className="bg-card shadow-card hover:bg-muted/60 focus-visible:ring-ring flex min-h-24 items-center gap-3 rounded-2xl border p-4 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
    >
      {icon}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-lg font-bold">{title}</span>
        <span className={cn('text-sm', hot ? 'font-semibold text-amber-600 dark:text-amber-400' : 'text-muted-foreground')}>{text}</span>
      </span>
      <ChevronRight className="text-muted-foreground size-5" />
    </button>
  );
}

/** Your lens, ability slots and augment slots. With `onRemove`, abilities and augments can be taken off. */
function LoadoutView({ save, compact, onRemove, onBuySlot }: { save: Save; compact?: boolean; onRemove?: (id: GearId) => void; onBuySlot?: (id: SlotId) => void }) {
  const n = slotCount(save.slots);
  const row = (label: string, ids: GearId[], count: number, kind: 'ability' | 'augment' | 'lens') => {
    const nextSlot = kind === 'lens' ? undefined : SLOT_IDS.find((id) => SLOTS[id].kind === kind && !save.slots.includes(id));
    return (
      <div className="flex flex-col gap-1.5">
        <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{label}</p>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: count }, (_, i) => {
            const id = ids[i];
            return id ? (
              <span key={id} className="bg-muted/60 inline-flex h-11 items-center gap-2 rounded-xl border pr-1 pl-3 text-sm font-semibold">
                <GearIcon id={id} className="size-4" />
                {GEAR[id].name}
                <span className="text-muted-foreground text-xs tabular-nums">L{save.gear[id]}</span>
                {onRemove && kind !== 'lens' ? (
                  <button type="button" onClick={() => onRemove(id)} aria-label={`Take off ${GEAR[id].name}`} className="hover:bg-muted focus-visible:ring-ring flex size-9 items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:outline-none">
                    <X className="size-4" />
                  </button>
                ) : (
                  <span className="w-2" />
                )}
              </span>
            ) : (
              <span key={`empty-${i}`} className="text-muted-foreground inline-flex h-11 items-center rounded-xl border border-dashed px-3 text-sm">
                Empty slot
              </span>
            );
          })}
          {!compact && nextSlot && onBuySlot && <SlotButton save={save} id={nextSlot} onBuy={() => onBuySlot(nextSlot)} />}
        </div>
      </div>
    );
  };
  return (
    <div className={cn('grid gap-3', !compact && 'md:grid-cols-3')}>
      {row('Lens', [save.loadout.lens], 1, 'lens')}
      {row('Abilities', save.loadout.abilities, n.ability, 'ability')}
      {row('Augments', save.loadout.augments, n.augment, 'augment')}
    </div>
  );
}

function SlotButton({ save, id, onBuy }: { save: Save; id: SlotId; onBuy: () => void }) {
  const s = SLOTS[id];
  const open = isOpen(s.opens, cleared(save), save.bestWave);
  if (!open)
    return (
      <span className="text-muted-foreground inline-flex h-11 items-center gap-1 rounded-xl border border-dashed px-3 text-xs" title={openText(s.opens)}>
        <Lock className="size-3.5" /> More slots open later
      </span>
    );
  const can = s.price <= save.sparks;
  return (
    <Button variant={can ? 'default' : 'outline'} disabled={!can} onClick={onBuy} className="h-11 tabular-nums" aria-label={`Buy a ${s.name.toLowerCase()} for ${s.price} sparks`}>
      + Slot <Spark className={can ? 'text-current' : undefined} /> {fmt(s.price)}
    </Button>
  );
}

/* ---------------------------------------------------------------------------------- */
/* /beacon/armory                                                                      */
/* ---------------------------------------------------------------------------------- */

const TABS: { kind: GearKind; name: string; blurb: string }[] = [
  { kind: 'lens', name: 'Lenses', blurb: 'How the light shoots. Take one.' },
  { kind: 'ability', name: 'Abilities', blurb: 'Big moves the light makes on its own, when they would help.' },
  { kind: 'augment', name: 'Augments', blurb: 'Defenses that fight by themselves: towers, rings, mines and more.' },
];

export function BeaconArmory() {
  const [save, setSave] = useSave();
  const [tab, setTab] = useState<GearKind>('lens');
  const [note, setNote] = useState<string | null>(null);
  const [popped, setPopped] = useState<GearId | null>(null);

  function apply(next: Save | null, pop?: GearId, fail?: string) {
    if (!next) {
      if (fail) setNote(fail);
      return;
    }
    writeSave(next);
    setSave(next);
    setNote(null);
    if (pop) {
      setPopped(pop);
      haptic('tick');
    }
  }

  const tabInfo = TABS.find((t) => t.kind === tab)!;
  return (
    <TablePage
      title="Armory"
      back="/beacon"
      backLabel={NAME}
      action={
        <span className="font-heading text-xl font-bold tabular-nums" aria-label={`${save.sparks} sparks`}>
          <Spark /> {fmt(save.sparks)}
        </span>
      }
    >
      <Panel title="Your loadout" icon={<Backpack className="text-primary size-5" />}>
        <LoadoutView save={save} onRemove={(id) => apply(unequipGear(save, id))} onBuySlot={(id) => apply(buySlot(save, id), undefined, 'Not enough sparks for that slot yet.')} />
        {note && (
          <p className="text-sm font-semibold text-amber-700 dark:text-amber-400" role="status">
            {note}
          </p>
        )}
      </Panel>

      <div className="bg-muted/60 grid grid-cols-3 gap-1 rounded-xl border p-1 sm:max-w-md" role="tablist" aria-label="Kind of gear">
        {TABS.map((t) => (
          <button
            key={t.kind}
            type="button"
            role="tab"
            aria-selected={tab === t.kind}
            onClick={() => setTab(t.kind)}
            className={cn('focus-visible:ring-ring h-11 rounded-lg text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none', tab === t.kind ? 'bg-card shadow-card' : 'text-muted-foreground hover:text-foreground')}
          >
            {t.name}
          </button>
        ))}
      </div>
      <p className="text-muted-foreground -mt-2 text-sm">{tabInfo.blurb}</p>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3" role="tabpanel">
        {gearOf(tab).map((id) => (
          <GearCard
            key={id}
            id={id}
            save={save}
            pop={popped === id}
            onPopped={() => setPopped(null)}
            onBuy={() => apply(buyGear(save, id), id)}
            onEquip={() => apply(equipGear(save, id), undefined, `Your ${GEAR[id].kind === 'ability' ? 'ability' : 'augment'} slots are full. Take one off first.`)}
            onRemove={() => apply(unequipGear(save, id))}
          />
        ))}
      </div>
    </TablePage>
  );
}

function GearCard({ id, save, pop, onPopped, onBuy, onEquip, onRemove }: { id: GearId; save: Save; pop: boolean; onPopped: () => void; onBuy: () => void; onEquip: () => void; onRemove: () => void }) {
  const g = GEAR[id];
  const level = save.gear[id];
  const price = gearCost(id, level);
  const open = gearOpen(save, id);
  const can = open && price !== null && price <= save.sparks;
  const on = isEquipped(save.loadout, id);

  useEffect(() => {
    if (!pop) return;
    const t = setTimeout(onPopped, 400);
    return () => clearTimeout(t);
  }, [pop, onPopped]);

  return (
    <div className={cn('bg-card flex flex-col gap-2 rounded-2xl border p-4', !open && level === 0 && 'opacity-60', on && 'border-primary/60 ring-primary/30 ring-2', pop && 'beacon-pop')}>
      <div className="flex items-start gap-3">
        <span className="bg-muted flex size-11 shrink-0 items-center justify-center rounded-xl border">
          <GearIcon id={id} className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-bold">{g.name}</span>
            {level > 0 && (
              <span className="text-muted-foreground text-xs tabular-nums">
                level {level}/{g.max}
              </span>
            )}
          </p>
          <p className="text-muted-foreground text-sm">{g.blurb}</p>
        </div>
      </div>
      <p className="text-xs">
        <span className="text-muted-foreground">Good against: </span>
        <span className="font-semibold">{g.good}</span>
      </p>
      {open || level > 0 ? (
        <p className="text-muted-foreground text-sm">
          {level > 0 ? g.effect(level) : g.effect(1)}
          {level > 0 && price !== null && <span className="text-foreground"> → {g.effect(level + 1)}</span>}
        </p>
      ) : (
        <p className="text-muted-foreground flex items-center gap-1 text-sm">
          <Lock className="size-3.5 shrink-0" /> {openText(g.opens)}
        </p>
      )}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        {level > 0 &&
          (on ? (
            g.kind === 'lens' ? (
              <span className="text-primary inline-flex h-11 items-center px-1 text-sm font-semibold">In use</span>
            ) : (
              <Button variant="outline" className="h-11" onClick={onRemove}>
                Take off
              </Button>
            )
          ) : (
            <Button variant="secondary" className="h-11" onClick={onEquip}>
              {g.kind === 'lens' ? 'Use this lens' : 'Take it'}
            </Button>
          ))}
        {(open || level > 0) &&
          (price === null ? (
            <span className="text-muted-foreground inline-flex h-11 items-center text-sm font-semibold">Top level</span>
          ) : (
            <Button variant={can ? 'default' : 'outline'} disabled={!can} onClick={onBuy} className="h-11 tabular-nums" aria-label={level ? `Level ${g.name} up to ${level + 1} for ${price} sparks` : `Buy ${g.name} for ${price} sparks`}>
              {level ? 'Level up' : 'Buy'} <Spark className={can ? 'text-current' : undefined} /> {fmt(price)}
            </Button>
          ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------------- */
/* /beacon/workshop                                                                    */
/* ---------------------------------------------------------------------------------- */

const BRANCH_ICONS: Record<Branch, ReactNode> = {
  attack: <Zap className="size-5 text-[var(--brand-accent)]" />,
  defense: <Shield className="size-5 text-sky-500" />,
  fortune: <Sparkles className="size-5 text-amber-500" />,
};

export function BeaconWorkshop() {
  const [save, setSave] = useSave();
  const [bought, setBought] = useState<UpgradeId | null>(null);

  function purchase(id: UpgradeId) {
    const next = buy(save, id);
    if (!next) return;
    writeSave(next);
    setSave(next);
    setBought(id);
    haptic('tick');
  }

  const ready = upgradesReady(save);
  return (
    <TablePage
      title="Workshop"
      back="/beacon"
      backLabel={NAME}
      action={
        <span className="font-heading text-xl font-bold tabular-nums" aria-label={`${save.sparks} sparks`}>
          <Spark /> {fmt(save.sparks)}
        </span>
      }
    >
      <p className="text-muted-foreground text-sm">
        {save.runs === 0
          ? 'Play a run first: sparks come from the shades the light puts out.'
          : ready
            ? `You can buy ${ready === 1 ? 'one upgrade' : `${ready} upgrades`} now. They last for every run, whatever your loadout.`
            : 'Upgrades last for every run, whatever your loadout. Some open once you reach a wave.'}
      </p>
      <div className="grid gap-4 lg:grid-cols-3">
        {BRANCHES.map((b) => (
          <Panel key={b} title={BRANCH_NAMES[b]} icon={BRANCH_ICONS[b]}>
            {upgradesIn(b).map((id) => (
              <UpgradeRow key={id} id={id} save={save} onBuy={() => purchase(id)} pop={bought === id} onPopped={() => setBought(null)} />
            ))}
          </Panel>
        ))}
      </div>
    </TablePage>
  );
}

function UpgradeRow({ id, save, onBuy, pop, onPopped }: { id: UpgradeId; save: Save; onBuy: () => void; pop: boolean; onPopped: () => void }) {
  const u = UPGRADES[id];
  const level = save.levels[id];
  const price = costOf(id, level);
  const open = isUnlocked(id, progress(save));
  const can = open && price !== null && price <= save.sparks;

  useEffect(() => {
    if (!pop) return;
    const t = setTimeout(onPopped, 400);
    return () => clearTimeout(t);
  }, [pop, onPopped]);

  return (
    <div className={cn('bg-muted/50 flex items-center gap-3 rounded-xl border p-3', !open && 'opacity-60', pop && 'beacon-pop')}>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2">
          <span className="font-bold">{u.name}</span>
          <span className="text-muted-foreground text-xs tabular-nums">
            {level}/{u.max}
          </span>
        </p>
        {open ? (
          <p className="text-muted-foreground text-sm">
            {u.effect(level)}
            {price !== null && <span className="text-foreground"> → {u.effect(level + 1)}</span>}
          </p>
        ) : (
          <p className="text-muted-foreground flex items-center gap-1 text-sm">
            <Lock className="size-3.5" /> Opens at wave {u.unlock}, or level {u.unlock} cleared
          </p>
        )}
        <p className="text-muted-foreground/80 text-xs">{u.blurb}</p>
      </div>
      {open &&
        (price === null ? (
          <span className="text-muted-foreground text-sm font-semibold">Top level</span>
        ) : (
          <Button variant={can ? 'default' : 'outline'} disabled={!can} onClick={onBuy} className="min-w-24 tabular-nums" aria-label={`Buy ${u.name} level ${level + 1} for ${price} sparks`}>
            <Spark className={can ? 'text-current' : undefined} /> {fmt(price)}
          </Button>
        ))}
    </div>
  );
}

/* ---------------------------------------------------------------------------------- */
/* /beacon/campaign                                                                    */
/* ---------------------------------------------------------------------------------- */

/** The kinds a level sends, most common first, with its boss last. */
export function kindsIn(level: Level): Kind[] {
  const ks = MIX_KINDS.filter((k) => (level.mix[k] ?? 0) > 0).sort((a, b) => (level.mix[b] ?? 0) - (level.mix[a] ?? 0));
  if (ks.includes('splitter')) ks.push('shard');
  if (level.boss) ks.push(level.boss);
  return ks;
}

export function BeaconCampaign() {
  const [save] = useSave();
  const [pick, setPick] = useState(() => nextLevel(save));
  const brief = useRef<HTMLDivElement>(null);
  const level = levelAt(pick) ?? levelAt(1)!;
  const listed = levelsListed(nextLevel(save));
  const chapters = Math.ceil(listed / 5);

  function choose(n: number) {
    setPick(n);
    // On a phone the briefing is above the map: bring it into view.
    if (window.matchMedia('(max-width: 1023px)').matches) brief.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const stars = save.stars.reduce((a, b) => a + b, 0);
  return (
    <TablePage
      title="Campaign"
      back="/beacon"
      backLabel={NAME}
      action={
        <span className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums">
          <Stars n={1} className="[&>svg:nth-child(n+2)]:hidden" /> {stars}
        </span>
      }
    >
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_22rem]">
        <div ref={brief} className="scroll-mt-20 lg:sticky lg:top-20 lg:order-2">
          <Briefing level={level} save={save} />
        </div>
        <div className="flex flex-col gap-4 lg:order-1">
          {Array.from({ length: chapters }, (_, ci) => {
            const from = ci * 5 + 1;
            const to = Math.min(listed, from + 4);
            return (
              <section key={ci} className="flex flex-col gap-2">
                <h3 className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
                  Chapter {ci + 1}: {chapterName(ci + 1)}
                </h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                  {Array.from({ length: to - from + 1 }, (_, i) => levelAt(from + i)!).map((l) => {
                    const open = levelOpen(l.n, save.stars);
                    const got = save.stars[l.n - 1] ?? 0;
                    return (
                      <button
                        key={l.n}
                        type="button"
                        disabled={!open}
                        onClick={() => choose(l.n)}
                        aria-pressed={pick === l.n}
                        className={cn(
                          'bg-card focus-visible:ring-ring flex min-h-20 flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none',
                          open ? 'hover:bg-muted/60' : 'opacity-50',
                          pick === l.n && 'border-primary ring-primary/30 ring-2',
                        )}
                      >
                        <span className="flex w-full items-center justify-between gap-1">
                          <span className="font-heading text-lg leading-none font-bold tabular-nums">{l.n}</span>
                          {open ? <Stars n={got} /> : <Lock className="text-muted-foreground size-4" aria-label="Locked" />}
                        </span>
                        <span className="text-sm leading-tight font-semibold">{l.name}</span>
                        {l.boss && <span className="text-xs font-semibold text-violet-600 dark:text-violet-400">{l.boss === 'maw' ? 'The Maw' : 'Leviathan'}</span>}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
          <p className="text-muted-foreground text-sm">Clear a level to open the next. There’s no last level: {listed + 1}, {listed + 2}, {listed + 3} and more keep coming.</p>
        </div>
      </div>
    </TablePage>
  );
}

function Briefing({ level, save }: { level: Level; save: Save }) {
  const got = save.stars[level.n - 1] ?? 0;
  const open = levelOpen(level.n, save.stars);
  const left = Math.round((level.reward * (3 - got)) / 3);
  return (
    <Panel title={`${level.n}. ${level.name}`} icon={<Flag className="text-primary size-5" />} action={<Stars n={got} />}>
      <p className="text-muted-foreground -mt-2 text-xs font-semibold tracking-wide uppercase">
        {chapterName(level.chapter)} · {level.waves} waves
      </p>
      <p className="text-sm">{level.brief}</p>
      <div className="flex flex-col gap-1.5">
        <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Coming</p>
        <ul className="flex flex-col gap-1.5">
          {kindsIn(level).map((k) => (
            <li key={k} className="flex items-start gap-2 text-sm">
              <KindChip kind={k} className="shrink-0" />
              <span className="text-muted-foreground">{KIND_INFO[k].blurb}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Suits it</p>
        <div className="flex flex-wrap gap-1.5">
          {level.tips.map((id) => {
            const own = save.gear[id] > 0;
            return (
              <span key={id} className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-semibold', own ? 'bg-muted/70' : 'text-muted-foreground border-dashed')}>
                <GearIcon id={id} className="size-3.5" /> {GEAR[id].name}
                {!own && <Lock className="size-3" aria-label="not owned yet" />}
              </span>
            );
          })}
        </div>
      </div>
      <div className="bg-muted/50 flex flex-col gap-2 rounded-xl border p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Your loadout</p>
          <Button variant="ghost" size="sm" className="-my-1 h-9" onClick={() => navigate('/beacon/armory')}>
            Change <ChevronRight />
          </Button>
        </div>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
          {[save.loadout.lens, ...save.loadout.abilities, ...save.loadout.augments].map((id) => (
            <span key={id} className="inline-flex items-center gap-1 font-semibold">
              <GearIcon id={id} className="size-4" /> {GEAR[id].name}
            </span>
          ))}
        </p>
      </div>
      <p className="text-muted-foreground text-sm">
        {got === 3 ? (
          'All three stars. Play it again for sparks.'
        ) : (
          <>
            Up to <Spark /> {fmt(left)} for new stars. One for a clear, two with half the light left, three with 85%.
          </>
        )}
      </p>
      <Button size="lg" className="h-14 text-lg" disabled={!open} onClick={() => navigate(`/beacon/level/${level.n}`)}>
        <Flame /> {open ? `Play level ${level.n}` : 'Clear the level before it first'}
      </Button>
    </Panel>
  );
}
