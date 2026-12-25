/**
 * Emberwild's pages: the front page (/ember), where you pick a tribe, how many rivals and
 * how hard, and the game (/ember/play, in PlayScreen.tsx): the map filling the screen, a
 * bar of stats on top and round buttons along the bottom.
 *
 * It's you against one to three computer tribes, all on this phone: the rules are in
 * shared/ember/game.ts, the computer's play in shared/ember/ai.ts, and the game is kept
 * in the phone's storage after every move (storage.ts).
 */
import { Button, ButtonLink, cn } from '@webecke/ui';
import { BookOpen, Flag, Play, Swords, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { runComputers } from '../../../shared/ember/ai';
import { LEVELS, LEVEL_INFO, TRIBES } from '../../../shared/ember/data';
import { newGame, score, tribeName } from '../../../shared/ember/game';
import { navigate } from '../../router';
import { Panel, Segmented, TablePage } from '../../table/parts';
import { EmberIcon } from './art';
import { ME, PlayGame } from './PlayScreen';
import { loadGame, loadRecord, loadSetup, newSeed, saveGame, saveSetup } from './storage';
import { trackPlay } from '../../plays';

const NAME = 'Emberwild';

/* ---------- The front page ---------- */

export function EmberHome() {
  const [setup, setSetup] = useState(loadSetup);
  const [saved] = useState(() => {
    const g = loadGame();
    return g && !g.over ? g : null;
  });
  const record = useMemo(loadRecord, []);

  const start = () => {
    saveSetup(setup);
    saveGame(newGame({ seed: newSeed(), tribe: setup.tribe, foes: setup.foes, level: setup.level }));
    trackPlay('ember');
    navigate('/ember/play');
  };

  return (
    <TablePage title={NAME} back="/" backLabel="All games">
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_50%_120%,var(--highlight),transparent_70%)] p-5 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <EmberIcon className="size-24 shrink-0 sm:size-40" />
          <div className="flex flex-col gap-2">
            <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Grow a tribe</p>
            <h1 className="font-heading text-5xl leading-none font-bold">{NAME}</h1>
            <p className="text-muted-foreground max-w-lg sm:text-lg">
              Explore a wild map, take villages and grow them into cities, learn new skills, and beat the rival tribes. Thirty turns, then the best score wins, unless someone conquers everyone first.
            </p>
          </div>
        </div>
      </section>

      {saved ? (
        <Panel title="Your game" icon={<Flag className="text-primary size-5" />}>
          <p className="text-muted-foreground">
            The {tribeName(saved, ME)}, turn {saved.turn} of {saved.limit}, against {saved.tribes.length - 1} {saved.tribes.length === 2 ? 'tribe' : 'tribes'} ({LEVEL_INFO[saved.level].name.toLowerCase()}). Score {score(saved, ME).toLocaleString()}.
          </p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/ember/play" size="lg">
              <Play /> Carry on
            </ButtonLink>
          </div>
        </Panel>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="New game" icon={<Swords className="text-primary size-5" />} className="md:row-span-2">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-semibold">Your tribe</legend>
            <div className="grid grid-cols-2 gap-2">
              {TRIBES.map((t, i) => (
                <button
                  key={t.name}
                  type="button"
                  aria-pressed={setup.tribe === i}
                  onClick={() => setSetup({ ...setup, tribe: i })}
                  className={cn(
                    'focus-visible:ring-ring flex min-h-11 flex-col items-start gap-1 rounded-xl border-2 p-3 text-left focus-visible:ring-2 focus-visible:outline-none',
                    setup.tribe === i ? 'border-primary bg-highlight' : 'hover:bg-muted border-transparent bg-muted/60',
                  )}
                >
                  <span className="flex items-center gap-2 font-bold">
                    <span className="size-4 rounded-full border-2" style={{ background: t.color, borderColor: t.dark }} aria-hidden />
                    {t.name}
                  </span>
                  <span className="text-muted-foreground text-sm">{t.blurb}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-2">
            <span className="font-semibold" id="ember-foes">
              Rival tribes
            </span>
            <Segmented label="Rival tribes" value={setup.foes} options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))} onChange={(foes) => setSetup({ ...setup, foes })} />
            <p className="text-muted-foreground text-sm">More rivals make a bigger map.</p>
          </div>
          <div className="flex flex-col gap-2">
            <span className="font-semibold">How hard</span>
            <Segmented label="How hard" value={setup.level} options={LEVELS.map((l) => ({ value: l, label: LEVEL_INFO[l].name }))} onChange={(level) => setSetup({ ...setup, level })} />
            <p className="text-muted-foreground text-sm">{LEVEL_INFO[setup.level].blurb}</p>
          </div>
          <Button size="lg" className="mt-1 sm:self-start" onClick={start}>
            <Play /> {saved ? 'Start a new game' : 'Start'}
          </Button>
          {saved ? <p className="text-muted-foreground text-sm">A new game takes the place of the one you're playing.</p> : null}
        </Panel>

        <Panel title="How to play" icon={<BookOpen className="text-primary size-5" />}>
          <ul className="text-muted-foreground flex list-disc flex-col gap-1.5 pl-5">
            <li>
              Each turn your cities earn <strong className="text-foreground">stars</strong>. Spend them on units, on new skills, and on gathering what grows near your cities.
            </li>
            <li>Tap a unit to see where it can go (light tiles) and what it can hit (red, with the damage it would do). The round button jumps to your next unit that can still act.</li>
            <li>End a turn on a village, then press Take to make it your city. Enemy cities fall the same way.</li>
            <li>Gathering makes a city grow. Each new level brings a reward you pick.</li>
            <li>Forests, hills and cities help you defend. Units that rest heal.</li>
          </ul>
        </Panel>

        <Panel title="Your record" icon={<Trophy className="text-primary size-5" />}>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              ['Won', record.won],
              ['Lost', record.lost],
              ['Best score', record.best],
            ].map(([label, n]) => (
              <div key={label} className="bg-muted rounded-xl p-2">
                <dt className="text-muted-foreground text-sm">{label}</dt>
                <dd className="font-heading text-2xl font-bold">{Number(n).toLocaleString()}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    </TablePage>
  );
}

/* ---------- The game ---------- */

export function EmberPlay() {
  const [g] = useState(() => {
    const saved = loadGame();
    if (saved && !saved.over && saved.current !== ME) {
      // Left mid-way through the computers' turns: let them finish.
      runComputers(saved);
      saveGame(saved);
    }
    return saved;
  });
  useEffect(() => {
    if (!g) navigate('/ember', true);
  }, [g]);
  if (!g) return null;
  return <PlayGame initial={g} />;
}
