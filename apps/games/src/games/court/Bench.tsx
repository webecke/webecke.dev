/**
 * What the phones and the TV both show: a case (its prompt and two exhibits, to vote on
 * or with the verdict), closing arguments' answers and results, and the standings. Sized
 * in rem, so on a TV (`data-tv` on <html>) everything grows with the screen.
 */
import { Avatar, cn } from '@webecke/ui';
import { Check, Crown, Minus, Plus, Users } from 'lucide-react';
import type { CaseView, ClosingView, PlayerView } from '../../../shared/court/online';
import { CLOSING_VOTES } from '../../../shared/court/online';
import { Stamp } from './art';
import { EXHIBITS, Face, pts, sideClass } from './parts';

export type Who = (key: string) => PlayerView | undefined;

/** One case: the prompt, then Exhibit A and Exhibit B, to vote on or decided. */
export function CaseBoard({ c, who, onVote, big }: { c: CaseView; who: Who; onVote?: (side: 0 | 1) => void; big?: boolean }) {
  const v = c.verdict;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
          Case {c.index + 1} of {c.of}
        </p>
        <p className={cn('font-heading leading-tight font-bold text-balance', big ? 'text-5xl' : 'text-2xl sm:text-3xl')}>{c.prompt}</p>
      </div>
      {v?.mistrial && (
        <div className="flex justify-center">
          <Stamp>Mistrial!</Stamp>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {([0, 1] as const).map((side) => {
          const author = v ? who(v.keys[side]) : undefined;
          const voters = v ? v.jury[side].map(who).filter((p): p is PlayerView => !!p) : [];
          const picked = c.vote === side;
          const won = v && !v.mistrial && v.points[side] > v.points[1 - side]!;
          const body = (
            <>
              <span className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-(--side) px-2.5 py-0.5 text-xs font-bold tracking-widest text-white uppercase">Exhibit {EXHIBITS[side]}</span>
                {c.yours === side && <span className="text-muted-foreground text-xs font-semibold">Yours</span>}
                {picked && !v && (
                  <span className="flex items-center gap-1 text-sm font-semibold text-(--side)">
                    <Check className="size-4" /> Your vote
                  </span>
                )}
              </span>
              <span className={cn('font-semibold text-balance break-words', big ? 'text-4xl' : 'text-xl', c.answers[side] === null && 'text-muted-foreground italic')}>
                {c.answers[side] ?? 'No answer: a no-show'}
              </span>
              {v && (
                <span className="flex flex-col gap-2">
                  {v.closed === side && <Stamp className="self-start">Case closed!</Stamp>}
                  <span className="flex items-center gap-2">
                    {author && <Face p={author} className="size-8" />}
                    <span className="min-w-0 flex-1 truncate font-semibold">{author?.name ?? 'Someone'}</span>
                    <span className={cn('font-heading text-xl font-bold tabular-nums', won ? 'text-(--side)' : 'text-muted-foreground')}>+{pts(v.points[side])}</span>
                  </span>
                  {v.fifth[side] && <span className="text-muted-foreground text-sm">Pleaded the Fifth: Judge Roo wrote this one, for half points.</span>}
                  {(voters.length > 0 || v.gallery[side] > 0) && (
                    <span className="flex flex-wrap items-center gap-1.5" aria-label={`Votes: ${voters.map((p) => p.name).join(', ')}${v.gallery[side] ? `, and ${v.gallery[side]} from the gallery` : ''}`}>
                      {voters.map((p) => (
                        <Avatar key={p.key} name={p.name} src={p.picture} className="size-7" />
                      ))}
                      {v.gallery[side] > 0 && (
                        <span className="text-muted-foreground flex items-center gap-1 text-sm">
                          <Users className="size-4" /> +{v.gallery[side]}
                        </span>
                      )}
                    </span>
                  )}
                  {v.noShow && c.answers[side] !== null && <span className="text-muted-foreground text-sm">The other side didn’t show: a win by default.</span>}
                </span>
              )}
            </>
          );
          const cls = cn(
            sideClass(side),
            'bg-card flex min-h-28 flex-col gap-3 rounded-2xl border-2 text-left transition', big ? 'p-6' : 'p-4',
            picked || won ? 'border-(--side) ring-2 ring-(--side)/40' : 'border-border',
          );
          return onVote ? (
            <button key={side} type="button" onClick={() => onVote(side)} aria-pressed={picked} className={cn(cls, 'focus-visible:ring-ring hover:border-(--side) focus-visible:ring-2 focus-visible:outline-none active:scale-[0.99]')}>
              {body}
            </button>
          ) : (
            <div key={side} className={cls}>
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Closing arguments while the jury votes: every answer, with steppers for your three votes. */
export function ClosingVote({ c, onVotes, big }: { c: ClosingView; onVotes?: (votes: number[]) => void; big?: boolean }) {
  const left = CLOSING_VOTES - c.votes.reduce((a, b) => a + b, 0);
  const set = (i: number, delta: number) => onVotes?.(c.votes.map((v, j) => (j === i ? v + delta : v)));
  return (
    <div className="flex flex-col gap-3">
      <p className={cn('font-heading leading-tight font-bold text-balance', big ? 'text-5xl' : 'text-2xl sm:text-3xl')}>{c.prompt}</p>
      {onVotes && (
        <p className="text-muted-foreground" aria-live="polite">
          {left > 0 ? `You have ${left} ${left === 1 ? 'vote' : 'votes'} left. Give them to one answer or spread them out.` : 'All your votes are in. You can still move them until the vote closes.'}
        </p>
      )}
      <ul className={cn('grid gap-2', big ? 'grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2')}>
        {c.answers.map((a, i) => (
          <li key={i} className={cn('bg-card flex items-center gap-3 rounded-xl border p-3', (c.votes[i] ?? 0) > 0 && 'border-(--brass) ring-2 ring-(--brass)/40')}>
            <span className={cn('min-w-0 flex-1 font-semibold break-words', big ? 'text-3xl' : 'text-lg')}>{a.text}</span>
            {a.mine ? (
              <span className="text-muted-foreground text-sm">Yours</span>
            ) : onVotes ? (
              <span className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => set(i, -1)}
                  disabled={!c.votes[i]}
                  aria-label={`One vote fewer for “${a.text}”`}
                  className="hover:bg-muted focus-visible:ring-ring flex size-11 items-center justify-center rounded-full border focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40"
                >
                  <Minus className="size-4" />
                </button>
                <span className="w-6 text-center font-heading text-xl font-bold tabular-nums" aria-label={`${c.votes[i] ?? 0} votes`}>
                  {c.votes[i] ?? 0}
                </span>
                <button
                  type="button"
                  onClick={() => set(i, 1)}
                  disabled={left === 0}
                  aria-label={`One more vote for “${a.text}”`}
                  className="bg-primary text-primary-foreground focus-visible:ring-ring flex size-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40"
                >
                  <Plus className="size-4" />
                </button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Closing arguments decided: each answer with who wrote it, its votes and points, most first. */
export function ClosingResults({ c, who, big }: { c: ClosingView; who: Who; big?: boolean }) {
  const v = c.verdict;
  if (!v) return null;
  const rows = c.answers.map((a, i) => ({ text: a.text, author: who(v.keys[i]!), votes: v.votes[i]!, points: v.points[i]! })).sort((a, b) => b.votes - a.votes);
  const best = rows[0]?.votes ?? 0;
  return (
    <div className="flex flex-col gap-3">
      <p className={cn('font-heading leading-tight font-bold text-balance', big ? 'text-5xl' : 'text-2xl')}>{c.prompt}</p>
      <ul className={cn('grid gap-2', big ? 'grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2')}>
        {rows.map((r, i) => (
          <li key={i} className={cn('bg-card flex flex-col gap-2 rounded-xl border p-3', best > 0 && r.votes === best && 'border-(--brass) ring-2 ring-(--brass)/40')}>
            <span className={cn('font-semibold break-words', big ? 'text-3xl' : 'text-lg')}>{r.text}</span>
            <span className="flex items-center gap-2">
              {r.author && <Face p={r.author} className="size-7" />}
              <span className="min-w-0 flex-1 truncate">{r.author?.name ?? 'Someone'}</span>
              <span className="text-muted-foreground text-sm tabular-nums">
                {r.votes} {r.votes === 1 ? 'vote' : 'votes'}
              </span>
              <span className="font-heading font-bold tabular-nums">+{pts(r.points)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Everyone by score, with what they won this round. */
export function Standings({ players, winners, you, big }: { players: PlayerView[]; winners?: string[] | null; you?: string | null; big?: boolean }) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const top = sorted[0]?.score || 1;
  return (
    <ol className="flex flex-col gap-2 text-left">
      {sorted.map((p) => {
        const place = sorted.findIndex((q) => q.score === p.score) + 1;
        return (
          <li key={p.key} className={cn('relative isolate flex items-center gap-3 overflow-hidden rounded-xl border px-3', big ? 'min-h-16' : 'min-h-14')}>
            <span className="bg-(--brass)/15 absolute inset-y-0 left-0 -z-10" style={{ width: `${Math.max(4, (p.score / top) * 100)}%` }} aria-hidden />
            <span className="text-muted-foreground w-6 text-center font-heading font-bold tabular-nums">{place}</span>
            <Face p={p} className={big ? 'size-11' : 'size-9'} />
            <span className={cn('min-w-0 flex-1 truncate font-semibold', big && 'text-xl')}>
              {p.name}
              {p.key === you && <span className="text-muted-foreground ml-1 text-xs font-normal">(you)</span>}
            </span>
            {winners?.includes(p.key) && <Crown className="text-(--brass) size-5" aria-label="Winner" />}
            {p.gained > 0 && <span className="text-muted-foreground text-sm tabular-nums">+{pts(p.gained)}</span>}
            <span className={cn('font-heading font-bold tabular-nums', big ? 'text-2xl' : 'text-lg')}>{pts(p.score)}</span>
          </li>
        );
      })}
    </ol>
  );
}
