/** Conductor's front page: pick a map. Each card has the map itself, how hard it is and your best there. */
import { Container, cn } from '@webecke/ui';
import { ArrowLeft, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { arcadePath, conductorGame } from '../../../shared/arcade';
import { MAP_LIST, type MapInfo } from '../../../shared/conductor-maps';
import { newRun } from '../../../shared/conductor';
import { Link } from '../../router';
import { loadBest } from '../arcade/storage';
import { DAY, NIGHT, draw, freshFx } from './draw';

const LEVELS = { 1: 'Easy', 2: 'Medium', 3: 'Hard' } as const;

export function ConductorMaps() {
  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link href="/" aria-label="All games" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="text-xl font-bold">Conductor</h2>
      </div>
      <p className="text-muted-foreground">Send the trains across without a crash. Pick a map: each has its own tracks and its own leaderboard.</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {MAP_LIST.map((m) => (
          <MapCard key={m.id} map={m} />
        ))}
      </ul>
    </Container>
  );
}

function MapCard({ map }: { map: MapInfo }) {
  const game = conductorGame(map.id);
  const best = loadBest(game);
  return (
    <li className="flex">
      <Link href={`/${arcadePath(game)}`} className="bg-card text-card-foreground shadow-card hover:border-primary focus-visible:ring-ring flex w-full flex-col overflow-hidden rounded-xl border transition-colors focus-visible:ring-2 focus-visible:outline-none">
        <MapPicture map={map} />
        <span className="flex flex-1 flex-col gap-1 p-3">
          <span className="leading-tight font-bold">{map.name}</span>
          <span className="text-muted-foreground text-sm">{map.blurb}</span>
          <span className="mt-auto flex flex-wrap items-center justify-between gap-x-2 pt-1 text-sm">
            <span className="flex items-center gap-1.5">
              <span className="flex gap-0.5" aria-hidden>
                {[1, 2, 3].map((n) => (
                  <span key={n} className={cn('size-2 rounded-full', n <= map.level ? 'bg-primary' : 'bg-border')} />
                ))}
              </span>
              {LEVELS[map.level]}
            </span>
            {best && (
              <span className="flex items-center gap-1 font-semibold tabular-nums">
                <Trophy className="size-4 text-[#f59e0b]" aria-hidden />
                <span className="sr-only">Your best: </span>
                {best.score.toLocaleString()}
              </span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** The map with every track open and no trains, drawn as the game draws it. */
function MapPicture({ map }: { map: MapInfo }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [night, setNight] = useState(() => !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const on = () => setNight(!!mq?.matches);
    mq?.addEventListener('change', on);
    return () => mq?.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const paint = () => {
      const s = newRun(map.id, 1);
      s.open = map.lines.length;
      draw(el, s, freshFx(), night ? NIGHT : DAY, false);
    };
    paint();
    const watch = new ResizeObserver(paint);
    watch.observe(el);
    return () => watch.disconnect();
  }, [map, night]);
  return <canvas ref={ref} className="block aspect-[3/4] w-full" aria-hidden />;
}
