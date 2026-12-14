/**
 * Skyfleet's pages (they load lazily), built on the pages every table game shares
 * (src/table/pages.tsx): /skyfleet, /skyfleet/<CODE>, /skyfleet/play/computer/1/<level>
 * and /skyfleet/play/friends/2. The rules are shared/skyfleet.ts; the board is SkyMap.tsx.
 */
import { Label } from '@webecke/ui';
import { BookOpen } from 'lucide-react';
import { CLOCKS, MAX_TURNS, type Options, type View } from '../../../shared/skyfleet';
import { Panel, Segmented } from '../../table/parts';
import { TableHome, type TableGameUi } from '../../table/pages';
import { TablePages } from '../../table/routes';
import { SkyMap } from './SkyMap';
import { SkyfleetIcon } from './SkyfleetIcon';

function HowToPlay({ narrow }: { narrow?: boolean }) {
  const items = [
    ['Into the fog', 'You see only what your ships see. Scouts see furthest; a ship in a cloud is hidden unless you’re right next to it.'],
    ['Move, then fire', 'Each turn, move one ship (up to its speed, diagonals too), then fire one ship’s guns at any cell in its range, seen or not.'],
    ['Every shot is heard', 'Both sides hear where each shot landed and what it hit, and gun smoke gives away where it came from. Move after you fire!'],
    ['Sink them all', `Sink the whole enemy fleet to win. After ${MAX_TURNS} turns each, the most health left wins.`],
  ];
  return (
    <Panel title="How to play" icon={<BookOpen className="text-primary size-5" />}>
      <ol className={narrow ? 'grid gap-3' : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-4'}>
        {items.map(([title, text], i) => (
          <li key={title} className="flex flex-col gap-1">
            <span className="text-primary flex items-center gap-2 font-semibold">
              <span className="bg-primary/15 flex size-7 items-center justify-center rounded-full text-sm">{i + 1}</span>
              {title}
            </span>
            <span className="text-muted-foreground text-sm">{text}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function ClockSetting({ options, set }: { options: Options; set?: (o: Options) => void }) {
  const label = (c: number) => (c === 0 ? 'None' : c < 120 ? `${c}s` : `${c / 60} min`);
  return (
    <div className="flex flex-col gap-1.5">
      <Label>Turn clock</Label>
      {set ? (
        <Segmented label="Turn clock" value={options.clock} onChange={(clock) => set({ clock })} options={CLOCKS.map((c) => ({ value: c, label: label(c) }))} />
      ) : (
        <p>{options.clock ? `${label(options.clock)} for each turn` : 'No clock: play at your own pace'}</p>
      )}
      <p className="text-muted-foreground text-sm">When the clock runs out, that turn is skipped. No clock suits a game played over a day or two.</p>
    </div>
  );
}

export const skyfleetUi: TableGameUi<View, Options> = {
  game: 'skyfleet',
  name: 'Skyfleet',
  player: 'captain',
  Board: SkyMap,
  Settings: ClockSetting,
  HowTo: HowToPlay,
  secret: true,
  seats: [2, 2],
};

function Hero() {
  return (
    <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_80%_15%,rgb(127_182_232/0.35),transparent_55%),radial-gradient(ellipse_at_10%_95%,rgb(243_169_106/0.3),transparent_55%)] p-5 sm:p-8">
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
        <SkyfleetIcon className="size-24 shrink-0 sm:size-36" />
        <div className="flex flex-col gap-2">
          <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Hunt in the clouds</p>
          <h1 className="font-heading text-5xl leading-none font-bold">Skyfleet</h1>
          <p className="text-muted-foreground max-w-lg sm:text-lg">
            Two fleets of airships, one foggy sky. Scout ahead, fire blind into the clouds, and listen for the hit. Take your turn whenever you like.
          </p>
        </div>
      </div>
    </section>
  );
}

export function SkyfleetPages({ path }: { path: string }) {
  return (
    <TablePages
      ui={skyfleetUi}
      path={path}
      home={<TableHome ui={skyfleetUi} hero={<Hero />} onlineBlurb="Open a table and send the code. Play live, or take a turn whenever you’re free: the game waits for you." />}
    />
  );
}
