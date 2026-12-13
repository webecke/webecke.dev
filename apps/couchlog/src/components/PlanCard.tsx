/**
 * The Watch Plan: pick a start date and a pace or a finish date, and see which episodes
 * to watch each week or month. The rules are in shared/progress.ts.
 */
import { Button, cn, Input, Label, NativeSelect } from '@webecke/ui';
import { Check } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { DAY, fmt, fmtRange, globalIndex, isoOf, isWatched, pd, planInfo, plural, seasonLabel, shortCode, todayStr, type Ep, type Stats } from '../../shared/progress';
import type { CouchShow, Plan } from '../../shared/types';
import { validatePlan } from '../../shared/validate';
import { TapAgain } from './TapAgain';

export interface PlanActions {
  save: (plan: Plan | null) => void;
  toggle: (ep: Ep, watched: boolean) => void;
  toast: (msg: string) => void;
}

const card = 'cl-card bg-card shadow-card flex min-w-0 flex-col gap-4 rounded-xl border p-4 sm:p-5';

function EpRow({ cs, ep, onToggle }: { cs: CouchShow; ep: Ep; onToggle: PlanActions['toggle'] }) {
  const w = isWatched(cs.watched, ep);
  const t = (cs.show.seasons[ep.si]?.episodes[ep.e - 1] ?? '').trim() || `Episode ${ep.e}`;
  const c = shortCode(cs.show, ep);
  return (
    <button
      type="button"
      onClick={() => onToggle(ep, !w)}
      aria-pressed={w}
      aria-label={`${c}: ${t}, ${w ? 'watched' : 'not watched'}`}
      className="bg-card grid min-h-11 min-w-0 grid-cols-[28px_auto_minmax(0,1fr)] items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left"
    >
      <span className={cn('grid size-7 place-items-center rounded-md border-2', w ? 'bg-show border-show text-on-show' : 'border-border text-transparent')}>
        <Check className="size-4" strokeWidth={3} aria-hidden />
      </span>
      <span className="text-muted-foreground text-xs whitespace-nowrap tabular-nums">{c}</span>
      <span className={cn('truncate font-semibold', w && 'text-muted-foreground line-through')}>{t}</span>
    </button>
  );
}

