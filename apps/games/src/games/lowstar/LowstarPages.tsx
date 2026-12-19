/**
 * Lowstar's pages, apart from the fight (they load lazily):
 *
 * - /lowstar: the tower. Climb the next floor, pick your squad of four, every floor you've
 *   opened, and how to play.
 * - /lowstar/summon: spend crystals to summon heroes. A 4-star or better at least every 10
 *   pulls; a 5-star sure by the 40th.
 * - /lowstar/heroes: every hero you have. /lowstar/heroes/<id>: one hero, to level up,
 *   promote, give a trinket, or mend.
 *
 * The rules are shared/lowstar/; the fight is LowstarFight.tsx. Everything stays on the
 * phone (storage.ts). Crystals are only earned in the tower: there's nothing to buy.
 */
import { Button, ButtonLink, Container, Dialog, cn } from '@webecke/ui';
import { ArrowLeft, ChevronUp, Coins, Crown, Gem, HeartPulse, Lock, Moon, Plus, Sparkles, Swords, Users, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ELEMENT_INFO, HEROES, HERO_BY_ID, REGIONS, ROLE_INFO, TRAIT_INFO, TRAIT_STARS, type HeroDef } from '../../../shared/lowstar/data';
import { FLOOR_COUNT, bossOf, isBossFloor, makeRng } from '../../../shared/lowstar/tower';
import {
  PITY4,
  PITY5,
  PULL_COST,
  canLevel,
  canPromote,
  equip,
  fighters,
  isOpen,
  levelCap,
  levelCost,
  levelUp,
  mend,
  mendCost,
  mustRest,
  power,
  promote,
  promoteCost,
  rest,
  sell,
  setSlot,
  statsOf,
  summon,
  traitAwake,
  trinketOf,
  trinketSellPrice,
  trinketText,
  TRINKET_INFO,
  type Owned,
  type Pull,
  type Save,
} from '../../../shared/lowstar/save';
import { Link, navigate } from '../../router';
import { ElementMark, LowstarIcon, Portrait, Stars } from './art';
import { loadSave, storeSave } from './storage';

export const NAME = 'Lowstar';

export function useSave(): [Save, (s: Save) => void] {
  const [save, set] = useState(loadSave);
  return [save, (next: Save) => set(storeSave(next))];
}

export const nextFloor = (s: Save) => Math.min(FLOOR_COUNT, s.best + 1);

/* ---------- Bits every page shares ---------- */

/** Crystals, gold and star shards. */
export function Wallet({ save, className }: { save: Save; className?: string }) {
  return (
    <div className={cn('flex items-center gap-3 text-sm font-bold tabular-nums', className)}>
      <span className="flex items-center gap-1" title="Crystals: summon heroes" aria-label={`${save.crystals} crystals`}>
        <Gem className="size-4 text-[#7c5cff]" aria-hidden /> {save.crystals.toLocaleString()}
      </span>
      <span className="flex items-center gap-1" title="Gold: level heroes up" aria-label={`${save.gold} gold`}>
        <Coins className="size-4 text-[#c08a00]" aria-hidden /> {save.gold.toLocaleString()}
      </span>
      <span className="flex items-center gap-1" title="Star shards: promote heroes" aria-label={`${save.shards} star shards`}>
        <Sparkles className="size-4 text-[#e0528f]" aria-hidden /> {save.shards.toLocaleString()}
      </span>
    </div>
  );
}

const TABS = [
  { href: '/lowstar', label: 'Tower', Icon: Swords },
  { href: '/lowstar/summon', label: 'Summon', Icon: Gem },
  { href: '/lowstar/heroes', label: 'Heroes', Icon: Users },
];

