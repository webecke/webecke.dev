/**
 * One round of Birdle: today's word (the same for everyone, `daily`) or a practice word
 * (`practice`, as many as you like). Type with the keys on the page or a keyboard. Each
 * guess is saved as it's made, so you can leave and come back; a finished daily goes in
 * the stats, once, and in the queue for the leaderboards (timed from its first letter).
 */
import { Button, Card, CardContent, Container } from '@webecke/ui';
import { ArrowLeft, RotateCcw, Share2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LENGTH, TRIES, answerFor, letterClues, outcome, practiceAnswer, problemWith, shareText } from '../../../shared/birdle';
import { ANSWERS, GUESSES } from '../../../shared/birdle-words';
import { Link, navigate } from '../../router';
import { MAX_SECONDS, today } from '../../../shared/boards';
import { Bird } from './Bird';
import { DayLeaderboard } from './Leaderboard';
import { Keys, Nest } from './Nest';
import { StatsCard } from './StatsCard';
import { finishDay, loadDay, loadPractice, loadStats, queueResult, saveDay, savePractice } from './storage';
import { trackPlay } from '../../plays';


const CHEERS = ['Hatched on the first try!', 'Brilliant!', 'Lovely!', 'Nicely done!', 'Got it!', 'Phew, just made it!'];

export function BirdlePlay({ kind }: { kind: 'daily' | 'practice' }) {
  const day = useMemo(() => today(), []);
  const daily = answerFor(day, ANSWERS);
  const [answer, setAnswer] = useState(() => (kind === 'daily' ? daily : (loadPractice()?.answer ?? practiceAnswer(ANSWERS, daily))));
  const [guesses, setGuesses] = useState<string[]>(() => (kind === 'daily' ? loadDay(day).guesses : (loadPractice()?.guesses ?? [])));
  const [typing, setTyping] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [reveal, setReveal] = useState<number | null>(null);
  const [stats, setStats] = useState(loadStats);
  const [timing, setTiming] = useState(() => {
    const d = kind === 'daily' ? loadDay(day) : null;
    return { started: d?.started, queued: d?.queued === true };
  });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const result = outcome(guesses, answer);
  const done = result !== 'playing';
  const clues = useMemo(() => letterClues(guesses, answer), [guesses, answer]);

  useEffect(() => {
    if (kind === 'daily') saveDay(day, { guesses, result: outcome(guesses, answer), ...(timing.started !== undefined && { started: timing.started }), ...(timing.queued && { queued: true }) });
    else savePractice({ answer, guesses });
  }, [kind, day, answer, guesses, timing]);

  // A daily finished before the leaderboards existed goes in the queue too, untimed.
  useEffect(() => {
    if (kind === 'daily' && done && !timing.queued) queue(guesses);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Queues a finished daily for the leaderboards (DayLeaderboard sends it). */
  function queue(finished: string[], at?: number) {
    const seconds = timing.started !== undefined && at !== undefined ? Math.max(1, Math.round((at - timing.started) / 1000)) : undefined;
    queueResult({ day, guesses: finished, ...(seconds !== undefined && seconds <= MAX_SECONDS && { seconds }), ...(at !== undefined && { playedAt: at }) });
    setTiming((t) => ({ ...t, queued: true }));
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  function say(text: string, wobble = false) {
    setMessage(text);
    setShake(wobble);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setShake(false), 600);
  }

  const press = useCallback(
    (key: string) => {
      if (done) return;
      if (key === 'back') {
        setTyping((t) => t.slice(0, -1));
        setMessage(null);
      } else if (key === 'enter') {
        const problem = problemWith(typing, GUESSES);
        if (problem) return say(problem, true);
        // The first guess starts the go (today's word or a practice one); a word you come back to was counted then.
        if (guesses.length === 0) trackPlay('birdle');
        const next = [...guesses, typing];
        setGuesses(next);
        setTyping('');
        setReveal(guesses.length);
        const end = outcome(next, answer);
        if (end === 'won') say(CHEERS[next.length - 1]!);
        else if (end === 'lost') say(`The word was ${answer.toUpperCase()}.`);
        else setMessage(null);
        if (end !== 'playing' && kind === 'daily') {
          setStats(finishDay(day, next, answer));
          if (!timing.queued) queue(next, Date.now());
        }
      } else if (/^[a-z]$/.test(key) && typing.length < LENGTH) {
        if (kind === 'daily' && timing.started === undefined) setTiming((t) => ({ ...t, started: Date.now() }));
        setTyping((t) => t + key);
        setMessage(null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [done, typing, guesses, answer, kind, day, timing],
  );

  // A computer's keyboard works too.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
      const key = e.key === 'Enter' ? 'enter' : e.key === 'Backspace' ? 'back' : e.key.toLowerCase();
      if (key !== 'enter' && key !== 'back' && !/^[a-z]$/.test(key)) return;
      e.preventDefault();
      press(key);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press]);

  function newWord() {
    setAnswer(practiceAnswer(ANSWERS, daily));
    setGuesses([]);
    setTyping('');
    setReveal(null);
    setMessage(null);
  }

  async function share() {
    const text = shareText(day, guesses, answer);
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        say('Copied. Paste it anywhere.');
      }
    } catch {
      // Closed the share sheet, or no clipboard: nothing to do.
    }
  }

  return (
    <Container className="flex flex-1 flex-col gap-2 py-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link href="/birdle" aria-label="Back to Birdle" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="flex-1 text-xl font-bold">{kind === 'daily' ? 'Today’s Birdle' : 'Practice'}</h2>
        <span className="text-muted-foreground text-sm tabular-nums">
          {Math.min(guesses.length + (done ? 0 : 1), TRIES)}/{TRIES}
        </span>
      </div>

      <Nest guesses={guesses} answer={answer} typing={typing} shake={shake} reveal={reveal} />

      <p className="min-h-6 text-center font-medium" role="status" aria-live="polite">
        {message}
      </p>

      {done ? (
        <div className="flex flex-col gap-3">
          <Card>
            <CardContent className="flex items-center gap-3 pt-5">
              <Bird className={result === 'won' ? 'hop size-14 shrink-0' : 'size-14 shrink-0'} happy={result === 'won'} />
              <div className="flex flex-col">
                <span className="text-lg font-bold">{result === 'won' ? `Hatched in ${guesses.length}!` : 'Not this time.'}</span>
                <span className="text-muted-foreground">
                  The word was <strong className="text-foreground tracking-wide uppercase">{answer}</strong>.
                </span>
              </div>
            </CardContent>
          </Card>
          {kind === 'daily' ? (
            <>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button size="lg" className="w-full sm:flex-1" onClick={share}>
                  <Share2 /> Share
                </Button>
                <Button size="lg" variant="outline" className="w-full sm:flex-1" onClick={() => navigate('/birdle/practice')}>
                  <RotateCcw /> Practice words
                </Button>
              </div>
              <DayLeaderboard day={day} />
              <StatsCard stats={stats} today={day} highlight={result === 'won' ? guesses.length : null} />
              <p className="text-muted-foreground text-center text-sm">A new word every day at midnight.</p>
            </>
          ) : (
            <Button size="lg" onClick={newWord}>
              <RotateCcw /> New word
            </Button>
          )}
        </div>
      ) : (
        <div className="mt-auto">
          <Keys clues={clues} onKey={press} disabled={false} />
        </div>
      )}
    </Container>
  );
}
