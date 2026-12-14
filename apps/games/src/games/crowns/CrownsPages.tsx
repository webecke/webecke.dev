/**
 * Four Crowns' pages (they load lazily), built on the pages every table game shares
 * (src/table/pages.tsx): /crowns, /crowns/<CODE>, /crowns/play/computer/<n>/<level> and
 * /crowns/play/friends/<n>. The rules are shared/crowns.ts; the board is Realm.tsx.
 */
import { Label } from '@webecke/ui';
import { BookOpen } from 'lucide-react';
import { CLOCKS, HARVEST, ROUNDS, SPARE, type Options, type View } from '../../../shared/crowns';
import { Panel, Segmented } from '../../table/parts';
import { TableHome, type TableGameUi } from '../../table/pages';
import { TablePages } from '../../table/routes';
import { CrownsIcon } from './art';
import { Realm } from './Realm';

function HowToPlay({ narrow }: { narrow?: boolean }) {
  const items = [
    ['Take the crowns', 'Towns and castles are worth 1 crown, the throne in the middle 2. A crown belongs to whoever’s army stood on it last.'],
    ['Orders in secret', 'Each round, give every army an order: hold, march to a land next door, or support one. When everyone’s in, every order happens at once.'],
    ['Strength wins', 'An army is 1 plus its supports. The strongest army into a land takes it and destroys whoever was there; a tie bounces. Attacking a supporter cuts its support.'],
    ['Grow and win', `Every ${HARVEST} rounds, a kingdom holding its own castle raises new armies (up to ${SPARE} more than its crowns). After ${ROUNDS} rounds, the most crowns wins.`],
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

const clockLabel = (c: number) => (c === 0 ? 'None' : c < 3600 ? `${c / 60} min` : `${c / 3600 / 24} day`);

function ClockSetting({ options, set }: { options: Options; set?: (o: Options) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>Round clock</Label>
      {set ? (
        <Segmented label="Round clock" value={options.clock} onChange={(clock) => set({ clock })} options={CLOCKS.map((c) => ({ value: c, label: clockLabel(c) }))} />
      ) : (
        <p>{options.clock ? `${clockLabel(options.clock)} a round` : 'No clock'}</p>
      )}
      <p className="text-muted-foreground text-sm">A day a round makes a slow war you check in on. When the clock runs out, armies without orders hold.</p>
    </div>
  );
}

export const crownsUi: TableGameUi<View, Options> = {
  game: 'crowns',
  name: 'Four Crowns',
  player: 'kingdom',
  Board: Realm,
  Settings: ClockSetting,
  HowTo: HowToPlay,
  secret: true,
  seats: [2, 4],
};

function Hero() {
  return (
    <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_85%_10%,rgb(242_201_76/0.3),transparent_50%),radial-gradient(ellipse_at_10%_95%,rgb(224_49_49/0.18),transparent_55%)] p-5 sm:p-8">
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
        <CrownsIcon className="size-24 shrink-0 sm:size-36" />
        <div className="flex flex-col gap-2">
          <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Secret orders, one throne</p>
          <h1 className="font-heading text-5xl leading-none font-bold">Four Crowns</h1>
          <p className="text-muted-foreground max-w-lg sm:text-lg">
            2 to 4 kingdoms, a realm of towns and a throne in the middle. Write your armies’ orders in secret; then everyone marches at once. Outguess your rivals and hold the most crowns.
          </p>
        </div>
      </div>
    </section>
  );
}

export function CrownsPages({ path }: { path: string }) {
  return (
    <TablePages
      ui={crownsUi}
      path={path}
      home={<TableHome ui={crownsUi} hero={<Hero />} onlineBlurb="Open a table and send the code. 2 to 4 kingdoms; computer kingdoms can fill empty seats. Pick a day-long clock to play slowly over a week." />}
    />
  );
}
