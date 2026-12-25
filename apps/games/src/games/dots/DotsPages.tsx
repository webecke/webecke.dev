/**
 * Dots and Boxes' pages (they load lazily), built on the pages every table game shares
 * (src/table/pages.tsx): /dots, /dots/<CODE>, /dots/play/computer/1/<level> and
 * /dots/play/friends/2. The rules are shared/dots.ts; the board is Board.tsx.
 */
import { Label } from '@webecke/ui';
import { BookOpen } from 'lucide-react';
import { CLOCKS, SIZES, type Options, type View } from '../../../shared/dots';
import { Panel, Segmented, clockBrief } from '../../table/parts';
import type { TableGameUi } from '../../table/pages';
import { TablePages } from '../../table/routes';
import { Board } from './Board';
import { DotsIcon } from './DotsIcon';

function HowToPlay({ narrow }: { narrow?: boolean }) {
  const items = [
    ['Draw a line', 'Take turns joining two dots that are next to each other, across or down: pick a line and tap Send. The lightning bolt (Auto-send) skips Send.'],
    ['Close a box', 'Draw the last side of a box and it’s yours, whoever drew the rest. One line can close two.'],
    ['Go again', 'Close a box and you have to draw another line. A long row of boxes can fall in one turn.'],
    ['Win', 'When every line is drawn, the most boxes wins. So try not to draw a box’s third side: that hands it over.'],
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

function Settings({ options, set }: { options: Options; set?: (o: Options) => void }) {
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label>Board</Label>
        {set ? (
          <Segmented label="Board size" value={options.size} onChange={(size) => set({ ...options, size })} options={SIZES.map((n) => ({ value: n, label: `${n} × ${n}` }))} />
        ) : (
          <p>
            {options.size} × {options.size} boxes
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Move clock</Label>
        {set ? (
          <Segmented label="Move clock" value={options.clock} onChange={(clock) => set({ ...options, clock })} options={CLOCKS.map((c) => ({ value: c, label: c ? `${c}s` : 'None' }))} />
        ) : (
          <p>{options.clock ? `${options.clock} seconds for each line` : 'No clock'}</p>
        )}
        <p className="text-muted-foreground text-sm">When the clock runs out, a random line is drawn for that player.</p>
      </div>
    </>
  );
}

export const dotsUi: TableGameUi<View, Options> = {
  game: 'dots',
  name: 'Dots and Boxes',
  player: 'player',
  Board,
  Settings,
  brief: (o) => `${o.size} × ${o.size} boxes · ${clockBrief(o.clock)}`,
  HowTo: HowToPlay,
  secret: false,
  seats: [2, 2],
  online: 'Open a table, send the code, and play anyone signed in, a line at a time. Come back to it whenever.',
};

function Hero() {
  return (
    <section className="dots-paper relative overflow-hidden rounded-3xl border p-5 sm:p-8">
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
        <DotsIcon className="size-24 shrink-0 -rotate-3 border-2 shadow-md sm:size-36" />
        <div className="flex flex-col gap-2">
          <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Close a box, go again</p>
          <h1 className="font-heading text-4xl leading-none font-bold sm:text-5xl">Dots and Boxes</h1>
          <p className="text-muted-foreground max-w-lg sm:text-lg">The back-of-the-notebook classic. Join the dots a line at a time, and don’t be the one who draws the third side.</p>
        </div>
      </div>
    </section>
  );
}

export function DotsPages({ path }: { path: string }) {
  return <TablePages ui={dotsUi} path={path} hero={<Hero />} />;
}
