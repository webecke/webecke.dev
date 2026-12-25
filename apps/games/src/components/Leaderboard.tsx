/**
 * The parts every game's leaderboards are made of (the bird games, Waddles and Birdle, call
 * theirs "leader birds" on the page; the rest say leaderboard): the page's header and
 * tabs, the sign-in prompt, the short board beside or under a game, and the list itself.
 * Names and pictures come from usePeople(), as boards hold account ids only.
 *
 * When a level ends, its drawer shows the top 3 on that level's board, you, and a button to
 * the whole board (`DrawerLeaderboard`).
 *
 * Each game says what its board shows (`show`), what to say when it's empty, and how to
 * load it (sending anything waiting on the phone first): Waddles in
 * games/waddle/LeaderboardPage.tsx, Birdle in games/birdle/Leaderboard.tsx and the arcade
 * games in games/arcade/Leaderboard.tsx.
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Avatar, Button, cn } from '@webecke/ui';
import { ArrowLeft, ChevronRight, LoaderCircle, Trophy } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { boardRows, type Leaderboard, type RankedEntry } from '../../shared/boards';
import { Link, navigate } from '../router';

/** A leaderboard page's top line: back to the game, the title, and a trophy. */
export function LeaderboardHeader({ title, back, backLabel }: { title: ReactNode; back: string; backLabel: string }) {
  return (
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="icon" aria-label={backLabel} onClick={() => navigate(back)}>
        <ArrowLeft />
      </Button>
      <h2 className="flex-1 text-2xl font-bold">{title}</h2>
      <Trophy className="size-6 shrink-0 text-[#f59e0b]" aria-hidden />
    </div>
  );
}

