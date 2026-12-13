/**
 * Episode ratings in the Slick theme. Each person gives an episode stars right after
 * marking it (the prompt) or later from the diary; the show is known by its episodes'
 * average until the couch has watched every episode, when the show's own stars unlock.
 * Episode stars wear the theme's accent, the show's gold, so the two never look alike.
 */
import { Avatar, Button } from '@webecke/ui';
import { Lock, X } from 'lucide-react';
import { code, epTitle, stats, type Ep } from '../../shared/progress';
import type { Couch, CouchShow, Member } from '../../shared/types';
import { episodeAverage, isFinished, outOfFive } from '../lib/ratings';
import { RatingCard } from './RatingCard';
import { RateStars, Stars, starText } from './Stars';

const ratingsWord = (n: number) => `${n} ${n === 1 ? 'rating' : 'ratings'}`;

/** On a show's page: its own stars once finished, and its episodes' average always. */
export function ShowRatings({ cs, couch, members, me, onRateShow }: { cs: CouchShow; couch: Couch; members: Member[]; me: string; onRateShow: (stars: number | null) => void }) {
  const done = isFinished(cs);
  return (
    <>
      {done && <RatingCard kind="show" id={cs.show.id} title={cs.show.title} heading="Your rating for the show" ratings={couch.ratings} members={members} me={me} onRate={onRateShow} />}
      <EpisodeSummary cs={cs} couch={couch} members={members} me={me} done={done} />
    </>
  );
}

function EpisodeSummary({ cs, couch, members, me, done }: { cs: CouchShow; couch: Couch; members: Member[]; me: string; done: boolean }) {
  const all = episodeAverage(couch.episodeRatings, cs);
  const people = members.map((m) => ({ m, avg: episodeAverage(couch.episodeRatings, cs, m.userId) })).filter((p) => p.avg);
  const left = stats(cs.show, cs.watched);
  return (
    <section aria-label={`Episode ratings for ${cs.show.title}`} className="cl-card bg-card shadow-card flex flex-col gap-3 rounded-xl border p-4 sm:p-5">
      <div>
        <h3 className="text-sm font-semibold">Episode average</h3>
        {all ? (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <Stars value={all.stars} tone="episode" className="[--star:1.25rem]" />
            <span className="font-heading text-lg font-bold tabular-nums">{outOfFive(all.mean)}</span>
            <span className="text-muted-foreground text-sm">from {ratingsWord(all.count)}</span>
          </p>
        ) : (
          <p className="text-muted-foreground mt-1 text-sm">No episodes rated yet. Rate one right after you mark it, or later from the Diary.</p>
        )}
      </div>
      {people.length > 1 && (
        <ul className="flex flex-col gap-1.5 border-t pt-3">
          {people.map(({ m, avg }) => (
            <li key={m.userId} className="flex items-center gap-2.5 text-sm">
              <Avatar name={m.name} src={m.picture} className="size-6" />
              <span className="min-w-0 flex-1 truncate">{m.userId === me ? 'You' : m.name}</span>
              <Stars value={avg!.stars} tone="episode" />
              <span className="text-muted-foreground w-16 text-right text-xs tabular-nums">
                {outOfFive(avg!.mean)} · {avg!.count}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!done && (
        <p className="text-muted-foreground flex items-start gap-2 border-t pt-3 text-sm">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Stars for the whole show unlock when you've watched every episode
            {left.total > left.watched ? ` (${left.total - left.watched} to go)` : ''}.
          </span>
        </p>
      )}
    </section>
  );
}

/** After marking an episode: a card at the bottom of the screen to give it stars. */
export function RateEpisodePrompt({ cs, ep, value, onRate, onClose }: { cs: CouchShow; ep: Ep; value: number | null; onRate: (stars: number | null) => void; onClose: () => void }) {
  const title = epTitle(cs.show, ep);
  const name = `${code(cs.show, ep)}${title ? ` · ${title}` : ''}`;
  return (
    <section
      aria-label="Rate this episode"
      className="cl-card cl-rate-prompt bg-card fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom,0px))] z-10 mx-auto flex max-w-md flex-col gap-1 rounded-2xl border p-3 pl-4"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 pt-1">
          <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">✓ Watched · rate this episode</p>
          <p className="truncate font-semibold" aria-live="polite">
            {name}
            {value !== null && <span className="sr-only">, you gave it {starText(value)}</span>}
          </p>
        </div>
        <Button variant="ghost" size="icon" aria-label={value === null ? 'Skip rating' : 'Done rating'} onClick={onClose} className="-mt-1 -mr-1 shrink-0">
          <X />
        </Button>
      </div>
      <RateStars value={value} onChange={onRate} tone="episode" label={`Your rating for ${name}`} />
    </section>
  );
}
