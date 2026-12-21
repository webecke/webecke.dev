/**
 * 36 Questions' pages: the front page (who's playing, the packs, your game so far), the
 * deck maker (/questions/make), and the game itself (/questions/play), which fills the
 * screen so nothing scrolls while you play. Everything stays on this phone.
 */
import { Button, ButtonLink, Input, Label, cn } from '@webecke/ui';
import { ArrowLeft, ArrowRight, Check, Dices, Hourglass, MessagesSquare, Play, RefreshCw, RotateCcw, Shuffle, Smartphone, Sparkles, Users } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { madeDeck, newGame, packDeck, questionCount, readerOf, stepsOf, swapQuestion, canSwap, type Deck, type Game, type Step } from '../../../shared/questions/deck';
import {
  DEPTHS,
  DEPTH_INFO,
  LENGTHS,
  RELATIONS,
  RELATION_INFO,
  TOPICS,
  TOPIC_INFO,
  VIBES,
  VIBE_INFO,
  type Length,
  type Setup,
  type Topic,
} from '../../../shared/questions/generate';
import { PACKS, PACK_IDS, type PackId } from '../../../shared/questions/packs';
import { Link, navigate } from '../../router';
import { Panel, TablePage } from '../../table/parts';
import { useWakeLock } from '../../tv';
import { QuestionsIcon } from './art';
import { loadGame, loadNames, loadSetup, newSeed, saveGame, saveNames, saveSetup } from './storage';
import { trackPlay } from '../../plays';

const NAME = '36 Questions';

/** Starts a game with this deck and goes to it. */
function start(deck: Deck, names: [string, string], facing = false) {
  saveNames(names);
  saveGame(newGame(deck, names, facing));
  trackPlay('questions');
  navigate('/questions/play');
}

/** How far a game has got, as the front page says it. */
function progressOf(game: Game): { done: number; total: number } {
  const steps = stepsOf(game.deck);
  const done = steps.slice(0, game.at).filter((s) => s.kind === 'question').length;
  return { done, total: questionCount(game.deck) };
}

/* ---------- The front page ---------- */

