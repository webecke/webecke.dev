/**
 * 20 Questions' pages: the front page (/twenty), and three ways to play, each filling the
 * screen so nothing scrolls while you play:
 *
 * - /twenty/play: with friends on one phone. One thinks of something, the rest ask out
 *   loud, and the phone keeps count and score (shared/twenty/friends.ts).
 * - /twenty/phone: "Stump the phone". You think of something, and the phone asks
 *   (shared/twenty/solver.ts).
 * - /twenty/solo: "Read the phone's mind". The phone thinks of something, and you ask
 *   from its list of questions (shared/twenty/solo.ts).
 *
 * Everything runs and stays on this phone.
 */
import { Button, ButtonLink, Dialog, Input, Label, cn } from '@webecke/ui';
import { ArrowLeft, Brain, Check, Crown, Eye, EyeOff, Lightbulb, MessageCircleQuestion, Play, Plus, RotateCcw, Send, Smartphone, Sparkles, Undo2, Users, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ANSWER_NAMES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  NAME_LENGTH,
  QUESTION_LENGTH,
  answerQuestion,
  leftOf,
  makeGuess,
  nameOf,
  newFriendsGame,
  nextRound,
  rethink,
  startAsking,
  undo,
  usedOf,
  winnerOf,
  type Answer,
  type Entry,
  type FriendsGame,
} from '../../../shared/twenty/friends';
import { GUESS_LENGTH, answerOf, ask, askedIn, guess, newSoloGame, secretOf, soloOver, soloWon, type SoloGame } from '../../../shared/twenty/solo';
import { MAX_QUESTIONS, REPLY_NAMES, answer as answerPhone, isOver, isWon, judgeGuess, leaders, newPhoneGame, nextMove, undoTurn, used, type PhoneGame, type Reply } from '../../../shared/twenty/solver';
import {
  CATEGORIES,
  CATEGORY_INFO,
  GROUPS,
  GROUP_NAMES,
  QUESTIONS,
  categoryPhrase,
  findThing,
  questionText,
  suggest,
  truthOf,
  type Category,
  type QuestionId,
  type Truth,
} from '../../../shared/twenty/things';
import { Link, navigate } from '../../router';
import { Panel, TablePage } from '../../table/parts';
import { useWakeLock } from '../../tv';
import { TwentyIcon } from './art';
import { loadFriends, loadNames, loadPhone, loadSolo, newSeed, saveFriends, saveNames, savePhone, saveSolo } from './storage';
import { trackPlay } from '../../plays';

const NAME = '20 Questions';

/* ---------- The front page ---------- */

export function TwentyHome() {
  const [names, setNames] = useState(loadNames);
  const [saved, setSaved] = useState(loadFriends);
  const [category, setCategory] = useState<Category | null>(null);
  const phone = useMemo(loadPhone, []);
  const phoneGoing = phone && phone.turns.length > 0 && !isOver(phone);

  const startFriends = () => {
    saveNames(names);
    saveFriends(newFriendsGame(names));
    navigate('/twenty/play');
  };

  return (
    <TablePage title={NAME} back="/" backLabel="All games">
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_50%_120%,var(--highlight),transparent_70%)] p-5 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <TwentyIcon className="size-24 shrink-0 sm:size-40" />
          <div className="flex flex-col gap-2">
            <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Think of something</p>
            <h1 className="font-heading text-5xl leading-none font-bold">{NAME}</h1>
            <p className="text-muted-foreground max-w-lg sm:text-lg">
              One of you thinks of an animal, a person, a place, a food or a thing. Everyone else has twenty yes-or-no questions to guess it.
            </p>
          </div>
        </div>
      </section>

      {saved && (
        <Panel title="Your game so far" icon={<Users className="text-primary size-5" />}>
          <p className="text-muted-foreground">
            {saved.played === 0 ? 'First round' : `${saved.played} ${saved.played === 1 ? 'round' : 'rounds'} played`}, with {saved.names.map((_, i) => nameOf(saved, i)).join(', ')}.
          </p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/twenty/play" size="lg">
              <Play /> Carry on
            </ButtonLink>
            <Button
              size="lg"
              variant="outline"
              onClick={() => {
                saveFriends(null);
                setSaved(null);
              }}
            >
              <RotateCcw /> Start over
            </Button>
          </div>
        </Panel>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Pass the phone" icon={<Users className="text-primary size-5" />} className="md:row-span-2">
          <p className="text-muted-foreground">Two to eight of you, one phone. Take turns thinking of something; the phone counts the questions and keeps score.</p>
          <NamesEditor names={names} onChange={setNames} />
          <Button size="lg" className="mt-1 sm:self-start" onClick={startFriends}>
            <Play /> {saved ? 'Start a new game' : 'Start'}
          </Button>
        </Panel>

        <Panel title="Stump the phone" icon={<Brain className="text-primary size-5" />} className="bg-[linear-gradient(160deg,var(--card),var(--highlight))]">
          <p className="text-muted-foreground">You think of something, and the phone asks the questions. Can it get yours in twenty?</p>
          <div className="flex flex-wrap gap-2">
            {phoneGoing && (
              <ButtonLink href="/twenty/phone" size="lg">
                <Play /> Carry on
              </ButtonLink>
            )}
            <Button
              size="lg"
              variant={phoneGoing ? 'outline' : 'default'}
              onClick={() => {
                savePhone(newPhoneGame(newSeed()));
                navigate('/twenty/phone');
              }}
            >
              <Sparkles /> {phoneGoing ? 'New game' : 'Play'}
            </Button>
          </div>
        </Panel>

        <Panel title="Read the phone’s mind" icon={<Smartphone className="text-primary size-5" />}>
          <p className="text-muted-foreground">The phone thinks of something. Pick your questions from its list, and guess it in twenty.</p>
          <CategoryChips value={category} onChange={setCategory} />
          <Button
            size="lg"
            className="sm:self-start"
            onClick={() => {
              saveSolo(newSoloGame(category, Math.random));
              navigate('/twenty/solo');
            }}
          >
            <MessageCircleQuestion /> Play
          </Button>
        </Panel>
      </div>

      <Panel title="How to play">
        <ul className="text-muted-foreground grid gap-2 sm:grid-cols-3">
          <li>The thinker picks something and says what kind of thing it is. Writing it down is optional, and it shows at the end, so there’s no changing it halfway.</li>
          <li>Everyone else asks questions that can be answered yes or no. Each answer uses one of the twenty, and so does each guess.</li>
          <li>Guess it and the guesser scores a point. Get through all twenty without anyone guessing it and the thinker scores.</li>
        </ul>
      </Panel>
    </TablePage>
  );
}

