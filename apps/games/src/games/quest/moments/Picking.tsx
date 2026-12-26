/**
 * The pick step on the TV, while people are still joining the room: the room's code big, for
 * anyone still to come, then every team as a compact card, its piece big in its color with its
 * people's faces and names right by it, and the people not on a team yet waiting at the side.
 * The cards stand in a grid that grows and shrinks with how many there are (pickLayout.ts),
 * centered, and glide to their new spots as teams come and go; a card pops in, a piece
 * bounces in when it's picked, faces drop in as people join, and a team with its piece and
 * color glows "Ready!". The host is marked only by the crown by their name.
 *
 * In The Library it's the same step with its own words: "The Library", study up on the
 * minigames, everyone here (their own picture big, their piece in their pill), and the
 * minigames going by along the bottom, as the Library's own TV screen (Library.tsx) lists them.
 */
import { cn } from '@webecke/ui';
import { BookOpen, Check, Crown, Plus } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { MINIGAMES, MINIGAME_IDS } from '../../../../shared/quest/minigames/index';
import type { TokenId } from '../../../../shared/quest/tokens';
import { minigameIcon } from '../minigames/index';
import type { PieceOutfit } from '../piece';
import { TOKEN_NAMES, Token, TokenChip } from '../tokens';
import { MomentFrame, NO_COLOR, Portrait, type Vars, type Who } from './parts';
import { pickGrid, waitingGrid, WAITING, type CardParts, type CardShape, type PickGrid } from './pickLayout';

export interface PickTeam {
  key: string;
  token: TokenId | null;
  /** Its color (any CSS color), or null until picked. */
  color: string | null;
  colorName: string | null;
  /** Its people, the maker first. */
  people: Person[];
}

type Person = Who & { key: string };

/**
 * `items`, with any that just went kept a moment longer (`leaving`), where they were, so
 * they can slide away instead of vanishing.
 */
function useLeaving<T extends { key: string }>(items: T[], ms = 450): (T & { leaving?: boolean })[] {
  const [gone, setGone] = useState<{ item: T; at: number }[]>([]);
  const before = useRef(items);
  const keys = items.map((x) => x.key).join(' ');
  useEffect(() => {
    const now = new Set(items.map((x) => x.key));
    const left = before.current.map((item, at) => ({ item, at })).filter(({ item }) => !now.has(item.key));
    before.current = items;
    if (!left.length) return;
    setGone((g) => [...g.filter((x) => !now.has(x.item.key) && !left.some((l) => l.item.key === x.item.key)), ...left]);
    setTimeout(() => setGone((g) => g.filter((x) => !left.some((l) => l.item.key === x.item.key))), ms);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys]);
  const out: (T & { leaving?: boolean })[] = [...items];
  for (const { item, at } of gone) if (!items.some((x) => x.key === item.key)) out.splice(Math.min(at, out.length), 0, { ...item, leaving: true });
  return out;
}

