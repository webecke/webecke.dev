/**
 * Rune Duel's pages (they load lazily), built on the pages every table game shares
 * (src/table/pages.tsx): /runes, /runes/<CODE>, /runes/play/computer/<n>/<level> and
 * /runes/play/friends/<n>. The rules are shared/runes.ts; the board is Arena.tsx.
 */
import { Droplet, BookOpen } from 'lucide-react';
import { CLOCKS, RUNES, RUNE_IDS, type Options, type View } from '../../../shared/runes';
import { Label } from '@webecke/ui';
import { Panel, Segmented } from '../../table/parts';
import { TablePages } from '../../table/routes';
import type { TableGameUi } from '../../table/pages';
import { TableHome } from '../../table/pages';
import { Arena } from './Arena';
import { RuneGlyph, RunesIcon, Sigil } from './art';

function HowToPlay({ narrow }: { narrow?: boolean }) {
  return (
    <Panel title="How to play" icon={<BookOpen className="text-primary size-5" />}>
      <p className="text-muted-foreground">
        Everyone starts with 20 health and 3 mana, and gains 2 mana a round (up to 10). Each round, pick one rune; aim attacks at a wizard. When every pick is in,
        they all go off together. Last wizard standing wins. From round 12 the arena bites everyone, harder each round, so nobody can hide forever.
      </p>
      <ul className={narrow ? 'grid gap-2' : 'grid gap-2 sm:grid-cols-2 lg:grid-cols-4'}>
        {RUNE_IDS.map((r) => (
          <li key={r} className="bg-muted/40 flex gap-2 rounded-xl border p-2">
            <RuneGlyph rune={r} className="size-9 shrink-0" />
            <span className="flex min-w-0 flex-col">
              <span className="flex items-center gap-1 font-bold">
                {RUNES[r].name}
                <span className="flex items-center text-sm text-(--mana)">
                  {RUNES[r].cost}
                  <Droplet className="size-3.5" />
                </span>
              </span>
              <span className="text-muted-foreground text-sm">{RUNES[r].text}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground text-sm">
        The trick: Ward beats Sparks and Frost, a Storm breaks a Ward, and a Mirror throws a Storm back. Focus to build mana when you think they’ll defend.
      </p>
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
        <p>{options.clock ? `${options.clock} seconds to pick each round` : 'No clock'}</p>
      )}
      <p className="text-muted-foreground text-sm">When the clock runs out, anyone who hasn’t picked Focuses.</p>
    </div>
  );
}

export const runesUi: TableGameUi<View, Options> = {
  game: 'runes',
  name: 'Rune Duel',
  player: 'wizard',
  Board: Arena,
  Settings: ClockSetting,
  HowTo: HowToPlay,
  secret: true,
  seats: [2, 4],
};

function Hero() {
  return (
    <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_30%_20%,rgb(168_67_27/0.45),transparent_60%),radial-gradient(ellipse_at_80%_80%,rgb(106_168_255/0.25),transparent_60%)] p-5 sm:p-8">
      <Sigil className="text-primary/20 absolute -top-10 -right-16 size-80 sm:size-[26rem]" />
      <div className="relative flex flex-col gap-3 sm:max-w-lg">
        <RunesIcon className="size-16" />
        <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">A duel of wizards</p>
        <h1 className="font-heading text-5xl leading-none font-bold sm:text-6xl">Rune Duel</h1>
        <p className="text-muted-foreground sm:text-lg">
          Every wizard picks a rune in secret. Then they all go off at once. Bluff, block, throw a Storm back in their face. Two wizards duel; three or four fight a
          melee.
        </p>
      </div>
    </section>
  );
}

export function RunesPages({ path }: { path: string }) {
  return (
    <TablePages
      ui={runesUi}
      path={path}
      home={<TableHome ui={runesUi} hero={<Hero />} onlineBlurb="Open a table, send the code, and duel anyone signed in. 2 to 4 wizards; fill empty seats with computer players." />}
    />
  );
}