function NamesEditor({ names, onChange }: { names: string[]; onChange: (names: string[]) => void }) {
  const set = (i: number, value: string) => onChange(names.map((n, j) => (j === i ? value : n)));
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="twenty-name-0">Who’s playing?</Label>
      <ol className="grid gap-2 sm:grid-cols-2">
        {names.map((name, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <Input id={`twenty-name-${i}`} value={name} maxLength={NAME_LENGTH} autoComplete="off" placeholder={`Player ${i + 1}`} aria-label={`Player ${i + 1}`} onChange={(e) => set(i, e.target.value)} />
            {names.length > MIN_PLAYERS && (
              <Button variant="ghost" size="icon" aria-label={`Remove player ${i + 1}`} onClick={() => onChange(names.filter((_, j) => j !== i))}>
                <X />
              </Button>
            )}
          </li>
        ))}
      </ol>
      {names.length < MAX_PLAYERS && (
        <Button variant="outline" className="sm:self-start" onClick={() => onChange([...names, ''])}>
          <Plus /> Add a player
        </Button>
      )}
    </div>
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
        'focus-visible:ring-ring flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-center leading-tight font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none',
        on ? 'bg-primary text-primary-foreground border-primary' : 'bg-card hover:bg-muted',
        className,
      )}
    >
      {children}
    </button>
  );
}