/** The tabs along the top of Lowstar's pages, with your wallet. */
function Tabs({ here, save }: { here: string; save: Save }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <nav aria-label={NAME} className="bg-muted flex gap-1 rounded-xl p-1">
        {TABS.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={here === href ? 'page' : undefined}
            className={cn(
              'focus-visible:ring-ring flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-4 font-semibold focus-visible:ring-2 focus-visible:outline-none sm:flex-none',
              here === href ? 'bg-card shadow-card' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </Link>
        ))}
      </nav>
      <Wallet save={save} className="sm:ml-auto" />
    </div>
  );
}

function Page({ children }: { children: ReactNode }) {
  return <Container wide className="flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">{children}</Container>;
}

/** A hero's little card: portrait, name, stars, level. */
function HeroChip({ def, owned, save, className, children }: { def: HeroDef; owned: Owned; save: Save; className?: string; children?: ReactNode }) {
  const stats = statsOf(save, def.id);
  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      <div className="relative">
        <Portrait hero={def} gray={owned.hurt > 0} className="size-14 rounded-xl" />
        <ElementMark element={def.element} className="absolute -right-1 -bottom-1 size-5" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold">{def.name}</span>
        <Stars n={owned.stars} />
        <span className="text-muted-foreground text-xs">
          {ROLE_INFO[def.role].name} · Lv {owned.level} · Power {power(stats).toLocaleString()}
        </span>
        {children}
      </div>
    </div>
  );
}

function HurtNote({ owned }: { owned: Owned }) {
  if (!owned.hurt) return null;
  return (
    <span className="text-destructive flex items-center gap-1 text-xs font-semibold">
      <HeartPulse className="size-3.5" aria-hidden /> Hurt: sits out {owned.hurt} more {owned.hurt === 1 ? 'floor' : 'floors'}
    </span>
  );
}

const sortedHeroes = (save: Save) =>
  Object.keys(save.heroes)
    .filter((id) => HERO_BY_ID[id])
    .sort((a, b) => save.heroes[b].stars - save.heroes[a].stars || power(statsOf(save, b)) - power(statsOf(save, a)));

/* ---------- /lowstar ---------- */