/** The boards a game has, as tabs; each is its own page. `label` names them for screen readers. */
export function BoardTabs({ tabs, current, label = 'Leaderboards' }: { tabs: readonly { id: string; label: string; href: string }[]; current: string; label?: string }) {
  return (
    <nav className="bg-muted grid auto-cols-fr grid-flow-col gap-1 rounded-lg p-1" aria-label={label}>
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={current === t.id ? 'page' : undefined}
          className={cn(
            'focus-visible:ring-ring flex h-11 items-center justify-center rounded-md font-semibold focus-visible:ring-2 focus-visible:outline-none',
            current === t.id ? 'bg-primary text-primary-foreground shadow-card' : 'text-foreground',
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Shows `children` to someone signed in, `prompt` to anyone else, and a spinner until it's known. */
export function SignedIn({ prompt, children }: { prompt: ReactNode; children: ReactNode }) {
  const { user, loading } = useUser();
  if (loading) return <Loading />;
  return user ? children : prompt;
}

/**
 * Asks to sign in. On a leaderboard page it's big, with the game's art if it has some;
 * `small` is for a board beside or under a game.
 */
export function SignInPrompt({ children, art, small }: { children: ReactNode; art?: ReactNode; small?: boolean }) {
  const { login } = useUser();
  const button = (
    <Button variant={small ? 'outline' : 'default'} size={small ? 'sm' : 'default'} onClick={() => login()}>
      <Trophy /> Sign in
    </Button>
  );
  if (art && !small) {
    return (
      <div className="flex flex-col items-center gap-4 py-4 text-center">
        {art}
        <p>{children}</p>
        {button}
      </div>
    );
  }
  return (
    <div className={cn('bg-card shadow-card flex flex-col items-center gap-3 rounded-xl border text-center', small ? 'p-4' : 'p-6')}>
      <p className={cn(small && 'text-muted-foreground text-sm')}>{children}</p>
      {button}
    </div>
  );
}

/** A leaderboard beside or under a game: a heading, a link to the whole page, and the board for anyone signed in. */
export function LeaderboardSection({ title, href, linkLabel = 'All leaderboards', signIn, children }: { title: string; href: string; linkLabel?: string; signIn: ReactNode; children: ReactNode }) {
  return (
    <section className="flex w-full flex-col gap-3" aria-label={title}>
      <div className="flex items-center gap-2">
        <Trophy className="size-5 shrink-0 text-[#f59e0b]" aria-hidden />
        <h3 className="min-w-0 flex-1 text-lg font-bold">{title}</h3>
        <Link href={href} className="text-primary -my-2 flex min-h-11 shrink-0 items-center text-sm font-semibold underline-offset-4 hover:underline">
          {linkLabel}
        </Link>
      </div>
      <SignedIn prompt={<SignInPrompt small>{signIn}</SignInPrompt>}>{children}</SignedIn>
    </section>
  );
}

/** How many people the drawer at the end of a level shows, before you. */
export const DRAWER_TOP = 3;

/**
 * In the drawer that opens when a level ends: the level's board, its top 3 and then you if
 * you're further down (`children`: the game's BoardList with `limit={DRAWER_TOP}` and
 * `dense`), with a button to the whole board beside its heading, where it stays in sight
 * on a short phone. Anyone signed out is asked to sign in instead of the list.
 */
export function DrawerLeaderboard({
  title,
  href,
  buttonLabel = 'See all',
  buttonFor = 'the full leaderboard',
  note,
  signIn,
  children,
}: {
  title: string;
  /** A short line under the title, e.g. which runs the board counts. */
  note?: ReactNode;
  href: string;
  buttonLabel?: string;
  /** What the button opens, for screen readers: "See all" alone says too little. */
  buttonFor?: string;
  signIn: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex w-full flex-col gap-2" aria-label={title}>
      <div className="flex items-center gap-2">
        <Trophy className="size-5 shrink-0 text-[#f59e0b]" aria-hidden />
        <div className="flex min-w-0 flex-1 flex-col leading-tight">
          <h3 className="truncate text-base font-bold">{title}</h3>
          {note && <p className="text-muted-foreground truncate text-xs">{note}</p>}
        </div>
        <Button variant="outline" className="h-11 shrink-0 px-3" aria-label={`${buttonLabel}: ${buttonFor}`} onClick={() => navigate(href)}>
          {buttonLabel} <ChevronRight />
        </Button>
      </div>
      <SignedIn prompt={<SignInPrompt small>{signIn}</SignInPrompt>}>{children}</SignedIn>
    </section>
  );
}

/** What a row shows on the right (`value`, and `detail` under it) and under the name (`note`). */
export interface RowShows {
  value: ReactNode;
  detail?: ReactNode;
  note?: ReactNode;
}

/**
 * A board: the top, then you below a dashed line if you're further down. It loads with
 * `load` whenever `board` (the board's name) changes, and again when `refresh` goes up;
 * while it reloads the same board, the old one stays up. `limit` shows fewer than the
 * server sent, for a short board beside a game; `compact` hides pictures there on wide
 * screens, where the column is narrow. `dense` makes the rows shorter, for the drawer at
 * the end of a level, so its buttons still fit on a phone.
 */
export function BoardList<E extends RankedEntry>({
  board,
  load,
  refresh = 0,
  limit,
  compact,
  dense,
  empty,
  show,
}: {
  board: string;
  load: () => Promise<Leaderboard<E>>;
  refresh?: number;
  limit?: number;
  compact?: boolean;
  dense?: boolean;
  empty: ReactNode;
  show: (entry: E) => RowShows;
}) {
  const { data, error } = useBoard(board, load, refresh);
  const { rows, top } = data ? boardRows(data, limit) : { rows: [], top: 0 };
  const { people } = usePeople(rows.map((r) => r.userId));

  if (error) return <p className="text-destructive text-center">{error}</p>;
  if (!data) return <Loading />;
  if (rows.length === 0) return empty;
  return (
    <ol className={cn('flex flex-col', dense ? 'gap-1.5' : 'gap-2')}>
      {rows.map((row, i) => (
        <LeaderRow
          key={`${row.userId}:${row.rank}`}
          rank={row.rank}
          name={people[row.userId]?.name ?? 'Someone'}
          picture={people[row.userId]?.picture}
          me={row.userId === data.me?.userId}
          gap={i === top && i > 0}
          compact={compact}
          dense={dense}
          {...show(row)}
        />
      ))}
    </ol>
  );
}

/** Loads a board, keeping which board it is, so a new board never shows the last one's rows. */
function useBoard<B>(board: string, load: () => Promise<B>, refresh: number): { data: B | null; error: string | null } {
  const [got, setGot] = useState<{ board: string; data?: B; error?: string } | null>(null);
  const loader = useRef(load);
  loader.current = load;
  useEffect(() => {
    let live = true;
    loader.current().then(
      (data) => live && setGot({ board, data }),
      (e: Error) => live && setGot({ board, error: e.message }),
    );
    return () => {
      live = false;
    };
  }, [board, refresh]);
  const mine = got?.board === board ? got : null;
  return { data: mine?.data ?? null, error: mine?.error ?? null };
}

/** Gold, silver and bronze for the top three. */
const MEDAL = ['bg-[#f5c542] text-[#3d2e00]', 'bg-[#cfd8e3] text-[#1f2a37]', 'bg-[#e3a272] text-[#3b1d06]'];

function LeaderRow({ rank, name, picture, me, gap, compact, dense, value, detail, note }: { rank: number; name: string; picture?: string | null; me: boolean; gap: boolean; compact?: boolean; dense?: boolean } & RowShows) {
  return (
    <li className={cn(gap && (dense ? 'mt-1.5 border-t border-dashed pt-3' : 'mt-3 border-t border-dashed pt-3'))}>
      <div className={cn('shadow-card flex items-center rounded-xl border px-3', dense ? 'gap-2.5 py-1.5' : 'gap-3 py-2', me ? 'bg-highlight text-highlight-foreground border-transparent' : 'bg-card')}>
        <span className={cn('flex shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums', dense ? 'size-7' : 'size-8', MEDAL[rank - 1] ?? 'bg-muted')}>{rank}</span>
        <Avatar name={name} src={picture} className={cn(dense ? 'size-8' : 'size-9', compact && 'md:hidden')} />
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate font-medium">
            {name}
            {me && <span className="font-normal opacity-70"> (you)</span>}
          </span>
          {note && <span className="text-xs font-medium opacity-70">{note}</span>}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5 leading-tight">
          <span className="font-semibold tabular-nums">{value}</span>
          {typeof detail === 'string' ? <span className="text-xs tabular-nums opacity-70">{detail}</span> : detail}
        </span>
      </div>
    </li>
  );
}

/** What an empty board says, under the game's art if it has some. */
export function EmptyBoard({ art, children }: { art?: ReactNode; children: ReactNode }) {
  return (
    <div className="text-muted-foreground flex flex-col items-center gap-2 py-6 text-center">
      {art}
      <p>{children}</p>
    </div>
  );
}

export function Loading() {
  return (
    <p className="text-muted-foreground flex items-center justify-center gap-2 py-6">
      <LoaderCircle className="size-5 animate-spin" /> Loading…
    </p>
  );
}
