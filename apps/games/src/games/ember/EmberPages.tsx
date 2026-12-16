/**
 * Emberwild's pages: the front page (/ember), where you pick a tribe, how many rivals and
 * how hard, and the game (/ember/play), the map filling the screen with what you've
 * picked on it beside or below.
 *
 * It's you against one to three computer tribes, all on this phone: the rules are in
 * shared/ember/game.ts, the computer's play in shared/ember/ai.ts, and the game is kept
 * in the phone's storage after every move (storage.ts).
 */
import { Button, ButtonLink, Dialog, cn } from '@webecke/ui';
import { ArrowLeft, BookOpen, Check, Flag, Hammer, Lock, Play, RotateCcw, Shield, Swords, Trophy, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { runComputers } from '../../../shared/ember/ai';
import {
  BUILDS,
  LEVELS,
  LEVEL_INFO,
  REWARD,
  RESOURCE,
  TECHS,
  TECH_ORDER,
  TERRAIN,
  TRIBES,
  UNITS,
  rewardsFor,
  type Reward,
  type TechId,
} from '../../../shared/ember/data';
import {
  act,
  buildsFor,
  canCapture,
  canResearch,
  cityById,
  cityIncome,
  citiesOf,
  endTurn,
  forecast,
  has,
  income,
  newGame,
  reach,
  score,
  scoreParts,
  statsOf,
  targets,
  techCost,
  trainFor,
  tribeInfo,
  tribeName,
  unitAt,
  unitById,
  unitsOf,
  upkeep,
  visible,
  type Action,
  type Game,
  type LogEntry,
} from '../../../shared/ember/game';
import { Link, navigate } from '../../router';
import { FullScreenButton, PlayFrame, useFullScreenPlay } from '../../components/PlayFrame';
import { Panel, Segmented, TablePage } from '../../table/parts';
import { BuildMark, EmberIcon, ResourceMark, Star, TileBadge, UnitBadge } from './art';
import { Board, type Target } from './Board';
import { loadGame, loadRecord, loadSetup, newSeed, recordGame, saveGame, saveSetup } from './storage';

const NAME = 'Emberwild';
const ME = 0;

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
            <li>Tap a unit to see where it can go (blue) and what it can hit (red, with the damage it would do).</li>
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

/** What a turn's report and the screen reader say about a tile. */
function describe(g: Game, t: number, seen: Set<number>): string {
  if (g.tribes[ME]!.seen[t] !== 1) return 'Unexplored';
  const tile = g.tiles[t]!;
  const parts: string[] = [TERRAIN[tile.t].name];
  const city = cityById(g, tile.city);
  if (city) parts.push(`${city.name}, level ${city.level}, ${city.tribe === ME ? 'yours' : tribeName(g, city.tribe)}`);
  else if (tile.village) parts.push('a village');
  if (tile.res) parts.push(RESOURCE[tile.res].name);
  if (tile.build) parts.push(BUILDS[tile.build].name);
  const u = unitAt(g, t);
  if (u && (u.tribe === ME || seen.has(t))) parts.push(`${u.tribe === ME ? 'your' : `${tribeName(g, u.tribe)}'s`} ${UNITS[u.kind].name}, ${u.hp} of ${u.max} health`);
  return parts.join('. ');
}

function PlayGame({ initial }: { initial: Game }) {
  const [g, setG] = useState(initial);
  const capital = citiesOf(g, ME).find((c) => c.capital) ?? citiesOf(g, ME)[0];
  const [sel, setSel] = useState<number | null>(null);
  const [cursor, setCursor] = useState(capital?.at ?? 0);
  const [focus, setFocus] = useState({ tile: capital?.at ?? 0, n: 0 });
  const [techOpen, setTechOpen] = useState(false);
  const [rewardShut, setRewardShut] = useState(false);
  const [overShut, setOverShut] = useState(false);
  const [report, setReport] = useState<LogEntry[] | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const play = useFullScreenPlay({ touchDefault: true });

  // Nothing behind the game scrolls, in full screen or not.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('play-full');
    return () => root.classList.remove('play-full');
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (g.over) recordGame(g);
  }, [g]);

  const seen = useMemo(() => visible(g, ME), [g]);
  const yourTurn = g.current === ME && !g.over;

  const unit = sel === null ? undefined : unitAt(g, sel);
  const shownUnit = unit && (unit.tribe === ME || seen.has(unit.at)) ? unit : undefined;
  const mine = shownUnit && shownUnit.tribe === ME && yourTurn ? shownUnit : undefined;
  const moves = useMemo(() => (mine ? reach(g, mine.id) : []), [g, mine]);
  const attacks: Target[] = useMemo(
    () =>
      mine
        ? targets(g, mine.id, seen).map((id) => {
            const foe = unitById(g, id)!;
            const f = forecast(g, mine, foe);
            return { at: foe.at, dealt: f.dealt, kills: f.kills };
          })
        : [],
    [g, mine, seen],
  );
  const spent = useMemo(() => {
    const out = new Set<number>();
    if (!yourTurn) return out;
    for (const u of unitsOf(g, ME)) if (!reach(g, u.id).length && !targets(g, u.id, seen).length && !canCapture(g, u.id)) out.add(u.id);
    return out;
  }, [g, seen, yourTurn]);
  const ready = unitsOf(g, ME).length - spent.size;

  const commit = (next: Game) => {
    setG(next);
    saveGame(next);
  };

  const run = (a: Action): Game | null => {
    const { game, error } = act(g, a);
    if (error) {
      setToast(error);
      return null;
    }
    commit(game);
    return game;
  };

  const onTap = (t: number) => {
    setReport(null);
    if (mine && moves.includes(t)) {
      if (run({ type: 'move', unit: mine.id, to: t })) setSel(t);
      return;
    }
    const hit = mine && attacks.find((a) => a.at === t);
    if (mine && hit) {
      const foe = unitAt(g, t)!;
      const next = run({ type: 'attack', unit: mine.id, target: foe.id });
      if (next) setSel(unitById(next, mine.id)?.at ?? null);
      return;
    }
    setSel(t === sel ? null : t);
  };

  const finishTurn = () => {
    const next = structuredClone(g);
    if (!endTurn(next)) {
      setRewardShut(false);
      return;
    }
    runComputers(next);
    const turn = g.turn;
    const seenNow = visible(next, ME);
    setReport(next.log.filter((e) => e.turn === turn && e.tribe !== ME && (e.you || (e.at !== undefined && seenNow.has(e.at)))));
    setSel(null);
    commit(next);
  };

  const pending = yourTurn ? g.pending[0] : undefined;
  const pendingCity = pending ? cityById(g, pending.city) : undefined;
  const pick = (reward: Reward) => {
    if (!pending) return;
    run({ type: 'reward', city: pending.city, reward });
  };

  const back = (
    <Link href="/ember" aria-label={NAME} className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
      <ArrowLeft className="size-5" />
    </Link>
  );
  const info = tribeInfo(g, ME);

  return (
    <div className={cn(!play.on && 'mx-auto flex w-full max-w-6xl flex-col gap-2 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]')} style={play.on ? undefined : { height: 'calc(100svh - 3.5rem - 3px - env(safe-area-inset-top))' }}>
      {!play.on ? (
        <div className="flex items-center gap-2">
          {back}
          <h2 className="min-w-0 flex-1 truncate text-lg font-bold">{NAME}</h2>
          <FullScreenButton play={play} className="shrink-0" />
        </div>
      ) : null}
      <PlayFrame
        play={play}
        className="min-h-0 flex-1"
        bar={
          <>
            {back}
            <span className="min-w-0 flex-1 truncate font-bold">{NAME}</span>
            <FullScreenButton play={play} className="shrink-0" />
          </>
        }
      >
        {/* Stars, turn, techs, end turn. */}
        <div className="mx-auto flex w-full max-w-6xl items-center gap-1.5">
          <div className="bg-card flex h-11 items-center gap-1 rounded-xl border px-2.5 font-bold tabular-nums" title="Stars, and how many you earn each turn">
            <Star />
            <span>{g.tribes[ME]!.stars}</span>
            <span className="text-muted-foreground text-sm font-semibold">+{income(g, ME)}</span>
            <span className="sr-only"> stars, {income(g, ME)} more each turn</span>
          </div>
          <div className="bg-card flex h-11 flex-col justify-center rounded-xl border px-2.5 leading-tight">
            <span className="text-muted-foreground text-[0.7rem] font-semibold uppercase">Turn</span>
            <span className="font-bold tabular-nums">
              {g.turn}
              <span className="text-muted-foreground font-semibold">/{g.limit}</span>
            </span>
          </div>
          <div className="min-w-0 flex-1" />
          <Button variant="outline" className="px-3" onClick={() => setTechOpen(true)} aria-label="Techs">
            <BookOpen />
            <span className="hidden sm:inline">Techs</span>
          </Button>
          {g.over ? (
            <Button onClick={() => setOverShut(false)}>
              <Trophy /> Result
            </Button>
          ) : pending && rewardShut ? (
            <Button onClick={() => setRewardShut(false)}>Pick reward</Button>
          ) : (
            <Button onClick={finishTurn} disabled={!yourTurn} className="flex-col gap-0 leading-tight">
              <span>End turn</span>
              {ready > 0 ? <span className="text-[0.7rem] font-normal opacity-85">{ready} can still act</span> : null}
            </Button>
          )}
        </div>

        <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-2 md:grid md:grid-cols-[minmax(0,1fr)_22rem] md:grid-rows-[minmax(0,1fr)] md:gap-3">
          <div className="relative flex min-h-0 flex-1 flex-col md:h-full">
            <Board
              g={g}
              me={ME}
              seen={seen}
              selected={sel}
              moves={moves}
              attacks={attacks}
              spent={spent}
              cursor={cursor}
              onTap={onTap}
              onCursor={setCursor}
              onEscape={() => setSel(null)}
              focus={focus}
              cursorLabel={describe(g, cursor, seen)}
              className="flex-1"
            />
            {toast ? (
              <div role="status" className="bg-foreground text-background pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-full px-4 py-2 text-sm font-semibold shadow-lg">
                {toast}
              </div>
            ) : null}
          </div>
          <aside className="bg-card max-h-[42%] shrink-0 overflow-y-auto overscroll-contain rounded-xl border p-3 md:max-h-none" aria-label="What you picked" style={{ borderTopColor: info.color, borderTopWidth: 3 }}>
            {sel === null ? (
              <TurnPanel g={g} report={report} ready={ready} onShow={(t) => (setFocus((f) => ({ tile: t, n: f.n + 1 })), setSel(t))} />
            ) : (
              <TilePanel g={g} t={sel} seen={seen} yourTurn={yourTurn} run={run} onClose={() => setSel(null)} />
            )}
          </aside>
        </div>
      </PlayFrame>

      <TechDialog open={techOpen} onClose={() => setTechOpen(false)} g={g} yourTurn={yourTurn} run={run} />

      <Dialog
        open={!!pendingCity && !rewardShut}
        onClose={() => setRewardShut(true)}
        title={pendingCity ? `${pendingCity.name} reached level ${pending!.level}` : 'A city grew'}
        description="Pick one reward for it."
      >
        <div className="flex flex-col gap-2">
          {pending
            ? rewardsFor(pending.level).map((r) => (
                <Button key={r} variant="outline" size="lg" className="h-auto flex-col items-start gap-0.5 py-3 text-left whitespace-normal" onClick={() => pick(r)}>
                  <span className="font-bold">{REWARD[r].name}</span>
                  <span className="text-muted-foreground text-sm font-normal">{REWARD[r].text}</span>
                </Button>
              ))
            : null}
        </div>
      </Dialog>

      {g.over ? <OverDialog g={g} open={!overShut} onClose={() => setOverShut(true)} /> : null}
    </div>
  );
}