function CategoryChips({ value, onChange }: { value: Category | null; onChange: (c: Category | null) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">What kind of thing?</legend>
      <div className="grid grid-cols-3 gap-2">
        <Chip on={value === null} onClick={() => onChange(null)}>
          Anything
        </Chip>
        {CATEGORIES.map((c) => (
          <Chip key={c} on={value === c} onClick={() => onChange(c)}>
            {CATEGORY_INFO[c].name}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

/* ---------- What the play pages share ---------- */

/** Fills the screen under the header: nothing behind it scrolls, and the screen stays awake. */
function PlayScreen({ title, action, children }: { title: ReactNode; action?: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('play-full');
    return () => root.classList.remove('play-full');
  }, []);
  useWakeLock(true);
  return (
    <div
      className="mx-auto flex w-full max-w-4xl flex-col gap-3 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      style={{ height: 'calc(100svh - 3.5rem - 3px - env(safe-area-inset-top))' }}
    >
      <div className="flex items-center gap-2">
        <Link href="/twenty" aria-label={NAME} className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-lg font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </div>
  );
}

/** The body of a play page: one column on a phone; on a wider screen, the log moves to its own column on the right (placed by hand: a spanned row would put it first). */
function PlayBody({ main, log }: { main: ReactNode; log: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:grid-rows-[minmax(0,1fr)] md:gap-5">
      <div className="contents md:col-start-1 md:row-start-1 md:flex md:min-h-0 md:flex-col md:gap-3">{main}</div>
      {log}
    </div>
  );
}

type Pip = 'yes' | 'no' | 'sometimes' | 'unsure' | 'miss' | 'hit';
const PIP_CLASS: Record<Pip, string> = {
  yes: 'bg-emerald-500 border-emerald-500',
  no: 'bg-rose-500 border-rose-500',
  sometimes: 'bg-amber-400 border-amber-400',
  unsure: 'bg-slate-400 border-slate-400',
  miss: 'bg-violet-500 border-violet-500',
  hit: 'bg-[var(--brand-accent)] border-[var(--brand-accent)] scale-125',
};

/** How many are used and left: the count, and twenty dots colored by each answer. */
function Counter({ pips, note }: { pips: Pip[]; note?: ReactNode }) {
  const left = MAX_QUESTIONS - pips.length;
  return (
    <div className="bg-card shadow-card flex items-center gap-4 rounded-2xl border px-4 py-3">
      <div className="flex shrink-0 flex-col items-center leading-none" role="status" aria-live="polite">
        <span className={cn('font-heading text-4xl font-bold tabular-nums', left <= 5 && left > 0 && 'text-rose-600 dark:text-rose-400')}>{left}</span>
        <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">left</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="grid grid-cols-10 gap-1.5" aria-hidden>
          {Array.from({ length: MAX_QUESTIONS }, (_, i) => (
            <span key={i} className={cn('aspect-square w-full max-w-4 justify-self-center rounded-full border-2 transition-all duration-300', pips[i] ? PIP_CLASS[pips[i]!] : 'border-border bg-muted')} />
          ))}
        </div>
        {note && <p className="text-muted-foreground truncate text-sm">{note}</p>}
      </div>
    </div>
  );
}

const TRUTH_PIP: Record<Truth, Pip> = { yes: 'yes', no: 'no', sometimes: 'sometimes' };

/** A scrolling list of what's been asked, newest at the bottom, kept in view. */
function Log({ children, empty, className, count }: { children: ReactNode; empty: ReactNode; className?: string; count: number }) {
  const box = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count]);
  return (
    <div className={cn('bg-card shadow-card flex min-h-0 flex-1 flex-col rounded-2xl border md:col-start-2 md:row-start-1', className)}>
      <h3 className="text-muted-foreground border-b px-4 py-2 text-sm font-semibold">Asked so far</h3>
      {count === 0 ? (
        <p className="text-muted-foreground flex flex-1 items-center justify-center p-4 text-center text-sm">{empty}</p>
      ) : (
        <ol ref={box} className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain p-2">
          {children}
        </ol>
      )}
    </div>
  );
}

const BADGE_CLASS: Record<Pip, string> = {
  yes: 'bg-emerald-600 text-white',
  no: 'bg-rose-600 text-white',
  sometimes: 'bg-amber-400 text-amber-950',
  unsure: 'bg-slate-500 text-white',
  miss: 'bg-violet-600 text-white',
  hit: 'bg-primary text-primary-foreground',
};

function LogRow({ n, text, badge, label, fresh }: { n: number; text: ReactNode; badge: Pip; label: string; fresh?: boolean }) {
  return (
    <li className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5', fresh && 'twenty-fresh')}>
      <span className="text-muted-foreground w-6 shrink-0 text-right text-sm tabular-nums">{n}.</span>
      <span className="min-w-0 flex-1 text-[15px] leading-snug">{text}</span>
      <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-sm font-bold', BADGE_CLASS[badge])}>{label}</span>
    </li>
  );
}

const ANSWER_BUTTON: Record<Answer, string> = {
  yes: 'bg-emerald-600 text-white hover:bg-emerald-600/90 active:bg-emerald-700',
  no: 'bg-rose-600 text-white hover:bg-rose-600/90 active:bg-rose-700',
  sometimes: 'bg-amber-400 text-amber-950 hover:bg-amber-400/90 active:bg-amber-500',
  unsure: '',
};

/** Yes, No, Sometimes and Not sure, big. */
function AnswerButtons({ onAnswer, disabled }: { onAnswer: (a: Answer) => void; disabled?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(['yes', 'no', 'sometimes', 'unsure'] as const).map((a) => (
        <Button key={a} size="lg" variant={a === 'unsure' ? 'outline' : 'default'} className={cn('h-14 text-lg', ANSWER_BUTTON[a])} disabled={disabled} onClick={() => onAnswer(a)}>
          {ANSWER_NAMES[a]}
        </Button>
      ))}
    </div>
  );
}

/** The big centered card in the middle of a play page. */
function Stage({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('twenty-card bg-card shadow-card flex min-h-0 flex-col items-center justify-center gap-3 overflow-y-auto rounded-3xl border p-5 text-center sm:p-8', className)}>{children}</section>;
}

/* ---------- With friends ---------- */

export function TwentyPlay() {
  const [game, setGame] = useState<FriendsGame | null>(loadFriends);
  useEffect(() => {
    if (!game) navigate('/twenty', true);
  }, [game]);
  if (!game) return null;
  const change = (next: FriendsGame) => {
    saveFriends(next);
    setGame(next);
  };
  const { round } = game;
  const thinker = nameOf(game, round.thinker);
  return (
    <PlayScreen title={round.phase === 'think' ? `Round ${game.played + 1}` : `${thinker} is thinking of ${categoryPhrase(round.category)}`} action={round.phase === 'ask' && round.secret ? <Peek secret={round.secret} /> : undefined}>
      {round.phase === 'think' ? <Thinking key={game.played} game={game} onChange={change} /> : <Asking key={`${game.played}-${round.thinker}`} game={game} onChange={change} />}
    </PlayScreen>
  );
}

/** Shows the thinker what they wrote down, for a moment, while nobody's looking. */
function Peek({ secret }: { secret: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(false), 3000);
    return () => clearTimeout(t);
  }, [shown]);
  return (
    <Button variant="outline" onClick={() => setShown(!shown)} aria-pressed={shown} className="max-w-[45%]">
      {shown ? <EyeOff /> : <Eye />}
      <span className="truncate">{shown ? secret : 'Peek'}</span>
    </Button>
  );
}

