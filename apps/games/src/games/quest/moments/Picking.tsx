/**
 * The pick step on the TV, before round 1: every team as a card with its piece big and
 * glowing in its color, its people's faces gathering under it as they join, the people not
 * on a team yet waiting at the side, and the clock. A piece bounces in when it's picked; a
 * team with its piece and color glows "Ready!". Once everyone's set, the clock turns gold.
 */
import { cn } from '@webecke/ui';
import { Check, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { TokenId } from '../../../../shared/quest/tokens';
import type { PieceOutfit } from '../piece';
import { TOKEN_NAMES, Token } from '../tokens';
import { MomentFrame, NO_COLOR, Portrait, type Vars, type Who } from './parts';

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

export function Picking({
  teams,
  waiting,
  size,
  secondsLeft,
  ready,
  outfit,
  canMake,
  corner,
}: {
  teams: PickTeam[];
  waiting: Person[];
  /** The most on a team: 1 is solo. */
  size: number;
  secondsLeft: number;
  /** Everyone's set: it starts in `secondsLeft`. */
  ready: boolean;
  outfit: PieceOutfit;
  /** Room for another team. */
  canMake: boolean;
  /** The room's code, top right, so latecomers can still join. */
  corner?: ReactNode;
}) {
  const solo = size === 1;
  // Up to 4 cards stand in one row; 5 or 6 go 3 by 2, 7 or 8 go 4 by 2 (8 teams is the most).
  const cards = teams.length + (canMake && !solo ? 1 : 0);
  const two = cards > 4;
  return (
    <MomentFrame label={solo ? 'Pick your pieces' : 'Pick your teams'} dim>
      <div className="absolute inset-0 z-10 flex flex-col px-[3rem] pt-[2.2rem] pb-[2rem]">
        <header className="flex items-start gap-[2rem]">
          <div className="quest-title-in min-w-0 flex-1">
            <h2 className="font-heading text-[4.6rem] leading-none font-bold text-white [text-shadow:0_0.3rem_0_rgb(20_10_50/0.5)]">{solo ? 'Pick your pieces!' : 'Pick your teams!'}</h2>
            <p className="mt-[0.9rem] text-[1.9rem] leading-snug text-white/85">
              {solo
                ? 'On your phone: pick a piece and a color. No two the same.'
                : `On your phone: make a team, or join one (up to ${size}). Whoever makes a team picks its piece and color.`}
            </p>
          </div>
          <Clock seconds={secondsLeft} ready={ready} />
          {corner && <div className="shrink-0 self-center">{corner}</div>}
        </header>

        <div className={cn('mt-[1.8rem] grid min-h-0 flex-1 gap-[1.6rem]', waiting.length > 18 ? 'grid-cols-[19.5rem_1fr]' : waiting.length > 12 ? 'grid-cols-[16rem_1fr]' : waiting.length ? 'grid-cols-[13rem_1fr]' : 'grid-cols-1')}>
          {waiting.length > 0 && <Waiting people={waiting} />}
          <ul className={cn('grid min-h-0 gap-[1.4rem]', two ? (cards > 6 ? 'grid-cols-4 grid-rows-2' : 'grid-cols-3 grid-rows-2') : 'auto-cols-fr grid-flow-col')}>
            {teams.map((t) => (
              <TeamCard key={t.key} team={t} size={size} outfit={outfit} wide={two} />
            ))}
            {canMake && !solo && (
              <li className="flex flex-col items-center justify-center gap-[0.8rem] rounded-[2rem] border-[0.25rem] border-dashed border-white/35 bg-white/5 text-center text-white/75">
                <span className="flex size-[5rem] items-center justify-center rounded-full bg-white/10">
                  <Plus className="size-[3rem]" aria-hidden />
                </span>
                <span className="font-heading px-[1rem] text-[1.8rem] leading-tight font-bold">{teams.length ? 'Make another team' : 'Make the first team'}</span>
              </li>
            )}
          </ul>
        </div>

        <footer className="mt-[1.4rem] flex h-[4rem] items-center justify-center">
          {ready ? (
            <p role="status" className="quest-pop font-heading rounded-full bg-[#ffd36a] px-[2.4rem] py-[0.5rem] text-[2.4rem] font-bold text-[#2a1600] shadow-[0_0.4rem_0_rgb(80_40_0/0.45)]">
              Everyone’s ready! Starting in {secondsLeft}
            </p>
          ) : (
            <p className="rounded-full bg-[#1b0f36]/70 px-[2rem] py-[0.4rem] text-[1.7rem] text-white/85 ring-1 ring-white/15">
              {waiting.length ? `${waiting.length} still to pick a team.` : 'Waiting for pieces and colors.'} When the clock runs out, anyone left gets one.
            </p>
          )}
        </footer>
      </div>
    </MomentFrame>
  );
}

/** The step's clock, a ring emptying; gold once everyone's set. */
function Clock({ seconds, ready }: { seconds: number; ready: boolean }) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return (
    <span
      className={cn(
        'font-heading flex h-[6.4rem] min-w-[9.5rem] shrink-0 items-center justify-center rounded-full px-[1.6rem] text-[3.6rem] font-bold tabular-nums ring-[0.25rem]',
        ready ? 'bg-[#ffd36a] text-[#2a1600] ring-white/70' : seconds <= 10 ? 'bg-rose-600/85 text-white ring-white/40' : 'bg-[#1b0f36]/75 text-white ring-white/25',
      )}
      aria-label={`${seconds} seconds left`}
    >
      {m}:{String(s).padStart(2, '0')}
    </span>
  );
}

