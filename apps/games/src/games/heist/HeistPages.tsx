/**
 * Heist Night's pages (they load lazily), built on the pages every table game shares
 * (src/table/pages.tsx): /heist, /heist/<CODE>, /heist/play/computer/<n>/<level> and
 * /heist/play/friends/<n>. The rules are shared/heist.ts; the board is Museum.tsx.
 */
import { Label } from '@webecke/ui';
import { BookOpen } from 'lucide-react';
import { CLOCKS, MAX_ROUNDS, ROLES, ROLE_INFO, type Options, type View } from '../../../shared/heist';
import { Panel, Segmented } from '../../table/parts';
import { TableHome, type TableGameUi } from '../../table/pages';
import { TablePages } from '../../table/routes';
import { HeistIcon, RoleIcon } from './art';
import { Museum } from './Museum';

function HowToPlay({ narrow }: { narrow?: boolean }) {
  const items = [
    ['One crew', 'Everyone wins or loses together. Crack the vault and get the gem out of the door before the alarm fills up or dawn breaks.'],
    ['Split the secrets', 'Each of you holds a role (or two) and sees only what it sees. Drop pings, danger or go, so the crew can see it too. Around one phone, talk!'],
    ['Move together', 'Each round everyone picks a step in secret. Then it all happens: the crew moves, the guards take a step, and anyone seen raises the alarm.'],
    ['Get out', `The Safecracker opens the vault in 2 rounds and carries the gem. The gem out of the door wins. ${MAX_ROUNDS} rounds till dawn.`],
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
      <ul className={narrow ? 'mt-4 grid gap-2' : 'mt-4 grid gap-2 sm:grid-cols-2'}>
        {ROLES.map((r) => (
          <li key={r} className="flex gap-2 text-sm">
            <RoleIcon role={r} className="text-primary mt-0.5 size-4 shrink-0" />
            <span>
              <span className="font-semibold">{ROLE_INFO[r].name}</span> <span className="text-muted-foreground">sees {ROLE_INFO[r].sees}. {ROLE_INFO[r].does}</span>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function ClockSetting({ options, set }: { options: Options; set?: (o: Options) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>Round clock</Label>
      {set ? (
        <Segmented label="Round clock" value={options.clock} onChange={(clock) => set({ clock })} options={CLOCKS.map((c) => ({ value: c, label: c ? `${c}s` : 'None' }))} />
      ) : (
        <p>{options.clock ? `${options.clock} seconds a round` : 'No clock'}</p>
      )}
      <p className="text-muted-foreground text-sm">When the clock runs out, anyone who hasn’t moved stays put.</p>
    </div>
  );
}

export const heistUi: TableGameUi<View, Options> = {
  game: 'heist',
  name: 'Heist Night',
  player: 'crewmate',
  Board: Museum,
  Settings: ClockSetting,
  HowTo: HowToPlay,
  secret: true,
  seats: [2, 4],
};

function Hero() {
  return (
    <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_85%_10%,rgb(255_224_102/0.3),transparent_50%),radial-gradient(ellipse_at_10%_95%,rgb(240_101_149/0.22),transparent_55%)] p-5 sm:p-8">
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
        <HeistIcon className="size-24 shrink-0 sm:size-36" />
        <div className="flex flex-col gap-2">
          <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Everyone wins or nobody does</p>
          <h1 className="font-heading text-5xl leading-none font-bold">Heist Night</h1>
          <p className="text-muted-foreground max-w-lg sm:text-lg">
            A museum, a vault and 2 to 4 thieves who each know a different part of the plan. Share what you see, move together, and get the gem out before the alarm goes.
          </p>
        </div>
      </div>
    </section>
  );
}

export function HeistPages({ path }: { path: string }) {
  return (
    <TablePages
      ui={heistUi}
      path={path}
      home={<TableHome ui={heistUi} hero={<Hero />} onlineBlurb="Open a table and send the code to your crew. 2 to 4 thieves; computer crewmates can fill empty seats." />}
    />
  );
}