export function PlanCard({ cs, st, actions }: { cs: CouchShow; st: Stats; actions: PlanActions }) {
  const [editing, setEditing] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const show = cs.show;
  const plan = cs.plan;

  if (editing) return <PlanForm cs={cs} onCancel={() => setEditing(false)} onSave={(p) => { actions.save(p); setEditing(false); setShowAll(false); actions.toast('Watch Plan saved'); }} />;

  if (!plan) {
    if (!st.next) return null;
    return (
      <section aria-label="Watch Plan" className={cn(card, 'sm:flex-row sm:items-center')}>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="text-xl font-bold">Watch Plan</h3>
          <p className="text-muted-foreground">Pick a start date and either a finish date or a pace. You'll see exactly which episodes to watch each week or month.</p>
        </div>
        <Button onClick={() => setEditing(true)} className="w-full sm:w-auto">Make a plan</Button>
      </section>
    );
  }

  const info = planInfo(show, cs.watched, plan);
  if (!info) {
    return (
      <section aria-label="Watch Plan" className={card}>
        <div className="flex items-center gap-3">
          <h3 className="mr-auto text-xl font-bold">Watch Plan</h3>
          <Pill tone="ok">Complete</Pill>
        </div>
        <TapAgain className="self-start" label="Remove plan" armedLabel="Tap again to remove plan" onConfirm={() => actions.save(null)} />
      </section>
    );
  }

  const unit = info.view;
  const planDone = info.watched === info.T;
  const pill = planDone ? (
    <Pill tone="ok">Plan complete</Pill>
  ) : info.today < info.start ? (
    <Pill>Starts {fmt(info.start)}</Pill>
  ) : info.behind.length ? (
    <Pill tone="behind">{plural(info.behind.length, 'episode')} behind</Pill>
  ) : info.ahead ? (
    <Pill tone="ahead">{info.ahead} ahead</Pill>
  ) : (
    <Pill tone="ok">On track</Pill>
  );
  const firstEp = info.eps[0]!;
  const lastEp = info.eps[info.T - 1]!;
  const bk = info.buckets[info.ci]!;
  const nowLabel = info.inNow ? (unit === 'week' ? 'This week' : 'This month') : info.today < info.start ? `First up · ${bk.label}` : `Next up · ${bk.label}`;
  const behindRows = info.behind.filter((ep) => !bk.eps.includes(ep));
  const cap = 10;
  const lo = showAll ? 0 : Math.max(0, info.ci - 1);
  const hi = showAll ? info.buckets.length : Math.min(info.buckets.length, info.ci + 7);
  const hidden = info.buckets.length - (hi - lo);

  const replan = () => {
    if (!st.next) return;
    if (plan.mode === 'end' && plan.end && pd(plan.end) < pd(todayStr())) {
      setEditing(true);
      actions.toast('The finish date has passed. Pick a new one.');
      return;
    }
    actions.save({ ...plan, start: todayStr(), from: globalIndex(show, st.next) });
    actions.toast(`Re-planned from ${shortCode(show, st.next)}, starting today`);
  };

  return (
    <section aria-label="Watch Plan" className={card}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="mr-auto text-xl font-bold">Watch Plan</h3>
        {pill}
        <div role="group" aria-label="Group by" className="bg-muted inline-flex rounded-md p-0.5">
          {(['week', 'month'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={unit === v}
              onClick={() => unit !== v && actions.save({ ...plan, view: v })}
              className="text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground min-h-10 rounded-sm px-3 text-sm font-semibold aria-pressed:shadow-sm"
            >
              {v === 'week' ? 'Weekly' : 'Monthly'}
            </button>
          ))}
        </div>
      </div>
      <p className="text-muted-foreground -mt-2 text-sm tabular-nums">
        <b className="text-foreground">
          {shortCode(show, firstEp)} → {shortCode(show, lastEp)}
        </b>{' '}
        · {info.pace} · {info.today < info.start ? 'starts' : 'started'} {fmt(info.start)} · finishes <b className="text-foreground">{fmt(info.finish, true)}</b>
      </p>

      {!planDone && (
        <div className="bg-muted flex min-w-0 flex-col gap-2.5 rounded-lg p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <b>{nowLabel}</b>
            <span className="text-muted-foreground text-xs tabular-nums">
              {fmtRange(bk.a, bk.b)} · {bk.w}/{bk.eps.length} watched
            </span>
          </div>
          {behindRows.length > 0 && (
            <>
              <p className="text-destructive text-xs font-bold tracking-wider uppercase">Catch up first</p>
              <div className="grid gap-1.5">
                {behindRows.slice(0, cap).map((ep) => (
                  <EpRow key={`${ep.si}:${ep.e}`} cs={cs} ep={ep} onToggle={actions.toggle} />
                ))}
              </div>
              {behindRows.length > cap && <p className="text-muted-foreground pl-1 text-sm">+ {behindRows.length - cap} more overdue</p>}
              <p className="text-muted-foreground text-xs font-bold tracking-wider uppercase">Then {unit === 'week' ? "this week's" : "this month's"} episodes</p>
            </>
          )}
          <div className="grid gap-1.5">
            {bk.eps.map((ep) => (
              <EpRow key={`${ep.si}:${ep.e}`} cs={cs} ep={ep} onToggle={actions.toggle} />
            ))}
          </div>
        </div>
      )}

      <ul aria-label="Schedule" className="flex flex-col">
        {info.buckets.slice(lo, hi).map((b, j) => {
          const i = lo + j;
          const f = b.eps[0]!;
          const l = b.eps[b.eps.length - 1]!;
          const range = f === l ? shortCode(show, f) : `${shortCode(show, f)} → ${shortCode(show, l)}`;
          const cur = i === info.ci;
          const full = b.w === b.eps.length;
          return (
            <li key={b.key} className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 border-b px-1 py-2.5 last:border-b-0', b.b < info.today && !cur && 'opacity-60')}>
              <div>
                <b className={cn(cur && 'text-show-ink')}>
                  {cur && '▶ '}
                  {b.label}
                </b>
                <span className="text-muted-foreground ml-1.5 text-sm">{fmtRange(b.a, b.b)}</span>
              </div>
              <div className={cn('text-right text-sm tabular-nums', full && 'font-semibold text-green-700 dark:text-green-400')}>
                {full && '✓ '}
                {b.w}/{b.eps.length}
              </div>
              <div className="text-muted-foreground col-span-2 text-xs tabular-nums">{range}</div>
            </li>
          );
        })}
      </ul>
      {(hidden > 0 || showAll) && (
        <button type="button" className="text-primary min-h-11 self-start font-semibold" onClick={() => setShowAll((s) => !s)}>
          {showAll ? 'Show less' : `Show all ${info.buckets.length} ${unit}s`}
        </button>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => setEditing(true)}>Edit plan</Button>
        {st.next && <Button variant="outline" onClick={replan}>Re-plan from today</Button>}
        <TapAgain className="ml-auto" label="Remove plan" armedLabel="Tap again to remove plan" onConfirm={() => { actions.save(null); actions.toast('Watch Plan removed'); }} />
      </div>
    </section>
  );
}

function Pill({ tone, children }: { tone?: 'ok' | 'behind' | 'ahead'; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-1 text-xs font-bold tracking-wide whitespace-nowrap uppercase',
        !tone && 'bg-muted text-muted-foreground',
        tone === 'ok' && 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
        tone === 'behind' && 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
        tone === 'ahead' && 'bg-show text-on-show',
      )}
    >
      {children}
    </span>
  );
}