function Waiting({ people: now }: { people: Person[] }) {
  const people = useLeaving(now);
  // One column of faces and names; three across past 5; four, smaller, past 12; five past 18 (up to 24).
  const many = people.length > 5;
  const most = people.length > 12;
  const all = people.length > 18;
  return (
    <aside className="flex min-h-0 flex-col gap-[0.8rem] rounded-[2rem] bg-[#1b0f36]/65 p-[1.2rem] ring-1 ring-white/15">
      <h3 className="font-heading text-[1.6rem] leading-tight font-bold text-white/90">Not on a team yet</h3>
      <ul className={cn('grid min-h-0 content-start gap-[0.7rem] overflow-hidden p-[0.3rem]', all ? 'grid-cols-5 gap-x-[0.4rem] gap-y-[0.5rem]' : most ? 'grid-cols-4 gap-x-[0.5rem] gap-y-[0.5rem]' : many ? 'grid-cols-3' : 'grid-cols-1')}>
        {people.map((p) => (
          <li key={p.key} className={cn('flex min-w-0 items-center gap-[0.7rem]', p.leaving ? 'quest-face-out' : 'quest-face-in', many && 'flex-col gap-[0.4rem]')}>
            <Portrait name={p.name} picture={p.picture} color="rgb(255 255 255 / 0.4)" className={cn(most ? 'size-[2.4rem]' : many ? 'size-[3rem]' : 'size-[3.4rem]', '[--ring:0.2rem]')} />
            <span className={cn('min-w-0 truncate text-white', many ? 'max-w-full text-[1rem] leading-none' : 'text-[1.5rem]')}>{p.name}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function TeamCard({ team, size, outfit, wide }: { team: PickTeam; size: number; outfit: PieceOutfit; wide: boolean }) {
  const color = team.color ?? NO_COLOR;
  const set = !!(team.token && team.color);
  const maker = team.people[0];
  const people = useLeaving(team.people);
  const here = people.filter((p) => !p.leaving).length;
  const slots = Math.max(size + (people.length - here), people.length);
  // A card in a grid of many grows its piece and faces with the card (`quest-pick-w-*`, styles.css).
  const face = wide ? 'quest-pick-w-face' : slots >= 3 ? 'size-[3.7rem]' : 'size-[4.4rem]';
  // On a busy screen each face has its name under it; otherwise the team's names are the heading.
  const faces = (
    <ul
      className={cn(wide ? 'quest-pick-w-faces grid justify-center' : 'flex items-start justify-center gap-[0.6rem]')}
      // In a small card, three faces go two to a row so they stay big; one alone stays smaller than the piece.
      style={wide ? ({ '--per': Math.max(2, Math.min(slots, 2)), '--rows': Math.ceil(slots / Math.min(slots, 2)), gridTemplateColumns: `repeat(${Math.min(slots, 2)}, auto)` } as Vars) : undefined}
    >
      {Array.from({ length: slots }, (_, i) => {
        const p = people[i];
        return p ? (
          <li key={p.key} className={cn('flex min-w-0 flex-col items-center gap-[0.25rem]', p.leaving ? 'quest-face-out' : 'quest-face-in')}>
            <Portrait name={p.name} picture={p.picture} color={color} className={cn(face, '[--ring:0.2rem]')} />
            {wide && <span className="quest-pick-w-name truncate text-center leading-none font-semibold text-white">{p.name}</span>}
          </li>
        ) : (
          <li key={`slot-${i}`} className={cn('shrink-0 rounded-full border-[0.2rem] border-dashed border-white/35', face)} aria-label="Room for one more" />
        );
      })}
    </ul>
  );
  const who = team.people.map((p) => p.name).join(' & ');
  const names = (
    <p className={cn('font-heading line-clamp-2 w-full text-center leading-tight font-bold text-balance text-white', wide ? 'text-[1.5rem]' : who.length > 14 ? 'text-[1.8rem]' : 'text-[2.2rem]')}>{who || 'Nobody yet'}</p>
  );
  const status = (
    <p className={cn('flex max-w-full items-center gap-[0.5rem] truncate rounded-full px-[1rem] py-[0.15rem] font-semibold whitespace-nowrap', wide ? 'quest-pick-w-status' : 'text-[1.4rem]', set ? 'quest-pop bg-white text-[#1b0f36]' : 'bg-white/10 text-white/80')}>
      {set ? (
        <>
          <Check className="size-[1.2em] shrink-0" aria-hidden /> Ready!
        </>
      ) : maker ? (
        <span className="truncate">{maker.name} is picking…</span>
      ) : (
        'Picking…'
      )}
    </p>
  );
  const piece = team.token ? (
    <span key={`${team.token}-${team.color ?? ''}`} className="quest-token-in inline-block">
      <Token token={team.token} color={color} outfit={outfit} size={wide ? 92 : 150} name={`${team.people.map((p) => p.name).join(' and ')}: ${team.colorName ? `${team.colorName.toLowerCase()} ` : ''}${TOKEN_NAMES[team.token].toLowerCase()}`} className={wide ? 'quest-pick-w-token w-auto' : 'h-[12rem] w-auto'} />
    </span>
  ) : (
    <span className={cn('quest-pick-bob flex items-center justify-center rounded-full border-[0.3rem] border-dashed border-white/45 font-heading font-bold text-white/70', wide ? 'quest-pick-w-ask' : 'size-[9.5rem] text-[5rem]')} aria-hidden>
      ?
    </span>
  );
  const glow = <span className="quest-pick-glow absolute inset-0 -z-10" aria-hidden />;
  const card = cn('relative isolate min-h-0 overflow-hidden rounded-[2rem] bg-[#1b0f36]/72 ring-1 ring-white/15', set && 'quest-pick-set quest-pick-pulse');
  if (wide)
    return (
      <li className={cn(card, '[container-type:size]')} style={{ '--who': color } as Vars}>
        {glow}
        <div className="quest-pick-w grid h-full grid-rows-[1fr_auto] items-center">
          <div className="flex items-center justify-center">{piece}</div>
          <div className="flex min-w-0 justify-center">{faces}</div>
          <div className="col-span-2 flex justify-center">{status}</div>
        </div>
      </li>
    );
  return (
    <li className={cn(card, 'flex flex-col items-center justify-between gap-[1rem] px-[1.4rem] pt-[1.6rem] pb-[1.4rem]')} style={{ '--who': color } as Vars}>
      {glow}
      <div className="flex h-[12.5rem] shrink-0 items-center justify-center">{piece}</div>
      <div className="flex w-full min-w-0 flex-col items-center gap-[0.9rem]">
        {names}
        {faces}
        {status}
      </div>
    </li>
  );
}
