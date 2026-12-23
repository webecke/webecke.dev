/**
 * Puppy Patch front page: play the next level, the levels so far with stars,
 * how to play, and the leaderboard. Levels keep coming.
 */
import { Button, Container, cn } from '@webecke/ui';
import { ArrowLeft, Infinity as InfinityIcon, Lock, Play, Star, Trophy } from 'lucide-react';
import { useState } from 'react';
import { FIRST_LEVELS, levelInfo, levelsListed } from '../../../shared/puppatch';
import { Link, navigate } from '../../router';
import { AllTimeLeaderboard } from '../arcade/Leaderboard';
import { PuppatchIcon } from './art';
import { loadProgress, nextLevel } from './storage';

function StarRow({ stars, small }: { stars: number; small?: boolean }) {
  return (
    <span className="flex gap-0.5" aria-hidden>
      {[1, 2, 3].map((i) => (
        <Star key={i} className={cn(small ? 'size-3' : 'size-4', i <= stars ? 'fill-[#f2c14e] text-[#b07800]' : 'text-muted-foreground/40')} />
      ))}
    </span>
  );
}

export function PuppatchHome() {
  const [progress] = useState(loadProgress);
  const next = nextLevel(progress);
  const last = levelsListed(next);
  const cleared = Object.keys(progress.stars).length;
  const stars = Object.values(progress.stars).reduce<number>((s, n) => s + n, 0);
  const info = levelInfo(next);

  return (
    <Container wide className="flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <div className="flex items-center gap-2">
        <Link href="/" aria-label="All games" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">Puppy Patch</h2>
        <Link href="/puppatch/leaderboard" aria-label="Leaderboard" className="hover:bg-muted focus-visible:ring-ring -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <Trophy className="size-5 text-[#f59e0b]" />
        </Link>
      </div>

      <section className="relative overflow-hidden rounded-3xl bg-[#8ed06a] p-5 text-[#1a2a10] sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <PuppatchIcon className="size-20 shrink-0 shadow-md sm:size-32" />
          <div className="flex flex-col gap-2">
            <h2 className="text-4xl leading-none font-bold sm:text-5xl">Puppy Patch</h2>
            <p className="max-w-lg sm:text-lg">
              Baby puppies guard a backyard meadow. Merge matching pups, rescue friends from locked baskets, and keep the pests off the Cozy Doghouse. Each yard is its own short level.
            </p>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:items-start">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button size="lg" className="w-full sm:w-auto" onClick={() => navigate(`/puppatch/${next}`)}>
              <Play /> {cleared === 0 ? 'Play Level 1' : `Play Level ${next}`}
            </Button>
            <Link href="/puppatch/leaderboard" className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline">
              <Trophy className="size-4 text-[#f59e0b]" aria-hidden /> Leaderboard
            </Link>
          </div>

          <section className="flex flex-col gap-3" aria-label="Levels">
            <div className="flex flex-wrap items-baseline gap-3">
              <h3 className="text-lg font-bold">Levels</h3>
              <span className="bg-primary/10 text-primary inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-semibold">
                <InfinityIcon className="size-4" aria-hidden /> Endless
              </span>
              <span className="text-muted-foreground flex items-center gap-1 text-sm">
                <Star className="size-4 fill-[#f2c14e] text-[#b07800]" aria-hidden /> {stars} {stars === 1 ? 'star' : 'stars'}
              </span>
            </div>
            <ol className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {Array.from({ length: last }, (_, i) => i + 1).map((level) => {
                const won = progress.stars[String(level)];
                const open = level <= progress.unlocked;
                const name = levelInfo(level)?.name ?? `Level ${level}`;
                return (
                  <li key={level}>
                    {open ? (
                      <Link
                        href={`/puppatch/${level}`}
                        aria-label={`Level ${level}, ${name}${won ? `, ${won} ${won === 1 ? 'star' : 'stars'}` : ''}`}
                        className={cn(
                          'focus-visible:ring-ring flex min-h-16 flex-col items-center justify-center rounded-xl border px-1 py-1 text-lg font-bold tabular-nums focus-visible:ring-2 focus-visible:outline-none',
                          won ? 'bg-card shadow-card' : 'bg-primary text-primary-foreground shadow-card border-transparent',
                        )}
                      >
                        {level}
                        <span className={cn('max-w-full truncate text-[10px] leading-tight font-semibold', won ? 'text-muted-foreground' : 'text-primary-foreground/90')}>{name}</span>
                        {won ? <StarRow stars={won} small /> : null}
                      </Link>
                    ) : (
                      <span aria-label={`Level ${level}, locked`} className="bg-muted text-muted-foreground flex min-h-16 flex-col items-center justify-center rounded-xl text-lg font-bold tabular-nums">
                        {level}
                        <Lock className="size-3.5" aria-hidden />
                      </span>
                    )}
                  </li>
                );
              })}
              <li aria-label={`More levels after level ${last}, and on without end`}>
                <span
                  aria-hidden
                  className="border-muted-foreground/40 text-muted-foreground flex min-h-16 flex-col items-center justify-center rounded-xl border-2 border-dashed text-lg font-bold"
                >
                  <span>…</span>
                  <InfinityIcon className="size-3.5" />
                </span>
              </li>
            </ol>
            <p className="text-muted-foreground text-sm">
              Clear a level to open the next. The first {FIRST_LEVELS} yards each have their own path; later levels keep coming with new waves.
              {info ? ` Next up: ${info.name}, ${info.waves} waves.` : ''}
              {cleared > 0 ? ` ${cleared} cleared.` : ''}
            </p>
          </section>

          <section className="flex flex-col gap-2" aria-label="How to play">
            <h3 className="text-lg font-bold">How to play</h3>
            <ul className="text-muted-foreground flex list-disc flex-col gap-1.5 pl-5 text-sm [&_b]:text-foreground">
              <li>
                Baby pups sit on garden spots and bark at pests on the dirt path. Keep the Cozy Doghouse above 0 HP.
              </li>
              <li>
                Drag a puppy, or <b>tap</b> one then tap a spot, to move it. Two of the same breed and level <b>merge</b>.
              </li>
              <li>
                Tap a locked <b>basket</b>, or wait until no pest is in range, and nearby pups chip it open.
              </li>
              <li>
                Spend Treats to <b>Call a Puppy</b>. Clear every wave to finish the level. Leftover doghouse HP earns 1–3 stars.
              </li>
            </ul>
          </section>
        </div>
        <AllTimeLeaderboard game="puppatch" refresh={0} />
      </div>
    </Container>
  );
}