function Thinking({ game, onChange }: { game: FriendsGame; onChange: (g: FriendsGame) => void }) {
  const [category, setCategory] = useState<Category | null>(null);
  const [secret, setSecret] = useState('');
  const [idea, setIdea] = useState<string | null>(null);
  const seen = useRef<string[]>([]);
  const thinker = nameOf(game, game.round.thinker);
  const nextIdea = (c: Category | null) => {
    const t = suggest(c, Math.random, seen.current);
    seen.current = [...seen.current.slice(-30), t.name];
    setIdea(t.name);
    return t;
  };

  return (
    <>
      <Stage className="flex-1 justify-start sm:justify-center">
        <p className="bg-highlight text-highlight-foreground rounded-full px-3 py-1 text-sm font-semibold">{thinker} thinks</p>
        <h3 className="font-heading text-3xl font-bold sm:text-4xl">Think of something</h3>
        <p className="text-muted-foreground max-w-md">Everyone else, look away for a moment.</p>
        <div className="w-full max-w-md text-left">
          <CategoryChips
            value={category}
            onChange={(c) => {
              setCategory(c);
              if (idea) nextIdea(c);
            }}
          />
        </div>
        <div className="flex w-full max-w-md flex-col gap-1.5 text-left">
          <Label htmlFor="twenty-secret">Write it down (optional)</Label>
          <div className="flex gap-2">
            <Input id="twenty-secret" value={secret} maxLength={40} autoComplete="off" autoCapitalize="off" placeholder="Only shown at the end" onChange={(e) => setSecret(e.target.value)} />
            <Button variant="outline" onClick={() => nextIdea(category)} aria-label="Give me an idea">
              <Lightbulb /> Idea
            </Button>
          </div>
          {idea && (
            <div className="bg-highlight text-highlight-foreground mt-1 flex flex-wrap items-center gap-2 rounded-xl px-3 py-2">
              <span className="min-w-0 flex-1 basis-full sm:basis-0">
                How about <strong>{idea}</strong>?
              </span>
              <Button onClick={() => setSecret(idea)}>
                <Check /> Use it
              </Button>
              <Button variant="outline" onClick={() => nextIdea(category)}>
                Another
              </Button>
            </div>
          )}
        </div>
      </Stage>
      <Button size="lg" className="h-14 text-lg" onClick={() => {
          // A go is one thing to guess: each round starts here.
          trackPlay('twenty');
          onChange(startAsking(game, category, secret));
        }}>
        <Play /> Got it: start asking
      </Button>
    </>
  );
}

const ENTRY_PIP = (e: Entry): Pip => (e.kind === 'ask' ? e.answer : e.right ? 'hit' : 'miss');