export function LowstarHome() {
  const [save, setSave] = useSave();
  const [picking, setPicking] = useState<number | null>(null);
  const ready = fighters(save);
  const next = nextFloor(save);
  const boss = bossOf(next);
  const lastRegion = Math.min(REGIONS.length - 1, Math.floor((next - 1) / 10));

  return (
    <Page>
      <section className="lowstar-sky relative overflow-hidden rounded-3xl p-5 text-white sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <LowstarIcon className="size-20 shrink-0 shadow-md sm:size-32" />
          <div className="flex flex-col gap-2">
            <h2 className="text-4xl leading-none font-bold sm:text-5xl">{NAME}</h2>
            <p className="max-w-xl opacity-90 sm:text-lg">
              A tower of a hundred floors, and a star at the top. Summon heroes, raise even the humblest 1-star into a legend, and lead a squad of four up through turn-based fights.
            </p>
          </div>
        </div>
      </section>

      <Tabs here="/lowstar" save={save} />

      <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] md:items-start">
        <div className="flex flex-col gap-5">
          <div className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4">
            <div className="flex items-baseline gap-2">
              <h3 className="text-lg font-bold">Floor {next}</h3>
              <span className="text-muted-foreground text-sm">{REGIONS[Math.floor((next - 1) / 10)]}</span>
            </div>
            {boss && (
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Crown className="size-4 text-[#c08a00]" aria-hidden /> {boss.name} guards this floor.
              </p>
            )}
            {ready.length ? (
              <Button size="lg" className="w-full sm:w-auto sm:self-start" onClick={() => navigate(`/lowstar/floor/${next}`)}>
                <Swords /> {save.best >= FLOOR_COUNT ? `Fight floor ${next} again` : `Climb to floor ${next}`}
              </Button>
            ) : mustRest(save) ? (
              <div className="flex flex-col gap-2">
                <p className="text-sm">Every hero you have is hurt. Rest for a floor and they’re all one floor closer to fighting again, or mend one with gold.</p>
                <Button className="sm:self-start" onClick={() => setSave(rest(save))}>
                  <Moon /> Rest a floor
                </Button>
              </div>
            ) : (
              <p className="text-sm">Your squad is empty or everyone in it is hurt. Put a hero who’s ready in a slot below.</p>
            )}
          </div>

          <section className="flex flex-col gap-4" aria-label="Floors">
            <h3 className="text-lg font-bold">The tower</h3>
            {REGIONS.slice(0, lastRegion + 1).map((region, r) => (
              <div key={region} className="flex flex-col gap-2">
                <h4 className="text-muted-foreground text-sm font-semibold">
                  Floors {r * 10 + 1}–{r * 10 + 10} · {region}
                </h4>
                <ol className="grid grid-cols-5 gap-2 sm:grid-cols-10">
                  {Array.from({ length: 10 }, (_, i) => r * 10 + i + 1).map((floor) => (
                    <li key={floor}>
                      <FloorTile floor={floor} save={save} />
                    </li>
                  ))}
                </ol>
              </div>
            ))}
            {lastRegion < REGIONS.length - 1 && (
              <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
                <Lock className="size-4" aria-hidden /> {REGIONS.length - 1 - lastRegion} more {lastRegion === REGIONS.length - 2 ? 'part' : 'parts'} of the tower above.
              </p>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-5">
          <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="Squad">
            <div className="flex items-center">
              <h3 className="text-lg font-bold">Your squad</h3>
              <Link href="/lowstar/heroes" className="text-primary ml-auto text-sm font-semibold underline-offset-4 hover:underline">
                All heroes
              </Link>
            </div>
            <ul className="flex flex-col gap-2">
              {save.squad.map((id, slot) => {
                const def = id ? HERO_BY_ID[id] : null;
                return (
                  <li key={slot}>
                    <button
                      type="button"
                      onClick={() => setPicking(slot)}
                      aria-label={def ? `Slot ${slot + 1}: ${def.name}. Change` : `Slot ${slot + 1}: empty. Pick a hero`}
                      className="bg-muted/50 hover:bg-muted focus-visible:ring-ring flex min-h-16 w-full items-center gap-3 rounded-xl p-2 text-left focus-visible:ring-2 focus-visible:outline-none"
                    >
                      {def && id ? (
                        <HeroChip def={def} owned={save.heroes[id]} save={save}>
                          <HurtNote owned={save.heroes[id]} />
                        </HeroChip>
                      ) : (
                        <span className="text-muted-foreground flex items-center gap-2 px-2 font-semibold">
                          <Plus className="size-5" aria-hidden /> Empty slot
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="text-muted-foreground text-xs">A hero who falls in a fight is hurt and sits out the next 3 floors you play. Mend them early with gold on their page.</p>
          </section>

          <section className="flex flex-col gap-2" aria-label="How to play">
            <h3 className="text-lg font-bold">How to play</h3>
            <HowTo />
          </section>
        </div>
      </div>

      <SquadPicker save={save} slot={picking} onClose={() => setPicking(null)} onPick={(id) => setSave(setSlot(save, picking ?? 0, id))} />
    </Page>
  );
}

function FloorTile({ floor, save }: { floor: number; save: Save }) {
  const open = isOpen(save, floor);
  const done = floor <= save.best;
  const boss = isBossFloor(floor);
  const label = `Floor ${floor}${boss ? ', boss' : ''}${done ? ', cleared' : open ? ', next' : ', locked'}`;
  const inner = (
    <>
      {boss ? <Crown className="size-3.5" aria-hidden /> : null}
      {floor}
    </>
  );
  const base = 'flex h-12 flex-col items-center justify-center rounded-xl text-base font-bold tabular-nums';
  if (!open) return <span aria-label={label} className={cn(base, 'bg-muted text-muted-foreground')}>{inner}</span>;
  return (
    <Link
      href={`/lowstar/floor/${floor}`}
      aria-label={label}
      className={cn(base, 'focus-visible:ring-ring border focus-visible:ring-2 focus-visible:outline-none', done ? 'bg-card shadow-card' : 'bg-primary text-primary-foreground shadow-card border-transparent', boss && done && 'border-[#c08a00]')}
    >
      {inner}
    </Link>
  );
}

function HowTo() {
  return (
    <ul className="text-muted-foreground flex list-disc flex-col gap-1.5 pl-5 text-sm [&_b]:text-foreground">
      <li>
        Fights take turns by <b>speed</b>: the line along the top shows who moves next.
      </li>
      <li>
        On a hero’s turn, tap a monster, then <b>Strike</b> (earns a squad point) or use their <b>Skill</b> (spends one). The squad shares up to 5 points.
      </li>
      <li>
        Every move fills a hero’s <b>charge</b>. When it’s full, tap their glowing button to cut in with an <b>ultimate</b>, even on someone else’s turn.
      </li>
      <li>
        Monsters have a white <b>guard</b> that only their weak elements crack. Break it to knock them back in line, hurt them more, and set off your element.
      </li>
      <li>
        Bosses <b>gather power</b> before a slam. Break their guard in time to stop it.
      </li>
      <li>
        <b>Auto</b> plays for you. Clear floors to earn crystals for summons, gold for levels, and star shards to promote any hero up to 5 stars.
      </li>
    </ul>
  );
}

/** Pick a hero for a squad slot. */
function SquadPicker({ save, slot, onClose, onPick }: { save: Save; slot: number | null; onClose: () => void; onPick: (id: string | null) => void }) {
  const ids = sortedHeroes(save);
  const current = slot === null ? null : save.squad[slot];
  return (
    <Dialog open={slot !== null} onClose={onClose} title={`Squad slot ${(slot ?? 0) + 1}`} description="Pick who fights here. A hero already in another slot swaps over.">
      <ul className="flex max-h-[60svh] flex-col gap-2 overflow-y-auto">
        {current && (
          <li>
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => {
                onPick(null);
                onClose();
              }}
            >
              <X /> Leave this slot empty
            </Button>
          </li>
        )}
        {ids.map((id) => {
          const inSlot = save.squad.indexOf(id);
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => {
                  onPick(id);
                  onClose();
                }}
                className={cn('hover:bg-muted focus-visible:ring-ring flex w-full items-center gap-2 rounded-xl border p-2 text-left focus-visible:ring-2 focus-visible:outline-none', id === current && 'border-primary')}
              >
                <HeroChip def={HERO_BY_ID[id]} owned={save.heroes[id]} save={save}>
                  <HurtNote owned={save.heroes[id]} />
                </HeroChip>
                {inSlot >= 0 && <span className="text-muted-foreground shrink-0 text-xs font-semibold">Slot {inSlot + 1}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

/* ---------- /lowstar/summon ---------- */

export function LowstarSummon() {
  const [save, setSave] = useSave();
  const [pulls, setPulls] = useState<Pull[]>([]);
  const [round, setRound] = useState(0);
  const sure5 = PITY5 - save.pity5;
  const sure4 = PITY4 - save.pity4;

  const pull = (n: number) => {
    const out = summon(save, n, makeRng((Date.now() ^ (save.pulls * 2654435761)) >>> 0));
    if (!out.pulls.length) return;
    setSave(out.save);
    setPulls(out.pulls);
    setRound((r) => r + 1);
  };

  return (
    <Page>
      <Tabs here="/lowstar/summon" save={save} />
      <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] md:items-start">
        <section className="lowstar-sky flex flex-col gap-4 rounded-3xl p-5 text-white" aria-label="Summon">
          <h2 className="text-3xl font-bold">The Starwell</h2>
          <p className="opacity-90">Toss crystals into the well and a hero answers. Every hero can be raised to 5 stars, whatever they start as.</p>
          <ul className="flex flex-col gap-1 text-sm">
            <li className="flex items-center gap-2">
              <Stars n={5} of={5} /> sure within <b className="tabular-nums">{sure5}</b> {sure5 === 1 ? 'pull' : 'pulls'}
            </li>
            <li className="flex items-center gap-2">
              <Stars n={4} of={4} /> or better within <b className="tabular-nums">{sure4}</b> {sure4 === 1 ? 'pull' : 'pulls'}
            </li>
          </ul>
          <div className="flex flex-col gap-2 sm:flex-row md:flex-col">
            <Button variant="secondary" disabled={save.crystals < PULL_COST} onClick={() => pull(1)}>
              Summon 1 <span className="flex items-center gap-1 tabular-nums opacity-80"><Gem className="size-4" aria-hidden /> {PULL_COST}</span>
            </Button>
            <Button disabled={save.crystals < PULL_COST * 10} onClick={() => pull(10)}>
              Summon 10 <span className="flex items-center gap-1 tabular-nums opacity-80"><Gem className="size-4" aria-hidden /> {PULL_COST * 10}</span>
            </Button>
          </div>
          <p className="text-xs opacity-80">
            Chances: 5 stars 2% (rising after 30 pulls), 4 stars 8%, 3 stars 20%, 2 stars 30%, 1 star 40%. A copy of a hero you have makes them stronger and gives star shards. Crystals come only from the tower: 80 for each new floor, 500 for each boss. Nothing costs real money.
          </p>
        </section>

        <section className="flex flex-col gap-3" aria-label="Summoned" aria-live="polite">
          {pulls.length ? (
            <>
              <h3 className="text-lg font-bold">You summoned</h3>
              <ul key={round} className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {pulls.map((p, i) => {
                  const def = HERO_BY_ID[p.id];
                  return (
                    <li key={i} className="lowstar-reveal" style={{ animationDelay: `${i * 90}ms` }}>
                      <Link
                        href={`/lowstar/heroes/${p.id}`}
                        className={cn('bg-card shadow-card focus-visible:ring-ring flex flex-col items-center gap-1 rounded-2xl border-2 p-2 text-center focus-visible:ring-2 focus-visible:outline-none', p.stars >= 5 ? 'border-[#ffc53d]' : p.stars === 4 ? 'border-[#b07cff]' : 'border-transparent')}
                      >
                        <Portrait hero={def} className="size-20 rounded-xl" />
                        <Stars n={p.stars} of={p.stars} />
                        <span className="text-sm font-semibold">{def.name}</span>
                        <span className={cn('text-xs font-semibold', p.isNew ? 'text-primary' : 'text-muted-foreground')}>{p.isNew ? 'New!' : p.echo ? `Copy: stronger, +${p.shards} shards` : `+${p.shards} shards`}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div className="text-muted-foreground flex flex-col gap-2 text-sm">
              <h3 className="text-foreground text-lg font-bold">Who will answer?</h3>
              <p>You have {Object.keys(save.heroes).length} of {HEROES.length} heroes. Your first summons fill any empty squad slots.</p>
              <p>{save.pulls} summons so far.</p>
            </div>
          )}
        </section>
      </div>
    </Page>
  );
}

/* ---------- /lowstar/heroes ---------- */

export function LowstarHeroes() {
  const [save] = useSave();
  const ids = sortedHeroes(save);
  return (
    <Page>
      <Tabs here="/lowstar/heroes" save={save} />
      <div className="flex items-baseline gap-3">
        <h2 className="text-2xl font-bold">Heroes</h2>
        <span className="text-muted-foreground text-sm">
          {ids.length} of {HEROES.length} found
        </span>
      </div>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {ids.map((id) => (
          <li key={id}>
            <Link href={`/lowstar/heroes/${id}`} className="bg-card shadow-card hover:bg-muted/40 focus-visible:ring-ring flex rounded-2xl border p-3 focus-visible:ring-2 focus-visible:outline-none">
              <HeroChip def={HERO_BY_ID[id]} owned={save.heroes[id]} save={save}>
                <HurtNote owned={save.heroes[id]} />
              </HeroChip>
              {save.squad.includes(id) && <span className="text-primary shrink-0 self-start text-xs font-semibold">In squad</span>}
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}

/* ---------- /lowstar/heroes/<id> ---------- */

export function LowstarHero({ id }: { id: string }) {
  const [save, setSave] = useSave();
  const def = HERO_BY_ID[id];
  const owned = save.heroes[id];
  if (!def || !owned) {
    return (
      <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
        <p className="text-lg">{def ? `You haven’t summoned ${def.name} yet.` : 'There’s no hero by that name.'}</p>
        <ButtonLink href="/lowstar/heroes">All heroes</ButtonLink>
      </Container>
    );
  }
  const stats = statsOf(save, id);
  const role = ROLE_INFO[def.role];
  const cap = levelCap(owned.stars);
  const cost = levelCost(owned.level);
  const slot = save.squad.indexOf(id);
  const empty = save.squad.indexOf(null);
  const trinket = trinketOf(save, owned);
  const el = ELEMENT_INFO[def.element];
  const tenCost = (() => {
    let g = 0;
    for (let l = owned.level; l < Math.min(cap, owned.level + 10); l++) g += levelCost(l);
    return g;
  })();

  return (
    <Container className="flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <div className="flex items-center gap-2">
        <Link href="/lowstar/heroes" aria-label="Back to all heroes" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <Wallet save={save} className="ml-auto" />
      </div>

      <section className="flex gap-4">
        <Portrait hero={def} gray={owned.hurt > 0} className="size-28 rounded-2xl sm:size-36" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-2xl leading-tight font-bold sm:text-3xl">{def.name}</h2>
          <p className="text-muted-foreground">{def.title}</p>
          <Stars n={owned.stars} className="[&_svg]:size-5" />
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
            <span className="flex items-center gap-1">
              <ElementMark element={def.element} /> {el.name}
            </span>
            <span>·</span>
            <span>{role.name}</span>
            {owned.echo > 0 && (
              <>
                <span>·</span>
                <span>Copies +{owned.echo}</span>
              </>
            )}
          </p>
          <HurtNote owned={owned} />
        </div>
      </section>

      <section className="bg-card shadow-card grid grid-cols-3 gap-2 rounded-2xl border p-3 text-center sm:grid-cols-6">
        {[
          ['Level', `${owned.level}/${cap}`],
          ['Health', stats.hp],
          ['Attack', stats.atk],
          ['Armor', stats.def],
          ['Speed', stats.spd],
          ['Crit', `${Math.round(stats.crit * 100)}%`],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col">
            <span className="text-muted-foreground text-xs">{label}</span>
            <span className="text-lg font-bold tabular-nums">{value}</span>
          </div>
        ))}
      </section>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button disabled={!canLevel(save, id)} onClick={() => setSave(levelUp(save, id))}>
          <ChevronUp /> {owned.level >= cap ? 'At level cap' : 'Level up'}
          {owned.level < cap && (
            <span className="flex items-center gap-1 tabular-nums opacity-80">
              <Coins className="size-4" aria-hidden /> {cost}
            </span>
          )}
        </Button>
        {owned.level < cap - 1 && (
          <Button variant="outline" disabled={save.gold < tenCost} onClick={() => setSave(levelUp(save, id, 10))}>
            Up to {Math.min(10, cap - owned.level)} levels
            <span className="flex items-center gap-1 tabular-nums opacity-80">
              <Coins className="size-4" aria-hidden /> {tenCost}
            </span>
          </Button>
        )}
        {owned.stars < 5 && (
          <Button variant="outline" disabled={!canPromote(save, id)} onClick={() => setSave(promote(save, id))}>
            <Sparkles /> Promote to {owned.stars + 1} stars
            <span className="tabular-nums opacity-80">{promoteCost(owned.stars)} shards</span>
          </Button>
        )}
        {owned.hurt > 0 && (
          <Button variant="outline" disabled={save.gold < mendCost(owned)} onClick={() => setSave(mend(save, id))}>
            <HeartPulse /> Mend now
            <span className="flex items-center gap-1 tabular-nums opacity-80">
              <Coins className="size-4" aria-hidden /> {mendCost(owned)}
            </span>
          </Button>
        )}
        {slot >= 0 ? (
          <Button variant="ghost" onClick={() => setSave(setSlot(save, slot, null))}>
            <X /> Take out of squad
          </Button>
        ) : empty >= 0 ? (
          <Button variant="ghost" onClick={() => setSave(setSlot(save, empty, id))}>
            <Plus /> Add to squad
          </Button>
        ) : null}
      </div>
      {owned.stars < 5 && owned.level < cap && <p className="text-muted-foreground -mt-2 text-sm">Reach level {cap} to promote. Each star raises the level cap by 10 and makes them stronger.</p>}

      <section className="flex flex-col gap-2">
        <h3 className="text-lg font-bold">Moves</h3>
        <dl className="grid gap-2 text-sm sm:grid-cols-3">
          {[
            ['Strike', `${role.basic} Earns a squad point.`],
            ['Skill', `${role.skill} Spends a squad point.`],
            ['Ultimate', `${role.ult} Needs a full charge (${role.ultCost}).`],
          ].map(([name, text]) => (
            <div key={name} className="bg-muted/50 rounded-xl p-3">
              <dt className="font-semibold">{name}</dt>
              <dd className="text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm">
          <b>{TRAIT_INFO[def.trait].name}:</b> {TRAIT_INFO[def.trait].text}{' '}
          <span className="text-muted-foreground">{traitAwake(owned) ? '(awake)' : `(wakes at ${TRAIT_STARS} stars)`}</span>
        </p>
        <p className="text-muted-foreground text-sm">
          {el.name} cracks the guard of monsters weak to it. Breaking one: {el.breakName.toLowerCase()}, it {el.breakText}.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-lg font-bold">Trinket</h3>
        <p className="text-sm">{trinket ? `${TRINKET_INFO[trinket.kind].name} (tier ${trinket.tier}): ${trinketText(trinket)}` : 'None. Trinkets drop from floors; better ones the higher you climb.'}</p>
        {save.trinkets.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {[...save.trinkets]
              .sort((a, b) => b.tier - a.tier)
              .map((t) => {
                const wornBy = Object.entries(save.heroes).find(([, o]) => o.trinket === t.id)?.[0];
                const mine = wornBy === id;
                return (
                  <li key={t.id} className={cn('flex items-center gap-2 rounded-xl border p-2 pl-3 text-sm', mine && 'border-primary')}>
                    <span className="min-w-0 flex-1">
                      <b>{TRINKET_INFO[t.kind].name}</b> <span className="text-muted-foreground">tier {t.tier}</span> · {trinketText(t)}
                      {wornBy && !mine && <span className="text-muted-foreground"> · on {HERO_BY_ID[wornBy]?.name.split(' ')[0]}</span>}
                    </span>
                    <Button size="sm" variant={mine ? 'outline' : 'default'} onClick={() => setSave(equip(save, id, mine ? null : t.id))}>
                      {mine ? 'Take off' : 'Wear'}
                    </Button>
                    <Button size="sm" variant="ghost" aria-label={`Sell ${TRINKET_INFO[t.kind].name} for ${trinketSellPrice(t)} gold`} onClick={() => setSave(sell(save, t.id))}>
                      <Coins aria-hidden /> {trinketSellPrice(t)}
                    </Button>
                  </li>
                );
              })}
          </ul>
        )}
      </section>
    </Container>
  );
}