export function QuestionsHome() {
  const [names, setNames] = useState(loadNames);
  const [length, setLength] = useState<Length>(36);
  const [saved, setSaved] = useState(loadGame);
  const progress = saved && progressOf(saved);

  return (
    <TablePage title={NAME} back="/" backLabel="All games">
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_50%_120%,var(--brand-accent),transparent_70%)] p-5 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <QuestionsIcon className="size-24 shrink-0 sm:size-40" />
          <div className="flex flex-col gap-2">
            <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Two people, one phone</p>
            <h1 className="font-heading text-5xl leading-none font-bold">{NAME}</h1>
            <p className="text-muted-foreground max-w-lg sm:text-lg">
              Sit close and take turns reading a question out. You both answer every one. The questions start easy and go a little deeper each set.
            </p>
          </div>
        </div>
      </section>

      {saved && progress && (
        <Panel title="Your game so far" icon={<MessagesSquare className="text-primary size-5" />}>
          <p className="text-muted-foreground">
            {saved.deck.title}, with {saved.names[0]} and {saved.names[1]}:{' '}
            {progress.done === 0 ? 'not started yet.' : `${progress.done} of ${progress.total} questions in.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/questions/play" size="lg">
              <Play /> Carry on
            </ButtonLink>
            <Button
              size="lg"
              variant="outline"
              onClick={() => {
                saveGame(null);
                setSaved(null);
              }}
            >
              <RotateCcw /> Start over
            </Button>
          </div>
        </Panel>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Who’s playing?" icon={<Users className="text-primary size-5" />}>
          <Names names={names} onChange={setNames} />
          <LengthPicker length={length} onChange={setLength} />
        </Panel>
        <Panel title="Make your own deck" icon={<Sparkles className="text-primary size-5" />} className="bg-[linear-gradient(160deg,var(--card),var(--highlight))]">
          <p className="text-muted-foreground">
            Say who you are to each other, the mood you’re in and how deep to go. Pick a few topics if you like. We’ll deal you a fresh deck, different every time.
          </p>
          <ButtonLink href="/questions/make" size="lg" className="sm:self-start">
            <Dices /> Make a deck
          </ButtonLink>
        </Panel>
      </div>

      <section aria-labelledby="packs-heading" className="flex flex-col gap-3">
        <h3 id="packs-heading" className="text-lg font-bold">
          Or pick a pack
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PACK_IDS.map((id) => (
            <PackCard key={id} id={id} onStart={() => start(packDeck(id, length, newSeed()), names)} length={length} />
          ))}
        </div>
      </section>

      <Panel title="How to play">
        <ul className="text-muted-foreground grid gap-2 sm:grid-cols-3">
          <li>Take turns reading the questions out loud. The card says whose turn it is. Pass the phone, or lay it flat and turn on Face each other.</li>
          <li>You both answer every question. Take your time: there’s no score and no wrong answer.</li>
          <li>Skip anything you’d rather not answer. In a deck you made, New question swaps it for another.</li>
        </ul>
      </Panel>
    </TablePage>
  );
}

function PackCard({ id, length, onStart }: { id: PackId; length: Length; onStart: () => void }) {
  const pack = PACKS[id];
  return (
    <div className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-4">
      <h4 className="font-heading text-xl font-bold">{pack.name}</h4>
      <p className="text-muted-foreground flex-1">{pack.blurb}</p>
      <p className="text-muted-foreground text-sm">{pack.setNames.join(' · ')}</p>
      <Button onClick={onStart} variant="outline" className="mt-1 sm:self-start" aria-label={`Start ${pack.name}, ${length} questions`}>
        <Play /> Start
      </Button>
    </div>
  );
}

function Names({ names, onChange }: { names: [string, string]; onChange: (names: [string, string]) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {([0, 1] as const).map((i) => (
        <div key={i} className="flex flex-col gap-1.5">
          <Label htmlFor={`questions-name-${i}`}>{i === 0 ? 'Reads first' : 'Reads second'}</Label>
          <Input
            id={`questions-name-${i}`}
            value={names[i]}
            maxLength={20}
            autoComplete="off"
            placeholder={`Player ${i + 1}`}
            onChange={(e) => {
              const next: [string, string] = [...names];
              next[i] = e.target.value;
              onChange(next);
            }}
          />
        </div>
      ))}
    </div>
  );
}

function LengthPicker({ length, onChange }: { length: Length; onChange: (length: Length) => void }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">How many questions?</legend>
      <div className="grid grid-cols-3 gap-2">
        {LENGTHS.map((n) => (
          <Chip key={n} on={length === n} onClick={() => onChange(n)}>
            <span className="font-bold">{n}</span>
            <span className="text-xs opacity-80">{n === 12 ? 'about 20 min' : n === 24 ? 'about 40 min' : 'about an hour'}</span>
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

/** A choice you tap: on or off, at least 44px tall. */
function Chip({ on, onClick, children, className }: { on: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'focus-visible:ring-ring flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center leading-tight transition-colors focus-visible:ring-2 focus-visible:outline-none',
        on ? 'bg-primary text-primary-foreground border-primary' : 'bg-card hover:bg-muted',
        className,
      )}
    >
      {children}
    </button>
  );
}

/* ---------- The deck maker ---------- */

export function QuestionsMake() {
  const [setup, setSetup] = useState<Setup>(loadSetup);
  const [names, setNames] = useState(loadNames);
  const change = (part: Partial<Setup>) => {
    const next = { ...setup, ...part };
    setSetup(next);
    saveSetup(next);
  };
  const toggleTopic = (topic: Topic) => change({ topics: setup.topics.includes(topic) ? setup.topics.filter((t) => t !== topic) : [...setup.topics, topic] });

  return (
    <TablePage title="Make your own deck" back="/questions" backLabel={NAME}>
      <form
        className="grid gap-4 md:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(madeDeck(setup, newSeed()), names);
        }}
      >
        <Panel title="Who are you to each other?">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {RELATIONS.map((r) => (
              <Chip key={r} on={setup.relation === r} onClick={() => change({ relation: r })}>
                <span className="font-semibold">{RELATION_INFO[r].name}</span>
                <span className="text-xs opacity-80">{RELATION_INFO[r].line}</span>
              </Chip>
            ))}
          </div>
        </Panel>
        <Panel title="What mood are you in?">
          <div className="grid grid-cols-3 gap-2">
            {VIBES.map((v) => (
              <Chip key={v} on={setup.vibe === v} onClick={() => change({ vibe: v })}>
                <span className="font-semibold">{VIBE_INFO[v].name}</span>
                <span className="text-xs opacity-80">{VIBE_INFO[v].line}</span>
              </Chip>
            ))}
          </div>
          <h3 className="pt-1 text-lg font-bold">How deep should it go?</h3>
          <div className="grid grid-cols-3 gap-2">
            {DEPTHS.map((d) => (
              <Chip key={d} on={setup.depth === d} onClick={() => change({ depth: d })}>
                <span className="font-semibold">{DEPTH_INFO[d].name}</span>
                <span className="text-xs opacity-80">{DEPTH_INFO[d].line}</span>
              </Chip>
            ))}
          </div>
        </Panel>
        <Panel title="What to talk about" action={<span className="text-muted-foreground text-sm">{setup.topics.length ? `${setup.topics.length} picked` : 'A bit of everything'}</span>}>
          <p className="text-muted-foreground text-sm">Pick as many as you like, or none for a mix.</p>
          <div className="grid grid-cols-2 gap-2">
            {TOPICS.map((t) => (
              <Chip key={t} on={setup.topics.includes(t)} onClick={() => toggleTopic(t)} className="flex-row gap-1.5">
                {setup.topics.includes(t) && <Check className="size-4" aria-hidden />}
                <span className="font-semibold">{TOPIC_INFO[t]}</span>
              </Chip>
            ))}
          </div>
        </Panel>
        <Panel title="Who’s playing?">
          <Names names={names} onChange={setNames} />
          <LengthPicker length={setup.length} onChange={(length) => change({ length })} />
          <Button type="submit" size="lg" className="mt-1 sm:self-start">
            <Shuffle /> Deal our questions
          </Button>
        </Panel>
      </form>
    </TablePage>
  );
}

/* ---------- Playing ---------- */

export function QuestionsPlay() {
  const [game, setGame] = useState<Game | null>(loadGame);
  useEffect(() => {
    if (!game) navigate('/questions', true);
  }, [game]);
  // Nothing under the game scrolls, and the screen stays awake while you talk.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('play-full');
    return () => root.classList.remove('play-full');
  }, []);
  useWakeLock(!!game);
  if (!game) return null;
  const change = (next: Game) => {
    saveGame(next);
    setGame(next);
  };
  return <Playing game={game} onChange={change} />;
}

function Playing({ game, onChange }: { game: Game; onChange: (game: Game) => void }) {
  const steps = stepsOf(game.deck);
  const at = Math.min(game.at, steps.length - 1);
  const step = steps[at]!;
  const total = questionCount(game.deck);
  const number = step.kind === 'question' ? step.number : step.kind === 'end' ? total : steps.slice(0, at).filter((s) => s.kind === 'question').length;
  const go = (to: number) => onChange({ ...game, at: Math.max(0, Math.min(steps.length - 1, to)) });
  const next = () => go(at + 1);
  const back = () => go(at - 1);

  // Arrow keys move through the deck on a computer.
  const keys = useRef({ next, back });
  keys.current = { next, back };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.altKey || e.ctrlKey || e.metaKey || el?.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight' || ((e.key === ' ' || e.key === 'Enter') && !el?.closest('button, a'))) {
        e.preventDefault();
        keys.current.next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        keys.current.back();
      }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);

  // A swipe left moves on; a swipe right goes back.
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);

  const reader = step.kind === 'question' ? readerOf(step.number) : 0;
  const turned = game.facing && step.kind === 'question' && reader === 1;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" style={{ height: 'calc(100svh - 3.5rem - 3px - env(safe-area-inset-top))' }}>
      <div className="flex items-center gap-2">
        <Link href="/questions" aria-label={NAME} className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-lg font-bold">{game.deck.title}</h2>
        <Button
          variant={game.facing ? 'default' : 'outline'}
          size="sm"
          aria-pressed={game.facing}
          onClick={() => onChange({ ...game, facing: !game.facing })}
          title="For a phone lying flat between you: each question turns to face whoever reads it"
        >
          <Smartphone /> Face each other
        </Button>
      </div>
      <div className="flex items-center gap-3">
        <div className="bg-muted h-2 flex-1 overflow-hidden rounded-full" role="progressbar" aria-label="Questions asked" aria-valuemin={0} aria-valuemax={total} aria-valuenow={number}>
          <div className="bg-primary h-full rounded-full transition-[width] duration-300" style={{ width: `${(number / total) * 100}%` }} />
        </div>
        <span className="text-muted-foreground shrink-0 text-sm tabular-nums">
          {number} / {total}
        </span>
      </div>

      <div
        className="flex min-h-0 flex-1 touch-pan-y"
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        }}
        onPointerUp={(e) => {
          const s = swipe.current;
          swipe.current = null;
          if (!s || s.id !== e.pointerId) return;
          const dx = e.clientX - s.x;
          if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(e.clientY - s.y)) (dx < 0 ? next : back)();
        }}
        onPointerCancel={() => (swipe.current = null)}
      >
        <article key={at} aria-live="polite" className={cn('questions-card bg-card shadow-card flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto rounded-3xl border p-6 text-center sm:p-10', turned && 'rotate-180')}>
          <StepCard step={step} game={game} onRestart={() => onChange({ ...game, at: 0 })} />
        </article>
      </div>

      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
        <Button variant="outline" size="lg" onClick={back} disabled={at === 0} aria-label="Back">
          <ArrowLeft />
        </Button>
        <div className="flex justify-center">
          {step.kind === 'question' && canSwap(game.deck) && (
            <Button variant="ghost" onClick={() => onChange({ ...game, deck: swapQuestion(game.deck, step.set, step.index, newSeed()) })}>
              <RefreshCw /> New question
            </Button>
          )}
        </div>
        {step.kind === 'end' ? (
          <ButtonLink href="/questions" size="lg" onClick={() => saveGame(null)}>
            Done
          </ButtonLink>
        ) : (
          <Button size="lg" onClick={next}>
            {step.kind === 'set' ? 'Begin' : 'Next'} <ArrowRight />
          </Button>
        )}
      </div>
    </div>
  );
}

function StepCard({ step, game, onRestart }: { step: Step; game: Game; onRestart: () => void }) {
  const { deck, names } = game;
  if (step.kind === 'set') {
    const set = deck.sets[step.set]!;
    return (
      <>
        <p className="text-primary text-sm font-semibold tracking-[0.25em] uppercase">
          Set {step.set + 1} of {deck.sets.length}
        </p>
        <h3 className="font-heading text-4xl font-bold sm:text-5xl">{set.name}</h3>
        <p className="text-muted-foreground max-w-md text-lg">
          {set.questions.length} questions.{' '}
          {step.set === 0
            ? `Take turns reading them out, and both of you answer each one. ${names[0]} reads first.`
            : step.set === deck.sets.length - 1
              ? 'The last set goes deepest. Take your time, and skip anything you’d rather not answer.'
              : 'A little more personal now. Keep taking turns.'}
        </p>
      </>
    );
  }
  if (step.kind === 'question') {
    const q = deck.sets[step.set]!.questions[step.index]!;
    return (
      <>
        <p className="bg-highlight text-highlight-foreground rounded-full px-3 py-1 text-sm font-semibold">
          {names[readerOf(step.number)]} reads
        </p>
        <p className="font-heading text-2xl leading-snug font-bold text-balance sm:text-4xl">{q.text}</p>
        <p className="text-muted-foreground text-sm">
          Question {step.number}, {deck.sets[step.set]!.name.toLowerCase()}
        </p>
      </>
    );
  }
  return <EndCard deck={deck} names={names} onRestart={onRestart} />;
}

function EndCard({ deck, names, onRestart }: { deck: Deck; names: [string, string]; onRestart: () => void }) {
  const { closer, source } = deck;
  const length = questionCount(deck) as Length;
  // A whole pack dealt again is the same deck, so only a shorter one or a made deck deals again.
  const again =
    source.kind === 'made'
      ? { label: 'Deal a new deck', deal: () => start(madeDeck(source.setup, newSeed()), names) }
      : length < 36
        ? { label: 'Same pack, other questions', deal: () => start(packDeck(source.pack, length, newSeed()), names) }
        : null;
  return (
    <>
      <p className="text-primary text-sm font-semibold tracking-[0.25em] uppercase">All {questionCount(deck)} asked</p>
      <h3 className="font-heading text-3xl font-bold sm:text-4xl">One last thing</h3>
      <p className="max-w-md text-lg text-balance">{closer.text}</p>
      {closer.seconds && <Timer seconds={closer.seconds} />}
      <div className="flex flex-wrap justify-center gap-2 pt-2">
        <Button variant="outline" onClick={onRestart}>
          <RotateCcw /> From the top
        </Button>
        {again && (
          <Button variant="outline" onClick={again.deal}>
            <Shuffle /> {again.label}
          </Button>
        )}
      </div>
    </>
  );
}

function Timer({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (left === null || left <= 0) return;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  if (left === null)
    return (
      <Button size="lg" onClick={() => setLeft(seconds)}>
        <Hourglass /> Start the timer
      </Button>
    );
  const m = Math.floor(left / 60);
  const s = String(left % 60).padStart(2, '0');
  return (
    <p className="font-heading text-5xl font-bold tabular-nums" role="timer" aria-live="off">
      {left > 0 ? `${m}:${s}` : 'Time'}
    </p>
  );
}
