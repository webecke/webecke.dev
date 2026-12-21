/**
 * Rounds' pages (they load lazily):
 *
 * - /rounds: the front page: start a shift, every case (locked ones say how to unlock
 *   them), mastery so far, and resetting it.
 * - /rounds/case/<id>: one case; /rounds/shift: up to three, unmastered first, with the
 *   hospital's resources carried from patient to patient. Each card is swiped left or
 *   right (or the buttons under it, or the arrow keys); which choice sits on which side is
 *   shuffled each time. A debrief follows every case, and a shift ends with a summary.
 * - /rounds/write: paste or load a case as JSON; it's checked and kept on this phone.
 *
 * The rules are shared/rounds/rules.ts and the cases shared/rounds/cases/. Progress and
 * written cases stay on the phone (storage.ts).
 */
import { Alert, AlertDescription, Badge, Button, Dialog, Textarea, buttonVariants, cn } from '@webecke/ui';
import { ArrowLeft, ArrowRight, BookOpen, ClipboardList, FileUp, GraduationCap, Info, Lock, PenLine, Play, RotateCcw, Stethoscope, Trash2, Trophy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type MouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { CASES } from '../../../shared/rounds/cases';
import {
  MASTERY,
  METERS,
  METER_INFO,
  VERDICTS,
  bestChoice,
  cardById,
  choose,
  endingText,
  firstCard,
  isUnlocked,
  masteredCount,
  pickShift,
  record,
  startRun,
  unlockText,
  validateCase,
  type CaseCard,
  type CaseRun,
  type Choice,
  type Meter,
  type Progress,
  type RoundsCase,
  type Side,
  type Verdict,
} from '../../../shared/rounds/rules';
import { Link } from '../../router';
import { Panel, TablePage } from '../../table/parts';
import { MeterIcon, Portrait, RoundsIcon, lookOf } from './art';
import { clearProgress, loadCustom, loadProgress, saveCustom, saveProgress } from './storage';
import { usePlayStart } from '../../plays';

const pct = (x: number) => `${Math.round(x * 100)}%`;
const warn = (v: number) => v <= 20 || v >= 85;
const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

type ButtonVariants = Parameters<typeof buttonVariants>[0];

/** A link that looks like a button and moves within the app. */
function LinkButton({ variant, size, className, ...props }: ComponentProps<typeof Link> & NonNullable<ButtonVariants>) {
  return <Link className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

/** The built-in cases and the ones written on this phone, and progress, kept in step with storage. */
function useLibrary() {
  const [custom, setCustom] = useState(loadCustom);
  const [progress, setProgress] = useState(loadProgress);
  const cases = useMemo(() => [...CASES, ...custom], [custom]);
  return {
    cases,
    custom,
    progress,
    setCustom(list: RoundsCase[]) {
      saveCustom(list);
      setCustom(list);
    },
    setProgress(p: Progress) {
      saveProgress(p);
      setProgress(p);
    },
    resetProgress() {
      clearProgress();
      setProgress(loadProgress());
    },
  };
}

const isBuiltIn = (c: RoundsCase) => CASES.some((b) => b.id === c.id);

/* ---------------- front page ---------------- */

export function RoundsHome() {
  const lib = useLibrary();
  const { cases, progress } = lib;
  const diagnoses = [...new Set(cases.map((c) => c.diagnosis))];
  const anyOpen = cases.some((c) => isUnlocked(c, progress));
  const demo = cases.find((c) => c.id === 'chest-pain-nstemi') ?? cases[0]!;
  const [armed, setArmed] = useState(false);

  return (
    <TablePage title="Rounds" back="/" backLabel="All games">
      <section className="rounds-hero bg-card grid items-center gap-6 overflow-hidden rounded-3xl border p-5 sm:p-8 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:gap-10">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <RoundsIcon className="size-14 shrink-0 sm:size-16" />
            <p className="text-primary text-sm font-semibold tracking-[0.25em] uppercase">A clinical decision game</p>
          </div>
          <h1 className="font-heading text-5xl leading-none font-bold">Rounds</h1>
          <p className="text-muted-foreground max-w-xl sm:text-lg">
            Each card is one call in an unfolding emergency: swipe left or right. Keep four things in balance: the patient’s stability, the clock, their trust and the
            hospital’s resources. Let any of them run empty or overflow and the case ends.
          </p>
          <p className="text-muted-foreground max-w-xl sm:text-lg">After every case, the debrief walks through each choice: what was right, what was dangerous, and why.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {anyOpen ? (
              <LinkButton href="/rounds/shift" size="lg">
                <Play /> Start a shift
              </LinkButton>
            ) : (
              <Button size="lg" disabled>
                <Play /> Start a shift
              </Button>
            )}
            <LinkButton href="/rounds/write" size="lg" variant="outline">
              <PenLine /> Write a case
            </LinkButton>
          </div>
          <p className="text-muted-foreground text-sm">
            <span className="text-foreground text-xl font-bold">{masteredCount(progress)}</span> of {diagnoses.length} diagnoses mastered. A shift strings up to three
            patients together, and the hospital’s resources carry over between them.
          </p>
        </div>
        <div className="hidden justify-center md:flex" aria-hidden>
          <div className="w-full max-w-72 -rotate-3">
            <Deck>
              <div className="rounds-card bg-card text-card-foreground">
                <CardFace c={demo} card={firstCard(demo)} outcome={null} />
              </div>
            </Deck>
            <p className="text-muted-foreground mt-6 flex justify-center gap-4 text-sm">
              <span>
                <kbd className="rounds-kbd">←</kbd> swipe left
              </span>
              <span>
                swipe right <kbd className="rounds-kbd">→</kbd>
              </span>
            </p>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="rounds-cases">
        <div>
          <h2 id="rounds-cases" className="font-heading text-2xl font-bold">
            Cases
          </h2>
          <p className="text-muted-foreground max-w-2xl">
            Master a diagnosis by finishing its case with at least {pct(MASTERY)} best calls. Harder tiers unlock as you master more diagnoses.
          </p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cases.map((c) => (
            <CaseTile key={c.id} c={c} progress={progress} mine={!isBuiltIn(c)} />
          ))}
        </ul>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="Mastery" icon={<Trophy className="text-primary size-5" />}>
          <p className="text-muted-foreground text-sm">Your best finished run for each diagnosis. The mark is the {pct(MASTERY)} needed to master it.</p>
          <ul className="divide-y">
            {diagnoses.map((dx) => {
              const d = progress.diagnoses[dx];
              const its = cases.filter((c) => c.diagnosis === dx);
              const seen = !!d?.attempts;
              const status = d?.mastered ? 'Mastered' : !its.some((c) => isUnlocked(c, progress)) ? 'Locked' : seen ? `Best ${pct(d.best)}` : 'Not started';
              return (
                <li key={dx} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-2.5 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]">
                  <span className={cn(!seen && 'text-muted-foreground italic')}>{seen ? dx : `${its[0]!.title} (not played)`}</span>
                  <Bar value={d?.best ?? 0} mark={MASTERY} className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto" label={`${dx}: best ${pct(d?.best ?? 0)}`} />
                  <span className={cn('text-sm font-semibold whitespace-nowrap', d?.mastered && 'text-primary')}>{status}</span>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title="How it plays" icon={<BookOpen className="text-primary size-5" />}>
          <ul className="flex flex-col gap-3">
            {METERS.map((m) => (
              <li key={m} className="flex gap-3">
                <MeterIcon meter={m} className="text-primary mt-0.5 size-6 shrink-0" />
                <span>
                  <b>{METER_INFO[m].full}.</b> <span className="text-muted-foreground">{MEANING[m]}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground text-sm">Dots over the meters show which ones a choice will move as you lean the card; a big dot is a big change.</p>
        </Panel>
      </div>

      <footer className="text-muted-foreground flex flex-wrap items-center justify-between gap-3 text-sm">
        <span>For study only. Not a substitute for clinical training, protocols or medical direction.</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            if (!armed) return setArmed(true);
            setArmed(false);
            lib.resetProgress();
          }}
          onBlur={() => setArmed(false)}
        >
          <RotateCcw /> {armed ? 'Tap again to erase all progress' : 'Reset progress'}
        </Button>
      </footer>
    </TablePage>
  );
}

const MEANING: Record<Meter, string> = {
  stability: 'Too low and they crash; pushed to 100, the treatment itself does harm.',
  time: 'The clock. Waste it and the window closes; rush to 100 and checks get skipped.',
  trust: 'The patient and family. Lose them and they leave; over-promise and you’ve stopped telling the truth.',
  resources: 'Beds, scanners and staff. Burn them and the next patient waits; hoard them and this one goes without.',
};

function CaseTile({ c, progress, mine }: { c: RoundsCase; progress: Progress; mine: boolean }) {
  const p = progress.cases[c.id];
  const d = progress.diagnoses[c.diagnosis];
  const open = isUnlocked(c, progress);
  const status = !open ? 'Locked' : d?.mastered ? 'Mastered' : p?.attempts ? (p.completions ? `Best ${pct(p.best)}` : 'Not finished yet') : 'New';
  return (
    <li className={cn('bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-4', !open && 'opacity-75')}>
      <div className="flex flex-wrap gap-1.5">
        <Badge variant="secondary">Tier {c.tier ?? 1}</Badge>
        {mine && <Badge variant="outline">Your case</Badge>}
        <Badge variant={d?.mastered ? 'default' : open ? 'highlight' : 'outline'}>{status}</Badge>
      </div>
      <h3 className="font-heading text-xl leading-tight font-bold">{c.title}</h3>
      <p className="text-muted-foreground">{c.patient || c.summary}</p>
      <p className="text-muted-foreground text-sm">{!open ? `${unlockText(c)}.` : p?.attempts ? `Diagnosis: ${c.diagnosis}` : 'The diagnosis is revealed after you play.'}</p>
      <div className="mt-auto pt-1">
        {open ? (
          <LinkButton href={`/rounds/case/${encodeURIComponent(c.id)}`} variant="outline">
            <Stethoscope /> Play this case
          </LinkButton>
        ) : (
          <Button variant="outline" disabled>
            <Lock /> Locked
          </Button>
        )}
      </div>
    </li>
  );
}

/** A thin progress bar, with an optional mark (the mastery line). */
function Bar({ value, mark, danger, className, label }: { value: number; mark?: number; danger?: boolean; className?: string; label: string }) {
  return (
    <span className={cn('bg-muted relative block h-2.5 rounded-full', className)} role="img" aria-label={label}>
      <span className={cn('absolute inset-y-0 left-0 rounded-full', danger ? 'bg-destructive' : 'bg-primary')} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
      {mark !== undefined && <span className="bg-destructive absolute -inset-y-1 w-0.5" style={{ left: `${mark * 100}%` }} />}
    </span>
  );
}

/* ---------------- a card ---------------- */

function Deck({ children }: { children: ReactNode }) {
  return (
    <div className="relative mx-auto w-full max-w-[25rem]">
      <div className="rounds-ghost rounds-ghost-2" />
      <div className="rounds-ghost rounds-ghost-1" />
      {children}
    </div>
  );
}

function CardFace({
  c,
  card,
  outcome,
  label,
  labelSide,
  onInfo,
}: {
  c: RoundsCase;
  card: CaseCard;
  outcome: string | null;
  label?: string;
  labelSide?: 'L' | 'R';
  /** Shows the info button, when the card has notes. */
  onInfo?: () => void;
}) {
  const look = lookOf(c, card.speaker);
  return (
    <>
      <div className="relative h-[clamp(6.5rem,22svh,11rem)] shrink-0 overflow-hidden" style={{ background: look.bg }}>
        <Portrait look={look} className="absolute inset-0 size-full" />
        {card.scene && <span className="absolute top-2.5 left-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[13px] font-semibold text-[#0b1d26]">{card.scene}</span>}
        {onInfo && card.info?.length ? (
          <button
            type="button"
            className="focus-visible:ring-ring absolute top-1 right-1 z-[1] grid size-11 place-items-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
            aria-label="What this means"
            title="What this means (i)"
            // Not the start of a swipe.
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onInfo}
          >
            <span className="grid size-8 place-items-center rounded-full bg-white/90 text-[#0b1d26] shadow-sm">
              <Info className="size-5" aria-hidden />
            </span>
          </button>
        ) : null}
        <div className={cn('rounds-lab bg-foreground text-background', label && 'rounds-lab-on', labelSide === 'R' && 'text-right')} aria-hidden>
          {label}
        </div>
      </div>
      <div className="flex flex-col gap-1 overflow-y-auto px-4 pt-3 pb-4">
        {outcome && <p className="bg-muted mb-2 rounded-lg px-3 py-2 text-[15px] italic">{outcome}</p>}
        {card.name && <p className="text-muted-foreground text-sm font-semibold">{card.name}</p>}
        <p>{card.text}</p>
        {card.prompt && <p className="font-heading mt-2 text-xl leading-tight font-bold">{card.prompt}</p>}
      </div>
    </>
  );
}

/* ---------------- playing ---------------- */

export function RoundsCasePage({ id }: { id: string }) {
  const cases = useMemo(() => [...CASES, ...loadCustom()], []);
  const c = cases.find((x) => x.id === id);
  if (!c) return <Missing text="There’s no case with that name on this phone." />;
  if (!isUnlocked(c, loadProgress())) return <Missing text={`That case is locked. ${unlockText(c)}.`} />;
  return <Round ids={[c.id]} shift={false} />;
}

export function RoundsShiftPage() {
  const [ids] = useState(() => pickShift([...CASES, ...loadCustom()], loadProgress(), Math.random));
  if (!ids.length) return <Missing text="No cases are open yet." />;
  return <Round ids={ids} shift />;
}

function Missing({ text }: { text: string }) {
  return (
    <TablePage title="Rounds" back="/rounds" backLabel="Rounds">
      <Alert>
        <AlertDescription>{text}</AlertDescription>
      </Alert>
      <div>
        <LinkButton href="/rounds" variant="outline">
          <ArrowLeft /> Back to Rounds
        </LinkButton>
      </div>
    </TablePage>
  );
}

interface Result {
  caseId: string;
  run: CaseRun;
  score: number;
  newlyMastered: boolean;
  opened: string[];
}

/** One case, or a shift of them: play, then a debrief after each. */
function Round({ ids, shift }: { ids: string[]; shift: boolean }) {
  const lib = useLibrary();
  const byId = useCallback((id: string) => lib.cases.find((c) => c.id === id)!, [lib.cases]);
  const [qi, setQi] = useState(0);
  const [run, setRun] = useState(() => startRun(byId(ids[0]!)));
  // A go is a case or a shift, from when it opens (replaying one opens it again).
  usePlayStart('rounds');
  const [results, setResults] = useState<Result[]>([]);
  const [view, setView] = useState<'play' | 'debrief' | 'summary'>('play');
  const c = byId(run.caseId);

  function finish() {
    const before = new Set(lib.cases.filter((x) => isUnlocked(x, lib.progress)).map((x) => x.id));
    const r = record(lib.progress, c, run);
    lib.setProgress(r.progress);
    const opened = lib.cases.filter((x) => isUnlocked(x, r.progress) && !before.has(x.id)).map((x) => x.title);
    setResults((rs) => [...rs, { caseId: c.id, run, score: r.score, newlyMastered: r.newlyMastered, opened }]);
    setView('debrief');
    window.scrollTo(0, 0);
  }

  function next() {
    const n = byId(ids[qi + 1]!);
    setQi(qi + 1);
    setRun(startRun(n, run.meters.resources));
    setView('play');
    window.scrollTo(0, 0);
  }

  if (view === 'summary') return <ShiftSummary results={results} byId={byId} />;
  if (view === 'debrief')
    return (
      <Debrief
        c={c}
        result={results[results.length - 1]!}
        progress={lib.progress}
        where={shift ? `shift patient ${qi + 1} of ${ids.length}` : null}
        next={shift && qi < ids.length - 1 ? next : null}
        summary={shift && qi === ids.length - 1 ? () => (setView('summary'), window.scrollTo(0, 0)) : null}
      />
    );
  return <PlayCase key={`${qi}`} c={c} run={run} setRun={setRun} onDone={finish} where={shift ? `Shift · patient ${qi + 1} of ${ids.length}` : 'Single case'} />;
}

function PlayCase({ c, run, setRun, onDone, where }: { c: RoundsCase; run: CaseRun; setRun: (r: CaseRun) => void; onDone: () => void; where: string }) {
  // Which choice sits on which side, shuffled for each card once per case.
  const [swap] = useState(() => Object.fromEntries(c.cards.map((k) => [k.id, Math.random() < 0.5])));
  const [preview, setPreview] = useState<{ side: 'L' | 'R'; strength: number } | null>(null);
  const [moved, setMoved] = useState<Partial<Record<Meter, 'up' | 'down'>>>({});
  const [infoOpen, setInfoOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const drag = useRef<{ x: number; dx: number } | null>(null);
  const card = cardById(c, run.cardId)!;
  const sides = (k: CaseCard): [Choice, Choice] => (swap[k.id] ? [k.right, k.left] : [k.left, k.right]);
  const sideKey = (k: CaseCard, s: 'L' | 'R'): Side => ((s === 'L') !== !!swap[k.id] ? 'left' : 'right');
  const [L, R] = sides(card);
  const leaning = preview && preview.strength > 0 ? (preview.side === 'L' ? L : R) : null;
  const dots = leaning && preview!.strength > 0.25 ? leaning.effects : undefined;

  const commit = useCallback(
    (s: 'L' | 'R') => {
      if (busy.current || run.ended) return;
      busy.current = true;
      const apply = () => {
        const nextRun = choose(c, run, sideKey(card, s));
        const m: Partial<Record<Meter, 'up' | 'down'>> = {};
        for (const k of METERS) if (nextRun.meters[k] !== run.meters[k]) m[k] = nextRun.meters[k] > run.meters[k] ? 'up' : 'down';
        setMoved(m);
        setPreview(null);
        setRun(nextRun);
        busy.current = false;
      };
      const el = cardRef.current;
      if (!el || reduceMotion()) return apply();
      setPreview({ side: s, strength: 1 });
      const dir = s === 'L' ? -1 : 1;
      el.style.transition = 'transform .3s ease-in, opacity .3s ease-in';
      el.style.transform = `translateX(${dir * 130}%) rotate(${dir * 20}deg)`;
      el.style.opacity = '0';
      window.setTimeout(apply, 280);
    },
    // card and sideKey follow run, and swap never changes.
    [c, run, setRun],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // The info sheet handles its own keys (Escape closes it).
      if (e.altKey || e.ctrlKey || e.metaKey || infoOpen) return;
      if (run.ended) {
        if (['Enter', ' ', 'ArrowLeft', 'ArrowRight'].includes(e.key) && !(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          onDone();
        }
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        commit(e.key === 'ArrowLeft' ? 'L' : 'R');
      } else if (e.key === 'i' && card.info?.length) {
        e.preventDefault();
        setInfoOpen(true);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commit, onDone, run.ended, infoOpen, card]);

  function down(e: ReactPointerEvent<HTMLDivElement>) {
    if (busy.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag.current = { x: e.clientX, dx: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.style.transition = 'none';
  }
  function move(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    d.dx = e.clientX - d.x;
    e.currentTarget.style.transform = `translateX(${d.dx}px) rotate(${d.dx / 16}deg)`;
    setPreview({ side: d.dx < 0 ? 'L' : 'R', strength: Math.abs(d.dx) / 110 });
  }
  function up(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const el = e.currentTarget;
    if (Math.abs(d.dx) > Math.min(110, el.offsetWidth * 0.28)) commit(d.dx < 0 ? 'L' : 'R');
    else {
      el.style.transition = 'transform .25s';
      el.style.transform = '';
      setPreview(null);
    }
  }

  const step = run.history.length;
  const br = run.ended && run.ended !== 'complete' ? run.ended : null;
  const last = step ? cardById(c, run.history[step - 1]!.cardId)![run.history[step - 1]!.side] : null;

  return (
    // Clipped sideways at full width: a card swiped off the edge never makes the page wider than the screen.
    <div className="flex w-full flex-1 overflow-x-clip">
      <div className="mx-auto flex w-full max-w-[32rem] flex-1 flex-col gap-3 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3 text-sm">
          <Link href="/rounds" className="hover:bg-muted focus-visible:ring-ring -ml-2 inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-2 font-semibold focus-visible:ring-2 focus-visible:outline-none">
            <ArrowLeft className="size-4" /> Rounds
          </Link>
          <span className="text-muted-foreground truncate text-right">
            {where} · {c.patient || c.title}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center" role="group" aria-label="Meters">
          {METERS.map((m) => {
            const v = run.meters[m];
            const eff = dots?.[m];
            return (
              <div key={m} className={cn('rounds-meter', warn(v) && 'rounds-meter-warn')} title={`${METER_INFO[m].full}: ${v} of 100`}>
                <span className="flex h-3.5 items-center justify-center" aria-hidden>
                  <i className={cn('rounds-dot', eff && 'rounds-dot-on', eff && Math.abs(eff) >= 10 && 'rounds-dot-big')} />
                </span>
                <span key={`${m}-${step}`} className={cn('relative mx-auto block size-9', moved[m] === 'up' && 'rounds-up', moved[m] === 'down' && 'rounds-down')}>
                  <MeterIcon meter={m} className="absolute inset-0 size-full opacity-20" />
                  <span className="rounds-fill absolute inset-0" style={{ clipPath: `inset(${100 - v}% 0 0 0)` }}>
                    <MeterIcon meter={m} className="size-full" />
                  </span>
                </span>
                <small className="text-muted-foreground mt-0.5 block text-[13px]">
                  {METER_INFO[m].name}
                  <span className="sr-only">: {v} of 100</span>
                </small>
              </div>
            );
          })}
        </div>

        <div className="flex flex-1 items-start justify-center pt-1">
          <Deck>
            {run.ended ? (
              <article key={`end-${step}`} className={cn('rounds-card rounds-enter bg-primary text-primary-foreground', br && 'rounds-card-bad')} aria-live="polite">
                <div className="flex flex-col gap-3 px-5 py-7">
                  <p className="text-sm font-semibold opacity-80">{br ? 'Case ended early' : 'Case closed'}</p>
                  <h2 className="font-heading rounds-end-title text-3xl leading-tight font-bold">
                    {br ? `${METER_INFO[br.meter].full} ${br.side === 'low' ? 'hit 0' : 'hit 100'}` : 'Patient handed off'}
                  </h2>
                  {run.outcome && <p className="rounded-lg bg-white/10 px-3 py-2 text-[15px] italic">{run.outcome}</p>}
                  <p>{br ? endingText(c, br) : c.closing || 'You saw the case through to disposition. Time to see how your calls hold up.'}</p>
                </div>
              </article>
            ) : (
              <article
                key={`${card.id}-${step}`}
                ref={cardRef}
                className="rounds-card rounds-enter bg-card text-card-foreground cursor-grab touch-pan-y select-none active:cursor-grabbing"
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={up}
                aria-live="polite"
                aria-label={card.prompt ? `${card.text} ${card.prompt}` : card.text}
              >
                <CardFace c={c} card={card} outcome={last?.outcome ?? null} label={leaning?.label} labelSide={preview?.side} onInfo={() => setInfoOpen(true)} />
              </article>
            )}
          </Deck>
        </div>

        <div className="bg-background/90 sticky bottom-0 -mx-4 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur">
          {run.ended ? (
            <Button size="lg" className="w-full" onClick={onDone} autoFocus>
              <ClipboardList /> Read the debrief
            </Button>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {(['L', 'R'] as const).map((s) => {
                const ch = s === 'L' ? L : R;
                return (
                  <button
                    key={s}
                    type="button"
                    className={cn(
                      'bg-card shadow-card hover:bg-muted focus-visible:ring-ring flex min-h-16 flex-col justify-center rounded-xl border px-3 py-2 text-[15px] leading-snug font-semibold focus-visible:ring-2 focus-visible:outline-none',
                      s === 'R' ? 'items-end text-right' : 'items-start text-left',
                    )}
                    onClick={() => commit(s)}
                    onMouseEnter={() => setPreview({ side: s, strength: 1 })}
                    onMouseLeave={() => setPreview(null)}
                    onFocus={() => setPreview({ side: s, strength: 1 })}
                    onBlur={() => setPreview(null)}
                  >
                    <span className="text-muted-foreground inline-flex items-center gap-1 text-xs font-medium">
                      {s === 'L' ? (
                        <>
                          <ArrowLeft className="size-3.5" /> Swipe left
                        </>
                      ) : (
                        <>
                          Swipe right <ArrowRight className="size-3.5" />
                        </>
                      )}
                    </span>
                    {ch.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {!run.ended && card.info?.length ? (
        <Dialog open={infoOpen} onClose={() => setInfoOpen(false)} title="What this means" description={card.name || card.scene} footer={<Button onClick={() => setInfoOpen(false)}>Back to the case</Button>}>
          <dl className="flex flex-col gap-3">
            {card.info.map((n) => (
              <div key={n.term}>
                <dt className="font-semibold">{n.term}</dt>
                <dd className="text-muted-foreground text-[15px] leading-relaxed">{n.text}</dd>
              </div>
            ))}
          </dl>
        </Dialog>
      ) : null}
    </div>
  );
}

/* ---------------- debrief ---------------- */

function Pill({ v }: { v: Verdict }) {
  return <span className={cn('rounds-pill', `rounds-pill-${v}`)}>{VERDICTS[v].label}</span>;
}

function Debrief({
  c,
  result,
  progress,
  where,
  next,
  summary,
}: {
  c: RoundsCase;
  result: Result;
  progress: Progress;
  where: string | null;
  next: (() => void) | null;
  summary: (() => void) | null;
}) {
  const { run, score } = result;
  const br = run.ended && run.ended !== 'complete' ? run.ended : null;
  const best = run.history.filter((h) => cardById(c, h.cardId)![h.side].verdict === 'best').length;
  const d = progress.diagnoses[c.diagnosis];
  const seen = new Set(run.history.map((h) => h.cardId));
  const missed = c.cards.filter((k) => !k.branch && !seen.has(k.id));
  const t = c.table;
  const ties = c.tieins ?? {};
  const mastery = result.newlyMastered
    ? `Mastered: ${c.diagnosis}.`
    : d?.mastered
      ? 'You had already mastered this diagnosis.'
      : br
        ? `To master it, finish the case with at least ${pct(MASTERY)} best calls.`
        : `Mastery needs ${pct(MASTERY)} best calls; this run scored ${pct(score)}.`;

  const actions = (
    <div className="flex flex-col gap-2">
      {next && (
        <Button size="lg" onClick={next}>
          Next patient <ArrowRight />
        </Button>
      )}
      {summary && (
        <Button size="lg" onClick={summary}>
          <ClipboardList /> End of shift summary
        </Button>
      )}
      <LinkButton href={`/rounds/case/${encodeURIComponent(c.id)}`} variant={next || summary ? 'outline' : 'default'} size="lg" onClick={replay}>
        <RotateCcw /> Replay this case
      </LinkButton>
      <LinkButton href="/rounds" variant="outline" size="lg">
        <ArrowLeft /> All cases
      </LinkButton>
    </div>
  );

  return (
    <div className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-4 py-5 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-8 lg:py-8">
      <div className="flex min-w-0 flex-col gap-3">
        <header className="flex flex-col gap-1.5">
          <p className="text-muted-foreground text-sm font-semibold">Debrief{where ? ` · ${where}` : ''}</p>
          <h1 className="font-heading text-4xl leading-tight font-bold">{c.title}</h1>
          <p className="text-muted-foreground">
            {c.patient ? `${c.patient}. ` : ''}Diagnosis: <b className="text-foreground">{c.diagnosis}</b>
          </p>
        </header>

        <h2 className="font-heading mt-4 text-2xl font-bold">Your decisions</h2>
        <ol className="flex flex-col gap-3">
          {run.history.map((h, i) => {
            const k = cardById(c, h.cardId)!;
            const ch = k[h.side];
            const other = k[h.side === 'left' ? 'right' : 'left'];
            return (
              <li key={`${h.cardId}-${i}`} className="bg-card shadow-card rounded-2xl border p-4 sm:p-5">
                <p className="text-muted-foreground text-sm font-semibold">
                  Decision {i + 1}
                  {k.scene ? ` · ${k.scene}` : ''}
                </p>
                <h3 className="font-heading mt-1 mb-2 text-lg leading-snug font-bold">{k.prompt || k.text}</h3>
                <p>
                  You chose <b>{ch.label}</b> <Pill v={ch.verdict} />
                </p>
                <p className="mt-1">{ch.why}</p>
                <div className="text-muted-foreground mt-3 border-t pt-3">
                  <p>
                    The other option: <b className="text-foreground">{other.label}</b> <Pill v={other.verdict} />
                  </p>
                  <p className="mt-1">{other.why}</p>
                </div>
              </li>
            );
          })}
        </ol>

        {missed.length > 0 && (
          <>
            <h2 className="font-heading mt-4 text-2xl font-bold">Decisions you didn’t reach</h2>
            <p className="text-muted-foreground">These came later in the case, or on the other branch.</p>
            <ol className="flex flex-col gap-3">
              {missed.map((k) => {
                const top = bestChoice(k);
                return (
                  <li key={k.id} className="bg-card shadow-card rounded-2xl border p-4 sm:p-5">
                    {k.scene && <p className="text-muted-foreground text-sm font-semibold">{k.scene}</p>}
                    <h3 className="font-heading mt-1 mb-2 text-lg leading-snug font-bold">{k.prompt || k.text}</h3>
                    <p>
                      Best call: <b>{top.label}</b>
                    </p>
                    <p className="mt-1">{top.why}</p>
                  </li>
                );
              })}
            </ol>
          </>
        )}

        {!!c.teaching?.length && (
          <>
            <h2 className="font-heading mt-4 text-2xl font-bold">Key teaching points</h2>
            <ul className="bg-card shadow-card flex list-disc flex-col gap-2 rounded-2xl border py-4 pr-5 pl-9">
              {c.teaching.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </>
        )}

        {t && Array.isArray(t.columns) && Array.isArray(t.rows) && (
          <div className="bg-card shadow-card overflow-x-auto rounded-2xl border px-4 py-2">
            <table className="w-full min-w-[32rem] border-collapse text-left text-[15px]">
              {t.caption && <caption className="py-2 text-left font-semibold">{t.caption}</caption>}
              <thead>
                <tr>
                  {t.columns.map((x) => (
                    <th key={x} className="border-b py-2 pr-3 align-bottom font-semibold">
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.map((row, i) => (
                  <tr key={i} className="border-b last:border-0">
                    {row.map((x, j) => (
                      <td key={j} className={cn('py-2 pr-3 align-top', j === 0 && 'font-semibold')}>
                        {x}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(!!ties.mcat?.length || !!ties.ems?.length) && (
          <>
            <h2 className="font-heading mt-4 text-2xl font-bold">Exam and field connections</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {!!ties.mcat?.length && (
                <Panel title="For the MCAT" icon={<GraduationCap className="text-primary size-5" />}>
                  <ul className="flex list-disc flex-col gap-2 pl-5">
                    {ties.mcat.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </Panel>
              )}
              {!!ties.ems?.length && (
                <Panel title="For EMT training" icon={<Stethoscope className="text-primary size-5" />}>
                  <ul className="flex list-disc flex-col gap-2 pl-5">
                    {ties.ems.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </Panel>
              )}
            </div>
          </>
        )}

        <div className="mt-4 lg:hidden">{actions}</div>
      </div>

      <aside className="order-first lg:order-none">
        <div className="bg-card shadow-card flex flex-col gap-4 rounded-2xl border p-5 lg:sticky lg:top-20">
          <div className="flex items-center gap-4">
            <span className="font-heading text-6xl leading-none font-bold">{pct(score)}</span>
            <div>
              <p className={cn('font-semibold', br && 'text-destructive')}>
                {br ? `Ended early: ${METER_INFO[br.meter].full.toLowerCase()} ${br.side === 'low' ? 'hit 0' : 'hit 100'}` : 'Case completed'}
              </p>
              <p className="text-muted-foreground text-sm">
                {best} of {run.history.length} decisions were the best call.
              </p>
            </div>
          </div>
          <p className={cn(result.newlyMastered && 'text-primary font-semibold')}>{mastery}</p>
          {result.opened.length > 0 && (
            <p className="bg-highlight text-highlight-foreground rounded-lg px-3 py-2 font-semibold">Unlocked: {result.opened.join(', ')}</p>
          )}
          <div className="grid grid-cols-2 gap-3">
            {METERS.map((m) => (
              <div key={m} className="text-muted-foreground text-[13px]">
                {METER_INFO[m].full} · {run.meters[m]}
                <Bar value={run.meters[m] / 100} danger={warn(run.meters[m])} className="mt-1" label={`${METER_INFO[m].full}: ${run.meters[m]} of 100`} />
              </div>
            ))}
          </div>
          <div className="hidden lg:block">{actions}</div>
        </div>
      </aside>
    </div>
  );
}

/** Replaying from a single case's debrief: its page is already showing, so it starts over (useReplayKey); from a shift, it goes to the case. */
function replay(e: MouseEvent<HTMLAnchorElement>) {
  if (location.pathname !== e.currentTarget.pathname) return;
  e.preventDefault();
  window.dispatchEvent(new CustomEvent('rounds:replay'));
}

function ShiftSummary({ results, byId }: { results: Result[]; byId: (id: string) => RoundsCase }) {
  const avg = results.reduce((s, r) => s + r.score, 0) / (results.length || 1);
  const done = results.filter((r) => r.run.ended === 'complete').length;
  return (
    <TablePage title="End of shift" back="/rounds" backLabel="Rounds">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
        <header>
          <h1 className="font-heading text-4xl leading-tight font-bold">
            {done} of {results.length} patients handed off
          </h1>
          <p className="text-muted-foreground mt-1">Average {pct(avg)} best calls across the shift.</p>
        </header>
        <ul className="flex flex-col gap-2.5">
          {results.map((r) => {
            const c = byId(r.caseId);
            const ok = r.run.ended === 'complete';
            return (
              <li key={r.caseId} className="bg-card shadow-card flex items-center justify-between gap-3 rounded-2xl border px-4 py-3">
                <span>
                  <b>{c.title}</b>
                  <br />
                  <span className="text-muted-foreground">
                    {c.diagnosis}
                    {r.newlyMastered ? ' · newly mastered' : ''}
                  </span>
                </span>
                <span className={cn('rounds-pill', ok ? 'rounds-pill-best' : 'rounds-pill-dangerous')}>{ok ? pct(r.score) : 'Ended early'}</span>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button size="lg" onClick={() => window.dispatchEvent(new CustomEvent('rounds:replay'))}>
            <Play /> Start another shift
          </Button>
          <LinkButton href="/rounds" variant="outline" size="lg">
            <ArrowLeft /> All cases
          </LinkButton>
        </div>
      </div>
    </TablePage>
  );
}

/**
 * Starts the page over (a new run of the same case, or a new shift) when its debrief or
 * summary asks: the route stays the same, so the page needs a new key.
 */
export function useReplayKey(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const again = () => {
      setN((x) => x + 1);
      window.scrollTo(0, 0);
    };
    window.addEventListener('rounds:replay', again);
    return () => window.removeEventListener('rounds:replay', again);
  }, []);
  return n;
}

export function RoundsCaseRoute({ id }: { id: string }) {
  const n = useReplayKey();
  return <RoundsCasePage key={n} id={id} />;
}

export function RoundsShiftRoute() {
  const n = useReplayKey();
  return <RoundsShiftPage key={n} />;
}

/* ---------------- writing a case ---------------- */

const TEMPLATE = {
  id: 'my-new-case',
  title: 'Short presenting complaint',
  diagnosis: 'Name of the diagnosis',
  tier: 1,
  patient: 'Name, age, one-line context',
  cards: [
    {
      id: 'first',
      scene: 'ED · Triage',
      speaker: 'nurse',
      name: 'Who is talking',
      text: 'The scenario, in two to four sentences.',
      prompt: 'The decision, as a question?',
      info: [{ term: 'BP 96/58', text: 'What a number or term on the card means, behind the card’s info button.' }],
      left: { label: 'Option A', verdict: 'best', effects: { stability: 5, time: -3 }, outcome: 'What happens next (shown on the next card).', why: 'Debrief: why this is right.' },
      right: { label: 'Option B', verdict: 'dangerous', effects: { stability: -15 }, why: 'Debrief: why this is dangerous.' },
    },
    {
      id: 'second',
      scene: 'ED · Bed 3',
      speaker: 'attending',
      text: 'The next step in the case.',
      prompt: 'Next decision?',
      left: { label: 'Option A', verdict: 'wrong', effects: { resources: -10 }, why: 'Why it is not indicated.' },
      right: { label: 'Option B', verdict: 'best', effects: { stability: 5 }, why: 'Why it is right.' },
    },
  ],
  teaching: ['A key point to remember.'],
  tieins: { mcat: ['A basic-science link.'], ems: ['A field-care link.'] },
};

const FIELDS: [string, string][] = [
  ['id, title, diagnosis', 'Required. The title shows before the diagnosis is revealed; cases with the same diagnosis share its mastery.'],
  ['tier, unlock', 'Optional. {"mastered": 2} locks it until two diagnoses are mastered; {"diagnoses": ["…"]} until those are.'],
  ['start', 'Optional starting meters, 0–100: stability, time, trust, resources.'],
  ['cards', 'In order. Each has text, an optional prompt, scene, speaker, name and info, and a left and right choice.'],
  ['info', 'Optional, for each card: [{"term", "text"}], what its vitals, labs and words mean. The ⓘ button on the card shows them, so keep the card itself short.'],
  ['speaker', 'A portrait: nurse, medic, resident, attending, pharmacist, neurologist, patient, friend, dean or family, or a key in "cast".'],
  ['choices', 'label, verdict (best, okay, wrong or dangerous), why (the debrief), and optional effects, outcome and next.'],
  ['branch, next', 'A card with "branch": true is skipped unless a choice jumps to it with "next": "<card id>"; "next": "end" ends the case.'],
  ['endings, closing', 'Optional text for a meter running out ("stability_low", "time_high"…) and for finishing.'],
  ['teaching, table, tieins', 'The debrief’s teaching points, a table {caption, columns, rows}, and {mcat, ems} links.'],
];

export function RoundsWrite() {
  const lib = useLibrary();
  const [draft, setDraft] = useState('');
  const [msg, setMsg] = useState<{ bad?: boolean; text: string; list?: string[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function add(text: string) {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch (err) {
      return setMsg({ bad: true, text: `That isn’t valid JSON: ${(err as Error).message}` });
    }
    const arr = Array.isArray(data) ? data : [data];
    const problems: string[] = [];
    for (const c of arr) {
      const label = c && typeof c === 'object' && typeof (c as RoundsCase).id === 'string' ? `"${(c as RoundsCase).id}"` : 'Case';
      const errs = validateCase(c);
      errs.forEach((e) => problems.push(`${label}: ${e}`));
      if (!errs.length && CASES.some((b) => b.id === (c as RoundsCase).id)) problems.push(`${label}: that id belongs to a built-in case. Choose another id.`);
    }
    if (!arr.length) problems.push('There’s no case in that.');
    if (problems.length) return setMsg({ bad: true, text: 'The case needs a few fixes:', list: problems });
    const added = arr as RoundsCase[];
    const ids = new Set(added.map((c) => c.id));
    lib.setCustom([...lib.custom.filter((x) => !ids.has(x.id)), ...added]);
    setDraft('');
    setMsg({ text: `Added ${added.map((c) => c.title).join(', ')}. It’s in the list on Rounds’ page.` });
  }

  return (
    <TablePage title="Write a case" back="/rounds" backLabel="Rounds">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-3">
          <p className="text-muted-foreground max-w-2xl">
            Cases are JSON. Paste one below or choose a .json file: it’s checked, then kept on this phone and listed with the others. Start from the template to see every
            part.
          </p>
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
            aria-label="Case JSON"
            placeholder="Paste a case here, or insert the template to start one."
            className="min-h-72 font-mono text-[15px] leading-snug"
          />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => add(draft)} disabled={!draft.trim()}>
              <PenLine /> Add case
            </Button>
            <Button variant="outline" onClick={() => fileRef.current?.click()}>
              <FileUp /> Choose a file
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f)
                  void f.text().then((t) => {
                    setDraft(t);
                    add(t);
                  });
              }}
            />
            <Button variant="outline" onClick={() => setDraft(JSON.stringify(TEMPLATE, null, 2))}>
              <ClipboardList /> Insert template
            </Button>
          </div>
          {msg && (
            <Alert variant={msg.bad ? 'destructive' : 'default'}>
              <AlertDescription>
                <p className="font-semibold">{msg.text}</p>
                {msg.list && (
                  <ul className="mt-1 list-disc pl-5">
                    {msg.list.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                )}
              </AlertDescription>
            </Alert>
          )}
          {lib.custom.length > 0 && (
            <Panel title="Your cases">
              <ul className="divide-y">
                {lib.custom.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <Link href={`/rounds/case/${encodeURIComponent(c.id)}`} className="font-semibold underline-offset-4 hover:underline">
                        {c.title}
                      </Link>{' '}
                      <small className="text-muted-foreground">({c.id})</small>
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        lib.setCustom(lib.custom.filter((x) => x.id !== c.id));
                        setMsg({ text: `Removed ${c.title}.` });
                      }}
                    >
                      <Trash2 /> Remove
                    </Button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
        <Panel title="The fields" icon={<BookOpen className="text-primary size-5" />} className="self-start">
          <dl className="flex flex-col gap-3 text-sm">
            {FIELDS.map(([k, v]) => (
              <div key={k}>
                <dt className="font-mono font-semibold">{k}</dt>
                <dd className="text-muted-foreground">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    </TablePage>
  );
}