function Asking({ game, onChange }: { game: FriendsGame; onChange: (g: FriendsGame) => void }) {
  const { round } = game;
  const [text, setText] = useState('');
  const [guessing, setGuessing] = useState(false);
  const [guessText, setGuessText] = useState('');
  const others = game.names.map((_, i) => i).filter((i) => i !== round.thinker);
  const [by, setBy] = useState<number | null>(others.length === 1 ? others[0]! : null);
  const left = leftOf(round);
  const thinker = nameOf(game, round.thinker);
  const over = round.phase === 'over';
  const won = winnerOf(round);

  const doAnswer = (a: Answer) => {
    onChange(answerQuestion(game, a, text));
    setText('');
  };
  const doGuess = (right: boolean) => {
    onChange(makeGuess(game, right, guessText, by));
    setGuessText('');
    setGuessing(false);
  };

  const log = (
    <Log count={round.entries.length} empty={`Ask yes-or-no questions out loud. ${thinker} answers, and taps the answer here.`}>
      {round.entries.map((e, i) => (
        <LogRow
          key={i}
          n={i + 1}
          fresh={i === round.entries.length - 1}
          badge={ENTRY_PIP(e)}
          label={e.kind === 'ask' ? ANSWER_NAMES[e.answer] : e.right ? 'Right!' : 'Not it'}
          text={e.kind === 'ask' ? e.text || <span className="text-muted-foreground">A question</span> : <>Guess{e.by !== null && ` by ${nameOf(game, e.by)}`}: {e.text || '…'}</>}
        />
      ))}
    </Log>
  );

  if (over && won) {
    const who = won.side === 'guessers' ? (won.by !== null ? nameOf(game, won.by) : game.names.length === 2 ? nameOf(game, 1 - round.thinker) : null) : null;
    const nextThinker = nameOf(game, (round.thinker + 1) % game.names.length);
    return (
      <PlayBody
        main={
          <>
            <Stage className="shrink-0 md:flex-1">
              <p className="text-primary text-sm font-semibold tracking-[0.25em] uppercase">{won.side === 'guessers' ? `Got it in ${usedOf(round)}` : 'All twenty used'}</p>
              <h3 className="font-heading text-3xl font-bold sm:text-4xl">{won.side === 'guessers' ? `${who ?? 'Someone'} guessed it!` : `${thinker} stumped everyone!`}</h3>
              <p className="text-lg">{round.secret ? <>It was <strong>{round.secret}</strong>.</> : `${thinker}, tell them what it was!`}</p>
              <Scores game={game} />
            </Stage>
            <div className="order-last grid grid-cols-[auto_1fr] gap-2 md:order-none md:mt-auto">
              <Button variant="outline" size="lg" onClick={() => onChange(undo(game))} aria-label="Undo the last answer">
                <Undo2 />
              </Button>
              <Button size="lg" className="h-14 text-lg" onClick={() => onChange(nextRound(game))}>
                Next round: {nextThinker} thinks
              </Button>
            </div>
          </>
        }
        log={log}
      />
    );
  }

  return (
    <PlayBody
      main={
        <>
          <Counter
            pips={round.entries.map(ENTRY_PIP)}
            note={left <= 5 ? `${left === 1 ? 'Last one' : `Only ${left} left`}: time to guess!` : `${usedOf(round)} asked. Guesses count too.`}
          />
          <div className="hidden min-h-0 flex-1 md:flex">
            <Stage className="flex-1">
              <p className="text-muted-foreground">{thinker} is thinking of</p>
              <p className="font-heading text-4xl font-bold">{categoryPhrase(round.category)}</p>
              <p className="text-muted-foreground max-w-sm">Ask out loud. {thinker} answers and taps it below; type the question too, if you’d like a record.</p>
            </Stage>
          </div>
          {guessing ? (
            <div className="bg-card shadow-card order-last flex flex-col gap-2 rounded-2xl border p-3 md:order-none">
              {others.length > 1 && (
                <fieldset>
                  <legend className="mb-1.5 text-sm font-medium">Who’s guessing?</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {others.map((i) => (
                      <Chip key={i} on={by === i} onClick={() => setBy(by === i ? null : i)} className="px-3">
                        {nameOf(game, i)}
                      </Chip>
                    ))}
                  </div>
                </fieldset>
              )}
              <Input value={guessText} maxLength={QUESTION_LENGTH} autoComplete="off" placeholder="Their guess (optional)" aria-label="Their guess" onChange={(e) => setGuessText(e.target.value)} />
              <div className="grid grid-cols-[auto_1fr_1fr] gap-2">
                <Button variant="ghost" size="lg" aria-label="Cancel the guess" onClick={() => setGuessing(false)}>
                  <X />
                </Button>
                <Button size="lg" variant="outline" className="h-14 text-lg" onClick={() => doGuess(false)}>
                  Not it
                </Button>
                <Button size="lg" className={cn('h-14 text-lg', ANSWER_BUTTON.yes)} onClick={() => doGuess(true)}>
                  <Check /> Right!
                </Button>
              </div>
            </div>
          ) : (
            <div className="order-last flex flex-col gap-2 md:order-none">
              <Input
                value={text}
                maxLength={QUESTION_LENGTH}
                autoComplete="off"
                enterKeyHint="done"
                placeholder="Type the question (optional)"
                aria-label="The question (optional)"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
              <AnswerButtons onAnswer={doAnswer} />
              <div className="grid grid-cols-[auto_1fr] gap-2">
                <Button
                  variant="outline"
                  size="lg"
                  disabled={round.entries.length === 0}
                  onClick={() => onChange(undo(game))}
                  aria-label="Undo the last answer"
                  title="Undo the last answer"
                >
                  <Undo2 />
                </Button>
                {round.entries.length === 0 ? (
                  <Button variant="outline" size="lg" onClick={() => onChange(rethink(game))}>
                    <RotateCcw /> Change what I’m thinking of
                  </Button>
                ) : (
                  <Button variant="secondary" size="lg" onClick={() => setGuessing(true)}>
                    <Lightbulb /> Someone’s guessing
                  </Button>
                )}
              </div>
            </div>
          )}
        </>
      }
      log={log}
    />
  );
}

