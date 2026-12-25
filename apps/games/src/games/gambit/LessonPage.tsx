/**
 * A Gambit Grove lesson (/gambit/lessons/<id>): a few short reads, positions to solve,
 * and a position to play out against the coach. Finishing it is kept in the account save.
 */
import { Button, Container, cn } from '@webecke/ui';
import { ArrowRight, Check, Lightbulb, Puzzle as PuzzleIcon, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Position } from '../../../shared/gambit/engine';
import { lessonById, LESSONS, type FindStep, type Lesson, type PlayStep, type Step } from '../../../shared/gambit/lessons';
import { THEMES } from '../../../shared/gambit/puzzles';
import { Link, navigate } from '../../router';
import { trackPlay } from '../../plays';
import { Board, type BoardArrow } from './Board';
import { BackLink, ThinkingDots } from './parts';
import { loadSave, updateSave } from './storage';
import { useEngine } from './useEngine';

export function GambitLesson({ id }: { id: string }) {
  const lesson = lessonById(id);
  if (!lesson)
    return (
      <Container className="flex flex-1 flex-col gap-4 py-6">
        <BackLink />
        <p>There’s no lesson here.</p>
      </Container>
    );
  return <LessonSteps lesson={lesson} />;
}

function LessonSteps({ lesson }: { lesson: Lesson }) {
  const [at, setAt] = useState(0);
  const [solved, setSolved] = useState<Record<number, boolean>>({});
  const started = useRef(false);
  const step = lesson.steps[at];
  const last = at === lesson.steps.length;
  const canGoOn = !step || step.type === 'read' || solved[at];

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    trackPlay('gambit');
  }, []);

  useEffect(() => {
    if (last) updateSave((s) => (s.lessons.includes(lesson.id) ? s : { ...s, lessons: [...s.lessons, lesson.id] }));
  }, [last, lesson.id]);

  const nextLesson = LESSONS[LESSONS.findIndex((l) => l.id === lesson.id) + 1];

  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <BackLink />
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold sm:text-3xl">{lesson.title}</h2>
        <Progress lesson={lesson} at={at} />
      </div>

      {last ? (
        <Finished lesson={lesson} next={nextLesson} onAgain={() => { setAt(0); setSolved({}); }} />
      ) : (
        <StepView
          key={at}
          step={step!}
          solved={!!solved[at]}
          onSolved={() => setSolved((s) => ({ ...s, [at]: true }))}
          footer={
            <div className="flex flex-wrap gap-2">
              {at > 0 && (
                <Button variant="outline" onClick={() => setAt(at - 1)}>
                  Back
                </Button>
              )}
              <Button onClick={() => setAt(at + 1)} disabled={!canGoOn} autoFocus={step!.type === 'read'}>
                {at === lesson.steps.length - 1 ? 'Finish' : 'Next'} <ArrowRight />
              </Button>
            </div>
          }
        />
      )}
    </Container>
  );
}

function Progress({ lesson, at }: { lesson: Lesson; at: number }) {
  return (
    <ol className="flex gap-1.5" aria-label={`Step ${Math.min(at + 1, lesson.steps.length)} of ${lesson.steps.length}`}>
      {lesson.steps.map((_, i) => (
        <li key={i} className={cn('h-1.5 flex-1 rounded-full', i < at ? 'bg-[var(--gg-good)]' : i === at ? 'bg-primary' : 'bg-muted')} />
      ))}
    </ol>
  );
}

function StepView({ step, solved, onSolved, footer }: { step: Step; solved: boolean; onSolved(): void; footer: React.ReactNode }) {
  if (step.type === 'read') return <ReadView step={step} footer={footer} />;
  if (step.type === 'find') return <FindView step={step} solved={solved} onSolved={onSolved} footer={footer} />;
  return <PlayView step={step} solved={solved} onSolved={onSolved} footer={footer} />;
}

function Layout({ board, children }: { board: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,520px)_1fr] lg:items-start lg:gap-8">
      <div>{board}</div>
      <div className="flex flex-col gap-4">{children}</div>
    </div>
  );
}

function ReadView({ step, footer }: { step: Extract<Step, { type: 'read' }>; footer: React.ReactNode }) {
  const fen = step.fen;
  const orientation = fen && fen.split(' ')[1] === 'b' && !step.arrows?.length ? 'b' : 'w';
  const text = (
    <div className="gambit-card flex flex-col gap-2 rounded-2xl p-4">
      <h3 className="text-lg font-bold">{step.title}</h3>
      <p className="text-[15px] leading-relaxed sm:text-base">{step.text}</p>
    </div>
  );
  if (!fen)
    return (
      <div className="flex max-w-2xl flex-col gap-4">
        {text}
        {footer}
      </div>
    );
  return (
    <Layout board={<Board fen={fen} orientation={orientation} canMove={null} arrows={(step.arrows ?? []).map(([from, to]) => ({ from, to, color: 'info' }))} marks={step.marks} />}>
      {text}
      {footer}
    </Layout>
  );
}

