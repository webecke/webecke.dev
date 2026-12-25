/**
 * Mahjong's pages (they load lazily), built on the pages every table game shares
 * (src/table/pages.tsx): /mahjong, /mahjong/<CODE>, /mahjong/play/computer/3/<level> and
 * /mahjong/play/friends/<2-4>. The rules are shared/mahjong.ts; the board is Board.tsx and
 * the tiles Tile.tsx. A game is always four: computer players take the seats nobody sits in.
 */
import { Button, Label } from '@webecke/ui';
import { BookOpen, Bot, Play, Users } from 'lucide-react';
import { useState } from 'react';
import { CLOCKS, CLOCK_SECONDS, LENGTHS, type Options, type View } from '../../../shared/mahjong';
import type { BotLevel } from '../../../shared/table/rules';
import { navigate } from '../../router';
import { LEVEL_NAMES, OnlinePanel, Panel, RecordCard, Segmented, TablePage, YourTables } from '../../table/parts';
import type { TableGameUi } from '../../table/pages';
import { TablePages } from '../../table/routes';
import { MahjongBoard } from './Board';
import { MahjongIcon } from './MahjongIcon';
import { Tile } from './Tile';

function HowToPlay({ narrow }: { narrow?: boolean }) {
  const items: [string, string][] = [
    ['Draw, then throw', 'Everyone holds 13 tiles. On your turn you draw one, then throw one away into the middle.'],
    ['Claim', 'Take a thrown tile to finish a set: three the same (a pung) or four (a kong) from anyone; a run of three in one suit (a chow) only from the player before you.'],
    ['Win', 'Four sets and a pair wins (seven pairs or thirteen orphans too), with a thrown tile or one you draw yourself. Flowers are set aside and score.'],
    ['Score', 'A hand scores faan: one suit, all pungs, dragons, your wind, winning on your own draw… The thrower pays double; a self-drawn win, everyone pays. Most points at the end wins.'],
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
      <p className="text-muted-foreground text-sm">Hong Kong rules, with flowers. Ties to claim go win, then pung or kong, then chow; two wins on one tile go to the first player after the thrower.</p>
    </Panel>
  );
}

function Settings({ options, set }: { options: Options; set?: (o: Options) => void }) {
  const length = LENGTHS.find((l) => l.value === options.length)!;
  const clock = options.clock === 'off' ? null : CLOCK_SECONDS[options.clock];
  if (!set)
    return (
      <ul className="text-muted-foreground flex flex-col gap-1 text-sm">
        <li>{length.label}: {length.blurb.toLowerCase()}</li>
        <li>At least {options.minFaan} faan to win</li>
        <li>{options.flowers ? 'With flowers and seasons' : 'No flowers'}</li>
        <li>{clock ? `${clock.turn} seconds a turn, ${clock.claim} to claim` : 'No clock'}</li>
      </ul>
    );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label>How long</Label>
        <Segmented label="How long" value={options.length} onChange={(l) => set({ ...options, length: l })} options={LENGTHS.map((l) => ({ value: l.value, label: l.label }))} />
        <p className="text-muted-foreground text-sm">{length.blurb}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Fewest faan to win</Label>
        <Segmented label="Fewest faan to win" value={options.minFaan} onChange={(m) => set({ ...options, minFaan: m })} options={([0, 1, 3] as const).map((m) => ({ value: m, label: `${m}` }))} />
        <p className="text-muted-foreground text-sm">{options.minFaan === 0 ? 'Any finished hand wins, even a plain one.' : options.minFaan === 1 ? 'A hand needs one thing that scores.' : 'The classic Hong Kong table: big hands only.'}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Flowers and seasons</Label>
        <Segmented label="Flowers and seasons" value={options.flowers ? 'on' : 'off'} onChange={(f) => set({ ...options, flowers: f === 'on' })} options={[{ value: 'on', label: 'In the wall' }, { value: 'off', label: 'Left out' }]} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Clock</Label>
        <Segmented label="Clock" value={options.clock} onChange={(c) => set({ ...options, clock: c })} options={CLOCKS.map((c) => ({ value: c.value, label: c.label }))} />
        <p className="text-muted-foreground text-sm">{clock ? `${clock.turn} seconds a turn and ${clock.claim} to claim. Out of time, you throw the tile you drew, and claims pass.` : 'Take as long as you like.'}</p>
      </div>
    </div>
  );
}

export const mahjongUi: TableGameUi<View, Options> = {
  game: 'mahjong',
  name: 'Mahjong',
  player: 'player',
  Board: MahjongBoard,
  Settings,
  HowTo: HowToPlay,
  secret: true,
  seats: [2, 4],
};

function Hero() {
  return (
    <section className="mj-hero relative overflow-hidden rounded-3xl border p-5 sm:p-8">
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
        <MahjongIcon className="size-24 shrink-0 sm:size-36" />
        <div className="flex flex-col gap-2">
          <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Four winds, one table</p>
          <h1 className="font-heading text-5xl leading-none font-bold">Mahjong</h1>
          <p className="text-muted-foreground max-w-lg sm:text-lg">
            Hong Kong Mahjong for four. Draw, throw, claim pungs and chows, and race to four sets and a pair. Play friends online by a code, and computer players fill any empty seat.
          </p>
          <div className="flex gap-1 pt-1" aria-hidden>
            {[0, 13, 22, 27, 31, 32, 33, 34].map((k) => (
              <Tile key={k} k={k} className="w-[26px] sm:w-[32px]" />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Home() {
  const [level, setLevel] = useState<BotLevel>('medium');
  const [friends, setFriends] = useState(2);
  return (
    <TablePage title="Mahjong" back="/" backLabel="All games">
      <Hero />
      <div className="grid gap-4 md:grid-cols-3">
        <Panel title="Play the computer" icon={<Bot className="text-primary size-5" />}>
          <p className="text-muted-foreground">You and three computer players.</p>
          <Label>Level</Label>
          <Segmented label="Level" value={level} onChange={setLevel} options={(['easy', 'medium', 'hard'] as const).map((l) => ({ value: l, label: LEVEL_NAMES[l] }))} />
          <Button size="lg" onClick={() => navigate(`/mahjong/play/computer/3/${level}`)}>
            <Play /> Start
          </Button>
        </Panel>
        <Panel title="Friends on this phone" icon={<Users className="text-primary size-5" />}>
          <p className="text-muted-foreground">Pass the phone round. Each hand stays hidden behind a curtain; computer players take the other seats.</p>
          <Segmented label="How many players" value={friends} onChange={setFriends} options={[2, 3, 4].map((n) => ({ value: n, label: `${n} players` }))} />
          <Button size="lg" onClick={() => navigate(`/mahjong/play/friends/${friends}`)}>
            <Play /> Start
          </Button>
        </Panel>
        <OnlinePanel game="mahjong" maxSeats={4} blurb="Open a table and send the code. Up to four people, each on their own phone; computer players fill the empty seats when you start." />
      </div>
      <YourTables game="mahjong" />
      <RecordCard game="mahjong" />
      <HowToPlay />
    </TablePage>
  );
}

export function MahjongPages({ path }: { path: string }) {
  return <TablePages ui={mahjongUi} path={path} home={<Home />} />;
}