function PlanForm({ cs, onSave, onCancel }: { cs: CouchShow; onSave: (p: Plan) => void; onCancel: () => void }) {
  const show = cs.show;
  const old = cs.plan;
  const t = todayStr();
  const total = show.seasons.reduce((n, s) => n + s.episodes.length, 0);
  const [f, setF] = useState({
    start: old?.start ?? t,
    from: String(old?.from ?? 0),
    mode: old?.mode ?? 'rate',
    n: String(old?.n ?? 3),
    per: old?.per ?? 'week',
    end: old?.end ?? isoOf(pd(t) + 90 * DAY),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const draft = {
    start: f.start,
    from: parseInt(f.from, 10) || 0,
    mode: f.mode,
    n: parseInt(f.n, 10),
    per: f.per,
    end: f.end || null,
    view: old?.view ?? (f.per === 'month' && f.mode === 'rate' ? 'month' : 'week'),
  };
  const checked = validatePlan(draft, total);
  const info = checked.ok && checked.value ? planInfo(show, cs.watched, checked.value) : null;
  const preview = !checked.ok ? checked.error : !info ? "Nothing left to plan. You've watched everything!" : `${plural(info.T, 'episode')}, ${info.pace}. You'd finish ${fmt(info.finish, true)}.`;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (checked.ok && checked.value) onSave(checked.value);
  };

  return (
    <form onSubmit={submit} noValidate aria-label="Watch Plan settings" className={card}>
      <h3 className="text-xl font-bold">{old ? 'Edit Watch Plan' : 'New Watch Plan'}</h3>
      <p className="text-muted-foreground -mt-2 text-sm">
        The plan runs from the episode you pick through the end of the show. Weeks run Sunday to Saturday. Episodes you've already watched count toward their week.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="p-start">Start date</Label>
          <Input type="date" id="p-start" value={f.start} onChange={set('start')} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="p-from">Start from episode</Label>
          <NativeSelect id="p-from" value={f.from} onChange={set('from')} className="w-full">
            {show.seasons.map((s, si) => (
              <optgroup key={si} label={seasonLabel(show, si)}>
                {s.episodes.map((title, i) => {
                  const k = globalIndex(show, { si, e: i + 1 });
                  return (
                    <option key={k} value={k}>
                      {shortCode(show, { si, e: i + 1 }) + (title ? ` · ${title}` : '')}
                    </option>
                  );
                })}
              </optgroup>
            ))}
          </NativeSelect>
        </div>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">How to plan it</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['rate', 'Set a pace'],
              ['end', 'Finish by a date'],
            ] as const
          ).map(([v, label]) => (
            <label key={v} className="has-checked:border-show bg-background has-checked:bg-card flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3.5 font-semibold">
              <input type="radio" name="mode" value={v} checked={f.mode === v} onChange={set('mode')} className="accent-show size-4" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {f.mode === 'rate' ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Pace</span>
          <div className="flex flex-wrap items-center gap-2">
            <Input type="number" inputMode="numeric" min={1} max={50} value={f.n} onChange={set('n')} aria-label="Episodes" className="w-20" />
            <span>episodes per</span>
            <NativeSelect value={f.per} onChange={set('per')} aria-label="Per">
              <option value="day">day</option>
              <option value="week">week</option>
              <option value="month">month</option>
            </NativeSelect>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Label htmlFor="p-end">Finish by</Label>
          <Input type="date" id="p-end" value={f.end} onChange={set('end')} />
        </div>
      )}
      <p aria-live="polite" className={cn('bg-muted rounded-md px-3.5 py-3 text-sm font-semibold', !checked.ok && 'text-destructive')}>
        {preview}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!checked.ok}>{old ? 'Save plan' : 'Start plan'}</Button>
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
