/**
 * Filler's pages (they load lazily), built on the pages every table game shares
 * (src/table/pages.tsx): /filler, /filler/<CODE>, /filler/play/computer/1/<level> and
 * /filler/play/friends/2. The rules are shared/filler.ts; the board is Board.tsx.
 */
import { Label } from '@webecke/ui';
import { BookOpen } from 'lucide-react';
import { CLOCKS, DRY_MAX, SIZES, type Options, type Size, type View } from '../../../shared/filler';
import { Panel, Segmented, clockBrief } from '../../table/parts';
import type { TableGameUi } from '../../table/pages';
import { TablePages } from '../../table/routes';
import { FillerBoard } from './Board';
import { FillerIcon } from './FillerIcon';

function HowToPlay({ narrow }: { narrow?: boolean }) {
  const items = [
    ['Pick a color', 'You start with one corner. On your turn, pick a color and tap Send: everything you own turns that color. The lightning bolt (Auto-send) skips Send.'],
    ['Flood', 'Every free tile of that color touching your land joins it. Corner to corner doesn’t count.'],
    ['Two are blocked', 'You can’t pick the color you are, or the one the other player is. Land you own is yours for good.'],
    ['Win', `Own more than half the board to win right away. If it fills up, or ${DRY_MAX} moves in a row take nothing, most tiles wins.`],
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

const sizeName = (s: Size) => `${SIZES[s].cols} × ${SIZES[s].rows}`;

function Settings({ options, set }: { options: Options; set?: (o: Options) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label>Board</Label>
        {set ? (
          <Segmented label="Board" value={options.size} onChange={(size) => set({ ...options, size })} options={(['regular', 'large'] as const).map((s) => ({ value: s, label: sizeName(s) }))} />
        ) : (
          <p>{sizeName(options.size)} tiles</p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Move clock</Label>
        {set ? (
          <Segmented label="Move clock" value={options.clock} onChange={(clock) => set({ ...options, clock })} options={CLOCKS.map((c) => ({ value: c, label: c ? `${c}s` : 'None' }))} />
        ) : (
          <p>{options.clock ? `${options.clock} seconds for each move` : 'No clock'}</p>
        )}
        <p className="text-muted-foreground text-sm">When the clock runs out, a random color is picked for that player.</p>
      </div>
    </div>
  );
}

export const fillerUi: TableGameUi<View, Options> = {
  game: 'filler',
  name: 'Filler',
  player: 'player',
  Board: FillerBoard,
  Settings,
  brief: (o) => `${sizeName(o.size)} board · ${clockBrief(o.clock)}`,
  HowTo: HowToPlay,
  secret: false,
  seats: [2, 2],
  online: 'Open a table, send the code, and play anyone signed in, a move at a time. Come back to it whenever.',
};

function Hero() {
  return (
    <section className="filler-hero relative overflow-hidden rounded-3xl border p-5 sm:p-8">
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
        <FillerIcon className="size-24 shrink-0 sm:size-36" />
        <div className="flex flex-col gap-2">
          <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Spread your color</p>
          <h1 className="font-heading text-5xl leading-none font-bold">Filler</h1>
          <p className="text-muted-foreground max-w-lg sm:text-lg">Pick a color and flood outward from your corner. Own more than half the board before they do.</p>
        </div>
      </div>
    </section>
  );
}

export function FillerPages({ path }: { path: string }) {
  return <TablePages ui={fillerUi} path={path} hero={<Hero />} />;
}
