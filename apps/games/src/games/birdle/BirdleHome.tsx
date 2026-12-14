/** Birdle's front page: today's word, practice, the leaderboards, how to play, and your stats. */
import { Button, Card, CardContent, CardHeader, CardTitle, Container } from '@webecke/ui';
import { CalendarDays, Check, Dumbbell, Trophy } from 'lucide-react';
import type { ReactNode } from 'react';
import { TRIES } from '../../../shared/birdle';
import { navigate } from '../../router';
import { today } from '../../../shared/boards';
import { Bird } from './Bird';
import { StatsCard } from './StatsCard';
import { loadDay, loadStats } from './storage';

export function BirdleHome() {
  const day = today();
  const { guesses, result } = loadDay(day);
  const label =
    result === 'won' ? `Today’s word · got it in ${guesses.length}` : result === 'lost' ? 'Today’s word · see how it went' : guesses.length ? `Today’s word · ${guesses.length}/${TRIES} so far` : 'Today’s word';

  return (
    <Container className="flex flex-1 flex-col gap-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
      <div className="scene-sky relative flex h-44 items-center gap-4 overflow-hidden rounded-2xl px-5 sm:h-52">
        <div className="scene-sun absolute -top-2 right-1 size-20" aria-hidden />
        <div className="relative flex flex-1 flex-col">
          <h2 className="text-4xl font-bold text-[#0d3b52] dark:text-white">Birdle</h2>
          <p className="font-medium text-[#24536b] dark:text-sky-100">Hatch the hidden word in six tries.</p>
        </div>
        <Bird className="waddle relative size-24 shrink-0 sm:size-28" />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" className="w-full sm:flex-1" onClick={() => navigate('/birdle/today')}>
          {result === 'playing' ? <CalendarDays /> : <Check />} {label}
        </Button>
        <Button size="lg" variant="outline" className="w-full sm:flex-1" onClick={() => navigate('/birdle/practice')}>
          <Dumbbell /> Practice
        </Button>
      </div>
      <Button size="lg" variant="outline" className="w-full" onClick={() => navigate('/birdle/leaderbird')}>
        <Trophy className="text-[#f59e0b]" /> Leader birds
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>How to play</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p>Guess the five-letter word. After each guess, every letter’s egg tells you something:</p>
          <Clue egg="hit" letter="B">
            <strong>Hatched:</strong> the right letter in the right spot.
          </Clue>
          <Clue egg="near" letter="I">
            <strong>Speckled egg:</strong> it’s in the word, somewhere else.
          </Clue>
          <Clue egg="miss" letter="R">
            <strong>Pale:</strong> it’s not in the word (or not that many times).
          </Clue>
          <p>Everyone gets the same word each day. Practice gives you as many extra words as you like; they don’t count in your stats.</p>
        </CardContent>
      </Card>

      <StatsCard stats={loadStats()} today={day} />
    </Container>
  );
}

function Clue({ egg, letter, children }: { egg: 'hit' | 'near' | 'miss'; letter: string; children: ReactNode }) {
  return (
    <p className="flex items-center gap-3">
      <span className={`egg egg-${egg} relative flex aspect-[5/6] w-10 shrink-0 items-center justify-center text-lg font-bold`} aria-hidden>
        {egg === 'hit' && <span className="egg-beak" />}
        <span className="relative">{letter}</span>
      </span>
      <span>{children}</span>
    </p>
  );
}