function Scores({ game }: { game: FriendsGame }) {
  const top = Math.max(...game.scores);
  const order = game.names.map((_, i) => i).sort((a, b) => game.scores[b]! - game.scores[a]! || a - b);
  return (
    <ul className="flex flex-wrap justify-center gap-1.5 pt-1" aria-label="Scores">
      {order.map((i) => (
        <li key={i} className={cn('flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm', game.scores[i] === top && top > 0 && 'bg-highlight text-highlight-foreground border-transparent font-semibold')}>
          {game.scores[i] === top && top > 0 && <Crown className="size-4" aria-hidden />}
          {nameOf(game, i)} <span className="font-bold tabular-nums">{game.scores[i]}</span>
        </li>
      ))}
    </ul>
  );
}

/* ---------- Stump the phone ---------- */

const REPLY_PIP: Record<Reply, Pip> = { yes: 'yes', no: 'no', sometimes: 'sometimes', unsure: 'unsure' };

export function TwentyPhone() {
  const [game, setGame] = useState<PhoneGame>(() => loadPhone() ?? newPhoneGame(newSeed()));
  const [ready, setReady] = useState(game.turns.length > 0);
  const change = (next: PhoneGame) => {
    savePhone(next);
    setGame(next);
  };
  const restart = () => {
    change(newPhoneGame(newSeed()));
    setReady(false);
  };
  const move = nextMove(game);
  const over = isOver(game);
  const n = used(game) + 1;

  const log = (
    <Log className="hidden md:flex" count={game.turns.length} empty="The phone’s questions and your answers show here.">
      {game.turns.map((t, i) =>
        t.kind === 'ask' ? (
          <LogRow key={i} n={i + 1} text={questionText(t.q)} badge={REPLY_PIP[t.reply]} label={REPLY_NAMES[t.reply]} />
        ) : (
          <LogRow key={i} n={i + 1} text={`Is it ${t.thing}?`} badge={t.right ? 'hit' : 'miss'} label={t.right ? 'Yes!' : 'No'} />
        ),
      )}
    </Log>
  );

  return (
    <PlayScreen
      title="Stump the phone"
      action={
        ready && (
          <Button variant="outline" onClick={restart}>
            <RotateCcw /> New game
          </Button>
        )
      }
    >
      {!ready ? (
        <>
          <Stage className="flex-1">
            <Brain className="text-primary size-14" aria-hidden />
            <h3 className="font-heading text-3xl font-bold sm:text-4xl">Think of something</h3>
            <p className="text-muted-foreground max-w-md text-lg">An animal, a person, a place, a food or a thing. Keep it to yourself. I’ll ask, you answer, and I’ll try to get it in twenty.</p>
            <p className="text-muted-foreground max-w-md text-sm">Stick to everyday things, like a penguin, a firefighter or pancakes: I know a couple of hundred.</p>
          </Stage>
          <Button size="lg" className="h-14 text-lg" onClick={() => {
            trackPlay('twenty');
            setReady(true);
          }}>
            <Check /> I’ve got one
          </Button>
        </>
      ) : (
        <PlayBody
          main={
            <>
              <Counter pips={game.turns.map((t) => (t.kind === 'ask' ? REPLY_PIP[t.reply] : t.right ? 'hit' : 'miss'))} />
              {over ? (
                <PhoneOver game={game} />
              ) : move?.kind === 'ask' ? (
                <Stage key={game.turns.length} className="flex-1">
                  <p className="text-primary text-sm font-semibold tracking-[0.25em] uppercase">Question {n}</p>
                  <p className="font-heading text-3xl leading-snug font-bold text-balance sm:text-4xl">{move.text}</p>
                </Stage>
              ) : move?.kind === 'guess' ? (
                <Stage key={game.turns.length} className="flex-1">
                  <p className="text-primary text-sm font-semibold tracking-[0.25em] uppercase">Question {n}: a guess</p>
                  <p className="font-heading text-3xl leading-snug font-bold text-balance sm:text-4xl">Is it {move.thing.name}?</p>
                  <p className="text-muted-foreground">{move.share >= 0.8 ? 'I’m pretty sure.' : move.share >= 0.4 ? 'I think so…' : 'Just a hunch.'}</p>
                </Stage>
              ) : null}
              {over ? (
                <div className="order-last grid grid-cols-2 gap-2 md:order-none md:mt-auto">
                  <ButtonLink href="/twenty" variant="outline" size="lg">
                    Other games
                  </ButtonLink>
                  <Button size="lg" onClick={restart}>
                    <RotateCcw /> Play again
                  </Button>
                </div>
              ) : (
                <div className="order-last flex flex-col gap-2 md:order-none md:mt-auto">
                  {move?.kind === 'ask' ? (
                    <AnswerButtons onAnswer={(a) => change(answerPhone(game, move.q, a))} />
                  ) : move?.kind === 'guess' ? (
                    <div className="grid grid-cols-2 gap-2">
                      <Button size="lg" variant="outline" className="h-14 text-lg" onClick={() => change(judgeGuess(game, move.thing, false))}>
                        No
                      </Button>
                      <Button size="lg" className={cn('h-14 text-lg', ANSWER_BUTTON.yes)} onClick={() => change(judgeGuess(game, move.thing, true))}>
                        <Check /> Yes, that’s it!
                      </Button>
                    </div>
                  ) : null}
                  <Button variant="ghost" disabled={game.turns.length === 0} onClick={() => change(undoTurn(game))} className="self-center">
                    <Undo2 /> Undo my last answer
                  </Button>
                </div>
              )}
            </>
          }
          log={log}
        />
      )}
    </PlayScreen>
  );
}

