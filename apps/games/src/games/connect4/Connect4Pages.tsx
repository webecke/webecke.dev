/**
 * Connect 4's pages (they load lazily), built on the pages every table game shares
 * (src/table/pages.tsx): /connect4, /connect4/<CODE>, /connect4/play/computer/1/<level>
 * and /connect4/play/friends/2. The rules are shared/connect4.ts; the board is Board.tsx.
 */
import { Label } from '@webecke/ui';
import { BookOpen } from 'lucide-react';
import { CLOCKS, type Options, type View } from '../../../shared/connect4';
import { TableHome, type TableGameUi } from '../../table/pages';
import { Panel, Segmented } from '../../table/parts';
import { TablePages } from '../../table/routes';
import { Board } from './Board';
import { Connect4Icon } from './Connect4Icon';

function HowToPlay({ narrow }: { narrow?: boolean }) {
  const items = [
    ['Drop a disc', 'Take turns. Pick a column and tap Send: your disc falls to the lowest open spot. The lightning bolt (Auto-send) skips Send. Red stars go first.'],
    ['Line up 4', 'Be first to get 4 of your discs in a row: across, up and down, or on a slant.'],
    ['Block', 'If they have 3 in a row with an open end, fill it before they do. Better yet, make two threats at once.'],
    ['Full board', 'If all 42 spots fill up and nobody has 4 in a row, it’s a draw.'],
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
      <Label>Move clock</Label>
      {set ? (
        <Segmented label="Move clock" value={options.clock} onChange={(clock) => set({ clock })} options={CLOCKS.map((c) => ({ value: c, label: c ? `${c}s` : 'None' }))} />
      ) : (
        <p>{options.clock ? `${options.clock} seconds for each move` : 'No clock'}</p>
      )}
      <p className="text-muted-foreground text-sm">When the clock runs out, that player’s disc drops in a random column.</p>
    </div>
  );
}

const connect4Ui: TableGameUi<View, Options> = {
  game: 'connect4',
  name: 'Connect 4',
  player: 'player',
  Board,
  Settings: ClockSetting,
  HowTo: HowToPlay,
  secret: false,
  seats: [2, 2],
};

function Hero() {
  return (
    <section className="c4-hero relative overflow-hidden rounded-3xl border p-5 sm:p-8">
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
        <Connect4Icon className="size-24 shrink-0 sm:size-36" />
        <div className="flex flex-col gap-2">
          <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Four in a row</p>
          <h1 className="font-heading text-5xl leading-none font-bold">Connect 4</h1>
          <p className="text-muted-foreground max-w-lg sm:text-lg">Red stars against yellow moons. Drop your discs, watch theirs, and be first to line up four.</p>
        </div>
      </div>
    </section>
  );
}

export function Connect4Pages({ path }: { path: string }) {
  return (
    <TablePages
      ui={connect4Ui}
      path={path}
      home={<TableHome ui={connect4Ui} hero={<Hero />} onlineBlurb="Open a table, send the code, and play anyone signed in, a move at a time. Come back to it whenever." />}
    />
  );
}
