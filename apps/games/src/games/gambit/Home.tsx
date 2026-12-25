/**
 * Gambit Grove's front page (/gambit): today's puzzle, the coaches to play, the lessons,
 * the puzzle trainer and how you're doing.
 */
import { buttonVariants, cn } from '@webecke/ui';
import { BookOpen, CalendarCheck, Check, Flame, GraduationCap, Puzzle as PuzzleIcon, Swords, Trophy } from 'lucide-react';
import { BOTS } from '../../../shared/gambit/bots';
import { KIND_INFO, LESSONS } from '../../../shared/gambit/lessons';
import { streak } from '../../../shared/gambit/save';
import { today } from '../../../shared/boards';
import { Link } from '../../router';
import { BotFace, GambitIcon } from './art';
import { gamesInProgress, loadSave } from './storage';

export function GambitHome() {
  const save = loadSave();
  const day = today();
  const solvedToday = save.days.includes(day);
  const run = streak(save, day);
  const playing = new Set(gamesInProgress());
  const lessonsDone = new Set(save.lessons);
  const wins = Object.values(save.bots).reduce((n, r) => n + (r?.win ?? 0), 0);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-10">
      <section className="gambit-hero relative overflow-hidden rounded-3xl p-5 text-white sm:p-8">
        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <GambitIcon className="size-20 shrink-0 sm:size-28" />
          <div className="flex flex-col gap-2">
            <h2 className="text-4xl leading-none font-bold sm:text-5xl">Gambit Grove</h2>
            <p className="max-w-xl text-orange-50/90 sm:text-lg">
              Chess with coaches who teach as you play. They tell you what each move did, what slipped, and what was better.
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <Link
          href="/gambit/today"
          className="gambit-card focus-visible:ring-ring group flex flex-col gap-2 rounded-2xl p-4 focus-visible:ring-2 focus-visible:outline-none"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-[var(--gg-accent-ink)]">
            <CalendarCheck className="size-4" aria-hidden /> Today’s puzzle
          </span>
          <span className="text-xl font-bold">{solvedToday ? 'Solved. Nice!' : 'One puzzle a day'}</span>
          <span className="text-muted-foreground text-sm">
            {solvedToday ? 'Come back tomorrow for the next one.' : 'Everyone gets the same position. Find the winning idea.'}
          </span>
          <span className="mt-auto flex items-center gap-1.5 pt-1 text-sm font-semibold">
            <Flame className="size-4 text-[var(--gg-accent-ink)]" aria-hidden /> {run} day{run === 1 ? '' : 's'} in a row
          </span>
        </Link>
        <Link href="/gambit/puzzles" className="gambit-card focus-visible:ring-ring flex flex-col gap-2 rounded-2xl p-4 focus-visible:ring-2 focus-visible:outline-none">
          <span className="flex items-center gap-2 text-sm font-semibold text-[var(--gg-accent-ink)]">
            <PuzzleIcon className="size-4" aria-hidden /> Puzzle trainer
          </span>
          <span className="text-xl font-bold">Rating {save.rating}</span>
          <span className="text-muted-foreground text-sm">Puzzles picked for your level, by theme: forks, pins, mates and more.</span>
          <span className="mt-auto pt-1 text-sm font-semibold">{save.solved} solved</span>
        </Link>
        <div className="gambit-card flex flex-col gap-2 rounded-2xl p-4">
          <span className="flex items-center gap-2 text-sm font-semibold text-[var(--gg-accent-ink)]">
            <Trophy className="size-4" aria-hidden /> Your progress
          </span>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <Stat label="Lessons" value={`${lessonsDone.size}/${LESSONS.length}`} />
            <Stat label="Wins" value={String(wins)} />
            <Stat label="Daily" value={String(save.days.length)} />
          </dl>
          <span className="text-muted-foreground text-sm">Signed in, your progress follows you to any phone.</span>
        </div>
      </div>

      <section className="flex flex-col gap-3" aria-labelledby="gg-coaches">
        <div className="flex items-center gap-2">
          <Swords className="size-5 text-[var(--gg-accent-ink)]" aria-hidden />
          <h3 id="gg-coaches" className="text-xl font-bold">
            Play a coach
          </h3>
        </div>
        <p className="text-muted-foreground -mt-1 text-sm sm:text-base">Each one explains your moves as you go. Start easy and work your way up.</p>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {BOTS.map((bot) => {
            const rec = save.bots[bot.id];
            const going = playing.has(bot.id);
            return (
              <li key={bot.id}>
                <Link
                  href={`/gambit/play/${bot.id}`}
                  className="gambit-card focus-visible:ring-ring flex h-full flex-col gap-2 rounded-2xl p-4 focus-visible:ring-2 focus-visible:outline-none"
                >
                  <span className="flex items-center gap-3">
                    <BotFace bot={bot} className="size-12" />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-lg leading-tight font-bold">{bot.name}</span>
                      <span className="text-muted-foreground text-sm">
                        Level {bot.level} · {bot.strength}
                      </span>
                    </span>
                  </span>
                  <span className="text-muted-foreground text-sm">{bot.blurb}</span>
                  <span className="mt-auto flex items-center justify-between gap-2 pt-1">
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {rec ? `Won ${rec.win} · Drew ${rec.draw} · Lost ${rec.loss}` : 'Not played yet'}
                    </span>
                    <span className={cn(buttonVariants({ size: 'sm', variant: going ? 'default' : 'outline' }), 'pointer-events-none')}>{going ? 'Continue' : 'Play'}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="gg-lessons">
        <div className="flex items-center gap-2">
          <GraduationCap className="size-5 text-[var(--gg-accent-ink)]" aria-hidden />
          <h3 id="gg-lessons" className="text-xl font-bold">
            Lessons
          </h3>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {LESSONS.map((l) => {
            const done = lessonsDone.has(l.id);
            return (
              <li key={l.id}>
                <Link
                  href={`/gambit/lessons/${l.id}`}
                  className="gambit-card focus-visible:ring-ring flex h-full min-h-14 items-start gap-3 rounded-xl px-3 py-3 focus-visible:ring-2 focus-visible:outline-none"
                >
                  <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', done ? 'bg-[var(--gg-good)] text-white' : 'bg-muted text-muted-foreground')}>
                    {done ? <Check className="size-4" aria-label="Finished" /> : <BookOpen className="size-4" aria-hidden />}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-xs font-semibold tracking-wide text-[var(--gg-accent-ink)] uppercase">{KIND_INFO[l.kind].name}</span>
                    <span className="font-semibold">{l.title}</span>
                    <span className="text-muted-foreground text-sm">{l.summary}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-2" aria-label="How it works">
        <h3 className="text-lg font-bold">How it works</h3>
        <ul className="text-muted-foreground flex list-disc flex-col gap-1.5 pl-5 text-sm sm:text-base">
          <li>After each of your moves, your coach grades it, from Best move to Blunder, and says why in plain words.</li>
          <li>Stuck? Hint gives the idea first, then which piece, then the move. What’s the plan? suggests what to aim for.</li>
          <li>Take back a move whenever you like. At the end, look over the key moments to see what was better.</li>
          <li>The coaches, lessons and puzzles all work offline once the page has loaded.</li>
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-muted flex flex-col rounded-lg px-1 py-2">
      <dt className="text-muted-foreground order-2 text-xs">{label}</dt>
      <dd className="order-1 text-lg font-bold tabular-nums">{value}</dd>
    </div>
  );
}