/** The end of a game against the phone: it got it, or it gives up and asks what it was. */
function PhoneOver({ game }: { game: PhoneGame }) {
  const [said, setSaid] = useState('');
  const [told, setTold] = useState<string | null>(null);
  const won = isWon(game);
  const right = game.turns.find((t) => t.kind === 'guess' && t.right);
  const best = leaders(game, 3).filter((l) => l.share > 0);
  const thing = told ? findThing(told) : null;
  // Where your answers and what the phone knows about it disagree.
  const mixups = thing
    ? game.turns.flatMap((t) => {
        if (t.kind !== 'ask' || t.reply === 'unsure') return [];
        const truth = truthOf(thing, t.q);
        return truth === 'sometimes' || truth === t.reply ? [] : [{ q: t.q, reply: t.reply, truth }];
      })
    : [];
  if (won && right?.kind === 'guess')
    return (
      <Stage className="flex-1">
        <p className="text-primary text-sm font-semibold tracking-[0.25em] uppercase">Got it in {used(game)}</p>
        <h3 className="font-heading text-3xl font-bold sm:text-4xl">It was {right.thing}!</h3>
        <p className="text-muted-foreground max-w-sm">Think you can stump me? Pick something trickier and play again.</p>
      </Stage>
    );
  return (
    <Stage className="flex-1 justify-start sm:justify-center">
      <p className="text-primary text-sm font-semibold tracking-[0.25em] uppercase">Twenty used</p>
      <h3 className="font-heading text-3xl font-bold sm:text-4xl">You stumped me!</h3>
      {best.length > 0 && <p className="text-muted-foreground">My best guesses were {best.map((b) => b.thing.name).join(', ')}.</p>}
      {told === null ? (
        <form
          className="flex w-full max-w-sm gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (said.trim()) setTold(said.trim());
          }}
        >
          <Input value={said} maxLength={GUESS_LENGTH} autoComplete="off" placeholder="What was it?" aria-label="What were you thinking of?" onChange={(e) => setSaid(e.target.value)} />
          <Button type="submit" aria-label="Tell the phone">
            <Send />
          </Button>
        </form>
      ) : !thing ? (
        <p className="max-w-sm">I don’t know {told} yet. Well played!</p>
      ) : mixups.length === 0 ? (
        <p className="max-w-sm">I know {thing.name}, and I should have got it. Well played!</p>
      ) : (
        <div className="w-full max-w-sm text-left">
          <p className="mb-1 text-center">
            I know {thing.name}! Here’s where we didn’t agree:
          </p>
          <ul className="flex flex-col gap-1 text-sm">
            {mixups.slice(0, 4).map((m) => (
              <li key={m.q} className="bg-muted rounded-lg px-3 py-1.5">
                {questionText(m.q)} You said {REPLY_NAMES[m.reply].toLowerCase()}; I had {m.truth}.
              </li>
            ))}
          </ul>
        </div>
      )}
    </Stage>
  );
}

/* ---------- Read the phone's mind ---------- */

const TRUTH_NAMES: Record<Truth, string> = { yes: 'Yes', no: 'No', sometimes: 'Sometimes' };

