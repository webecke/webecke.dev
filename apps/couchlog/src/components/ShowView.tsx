/** One show on the couch: the progress ring, what's up next, its Watch Plan, and every season's episodes. */
import { Badge, Button, cn } from '@webecke/ui';
import { Check, ChevronRight, Palette, Pencil, Play, Undo2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { code, epTitle, seasonLabel, stats, watchedSet, type Ep, type Stats } from '../../shared/progress';
import { PALETTE, type CouchShow } from '../../shared/types';
import { PlanCard } from './PlanCard';
import { Poster, showPoster } from './Poster';
import { TapAgain } from './TapAgain';

export interface ShowViewProps {
  cs: CouchShow;
  isCurrent: boolean;
  isOwner: boolean;
  /** Other shows on the couch that aren't finished, for "what's next?" */
  nextChoices: CouchShow[];
  lastAction: (Ep & { showId: string }) | null;
  open: Set<number>;
  onToggleSeason: (si: number) => void;
  onEpisode: (ep: Ep, watched: boolean) => void;
  onSeason: (si: number, watched: boolean) => void;
  onWatchNext: () => void;
  onUndo: () => void;
  onMakeCurrent: (showId: string) => void;
  onColor: (color: string) => void;
  onEditShow: () => void;
  onRemove: () => void;
  plan: Parameters<typeof PlanCard>[0]['actions'];
  /** Shown under the show's card (the Slick theme's ratings). */
  extra?: ReactNode;
}

function Ring({ st }: { st: Stats }) {
  const r = 52;
  const C = 2 * Math.PI * r;
  const off = C * (1 - (st.total ? st.watched / st.total : 0));
  return (
    <div className="cl-ring relative size-26 shrink-0 sm:size-33">
      <svg viewBox="0 0 120 120" aria-hidden="true" className="size-full">
        <circle className="track" cx="60" cy="60" r={r} fill="none" strokeWidth="14" />
        <circle className="bar" cx="60" cy="60" r={r} fill="none" strokeWidth="14" strokeLinecap="round" strokeDasharray={C.toFixed(1)} strokeDashoffset={off.toFixed(1)} />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <b className="font-heading text-2xl leading-none font-bold sm:text-3xl">{st.pct}%</b>
        <small className="text-muted-foreground mt-1 text-xs tabular-nums">
          {st.watched}/{st.total}
        </small>
      </div>
    </div>
  );
}

export function ShowView(p: ShowViewProps) {
  const { cs } = p;
  const show = cs.show;
  const st = stats(show, cs.watched);
  const [colors, setColors] = useState(false);
  const left = st.total - st.watched;
  const last = p.lastAction?.showId === show.id ? p.lastAction : null;
  const canUndo = !!last && watchedSet(cs.watched, last.si).has(last.e);

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label={`${show.title} progress`}
        className="cl-hero cl-card bg-card shadow-card relative grid gap-4 overflow-hidden rounded-xl border p-4 pt-6 sm:grid-cols-[auto_1fr] sm:gap-x-6 sm:p-6 sm:pt-7"
      >
        <div className="flex items-center gap-4 sm:contents">
          <Ring st={st} />
          <div className="flex min-w-0 flex-1 items-start gap-3 self-center sm:gap-5">
            <div className="min-w-0 flex-1">
              {p.isCurrent && (
                <p className="text-show mb-1 flex items-center gap-1 text-xs font-bold tracking-wider uppercase">
                  <Play className="size-3 fill-current" aria-hidden /> Now watching
                </p>
              )}
              <h2 className="text-show text-3xl leading-tight font-bold text-balance break-words sm:text-4xl">{show.title}</h2>
              <p className="text-muted-foreground mt-1 text-sm tabular-nums">
                {st.watched} of {st.total} episodes · {st.done} of {show.seasons.length} seasons done
                {left && st.watched ? ` · ${left} to go` : ''}
              </p>
            </div>
            <Poster src={showPoster(show.poster)} title={show.title} size="lg" />
          </div>
        </div>

        <div className="bg-muted flex flex-wrap items-center gap-3 rounded-lg p-3 sm:col-span-2 sm:p-4">
          {st.next ? (
            <>
              <div className="min-w-0 flex-[1_1_12rem]">
                <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">Up next · {code(show, st.next)}</p>
                <p className="text-lg leading-snug font-bold">{epTitle(show, st.next) || `Episode ${st.next.e}`}</p>
              </div>
              <Button className="bg-show text-on-show hover:bg-show/90 w-full sm:w-auto" onClick={p.onWatchNext}>
                <Check strokeWidth={3} /> We watched it
              </Button>
            </>
          ) : (
            <div className="min-w-0 flex-1">
              <p className="font-heading text-show text-xl font-bold">You finished the whole show!</p>
              {p.nextChoices.length > 0 && (
                <div className="mt-2 flex flex-col gap-2">
                  <p className="text-muted-foreground text-sm">What's next?</p>
                  <div className="flex flex-wrap gap-2">
                    {p.nextChoices.slice(0, 4).map((c) => (
                      <Button key={c.show.id} variant="outline" onClick={() => p.onMakeCurrent(c.show.id)}>
                        <Play className="size-3.5" /> {c.show.title}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          {canUndo && last && (
            <Button variant="outline" onClick={p.onUndo} className="bg-card">
              <Undo2 /> Undo {code(show, last)}
            </Button>
          )}
        </div>
        {!p.isCurrent && st.next && (
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <Button variant="secondary" onClick={() => p.onMakeCurrent(show.id)} className="w-full sm:w-auto">
              <Play /> Watch this one now
            </Button>
            <span className="text-muted-foreground text-sm">Makes it the couch's current show, for everyone.</span>
          </div>
        )}
      </section>

      {p.extra}

      <PlanCard cs={cs} st={st} actions={p.plan} />

      <section aria-label="Seasons" className="flex flex-col gap-2.5">
        {show.seasons.map((s, si) => {
          const per = st.per[si]!;
          const set = watchedSet(cs.watched, si);
          const open = p.open.has(si);
          const complete = per.n > 0 && per.w === per.n;
          return (
            <div key={si} className="cl-card bg-card shadow-card overflow-hidden rounded-xl border">
              <button type="button" className="grid min-h-14 w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 px-4 py-3 text-left" aria-expanded={open} onClick={() => p.onToggleSeason(si)}>
                <span className="flex items-center gap-2 font-bold">
                  <ChevronRight className={cn('text-muted-foreground size-4 transition-transform', open && 'rotate-90')} aria-hidden />
                  {seasonLabel(show, si)}
                  {complete && <Badge className="bg-brand-accent text-brand-accent-foreground border-0">Done</Badge>}
                </span>
                <span className="text-muted-foreground text-sm tabular-nums">
                  {per.w} / {per.n}
                </span>
                <span className="cl-bar bg-muted col-span-2 h-2 overflow-hidden rounded-full">
                  <span className="bg-show block h-full rounded-full" style={{ width: `${per.n ? (per.w / per.n) * 100 : 0}%` }} />
                </span>
              </button>
              {open && (
                <div className="flex flex-col gap-3 px-4 pb-4">
                  <div className="cl-tiles">
                    {s.episodes.map((t, i) => {
                      const e = i + 1;
                      const isW = set.has(e);
                      const isNext = st.next?.si === si && st.next.e === e;
                      return (
                        <button
                          key={e}
                          type="button"
                          className={cn('cl-tile', isW && 'w', isNext && 'next-up')}
                          aria-pressed={isW}
                          aria-label={`${code(show, { si, e })}${t ? ': ' + t : ''}, ${isW ? 'watched' : 'not watched'}`}
                          title={t || `Episode ${e}`}
                          onClick={() => p.onEpisode({ si, e }, !isW)}
                        >
                          {e}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted-foreground text-sm">Tap an episode to mark or unmark it.</span>
                    <Button variant="outline" onClick={() => p.onSeason(si, !complete)}>
                      {complete ? 'Clear season' : 'Mark whole season'}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </section>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => setColors((c) => !c)} aria-expanded={colors}>
            <Palette /> Color
          </Button>
          {show.canEdit && (
            <Button variant="ghost" onClick={p.onEditShow}>
              <Pencil /> Edit episodes
            </Button>
          )}
          {p.isOwner && <TapAgain className="ml-auto" label={`Remove from couch`} armedLabel={`Tap again to remove ${show.title}`} onConfirm={p.onRemove} />}
        </div>
        {colors && (
          <ColorPicker
            value={cs.color}
            onChange={(c) => {
              p.onColor(c);
              setColors(false);
            }}
          />
        )}
      </div>
    </div>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Show color" className="flex flex-wrap gap-2.5">
      {PALETTE.map((c, i) => (
        <button
          key={c.c}
          type="button"
          role="radio"
          aria-checked={value === c.c}
          aria-label={`Color ${i + 1}`}
          onClick={() => onChange(c.c)}
          className="grid size-11 place-items-center rounded-full border-[3px] border-transparent aria-checked:border-current"
          style={{ background: c.c, color: c.on }}
        >
          {value === c.c && <Check className="size-5" strokeWidth={3} />}
        </button>
      ))}
    </div>
  );
}