/* ---------- The panel: your turn, or what's on a tile ---------- */

function TurnPanel({ g, report, ready, onShow }: { g: Game; report: LogEntry[] | null; ready: number; onShow: (t: number) => void }) {
  const info = tribeInfo(g, ME);
  const cities = citiesOf(g, ME);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="size-4 shrink-0 rounded-full border-2" style={{ background: info.color, borderColor: info.dark }} aria-hidden />
        <h3 className="flex-1 font-bold">The {info.name}</h3>
        <span className="text-muted-foreground text-sm tabular-nums">Score {score(g, ME).toLocaleString()}</span>
      </div>
      {report && report.length ? (
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold">While the others played</p>
          <ul className="flex flex-col gap-1">
            {report.slice(-6).map((e, i) => (
              <li key={i}>
                {e.at !== undefined ? (
                  <button type="button" className="hover:bg-muted focus-visible:ring-ring w-full rounded-lg px-2 py-1.5 text-left text-sm focus-visible:ring-2 focus-visible:outline-none" onClick={() => onShow(e.at!)}>
                    {e.text}
                  </button>
                ) : (
                  <span className="block px-2 py-1.5 text-sm">{e.text}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-muted-foreground text-sm">
        {g.over
          ? 'The game is over. Look around the map, or start a new game from the front page.'
          : `${cities.length} ${cities.length === 1 ? 'city' : 'cities'}, ${ready} ${ready === 1 ? 'unit' : 'units'} ready. Tap a unit to move it, a city to train, or your land to gather.`}
      </p>
      <ul className="flex flex-wrap gap-1.5">
        {cities.map((c) => (
          <li key={c.id}>
            <Button variant="outline" size="sm" onClick={() => onShow(c.at)}>
              {c.name} <span className="text-muted-foreground">{c.level}</span>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="bg-muted rounded-lg px-2 py-1 text-center">
      <div className="text-muted-foreground text-[0.7rem] font-semibold uppercase">{label}</div>
      <div className="font-bold tabular-nums">{value}</div>
    </div>
  );
}

function TilePanel({ g, t, seen, yourTurn, run, onClose }: { g: Game; t: number; seen: Set<number>; yourTurn: boolean; run: (a: Action) => Game | null; onClose: () => void }) {
  const tile = g.tiles[t]!;
  const known = g.tribes[ME]!.seen[t] === 1;
  const city = cityById(g, tile.city);
  const u = unitAt(g, t);
  const unit = u && (u.tribe === ME || seen.has(t)) ? u : undefined;
  const land = cityById(g, tile.land);
  const builds = yourTurn ? buildsFor(g, ME, t) : [];

  const heading = !known ? 'Unexplored' : [TERRAIN[tile.t].name, tile.village ? 'Village' : null, tile.res ? RESOURCE[tile.res].name : null, tile.build ? BUILDS[tile.build].name : null].filter(Boolean).join(' · ');

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-bold">{heading}</h3>
          {known && land && !city ? <p className="text-muted-foreground text-sm">{land.tribe === ME ? `Your land, near ${land.name}` : `${tribeName(g, land.tribe)} land`}</p> : null}
          {known && TERRAIN[tile.t].defense > 1 && !city ? <p className="text-muted-foreground text-sm">Units here defend better.</p> : null}
        </div>
        <Button variant="ghost" size="icon" className="-mt-1 -mr-1 shrink-0" aria-label="Close" title="Close" onClick={onClose}>
          <X />
        </Button>
      </div>

      {unit ? <UnitPart g={g} unitId={unit.id} yourTurn={yourTurn} run={run} /> : null}
      {city && known ? <CityPart g={g} cityId={city.id} yourTurn={yourTurn} run={run} /> : null}

      {builds.length ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-semibold">Work this land</p>
          {builds.map((b) => {
            const info = BUILDS[b.build];
            const what = [info.pop ? `+${info.pop} ${info.pop === 1 ? 'person' : 'people'}` : null, info.income ? `+${info.income} star a turn` : null, info.score ? `+${info.score} score` : null].filter(Boolean).join(', ');
            return (
              <Button key={b.build} variant="outline" className="h-auto justify-start gap-3 py-2 text-left whitespace-normal" disabled={!b.ok} onClick={() => run({ type: 'build', tile: t, build: b.build })}>
                <TileBadge terrain={tile.t}>{tile.res && !('terrain' in info.on) ? <ResourceMark res={tile.res} /> : <BuildMark build={b.build} />}</TileBadge>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold">{info.verb}</span>
                  <span className="text-muted-foreground text-sm font-normal">{b.ok ? what : b.why}</span>
                </span>
                <span className="flex items-center gap-0.5 font-bold tabular-nums">
                  <Star />
                  {info.cost}
                </span>
              </Button>
            );
          })}
        </div>
      ) : known && tile.res && land?.tribe !== ME && !city ? (
        <p className="text-muted-foreground text-sm">Only a tribe whose land this is can gather it. Take a village nearby to claim it.</p>
      ) : null}
    </div>
  );
}

function UnitPart({ g, unitId, yourTurn, run }: { g: Game; unitId: number; yourTurn: boolean; run: (a: Action) => Game | null }) {
  const u = unitById(g, unitId)!;
  const info = tribeInfo(g, u.tribe);
  const stats = statsOf(g, u);
  const mine = u.tribe === ME;
  const tile = g.tiles[u.at]!;
  const capture = mine && yourTurn && canCapture(g, u.id);
  const canMove = mine && yourTurn && reach(g, u.id).length > 0;
  const canHit = mine && yourTurn && targets(g, u.id).length > 0;
  const takeable = tile.village || (tile.city !== null && cityById(g, tile.city)?.tribe !== u.tribe);
  let status = '';
  if (mine && yourTurn) {
    if (capture) status = tile.village ? 'Standing on a village: take it to make it your city.' : 'Standing in their city: take it!';
    else if (takeable) status = 'End your turn here, then take it next turn.';
    else if (canMove && canHit) status = 'Tap a blue tile to move, or a red one to attack.';
    else if (canMove) status = 'Tap a blue tile to move.';
    else if (canHit) status = 'Tap a red tile to attack.';
    else status = 'Done for this turn.';
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <UnitBadge kind={u.kind} color={info.color} dark={info.dark} />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{mine ? `Your ${stats.name}` : `${info.name} ${stats.name}`}</p>
          <p className="text-muted-foreground text-sm">{UNITS[u.kind].blurb}</p>
        </div>
      </div>
      <div className="grid grid-cols-5 gap-1">
        <Stat label="Health" value={`${u.hp}/${u.max}`} />
        <Stat label="Attack" value={stats.attack} />
        <Stat label="Defend" value={stats.defense} />
        <Stat label="Move" value={stats.move} />
        <Stat label="Range" value={stats.range} />
      </div>
      {status ? <p className="text-sm">{status}</p> : null}
      {capture ? (
        <Button size="lg" onClick={() => run({ type: 'capture', unit: u.id })}>
          <Flag /> {tile.village ? 'Take the village' : 'Take the city'}
        </Button>
      ) : null}
    </div>
  );
}

function CityPart({ g, cityId, yourTurn, run }: { g: Game; cityId: number; yourTurn: boolean; run: (a: Action) => Game | null }) {
  const c = cityById(g, cityId)!;
  const info = tribeInfo(g, c.tribe);
  const mine = c.tribe === ME;
  const keep = upkeep(g, c);
  const stars = g.tribes[ME]!.stars;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="size-4 shrink-0 rounded-full border-2" style={{ background: info.color, borderColor: info.dark }} aria-hidden />
        <p className="flex-1 font-bold">
          {c.name}
          {c.capital ? <span className="text-muted-foreground font-normal"> (capital)</span> : null}
        </p>
        {c.walls ? (
          <span className="text-muted-foreground flex items-center gap-1 text-sm">
            <Shield className="size-4" /> Walls
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-4 gap-1">
        <Stat label="Level" value={c.level} />
        <Stat label="Grows" value={`${c.pop}/${c.level + 1}`} />
        <Stat label="Stars" value={`+${cityIncome(g, c)}`} />
        <Stat label="Units" value={`${keep.used}/${keep.max}`} />
      </div>
      {mine && yourTurn ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-semibold">Train a unit</p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 md:grid-cols-1">
            {trainFor(g, c.id).map((r) => (
              <Button key={r.kind} variant="outline" className="h-auto justify-start gap-2 py-1.5 text-left whitespace-normal" disabled={!r.ok} onClick={() => run({ type: 'train', city: c.id, kind: r.kind })}>
                <UnitBadge kind={r.kind} color={info.color} dark={info.dark} className="size-8" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold">{UNITS[r.kind].name}</span>
                  <span className="text-muted-foreground text-xs font-normal">{r.ok ? `${UNITS[r.kind].attack} attack, ${UNITS[r.kind].defense} defend, ${UNITS[r.kind].move} move` : r.why}</span>
                </span>
                <span className={cn('flex items-center gap-0.5 font-bold tabular-nums', stars < UNITS[r.kind].cost && 'opacity-60')}>
                  <Star />
                  {UNITS[r.kind].cost}
                </span>
              </Button>
            ))}
          </div>
          <p className="text-muted-foreground text-xs">Learn techs to train more kinds. A city keeps one more unit than its level.</p>
        </div>
      ) : !mine ? (
        <p className="text-muted-foreground text-sm">To take it, end a turn with a unit in it, then press Take. Units inside defend better{c.walls ? ', and walls make that much better' : ''}.</p>
      ) : null}
    </div>
  );
}

/* ---------- Techs ---------- */

function TechDialog({ open, onClose, g, yourTurn, run }: { open: boolean; onClose: () => void; g: Game; yourTurn: boolean; run: (a: Action) => Game | null }) {
  const roots = TECH_ORDER.filter((t) => TECHS[t].needs === null);
  const kids = (t: TechId) => TECH_ORDER.filter((k) => TECHS[k].needs === t);
  const stars = g.tribes[ME]!.stars;

  const Row = ({ tech, depth }: { tech: TechId; depth: number }) => {
    const known = has(g, ME, tech);
    const open = canResearch(g, ME, tech);
    const cost = techCost(g, ME, tech);
    const need = TECHS[tech].needs;
    return (
      <li className="flex flex-col gap-1.5" style={{ marginLeft: depth ? '1rem' : 0 }}>
        <div className={cn('flex items-center gap-2 rounded-xl border p-2', known ? 'bg-highlight border-primary/40' : 'bg-card')}>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{TECHS[tech].name}</p>
            <p className="text-muted-foreground text-sm">{TECHS[tech].gives}</p>
          </div>
          {known ? (
            <span className="text-primary flex items-center gap-1 text-sm font-semibold">
              <Check className="size-4" /> Known
            </span>
          ) : open ? (
            <Button size="sm" disabled={!yourTurn || stars < cost} onClick={() => run({ type: 'research', tech })} aria-label={`Learn ${TECHS[tech].name} for ${cost} stars`}>
              <Star /> {cost}
            </Button>
          ) : (
            <span className="text-muted-foreground flex items-center gap-1 text-sm">
              <Lock className="size-4" /> {need ? TECHS[need].name : ''} first
            </span>
          )}
        </div>
        {kids(tech).length ? (
          <ul className="flex flex-col gap-1.5">
            {kids(tech).map((k) => (
              <Row key={k} tech={k} depth={depth + 1} />
            ))}
          </ul>
        ) : null}
      </li>
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Techs"
      description={
        <span className="flex items-center gap-1">
          You have <Star /> {stars}. Each tech costs more the more cities you have.
        </span>
      }
      className="sm:max-w-3xl"
    >
      <ul className="grid gap-3 sm:grid-cols-2">
        {roots.map((r) => (
          <Row key={r} tech={r} depth={0} />
        ))}
      </ul>
    </Dialog>
  );
}

/* ---------- The end ---------- */

function OverDialog({ g, open, onClose }: { g: Game; open: boolean; onClose: () => void }) {
  const over = g.over!;
  const won = over.winner === ME;
  const order = g.tribes.map((_, i) => i).sort((a, b) => (over.scores[b] ?? 0) - (over.scores[a] ?? 0));
  const parts = scoreParts(g, ME);
  const title = won ? (over.by === 'conquest' ? 'You conquered them all!' : 'You won on score!') : !g.tribes[ME]!.alive ? 'Your tribe has fallen' : `The ${tribeName(g, over.winner)} won`;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={over.by === 'score' ? `After ${g.limit} turns, the best score wins.` : 'One tribe is left standing.'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Look at the map
          </Button>
          <Button
            onClick={() => {
              saveGame(null);
              navigate('/ember');
            }}
          >
            <RotateCcw /> New game
          </Button>
        </>
      }
    >
      <ol className="flex flex-col gap-1.5">
        {order.map((i) => {
          const info = tribeInfo(g, i);
          return (
            <li key={i} className={cn('flex items-center gap-2 rounded-xl border px-3 py-2', i === over.winner && 'bg-highlight')}>
              <span className="size-4 shrink-0 rounded-full border-2" style={{ background: info.color, borderColor: info.dark }} aria-hidden />
              <span className="flex-1 font-semibold">
                {info.name}
                {i === ME ? ' (you)' : ''}
                {!g.tribes[i]!.alive ? <span className="text-muted-foreground font-normal"> · out</span> : null}
              </span>
              <span className="font-bold tabular-nums">{(over.scores[i] ?? 0).toLocaleString()}</span>
            </li>
          );
        })}
      </ol>
      {g.tribes[ME]!.alive ? (
        <p className="text-muted-foreground mt-3 text-sm">
          Your score: cities {parts.cities}, techs {parts.techs}, land {parts.land}, explored {parts.explored}, army {parts.army}
          {parts.wonders ? `, shrines and gardens ${parts.wonders}` : ''}.
        </p>
      ) : null}
      <p className="text-muted-foreground mt-2 flex items-center gap-1 text-sm">
        <Hammer className="size-4" /> {unitsOf(g, ME).length} {unitsOf(g, ME).length === 1 ? 'unit' : 'units'} left, {g.tribes[ME]!.kills} {g.tribes[ME]!.kills === 1 ? 'enemy' : 'enemies'} beaten in battle.
      </p>
    </Dialog>
  );
}
