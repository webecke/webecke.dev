/**
 * Orbit Artillery's pages (they load lazily), built on the pages every table game shares
 * (src/table/pages.tsx): /orbit, /orbit/<CODE>, /orbit/play/computer/<n>/<level> and
 * /orbit/play/friends/<n>. The rules are shared/orbit.ts; the board is Field.tsx.
 */
import { Label } from '@webecke/ui';
import { BookOpen } from 'lucide-react';
import { CLOCKS, DIRECT, MAX_HP, MAX_TURNS, SPLASH, type Options, type View } from '../../../shared/orbit';
import { Panel, Segmented } from '../../table/parts';
import { TableHome, type TableGameUi } from '../../table/pages';
import { TablePages } from '../../table/routes';
import { Field } from './Field';
import { OrbitIcon } from './OrbitIcon';

function HowToPlay({ narrow }: { narrow?: boolean }) {
  const items = [
    ['Aim in secret', 'Drag anywhere on the field to move the handle on your arrow: its direction is your angle, its distance your power. The buttons under the field fine-tune it. Dots show how your shot starts, and a faint line shows your last shot.'],
    ['Fire together', 'When everyone has fired, every shot flies at once. Planets pull them off course, sometimes right round the back.'],
    ['Hit hard', `A direct hit takes ${DIRECT} shields. Hitting a planet next to a moon splashes it for up to ${SPLASH}. Careful: you can hit yourself.`],
    ['Last moon standing', `Every moon has ${MAX_HP} shields. The last one left wins; after ${MAX_TURNS} turns, the most shields does.`],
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
  return (
    <div className="flex flex-col gap-1.5">
      <Label>Turn clock</Label>
      {set ? (
        <Segmented label="Turn clock" value={options.clock} onChange={(clock) => set({ clock })} options={CLOCKS.map((c) => ({ value: c, label: c ? `${c}s` : 'None' }))} />
      ) : (
        <p>{options.clock ? `${options.clock} seconds to aim each turn` : 'No clock'}</p>
      )}
      <p className="text-muted-foreground text-sm">When the clock runs out, anyone who hasn’t fired holds their fire.</p>
    </div>
  );
}

export const orbitUi: TableGameUi<View, Options> = {
  game: 'orbit',
  name: 'Orbit Artillery',
  player: 'gunner',
  Board: Field,
  Settings: ClockSetting,
  HowTo: HowToPlay,
  secret: true,
  seats: [2, 4],
};

function Hero() {
  return (
    <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_75%_30%,rgb(143_211_255/0.25),transparent_55%),radial-gradient(ellipse_at_15%_90%,rgb(255_176_112/0.25),transparent_55%)] p-5 sm:p-8">
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
        <OrbitIcon className="size-24 shrink-0 sm:size-36" />
        <div className="flex flex-col gap-2">
          <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Trick shots in space</p>
          <h1 className="font-heading text-5xl leading-none font-bold">Orbit Artillery</h1>
          <p className="text-muted-foreground max-w-lg sm:text-lg">
            Everyone aims at once, then every shot flies together, bending round the planets. Slingshot round a moon, splash a planet, and try not to hit yourself.
          </p>
        </div>
      </div>
    </section>
  );
}

export function OrbitPages({ path }: { path: string }) {
  return (
    <TablePages
      ui={orbitUi}
      path={path}
      home={<TableHome ui={orbitUi} hero={<Hero />} onlineBlurb="Open a table, send the code, and shoot it out with anyone signed in. 2 to 4 gunners; fill seats with computer players." />}
    />
  );
}