export function TwentySolo() {
  const [game, setGame] = useState<SoloGame>(() => loadSolo() ?? newSoloGame(null, Math.random));
  const [picking, setPicking] = useState(false);
  const [text, setText] = useState('');
  const change = (next: SoloGame) => {
    // The first question or guess starts the go (a game opened and left isn't one).
    if (game.turns.length === 0 && next.turns.length > 0) trackPlay('twenty');
    saveSolo(next);
    setGame(next);
  };
  const over = soloOver(game);
  const won = soloWon(game);
  const asked = askedIn(game);
  const left = MAX_QUESTIONS - game.turns.length;
  const pips: Pip[] = game.turns.map((t) => (t.kind === 'ask' ? TRUTH_PIP[answerOf(game, t.q)] : t.right ? 'hit' : 'miss'));

  const log = (
    <Log count={game.turns.length} empty="Pick a question, or make a guess. Simple words work best, like “a dog” or “pizza”.">
      {game.turns.map((t, i) =>
        t.kind === 'ask' ? (
          <LogRow key={i} n={i + 1} fresh={i === game.turns.length - 1} text={questionText(t.q)} badge={TRUTH_PIP[answerOf(game, t.q)]} label={TRUTH_NAMES[answerOf(game, t.q)]} />
        ) : (
          <LogRow key={i} n={i + 1} fresh={i === game.turns.length - 1} text={`Is it ${t.text}?`} badge={t.right ? 'hit' : 'miss'} label={t.right ? 'Yes!' : 'No'} />
        ),
      )}
    </Log>
  );

  return (
    <PlayScreen
      title={`I’m thinking of ${categoryPhrase(game.category)}`}
      action={
        <Button variant="outline" onClick={() => change(newSoloGame(game.category, Math.random))}>
          <RotateCcw /> New
        </Button>
      }
    >
      <PlayBody
        main={
          <>
            <Counter pips={pips} note={over ? undefined : left <= 5 ? `${left === 1 ? 'Last one' : `Only ${left} left`}: time to guess!` : 'Guesses count too.'} />
            {over ? (
              <Stage className="shrink-0 md:flex-1">
                <p className="text-primary text-sm font-semibold tracking-[0.25em] uppercase">{won ? `Got it in ${game.turns.length}` : 'Twenty used'}</p>
                <h3 className="font-heading text-3xl font-bold sm:text-4xl">{won ? 'You read my mind!' : 'Out of questions!'}</h3>
                <p className="text-lg">
                  It was <strong>{secretOf(game).name}</strong>.
                </p>
              </Stage>
            ) : (
              <div className="hidden min-h-0 flex-1 md:flex">
                <Stage className="flex-1">
                  <MessageCircleQuestion className="text-primary size-14" aria-hidden />
                  <p className="font-heading text-3xl font-bold">I’m thinking of {categoryPhrase(game.category)}.</p>
                  <p className="text-muted-foreground max-w-sm">Ask me questions from my list, then type your guess when you know.</p>
                </Stage>
              </div>
            )}
            {over ? (
              <div className="order-last grid grid-cols-2 gap-2 md:order-none md:mt-auto">
                <ButtonLink href="/twenty" variant="outline" size="lg">
                  Other games
                </ButtonLink>
                <Button size="lg" onClick={() => change(newSoloGame(game.category, Math.random))}>
                  <RotateCcw /> Play again
                </Button>
              </div>
            ) : (
              <div className="order-last flex flex-col gap-2 md:order-none md:mt-auto">
                <Button size="lg" className="h-14 text-lg" onClick={() => setPicking(true)}>
                  <MessageCircleQuestion /> Ask a question
                </Button>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!text.trim()) return;
                    change(guess(game, text));
                    setText('');
                  }}
                >
                  <Input value={text} maxLength={GUESS_LENGTH} autoComplete="off" enterKeyHint="go" placeholder="Your guess, like “a penguin”" aria-label="Your guess" onChange={(e) => setText(e.target.value)} />
                  <Button type="submit" size="lg" variant="secondary" disabled={!text.trim()}>
                    Guess
                  </Button>
                </form>
              </div>
            )}
          </>
        }
        log={log}
      />
      <Dialog open={picking} onClose={() => setPicking(false)} title="Ask a question" description={`${left} left. Each question can be asked once.`}>
        <QuestionList
          asked={asked}
          answerFor={(q) => answerOf(game, q)}
          onAsk={(q) => {
            change(ask(game, q));
            setPicking(false);
          }}
        />
      </Dialog>
    </PlayScreen>
  );
}

function QuestionList({ asked, answerFor, onAsk }: { asked: Set<QuestionId>; answerFor: (q: QuestionId) => Truth; onAsk: (q: QuestionId) => void }) {
  return (
    <div className="flex flex-col gap-4">
      {GROUPS.map((group) => (
        <section key={group} className="flex flex-col gap-1.5">
          <h4 className="text-muted-foreground text-sm font-semibold">{GROUP_NAMES[group]}</h4>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {QUESTIONS.filter((q) => q.group === group).map((q) => {
              const done = asked.has(q.id);
              return (
                <button
                  key={q.id}
                  type="button"
                  disabled={done}
                  onClick={() => onAsk(q.id)}
                  className={cn(
                    'focus-visible:ring-ring flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-[15px] leading-snug focus-visible:ring-2 focus-visible:outline-none',
                    done ? 'bg-muted text-muted-foreground cursor-default' : 'bg-card hover:bg-muted',
                  )}
                >
                  <span className="min-w-0 flex-1">{q.text}</span>
                  {done && <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-bold', BADGE_CLASS[TRUTH_PIP[answerFor(q.id)]])}>{TRUTH_NAMES[answerFor(q.id)]}</span>}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