/** The size of a box on the page, in rem (the TV's root font size grows with the screen). */
function useBoxRem<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  // Null until measured (before the first paint), so nothing glides in from a guess.
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const r = el.getBoundingClientRect();
      if (r.width && r.height) setSize((s) => (s && Math.abs(s.w - r.width / rem) < 0.05 && Math.abs(s.h - r.height / rem) < 0.05 ? s : { w: r.width / rem, h: r.height / rem }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

const rem = (n: number) => `${Math.round(n * 1000) / 1000}rem`;

/** The space between the waiting panel and the cards. */
const SIDE_GAP = 1.6;

export function Picking({
  teams: now,
  waiting,
  size,
  ready,
  outfit,
  canMake,
  code,
  joinAt,
  host,
  library = false,
  tools,
}: {
  teams: PickTeam[];
  waiting: Person[];
  /** The most on a team: 1 is solo. */
  size: number;
  /** Everyone's on a team with a piece and a color. */
  ready: boolean;
  outfit: PieceOutfit;
  /** Room for another team. */
  canMake: boolean;
  /** The room's code, big, and where to type it. */
  code: string;
  joinAt: string;
  /** The host's key: their name gets the crown, nothing more. */
  host: string;
  /** The Library's pick step (solo, nothing counts), with its own words. */
  library?: boolean;
  /** Buttons for the TV itself (full screen), top right. */
  tools?: ReactNode;
}) {
  const solo = size === 1;
  const teams = useLeaving(now, 500);
  const make = canMake && !solo;
  const [area, measured] = useBoxRem<HTMLDivElement>();
  const box = measured ?? { w: 80, h: 30 };

  // The waiting panel takes what it needs at the side; with no team yet it may take most of it.
  // With many teams it stays narrow, its faces no bigger than the teams' own.
  const many = teams.length > 4;
  const wait = waiting.length ? waitingGrid(waiting.length, box.h, box.w * (!teams.length ? 0.6 : many ? 0.22 : 0.3), many ? 3.2 : 4.2) : null;
  const cardsW = Math.max(10, box.w - (wait ? wait.w + SIDE_GAP : 0));
  const grid = pickGrid(teams.length + (make ? 1 : 0), cardsW, box.h, Math.max(1, size), library);

  const title = library ? 'The Library' : solo ? 'Pick your pieces!' : 'Pick your teams!';
  const line = library
    ? 'Study up on the minigames: nothing counts here. On your phone, pick a piece and a color.'
    : solo
      ? 'On your phone: pick a piece and a color.'
      : `On your phone: make a team or join one, up to ${size}. Whoever makes it picks the piece.`;
  return (
    <MomentFrame label={library ? 'The Library: who’s here' : solo ? 'Pick your pieces' : 'Pick your teams'} dim>
      <div className="absolute inset-0 z-10 flex flex-col px-[3rem] pt-[2rem] pb-[1.6rem]">
        <header className="flex items-start gap-[2rem]">
          <div className="quest-title-in min-w-0 flex-1">
            <h2 className="font-heading flex items-center gap-[1.2rem] text-[4.6rem] leading-none font-bold whitespace-nowrap text-white [text-shadow:0_0.3rem_0_rgb(20_10_50/0.5)]">
              {library && <BookOpen className="size-[4.4rem] shrink-0 text-[#ffd36a]" aria-hidden />}
              {title}
            </h2>
            <p className="mt-[0.9rem] text-[1.9rem] leading-snug text-balance text-white/85">{line}</p>
          </div>
          <JoinCode code={code} joinAt={joinAt} />
          {tools && <div className="shrink-0 self-start">{tools}</div>}
        </header>

        <div ref={area} className="relative mt-[1.4rem] min-h-0 flex-1">
          {measured && wait && <Waiting people={waiting} grid={wait} host={host} />}
          {measured && (
            <ul className="absolute inset-y-0 right-0" style={{ left: wait ? rem(wait.w + SIDE_GAP) : 0 }} aria-label={library ? 'Here now' : solo ? 'Pieces' : 'Teams'}>
              {teams.map((t, i) => (
                <TeamCard key={t.key} team={t} size={size} outfit={outfit} grid={grid} at={i} host={host} library={library} />
              ))}
              {make && <MakeCard grid={grid} at={teams.length} first={!teams.length} />}
            </ul>
          )}
        </div>

        <footer className="mt-[1.2rem] flex min-h-[3.6rem] items-center justify-center">
          {library ? (
            <MinigameStrip />
          ) : ready ? (
            <p role="status" className="quest-pop font-heading rounded-full bg-[#ffd36a] px-[2.4rem] py-[0.5rem] text-[2.4rem] font-bold text-[#2a1600] shadow-[0_0.4rem_0_rgb(80_40_0/0.45)]">
              Everyone’s ready!
            </p>
          ) : (
            <p className="rounded-full bg-[#1b0f36]/70 px-[2rem] py-[0.4rem] text-[1.7rem] text-white/85 ring-1 ring-white/15">Starting soon</p>
          )}
        </footer>
      </div>
    </MomentFrame>
  );
}

/** The room's code, big, for anyone still to join. */
export function JoinCode({ code, joinAt }: { code: string; joinAt: string }) {
  return (
    <div className="flex shrink-0 flex-col items-center rounded-[1.8rem] bg-[#1b0f36]/80 px-[2.2rem] pt-[0.8rem] pb-[1rem] text-center ring-1 ring-white/20">
      <span className="text-[1.4rem] text-white/80">Join at {joinAt}</span>
      <span className="font-heading text-[5.6rem] leading-none font-bold tracking-[0.18em] text-[#ffd36a]">{code}</span>
    </div>
  );
}

/** A name, with the crown before it if they're the host (the only place the TV marks the host). */
function Name({ name, isHost, className, style }: { name: string; isHost: boolean; className?: string; style?: CSSProperties }) {
  return (
    <span className={cn('flex max-w-full min-w-0 items-center justify-center gap-[0.2em] leading-[1.15] font-semibold text-white', className)} style={style}>
      {isHost && <Crown className="size-[1em] shrink-0 fill-[#ffd36a] text-[#a8670e]" strokeWidth={1.6} aria-label="Host" />}
      <span className="min-w-0 truncate">{name}</span>
    </span>
  );
}

function Waiting({ people: now, grid, host }: { people: Person[]; grid: ReturnType<typeof waitingGrid>; host: string }) {
  const people = useLeaving(now);
  return (
    <aside
      className="quest-card-in absolute top-1/2 left-0 flex -translate-y-1/2 flex-col rounded-[2rem] bg-[#1b0f36]/65 ring-1 ring-white/15 transition-[width,height] duration-500"
      style={{ width: rem(grid.w), height: rem(grid.h), padding: rem(WAITING.pad) }}
    >
      <h3 className="font-heading shrink-0 truncate leading-none font-bold text-white/90" style={{ height: rem(WAITING.head), fontSize: rem(Math.min(1.7, (grid.w - WAITING.pad * 2) / 9.6)) }}>
        Not on a team yet
      </h3>
      <ul
        className="grid min-h-0 flex-1 content-center justify-center"
        style={{
          gridTemplateColumns: `repeat(${grid.cols}, ${rem(grid.chipW)})`,
          columnGap: rem(WAITING.gx),
          rowGap: rem(WAITING.gy),
        }}
      >
        {people.map((p) => (
          <li key={p.key} className={cn('flex min-w-0 flex-col items-center gap-[0.25rem]', p.leaving ? 'quest-face-out' : 'quest-face-in')}>
            <Portrait name={p.name} picture={p.picture} color="rgb(255 255 255 / 0.4)" className="[--ring:0.18rem]" style={{ width: rem(grid.face), height: rem(grid.face) }} />
            <Name name={p.name} isHost={p.key === host} style={{ fontSize: rem(grid.name) }} />
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** Where card `at` stands and how big it is. */
function spot(grid: PickGrid, at: number): CSSProperties {
  const s = grid.spots[at] ?? grid.spots[grid.spots.length - 1] ?? { x: 0, y: 0 };
  return {
    left: rem(s.x),
    top: rem(s.y),
    width: rem(grid.w),
    height: rem(grid.h),
  };
}

/** The card frame every card shares: placed by the grid, gliding to a new spot as the grid changes. */
const CARD = 'quest-pick-card absolute isolate overflow-hidden rounded-[1.8rem] bg-[#1b0f36]/75 ring-1 ring-white/15';

function MakeCard({ grid, at, first }: { grid: PickGrid; at: number; first: boolean }) {
  const p = grid.parts;
  const icon = Math.min(p.hero * 0.5, grid.h * 0.32, 6);
  return (
    <li className={cn(CARD, 'quest-card-in flex flex-col items-center justify-center bg-white/5 text-center text-white/75 ring-0')} style={spot(grid, at)}>
      <span className="absolute inset-0 rounded-[1.8rem] border-[0.25rem] border-dashed border-white/35" aria-hidden />
      <span className="flex items-center justify-center rounded-full bg-white/10" style={{ width: rem(icon * 1.5), height: rem(icon * 1.5) }}>
        <Plus style={{ width: rem(icon), height: rem(icon) }} aria-hidden />
      </span>
      <span className="font-heading mt-[0.6em] px-[1rem] leading-tight font-bold text-balance" style={{ fontSize: rem(Math.min(2.2, Math.max(1.3, grid.w / 10))) }}>
        {first ? 'Make the first team' : 'Make another team'}
      </span>
    </li>
  );
}

function TeamCard({
  team,
  size,
  outfit,
  grid,
  at,
  host,
  library,
}: {
  team: PickTeam & { leaving?: boolean };
  size: number;
  outfit: PieceOutfit;
  grid: PickGrid;
  at: number;
  host: string;
  library: boolean;
}) {
  const p = grid.parts;
  const color = team.color ?? NO_COLOR;
  const set = !!(team.token && team.color);
  const maker = team.people[0];
  const people = useLeaving(team.people);
  const here = people.filter((x) => !x.leaving).length;
  const slots = Math.max(size + (people.length - here), people.length);
  const label = `${team.people.map((x) => x.name).join(' and ')}: ${team.colorName ? `${team.colorName.toLowerCase()} ` : ''}${team.token ? TOKEN_NAMES[team.token].toLowerCase() : 'no piece yet'}`;

  const status = (
    <p
      className={cn(
        'flex max-w-full shrink-0 items-center justify-center gap-[0.4em] rounded-full px-[0.9em] font-semibold whitespace-nowrap',
        set ? 'quest-pop bg-white text-[#1b0f36]' : 'bg-white/12 text-white/85',
      )}
      style={{ height: rem(p.status), fontSize: rem(p.status * 0.52) }}
    >
      {library && team.token && <TokenChip token={team.token} color={color} className="-ml-[0.5em] size-[1.7em]" />}
      {set ? (
        <>{!library && <Check className="size-[1.2em] shrink-0" aria-hidden />} Ready!</>
      ) : (
        <span className="truncate">{maker && !library && size > 1 ? `${maker.name} is picking…` : 'Picking…'}</span>
      )}
    </p>
  );

  let hero: ReactNode;
  if (library) {
    const q = people[0];
    hero = q ? (
      <span key={q.key} className="quest-face-in inline-flex">
        <Portrait name={q.name} picture={q.picture} color={color} className="[--ring:0.3rem]" style={{ width: rem(p.hero), height: rem(p.hero) }} />
      </span>
    ) : null;
  } else
    hero = team.token ? (
      <span key={`${team.token}-${team.color ?? ''}`} className="quest-token-in inline-flex" style={{ height: rem(p.hero) }}>
        <Token token={team.token} color={color} outfit={outfit} name={label} className="h-full w-auto" />
      </span>
    ) : (
      <span
        className="quest-pick-bob font-heading flex items-center justify-center rounded-full border-[0.3rem] border-dashed border-white/45 font-bold text-white/70"
        style={{
          width: rem(p.hero * 0.62),
          height: rem(p.hero * 0.62),
          fontSize: rem(p.hero * 0.34),
        }}
        aria-label={`${label}`}
      >
        ?
      </span>
    );

  const faces = library ? (
    <Name name={people[0]?.name ?? ''} isHost={people[0]?.key === host} className="font-heading font-bold" style={{ fontSize: rem(p.name), maxWidth: rem(p.chipW) }} />
  ) : (
    <ul
      className="grid shrink-0 justify-center"
      style={{
        gridTemplateColumns: `repeat(${p.perRow}, ${rem(p.chipW)})`,
        rowGap: rem(p.rowGap),
      }}
      aria-label="On this team"
    >
      {Array.from({ length: slots }, (_, i) => {
        const q = people[i];
        return q ? (
          <li key={q.key} className={cn('flex min-w-0 flex-col items-center gap-[0.25rem]', q.leaving ? 'quest-face-out' : 'quest-face-in')}>
            <Portrait name={q.name} picture={q.picture} color={color} className="[--ring:0.2rem]" style={{ width: rem(p.face), height: rem(p.face) }} />
            <Name name={q.name} isHost={q.key === host} style={{ fontSize: rem(p.name), maxWidth: rem(p.chipW) }} />
          </li>
        ) : (
          <li key={`slot-${i}`} className="flex flex-col items-center gap-[0.25rem]" aria-label="Room for one more">
            <span className="shrink-0 rounded-full border-[0.2rem] border-dashed border-white/35" style={{ width: rem(p.face), height: rem(p.face) }} />
            <span style={{ height: rem(p.name * 1.15) }} />
          </li>
        );
      })}
    </ul>
  );

  return (
    <li className={cn(CARD, team.leaving ? 'quest-card-out' : 'quest-card-in', set && 'quest-pick-set quest-pick-pulse')} style={{ ...spot(grid, at), '--who': color } as Vars} aria-label={label}>
      <span className="quest-pick-glow absolute inset-0 -z-10" aria-hidden />
      <Inside shape={grid.shape} parts={p} hero={hero} people={faces} status={status} />
    </li>
  );
}

/** A card's insides: the hero over its people and pill (tall), or beside them (wide). */
function Inside({ shape, parts: p, hero, people, status }: { shape: CardShape; parts: CardParts; hero: ReactNode; people: ReactNode; status: ReactNode }) {
  if (shape === 'tall')
    return (
      <div className="flex h-full flex-col items-center" style={{ padding: rem(p.pad), gap: rem(p.gap) }}>
        <div className="flex shrink-0 items-end justify-center" style={{ height: rem(p.heroH), width: '100%' }}>
          {hero}
        </div>
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center">{people}</div>
        {status}
      </div>
    );
  return (
    <div className="flex h-full items-center justify-center" style={{ padding: rem(p.pad), gap: rem(p.gap * 1.5) }}>
      <div className="flex shrink-0 items-center justify-center self-stretch" style={{ width: rem(p.heroW) }}>
        {hero}
      </div>
      <div className="flex h-full min-w-0 shrink-0 flex-col items-center justify-center" style={{ gap: rem(p.gap), width: rem(p.peopleW) }}>
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center">{people}</div>
        {status}
      </div>
    </div>
  );
}

/** The Library's minigames going by along the bottom, as its list will show them (`.party-marquee`). */
function MinigameStrip() {
  const tiles = (copy: number) =>
    MINIGAME_IDS.map((id) => {
      const Icon = minigameIcon(id);
      return (
        <li
          key={`${copy}-${id}`}
          aria-hidden={copy > 0 || undefined}
          className="flex shrink-0 items-center gap-[0.7rem] rounded-full bg-[#1b0f36]/75 py-[0.3rem] pr-[1.3rem] pl-[0.3rem] ring-1 ring-white/15"
        >
          <span className="flex size-[3rem] shrink-0 items-center justify-center rounded-full bg-[linear-gradient(160deg,#ffe08a,#f2963a_60%,#cf4a2c)] text-[#2b1546] [&_svg]:size-[2rem]">
            <Icon />
          </span>
          <span className="font-heading text-[1.5rem] font-bold whitespace-nowrap text-white">{MINIGAMES[id].name}</span>
        </li>
      );
    });
  return (
    <div className="party-marquee-mask w-full overflow-hidden" aria-label={`${MINIGAME_IDS.length} minigames to try`}>
      <ul className="party-marquee flex w-max gap-4">
        {tiles(0)}
        {tiles(1)}
      </ul>
    </div>
  );
}
