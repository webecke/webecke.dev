/** Your stars for a show or movie, and everyone else's on the couch (the Slick theme). */
import { Avatar } from '@webecke/ui';
import type { Member, Rating } from '../../shared/types';
import { RateStars, Stars, starText } from './Stars';

/** The couch's average, rounded to the nearest half star, or null with no ratings. */
export function average(ratings: Rating[], kind: Rating['kind'], id: string): number | null {
  const mine = ratings.filter((r) => r.kind === kind && r.id === id);
  return mine.length ? Math.round(mine.reduce((n, r) => n + r.stars, 0) / mine.length) : null;
}

export function RatingCard({
  kind,
  id,
  title,
  ratings,
  members,
  me,
  onRate,
  heading = 'Your rating',
}: {
  kind: Rating['kind'];
  id: string;
  title: string;
  ratings: Rating[];
  members: Member[];
  me: string;
  onRate: (stars: number | null) => void;
  heading?: string;
}) {
  const here = ratings.filter((r) => r.kind === kind && r.id === id);
  const mine = here.find((r) => r.userId === me)?.stars ?? null;
  const others = here.filter((r) => r.userId !== me);
  const avg = average(ratings, kind, id);
  return (
    <section aria-label={`Ratings for ${title}`} className="cl-card bg-card shadow-card flex flex-col gap-3 rounded-xl border p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div>
          <h3 className="text-sm font-semibold">{heading}</h3>
          <RateStars value={mine} onChange={onRate} label={`Your rating for ${title}`} />
        </div>
        {avg !== null && here.length > 1 && (
          <div className="text-right">
            <p className="text-muted-foreground text-xs">Couch average</p>
            <p className="flex items-center gap-1.5 font-semibold tabular-nums">
              <Stars value={avg} /> <span className="sr-only">{starText(avg)}</span>
            </p>
          </div>
        )}
      </div>
      {others.length > 0 && (
        <ul className="flex flex-col gap-1.5 border-t pt-3">
          {others.map((r) => {
            const m = members.find((x) => x.userId === r.userId);
            return (
              <li key={r.userId} className="flex items-center gap-2.5 text-sm">
                <Avatar name={m?.name ?? 'Someone'} src={m?.picture} className="size-6" />
                <span className="min-w-0 flex-1 truncate">{m?.name ?? 'Someone'}</span>
                <Stars value={r.stars} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