const sideName = (fen: string) => (fen.split(' ')[1] === 'w' ? 'White' : 'Black');

function FindView({ step, solved, onSolved, footer }: { step: FindStep; solved: boolean; onSolved(): void; footer: React.ReactNode }) {
  const you = step.fen.split(' ')[1] as 'w' | 'b';
  // Where the line is: the moves played so far.
  const [played, setPlayed] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [hint, setHint] = useState(false);
  const fen = useMemo(() => {
    const p = new Position(step.fen);
    for (const m of played) p.play(m);
    return p.fen();
  }, [step.fen, played]);
  const done = solved || (played.length > 0 && played.length >= 1 + (step.line?.length ?? 0));
  const waitingReply = !done && played.length % 2 === 1;

  // Play the scripted reply.
  useEffect(() => {
    if (!waitingReply || !step.line) return;
    const reply = step.line[played.length - 1];
    if (!reply) return;
    const t = setTimeout(() => setPlayed((p) => [...p, reply]), 600);
    return () => clearTimeout(t);
  }, [waitingReply, played.length, step.line]);

  useEffect(() => {
    if (done && !solved) onSolved();
  }, [done, solved, onSolved]);

  function onMove(uci: string) {
    const k = played.length;
    const expected = k === 0 ? step.accept : [step.line![k - 1]!];
    let right = expected.includes(uci);
    if (!right) {
      // Any move that mates at once is right too.
      const p = new Position(fen);
      const m = p.findMove(uci);
      if (m) {
        p.make(m);
        right = p.status() === 'checkmate';
      }
    }
    if (right) {
      setWrong(null);
      // Another right first move solves it; only the main one goes on with the line.
      if (k === 0 && uci !== step.accept[0]) {
        setPlayed([uci]);
        onSolved();
        return;
      }
      setPlayed((p) => [...p, uci]);
    } else {
      setTries((t) => t + 1);
      setWrong(uci.slice(2, 4));
      setTimeout(() => setWrong(null), 700);
    }
  }

  const arrows: BoardArrow[] = [];
  const marks = hint && !done ? [((played.length === 0 ? step.accept[0] : step.line?.[played.length - 1]) ?? '').slice(0, 2)] : [];
  if (solved && played.length === 0) arrows.push({ from: step.accept[0]!.slice(0, 2), to: step.accept[0]!.slice(2, 4), color: 'good' });
  const last = played[played.length - 1] ?? null;

  return (
    <Layout
      board={
        <Board
          fen={solved && played.length === 0 ? step.fen : fen}
          orientation={you}
          canMove={done || waitingReply ? null : you}
          lastMove={last}
          arrows={arrows}
          marks={marks}
          wrong={wrong}
          onMove={onMove}
          label="Lesson board"
        />
      }
    >
      <div className="gambit-card flex flex-col gap-2 rounded-2xl p-4" aria-live="polite">
        <h3 className="text-lg font-bold">{step.title}</h3>
        {done ? (
          <p className="flex items-start gap-2 text-[15px] leading-relaxed font-medium sm:text-base">
            <Check className="mt-0.5 size-5 shrink-0 text-[var(--gg-good)]" aria-hidden /> {step.done}
          </p>
        ) : (
          <>
            <p className="text-[15px] leading-relaxed sm:text-base">{played.length === 0 ? step.text : `Good! ${sideName(step.fen)} to move again: finish it.`}</p>
            {tries > 0 && <p className="text-[var(--gg-bad)] text-sm font-semibold">Not that one. Try again.</p>}
            {hint && <p className="text-muted-foreground text-sm">Hint: {step.hint}</p>}
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {!done && (
          <Button variant="outline" onClick={() => setHint(true)} disabled={hint}>
            <Lightbulb /> Hint
          </Button>
        )}
        {!done && tries >= 3 && (
          <Button variant="ghost" onClick={() => onSolved()}>
            Show me
          </Button>
        )}
      </div>
      {footer}
    </Layout>
  );
}

function PlayView({ step, solved, onSolved, footer }: { step: PlayStep; solved: boolean; onSolved(): void; footer: React.ReactNode }) {
  const ask = useEngine();
  const you = step.fen.split(' ')[1] as 'w' | 'b';
  const [moves, setMoves] = useState<string[]>([]);
  const [thinking, setThinking] = useState(false);
  const pos = useMemo(() => {
    const p = new Position(step.fen);
    for (const m of moves) p.play(m);
    return p;
  }, [step.fen, moves]);
  const status = pos.status();
  const yourMoves = Math.ceil(moves.length / 2);
  const promoted = step.goal === 'promote' && moves.some((m, i) => i % 2 === 0 && m.length === 5);
  const won = (step.goal === 'mate' && status === 'checkmate' && (pos.side === 0 ? 'w' : 'b') !== you) || promoted;
  const failed = !won && (status !== 'playing' || yourMoves > step.within || (step.goal === 'promote' && pos.material(you === 'w' ? 0 : 1) === 0));
  const toMove = pos.side === 0 ? 'w' : 'b';

  useEffect(() => {
    if (won && !solved) onSolved();
  }, [won, solved, onSolved]);

  useEffect(() => {
    if (won || failed || toMove === you) return;
    let cancelled = false;
    setThinking(true);
    const line = { start: step.fen, moves };
    const t0 = performance.now();
    ask({ kind: 'defend', line, timeMs: 350 }).then(async (m) => {
      const left = 400 - (performance.now() - t0);
      if (left > 0) await new Promise((r) => setTimeout(r, left));
      if (cancelled) return;
      setThinking(false);
      if (m) setMoves((ms) => [...ms, m]);
    });
    return () => {
      cancelled = true;
    };
  }, [moves, won, failed, toMove, you, ask, step.fen]);

  const why =
    status === 'stalemate'
      ? 'Stalemate: the king had no moves but wasn’t in check. That’s a draw. Leave it a square to move to.'
      : status === 'repetition'
        ? 'The same position came up three times: a draw.'
        : yourMoves > step.within
          ? `That took more than ${step.within} moves. Try a tighter box.`
          : 'That one got away. Try again.';

  return (
    <Layout
      board={<Board fen={pos.fen()} orientation={you} canMove={won || failed || thinking ? null : you} lastMove={moves[moves.length - 1] ?? null} onMove={(u) => setMoves((ms) => [...ms, u])} label="Lesson board" />}
    >
      <div className="gambit-card flex flex-col gap-2 rounded-2xl p-4" aria-live="polite">
        <h3 className="text-lg font-bold">{step.title}</h3>
        {won ? (
          <p className="flex items-start gap-2 font-medium">
            <Check className="mt-0.5 size-5 shrink-0 text-[var(--gg-good)]" aria-hidden /> {step.done}
          </p>
        ) : failed ? (
          <p className="font-medium text-[var(--gg-bad)]">{why}</p>
        ) : (
          <>
            <p>{step.text}</p>
            <p className="text-muted-foreground text-sm tabular-nums">
              {thinking ? <ThinkingDots label="The coach is moving" /> : `Move ${Math.min(yourMoves + 1, step.within)} of ${step.within}`}
            </p>
          </>
        )}
      </div>
      {(failed || (!won && moves.length > 0)) && (
        <Button variant="outline" className="self-start" onClick={() => setMoves([])}>
          <RotateCcw /> Start over
        </Button>
      )}
      {footer}
    </Layout>
  );
}

function Finished({ lesson, next, onAgain }: { lesson: Lesson; next?: Lesson; onAgain(): void }) {
  const done = new Set([...loadSave().lessons, lesson.id]).size;
  return (
    <div className="gambit-card gambit-pop flex max-w-2xl flex-col gap-3 rounded-2xl p-5">
      <h3 className="flex items-center gap-2 text-2xl font-bold">
        <Check className="size-7 text-[var(--gg-good)]" aria-hidden /> Lesson finished
      </h3>
      <p>
        {lesson.title}: done. You’ve finished {done} of {LESSONS.length} lessons.
      </p>
      <div className="flex flex-wrap gap-2">
        {lesson.practice && (
          <Button onClick={() => navigate(`/gambit/puzzles/${lesson.practice}`)} autoFocus>
            <PuzzleIcon /> Practice: {THEMES[lesson.practice].name}
          </Button>
        )}
        {next && (
          <Button variant={lesson.practice ? 'outline' : 'default'} onClick={() => navigate(`/gambit/lessons/${next.id}`)}>
            Next: {next.title} <ArrowRight />
          </Button>
        )}
        <Button variant="ghost" onClick={onAgain}>
          <RotateCcw /> Again
        </Button>
      </div>
      <Link href="/gambit" className="text-muted-foreground text-sm underline-offset-4 hover:underline">
        All lessons
      </Link>
    </div>
  );
}
