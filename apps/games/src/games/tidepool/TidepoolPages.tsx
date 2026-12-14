/**
 * Tidepool's pages (they load lazily), built on the pages every table game shares
 * (src/table/pages.tsx): /tidepool, /tidepool/<CODE>, /tidepool/play/computer/1/<level>
 * and /tidepool/play/friends/2. The rules are shared/tidepool.ts; the board is Pool.tsx.
 */
import { Label } from '@webecke/ui';
import { BookOpen } from 'lucide-react';
import { CLOCKS, MAX_PLY, PIECES, SEA_WIN, type Options, type View } from '../../../shared/tidepool';
import { Panel, Segmented } from '../../table/parts';
import { TableHome, type TableGameUi } from '../../table/pages';
import { TablePages } from '../../table/routes';
import { Pool } from './Pool';
import { TidepoolIcon } from './TidepoolIcon';

function HowToPlay({ narrow }: { narrow?: boolean }) {
  const items = [
    ['Take turns', `Each side has ${PIECES} shells. On your move, slide one shell, or a straight line of 2 or 3, one step any way.`],
    ['Shove', 'A line moving along itself can shove the other side’s shells, if there are fewer of them: 2 shove 1, 3 shove 1 or 2. Rocks and your own shells stop a shove.'],
    ['Into the sea', 'A shell shoved over the edge is gone. You can’t walk your own shells off, but watch the edge: lines there are easy to shove.'],
    ['Win', `Shove ${SEA_WIN} of their shells into the sea. After ${MAX_PLY} moves, whoever has lost fewer wins.`],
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
      <p className="text-muted-foreground text-sm">When the clock runs out, that player’s move is skipped.</p>
    </div>
  );
}

export const tidepoolUi: TableGameUi<View, Options> = {
  game: 'tidepool',
  name: 'Tidepool',
  player: 'player',
  Board: Pool,
  Settings: ClockSetting,
  HowTo: HowToPlay,
  secret: false,
  seats: [2, 2],
};

function Hero() {
  return (
    <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_80%_20%,rgb(127_214_207/0.35),transparent_55%),radial-gradient(ellipse_at_10%_90%,rgb(255_122_89/0.22),transparent_55%)] p-5 sm:p-8">
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
        <TidepoolIcon className="size-24 shrink-0 sm:size-36" />
        <div className="flex flex-col gap-2">
          <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Shove them in the sea</p>
          <h1 className="font-heading text-5xl leading-none font-bold">Tidepool</h1>
          <p className="text-muted-foreground max-w-lg sm:text-lg">
            Coral against Pearl in a rock pool of hexes. Line your shells up, outnumber theirs, and shove {SEA_WIN} of them over the edge.
          </p>
        </div>
      </div>
    </section>
  );
}

export function TidepoolPages({ path }: { path: string }) {
  return (
    <TablePages
      ui={tidepoolUi}
      path={path}
      home={<TableHome ui={tidepoolUi} hero={<Hero />} onlineBlurb="Open a table, send the code, and play anyone signed in, a move at a time. Come back to it whenever." />}
    />
  );
}
