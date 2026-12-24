/**
 * Emberwild's play screen, laid out the way phone strategy games are: the map fills the
 * screen, a bar across the top shows your score, the turn and your stars, and round buttons
 * along the bottom open the tribes, the techs, jump to your next ready unit and end the
 * turn. Tap something on the map and a card comes up from the bottom (on a laptop, at the
 * bottom left) saying what it is, with what you can do with it as a row of round buttons,
 * each with its price.
 *
 * When you end your turn the other tribes' moves play back on the map (what you can see
 * of them), and the next turn drops in with the stars you earned.
 *
 * Keys: arrows move the map's cursor, Enter picks, Escape lets go, N jumps to your next
 * ready unit, T opens the techs, E ends the turn.
 */
import { Button, Dialog, cn } from '@webecke/ui';
import {
  Anvil,
  ArrowLeft,
  Castle,
  Check,
  ChevronsRight,
  Coins,
  Compass,
  Crosshair,
  Expand,
  Fish,
  Flag,
  Flower2,
  Footprints,
  Heart,
  Landmark,
  Lock,
  Medal,
  Mountain,
  Pickaxe,
  PiggyBank,
  Rabbit,
  RotateCcw,
  Sailboat,
  Shield,
  SkipForward,
  Swords,
  Target as TargetIcon,
  Trees,
  Trophy,
  UserPlus,
  Users,
  Wheat,
  Cog,
  Crown,
  Hammer,
  BookOpen,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { runComputers } from '../../../shared/ember/ai';
import { BUILDS, RESOURCE, REWARD, TECHS, TECH_ORDER, TERRAIN, UNITS, rewardsFor, type Build, type Reward, type TechId } from '../../../shared/ember/data';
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
import { BuildMark, ResourceMark, Star, TileBadge, UnitBadge } from './art';
import { Board, type Target } from './Board';
import { recordGame, saveGame } from './storage';

const NAME = 'Emberwild';
export const ME = 0;
/** How long each of the other tribes' moves stays on screen when they play back. */
const STEP_MS = 550;

/** One thing another tribe did that you could see, and the game right after it. */
interface Frame {
  g: Game;
  at: number;
  tribe: number;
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

/**
 * Plays the computer tribes' turns on `next`, keeping a frame for each thing they do that
 * you could see (before or after), to play back.
 */
function playOthers(next: Game): Frame[] {
  const frames: Frame[] = [];
  let last = structuredClone(next);
  let lastSeen = visible(last, ME);
  runComputers(next, (g, a) => {
    const snap = structuredClone(g);
    const seen = visible(snap, ME);
    const sees = (t: number | undefined) => t !== undefined && (seen.has(t) || lastSeen.has(t));
    let at: number | undefined;
    let show = false;
    if (a.type === 'move') {
      const from = unitById(last, a.unit)?.at;
      at = a.to;
      show = sees(from) || sees(a.to);
    } else if (a.type === 'attack') {
      const from = unitById(last, a.unit)?.at;
      at = unitById(last, a.target)?.at;
      show = sees(from) || sees(at);
    } else if (a.type === 'capture') {
      at = unitById(last, a.unit)?.at;
      show = sees(at) || (at !== undefined && cityById(last, last.tiles[at]!.city)?.tribe === ME);
    } else if (a.type === 'train') {
      at = cityById(snap, a.city)?.at;
      show = sees(at);
    } else if (a.type === 'build') {
      at = a.tile;
      show = sees(at);
    }
    if (show && at !== undefined) frames.push({ g: snap, at, tribe: snap.current });
    last = snap;
    lastSeen = seen;
  });
  return frames;
}

export function PlayGame({ initial }: { initial: Game }) {
  const [g, setG] = useState(initial);
  const capital = citiesOf(g, ME).find((c) => c.capital) ?? citiesOf(g, ME)[0];
  const [sel, setSel] = useState<number | null>(null);
  const [cursor, setCursor] = useState(capital?.at ?? 0);
  const [focus, setFocus] = useState({ tile: capital?.at ?? 0, n: 0 });
  const [techOpen, setTechOpen] = useState(false);
  const [tribesOpen, setTribesOpen] = useState(false);
  const [rewardShut, setRewardShut] = useState(false);
  const [overShut, setOverShut] = useState(false);
  const [report, setReport] = useState<LogEntry[] | null>(null);
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null);
  const [replay, setReplay] = useState<{ frames: Frame[]; i: number } | null>(null);
  const [banner, setBanner] = useState<{ n: number; title: string; sub?: string } | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [gain, setGain] = useState<{ n: number; by: number } | null>(null);
  const play = useFullScreenPlay({ touchDefault: true });

  // Nothing behind the game scrolls, in full screen or not.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('play-full');
    return () => root.classList.remove('play-full');
  }, []);

  const say = useCallback((text: string) => setToast((t) => ({ text, n: (t?.n ?? 0) + 1 })), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 1900);
    return () => clearTimeout(t);
  }, [banner]);
  useEffect(() => {
    if (!gain) return;
    const t = setTimeout(() => setGain(null), 1600);
    return () => clearTimeout(t);
  }, [gain]);
  useEffect(() => {
    if (!confirmEnd) return;
    const t = setTimeout(() => setConfirmEnd(false), 3500);
    return () => clearTimeout(t);
  }, [confirmEnd]);

  useEffect(() => {
    if (g.over) recordGame(g);
  }, [g]);

  // The other tribes' moves, one at a time; then your turn drops in.
  useEffect(() => {
    if (!replay) return;
    const t = setTimeout(
      () => {
        if (replay.i + 1 < replay.frames.length) setReplay({ ...replay, i: replay.i + 1 });
        else endReplay();
      },
      replay.i === 0 ? STEP_MS + 250 : STEP_MS,
    );
    return () => clearTimeout(t);
  }, [replay]); // eslint-disable-line react-hooks/exhaustive-deps

  const frame = replay ? replay.frames[replay.i] : undefined;
  const shown = frame?.g ?? g;
  const seen = useMemo(() => visible(shown, ME), [shown]);
  const yourTurn = !replay && g.current === ME && !g.over;

  const unit = sel === null || replay ? undefined : unitAt(g, sel);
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
  const { spent, capturable } = useMemo(() => {
    const spent = new Set<number>();
    const capturable = new Set<number>();
    if (!yourTurn) return { spent, capturable };
    for (const u of unitsOf(g, ME)) {
      const take = canCapture(g, u.id);
      if (take) capturable.add(u.id);
      if (!take && !reach(g, u.id).length && !targets(g, u.id, seen).length) spent.add(u.id);
    }
    return { spent, capturable };
  }, [g, seen, yourTurn]);
  const readyUnits = useMemo(() => (yourTurn ? unitsOf(g, ME).filter((u) => !spent.has(u.id)) : []), [g, spent, yourTurn]);
  const ready = readyUnits.length;

  const commit = (next: Game) => {
    setG(next);
    saveGame(next);
  };

  const run = (a: Action): Game | null => {
    const { game, error } = act(g, a);
    if (error) {
      say(error);
      return null;
    }
    const before = g.tribes[ME]!.stars;
    commit(game);
    if (game.tribes[ME]!.stars > before) setGain((x) => ({ n: (x?.n ?? 0) + 1, by: game.tribes[ME]!.stars - before }));
    return game;
  };

  const onTap = (t: number) => {
    if (replay) return;
    setReport(null);
    setConfirmEnd(false);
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

  const show = (t: number) => {
    setFocus((f) => ({ tile: t, n: f.n + 1 }));
    setCursor(t);
    setSel(t);
  };

  const nextUnit = () => {
    if (!readyUnits.length) {
      say('Every unit has done what it can this turn.');
      return;
    }
    const sorted = [...readyUnits].sort((a, b) => a.id - b.id);
    const current = sel === null ? undefined : unitAt(g, sel);
    const after = current ? sorted.find((u) => u.id > current.id) : undefined;
    show((after ?? sorted[0]!).at);
  };

  const startTurnBanner = (next: Game) => {
    if (next.over) return;
    setBanner((b) => ({ n: (b?.n ?? 0) + 1, title: `Turn ${next.turn}`, sub: `+${income(next, ME)} stars` }));
  };

  function endReplay() {
    setReplay(null);
    startTurnBanner(g);
    const capital = citiesOf(g, ME).find((c) => c.capital) ?? citiesOf(g, ME)[0];
    if (capital && !g.over) setFocus((f) => ({ tile: capital.at, n: f.n + 1 }));
  }

  const finishTurn = () => {
    if (!yourTurn) return;
    if (ready > 0 && !confirmEnd) {
      setConfirmEnd(true);
      say(`${ready} ${ready === 1 ? 'unit' : 'units'} can still act. Press again to end the turn.`);
      return;
    }
    setConfirmEnd(false);
    setToast(null);
    const next = structuredClone(g);
    if (!endTurn(next)) {
      setRewardShut(false);
      return;
    }
    const frames = playOthers(next);
    const turn = g.turn;
    const seenNow = visible(next, ME);
    setReport(next.log.filter((e) => e.turn === turn && e.tribe !== ME && (e.you || (e.at !== undefined && seenNow.has(e.at)))));
    setSel(null);
    commit(next);
    if (frames.length) setReplay({ frames, i: 0 });
    else startTurnBanner(next);
  };

  const pending = yourTurn ? g.pending[0] : undefined;
  const pendingCity = pending ? cityById(g, pending.city) : undefined;
  const pick = (reward: Reward) => {
    if (!pending) return;
    run({ type: 'reward', city: pending.city, reward });
  };

  // Keys for the whole screen (the map's own keys are on the map).
  const keys = useRef({ nextUnit, finishTurn, setTechOpen });
  keys.current = { nextUnit, finishTurn, setTechOpen };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      if (document.querySelector('dialog[open]')) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (k === 'n') keys.current.nextUnit();
      else if (k === 't') keys.current.setTechOpen(true);
      else if (k === 'e') keys.current.finishTurn();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);

  // Room the top bar and the bottom (bar and, on a phone, the card) take up.
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const [inset, setInset] = useState({ top: 64, bottom: 96 });
  useLayoutEffect(() => {
    const measure = () => setInset({ top: top.current?.offsetHeight ?? 64, bottom: bottom.current?.offsetHeight ?? 96 });
    measure();
    const ro = new ResizeObserver(measure);
    if (top.current) ro.observe(top.current);
    if (bottom.current) ro.observe(bottom.current);
    return () => ro.disconnect();
  }, []);

  const info = tribeInfo(g, ME);
  const stars = shown.tribes[ME]!.stars;
  const others = frame ? tribeInfo(shown, frame.tribe) : null;

  const roundBack = (
    <Link href="/ember" aria-label={`Leave ${NAME}`} title="Leave the game" className="focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur focus-visible:ring-2 focus-visible:outline-none">
      <ArrowLeft className="size-5" />
    </Link>
  );

  return (
    <div className={cn(!play.on && 'mx-auto flex w-full max-w-6xl flex-col gap-2 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]')} style={play.on ? undefined : { height: 'calc(100svh - 3.5rem - 3px - env(safe-area-inset-top))' }}>
      {!play.on ? (
        <div className="flex items-center gap-2">
          <Link href="/ember" aria-label={NAME} className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
            <ArrowLeft className="size-5" />
          </Link>
          <h2 className="min-w-0 flex-1 truncate text-lg font-bold">{NAME}</h2>
          <FullScreenButton play={play} className="shrink-0" />
        </div>
      ) : null}
      <PlayFrame play={play} className={cn('min-h-0 flex-1', play.on && 'gap-0 p-0')}>
        <div className={cn('relative min-h-0 flex-1 overflow-hidden', !play.on && 'rounded-2xl border shadow-sm')}>
          <Board
            g={shown}
            me={ME}
            seen={seen}
            selected={replay ? null : sel}
            moves={moves}
            attacks={attacks}
            spent={spent}
            capturable={capturable}
            live={yourTurn}
            cursor={cursor}
            onTap={onTap}
            onCursor={setCursor}
            onEscape={() => setSel(null)}
            focus={focus}
            follow={frame?.at ?? sel}
            inset={inset}
            cursorLabel={describe(shown, cursor, seen)}
            className="absolute inset-0"
          />

          {/* The top bar: score, turn, stars. */}
          <div ref={top} className={cn('pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 px-2 pt-2', play.on && 'px-[max(0.5rem,env(safe-area-inset-left))] pt-[max(0.5rem,env(safe-area-inset-top))]')}>
            <div className="pointer-events-auto flex w-11 shrink-0 justify-start">{play.on ? roundBack : null}</div>
            <div className="mx-auto flex items-stretch divide-x divide-white/15 rounded-2xl bg-black/55 px-1 py-1 text-white shadow-lg backdrop-blur" style={{ boxShadow: `inset 0 -3px 0 ${info.color}` }}>
              <Hud label="Score" value={score(shown, ME).toLocaleString()} />
              <Hud label="Turn" value={`${shown.turn}/${shown.limit}`} />
              <div className="relative">
                <Hud
                  label="Stars"
                  value={
                    <span className="flex items-center gap-1">
                      <Star className="size-4.5" />
                      {stars}
                      <span className="text-sm font-semibold text-white/70">+{income(shown, ME)}</span>
                    </span>
                  }
                  sr={`${stars} stars, ${income(shown, ME)} more each turn`}
                />
                {gain ? (
                  <span key={gain.n} className="ember-banner absolute top-full left-1/2 mt-1 -translate-x-1/2 rounded-full bg-amber-400 px-2 py-0.5 text-sm font-bold text-amber-950 shadow">
                    +{gain.by}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="pointer-events-auto flex w-11 shrink-0 justify-end">{play.on ? <FullScreenButton play={play} className="rounded-full border-0 bg-black/45 text-white backdrop-blur hover:bg-black/60" /> : null}</div>
          </div>

          {/* The other tribes' turn, or yours dropping in. */}
          {replay && others ? (
            <div className="absolute inset-x-0 flex justify-center px-3" style={{ top: inset.top + 8 }}>
              <div className="flex items-center gap-2 rounded-full bg-black/65 py-1 pr-1 pl-3 text-white shadow-lg backdrop-blur" role="status">
                <span className="size-3 rounded-full" style={{ background: others.color }} aria-hidden />
                <span className="font-semibold">The {others.name} are playing</span>
                <Button size="sm" variant="ghost" className="h-9 rounded-full text-white hover:bg-white/15 hover:text-white" onClick={endReplay}>
                  <SkipForward /> Skip
                </Button>
              </div>
            </div>
          ) : null}
          {banner ? (
            <div key={`banner${banner.n}`} className="ember-banner pointer-events-none absolute inset-x-0 flex justify-center" style={{ top: inset.top + 24 }} role="status">
              <div className="flex flex-col items-center rounded-2xl bg-black/65 px-6 py-3 text-white shadow-xl backdrop-blur">
                <span className="font-heading text-3xl font-bold">{banner.title}</span>
                {banner.sub ? (
                  <span className="flex items-center gap-1 font-semibold text-amber-300">
                    <Star /> {banner.sub}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* What happened to you while the others played. */}
          {report && report.length && !replay && !banner && sel === null ? (
            <div className="ember-rise absolute inset-x-0 flex justify-center px-3" style={{ top: inset.top + 8 }}>
              <div className="bg-card/95 flex w-full max-w-sm flex-col gap-1 rounded-2xl border p-2 shadow-lg backdrop-blur">
                <div className="flex items-center gap-2 pl-1">
                  <p className="flex-1 text-sm font-semibold">While the others played</p>
                  <Button variant="ghost" size="icon" className="size-9" aria-label="Close" onClick={() => setReport(null)}>
                    <X />
                  </Button>
                </div>
                <ul className="flex flex-col">
                  {report.slice(-4).map((e, i) => (
                    <li key={i}>
                      {e.at !== undefined ? (
                        <button type="button" className="hover:bg-muted focus-visible:ring-ring flex min-h-11 w-full items-center rounded-lg px-2 text-left text-sm focus-visible:ring-2 focus-visible:outline-none" onClick={() => (setReport(null), show(e.at!))}>
                          {e.text}
                        </button>
                      ) : (
                        <span className="block px-2 py-2 text-sm">{e.text}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}

          {toast ? (
            <div key={`toast${toast.n}`} role="status" className="ember-rise bg-foreground text-background pointer-events-none absolute left-1/2 z-10 w-max max-w-[90%] -translate-x-1/2 rounded-2xl px-4 py-2 text-center text-sm font-semibold shadow-lg" style={{ bottom: inset.bottom + 12 }}>
              {toast.text}
            </div>
          ) : null}

          {/* The bottom: the card for what you tapped, then the round buttons. */}
          <div ref={bottom} className={cn('pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2 px-2 pb-2', play.on && 'px-[max(0.5rem,env(safe-area-inset-left))] pb-[max(0.5rem,env(safe-area-inset-bottom))]')}>
            {sel !== null && !replay ? (
              <section
                key={sel}
                aria-label="What you picked"
                className="ember-rise bg-card/95 pointer-events-auto max-h-[min(46svh,30rem)] overflow-y-auto overscroll-contain rounded-2xl border shadow-xl backdrop-blur md:absolute md:bottom-2 md:left-2 md:max-h-[min(36rem,calc(100svh-12rem))] md:w-[25rem]"
              >
                <TileCard g={g} t={sel} seen={seen} yourTurn={yourTurn} run={run} say={say} onClose={() => setSel(null)} />
              </section>
            ) : null}
            <nav aria-label="Game" className="pointer-events-auto flex items-end justify-center gap-1 md:justify-end">
              <RoundButton label="Tribes" onClick={() => setTribesOpen(true)}>
                <Users />
              </RoundButton>
              <RoundButton label="Techs" shortcut="T" onClick={() => setTechOpen(true)}>
                <BookOpen />
              </RoundButton>
              <RoundButton label="Next unit" shortcut="N" onClick={nextUnit} disabled={!yourTurn} badge={yourTurn && ready ? ready : undefined}>
                <ChevronsRight />
              </RoundButton>
              {g.over ? (
                <RoundButton label="Result" big primary onClick={() => setOverShut(false)}>
                  <Trophy />
                </RoundButton>
              ) : pending && rewardShut ? (
                <RoundButton label="Pick reward" big primary onClick={() => setRewardShut(false)}>
                  <Crown />
                </RoundButton>
              ) : (
                <RoundButton
                  label={confirmEnd ? 'Sure?' : 'End turn'}
                  shortcut="E"
                  big
                  primary
                  glow={yourTurn && ready === 0}
                  disabled={!yourTurn}
                  onClick={finishTurn}
                  ariaLabel={confirmEnd ? `End the turn anyway, ${ready} ${ready === 1 ? 'unit' : 'units'} can still act` : ready ? `End turn, ${ready} ${ready === 1 ? 'unit' : 'units'} can still act` : 'End turn'}
                >
                  <Check className="size-7" />
                </RoundButton>
              )}
            </nav>
          </div>
        </div>
      </PlayFrame>

      <TechTree open={techOpen} onClose={() => setTechOpen(false)} g={g} yourTurn={yourTurn} run={run} />
      <TribesDialog open={tribesOpen} onClose={() => setTribesOpen(false)} g={g} />

      <Dialog
        open={!!pendingCity && !rewardShut && !replay}
        onClose={() => setRewardShut(true)}
        title={pendingCity ? `${pendingCity.name} reached level ${pending!.level}` : 'A city grew'}
        description="Pick one reward for it."
      >
        <div className="grid grid-cols-2 gap-2">
          {pending
            ? rewardsFor(pending.level).map((r) => {
                const Icon = REWARD_ICON[r];
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => pick(r)}
                    className="bg-muted/60 hover:bg-highlight hover:border-primary focus-visible:ring-ring flex flex-col items-center gap-2 rounded-2xl border-2 border-transparent p-4 text-center focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span className="bg-primary text-primary-foreground flex size-14 items-center justify-center rounded-full">
                      <Icon className="size-7" />
                    </span>
                    <span className="font-bold">{REWARD[r].name}</span>
                    <span className="text-muted-foreground text-sm">{REWARD[r].text}</span>
                  </button>
                );
              })
            : null}
        </div>
      </Dialog>

      {g.over && !replay ? <OverDialog g={g} open={!overShut} onClose={() => setOverShut(true)} /> : null}
    </div>
  );
}

function Hud({ label, value, sr }: { label: string; value: ReactNode; sr?: string }) {
  return (
    <div className="flex min-w-[4.5rem] flex-col items-center px-3 leading-tight">
      <span className="text-[0.68rem] font-semibold tracking-wider text-white/70 uppercase" aria-hidden={sr ? true : undefined}>
        {label}
      </span>
      <span className="text-lg font-bold tabular-nums" aria-hidden={sr ? true : undefined}>
        {value}
      </span>
      {sr ? <span className="sr-only">{sr}</span> : null}
    </div>
  );
}

function RoundButton({
  label,
  children,
  onClick,
  disabled,
  big,
  primary,
  glow,
  badge,
  shortcut,
  ariaLabel,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  big?: boolean;
  primary?: boolean;
  glow?: boolean;
  badge?: number;
  shortcut?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel ?? label}
      aria-keyshortcuts={shortcut}
      title={shortcut ? `${label} (${shortcut})` : label}
      className="group focus-visible:ring-ring flex w-[4.5rem] flex-col items-center gap-1 rounded-2xl py-0.5 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
    >
      <span
        className={cn(
          'relative flex items-center justify-center rounded-full border-2 shadow-lg transition-transform group-active:scale-95 [&_svg]:size-6',
          big ? 'size-16' : 'size-13',
          primary ? 'bg-primary text-primary-foreground border-white/70' : 'bg-card text-foreground border-border',
          glow && 'ring-primary/60 ring-4 ring-offset-0',
        )}
      >
        {children}
        {badge ? <span className="bg-primary text-primary-foreground absolute -top-1 -right-1 flex size-6 items-center justify-center rounded-full border-2 border-white text-xs font-bold">{badge}</span> : null}
      </span>
      <span className="rounded-full bg-black/50 px-2 text-xs font-semibold text-white backdrop-blur">{label}</span>
    </button>
  );
}

/** A round button on a card: an action with its picture, name and price. Tapping one you can't do says why. */
function ActionTile({ icon, label, cost, ok, why, onPress, say }: { icon: ReactNode; label: string; cost?: number; ok: boolean; why?: string; onPress: () => void; say: (s: string) => void }) {
  return (
    <button
      type="button"
      aria-disabled={!ok}
      aria-label={`${label}${cost !== undefined ? `, ${cost} stars` : ''}${ok ? '' : `. ${why ?? "You can't yet"}`}`}
      onClick={() => (ok ? onPress() : say(why ?? "You can't do that yet."))}
      className="hover:bg-muted focus-visible:ring-ring flex w-[5.25rem] shrink-0 flex-col items-center gap-1 rounded-xl px-1 py-1.5 focus-visible:ring-2 focus-visible:outline-none"
    >
      <span className={cn('relative flex size-14 items-center justify-center rounded-full border-2', ok ? 'border-primary bg-muted' : 'bg-muted/60 border-transparent')}>
        <span className={cn(!ok && 'opacity-45 grayscale')}>{icon}</span>
        {!ok ? (
          <span className="bg-card absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full border">
            <Lock className="text-muted-foreground size-3.5" />
          </span>
        ) : null}
      </span>
      <span className="line-clamp-2 text-center text-xs leading-tight font-semibold">{label}</span>
      {cost !== undefined ? (
        <span className={cn('flex items-center gap-0.5 text-xs font-bold tabular-nums', !ok && 'text-muted-foreground')}>
          <Star className="size-3.5" />
          {cost}
        </span>
      ) : null}
    </button>
  );
}

function Chip({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: ReactNode }) {
  return (
    <span className="bg-muted flex items-center gap-1 rounded-full px-2 py-1 text-sm font-bold tabular-nums" title={label}>
      <Icon className="text-muted-foreground size-4" aria-hidden />
      <span className="sr-only">{label} </span>
      {value}
    </span>
  );
}

/* ---------- The card: what's on the tile you tapped ---------- */

const short = (verb: string) => verb.replace(/^(Build|Dig|Raise) an? /, '').replace(/^./, (c) => c.toUpperCase());

function TileCard({ g, t, seen, yourTurn, run, say, onClose }: { g: Game; t: number; seen: Set<number>; yourTurn: boolean; run: (a: Action) => Game | null; say: (s: string) => void; onClose: () => void }) {
  const tile = g.tiles[t]!;
  const known = g.tribes[ME]!.seen[t] === 1;
  const city = cityById(g, tile.city);
  const u = unitAt(g, t);
  const unit = u && (u.tribe === ME || seen.has(t)) ? u : undefined;
  const land = cityById(g, tile.land);
  const builds = yourTurn ? buildsFor(g, ME, t) : [];
  // A unit standing in a city: one card at a time, with a switch between them.
  const [view, setView] = useState<'unit' | 'city'>('unit');

  const heading = !known ? 'Unexplored' : [TERRAIN[tile.t].name, tile.village ? 'Village' : null, tile.res ? RESOURCE[tile.res].name : null, tile.build ? BUILDS[tile.build].name : null].filter(Boolean).join(' · ');
  const sub = !known
    ? 'Send a unit to see what is here.'
    : city
      ? null
      : land
        ? land.tribe === ME
          ? `Your land, near ${land.name}`
          : `${tribeName(g, land.tribe)} land`
        : TERRAIN[tile.t].defense > 1
          ? 'Units here defend better.'
          : 'Nobody’s land yet.';

  return (
    <div className="flex flex-col gap-3 p-3">
      {unit && !(city && known && view === 'city') ? <UnitPart g={g} unitId={unit.id} yourTurn={yourTurn} run={run} onClose={onClose} /> : null}
      {city && known && (!unit || view === 'city') ? <CityPart g={g} cityId={city.id} yourTurn={yourTurn} run={run} say={say} onClose={onClose} /> : null}
      {unit && city && known ? (
        <Segmented2 value={view} onChange={setView} unitLabel={statsOf(g, unit).name} cityLabel={city.name} />
      ) : null}
      {!unit && !(city && known) ? (
        <div className="flex items-start gap-3">
          <TileBadge terrain={tile.t} className="size-11">
            {tile.res ? <ResourceMark res={tile.res} /> : tile.build ? <BuildMark build={tile.build} /> : null}
          </TileBadge>
          <div className="min-w-0 flex-1">
            <h3 className="font-bold">{heading}</h3>
            {sub ? <p className="text-muted-foreground text-sm">{sub}</p> : null}
          </div>
          <CloseButton onClose={onClose} />
        </div>
      ) : null}

      {builds.length ? (
        <div className="flex flex-col gap-1">
          <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Work this land</p>
          <div className="-mx-1 flex gap-1 overflow-x-auto pb-1">
            {builds.map((b) => {
              const info = BUILDS[b.build as Build];
              const what = [info.pop ? `+${info.pop} ${info.pop === 1 ? 'person' : 'people'}` : null, info.income ? `+${info.income} star a turn` : null, info.score ? `+${info.score} score` : null].filter(Boolean).join(', ');
              return (
                <ActionTile
                  key={b.build}
                  icon={
                    <TileBadge terrain={tile.t} className="size-11">
                      {tile.res && !('terrain' in info.on) ? <ResourceMark res={tile.res} /> : <BuildMark build={b.build} />}
                    </TileBadge>
                  }
                  label={short(info.verb)}
                  cost={info.cost}
                  ok={b.ok}
                  why={b.why}
                  say={say}
                  onPress={() => {
                    if (run({ type: 'build', tile: t, build: b.build })) say(`${info.name}: ${what}`);
                  }}
                />
              );
            })}
          </div>
        </div>
      ) : known && tile.res && land?.tribe !== ME && !city ? (
        <p className="text-muted-foreground text-sm">Only the tribe whose land this is can gather it. Take a village nearby to claim it.</p>
      ) : null}
    </div>
  );
}

function Segmented2({ value, onChange, unitLabel, cityLabel }: { value: 'unit' | 'city'; onChange: (v: 'unit' | 'city') => void; unitLabel: string; cityLabel: string }) {
  return (
    <div className="bg-muted grid grid-cols-2 gap-1 rounded-full p-1" role="group" aria-label="Show">
      {(['unit', 'city'] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={cn('focus-visible:ring-ring min-h-11 truncate rounded-full px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none', value === v ? 'bg-card shadow-sm' : 'text-muted-foreground')}
        >
          {v === 'unit' ? unitLabel : cityLabel}
        </button>
      ))}
    </div>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <Button variant="ghost" size="icon" className="-mt-1 -mr-1 shrink-0" aria-label="Close" title="Close (Escape)" onClick={onClose}>
      <X />
    </Button>
  );
}

function UnitPart({ g, unitId, yourTurn, run, onClose }: { g: Game; unitId: number; yourTurn: boolean; run: (a: Action) => Game | null; onClose: () => void }) {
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
    if (capture) status = tile.village ? 'On a village: take it to make it your city.' : 'In their city: take it!';
    else if (takeable) status = 'End your turn here, then take it next turn.';
    else if (canMove && canHit) status = 'Tap a light tile to move there, or a red one to attack.';
    else if (canMove) status = 'Tap a light tile to move there.';
    else if (canHit) status = 'Tap a red tile to attack.';
    else status = 'Done for this turn.';
  }
  const hp = u.hp / u.max;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-start gap-3">
        <UnitBadge kind={u.kind} color={info.color} dark={info.dark} className="size-11" />
        <div className="min-w-0 flex-1">
          <h3 className="font-bold">{mine ? `Your ${stats.name}` : `${info.name} ${stats.name}`}</h3>
          <p className="text-muted-foreground text-sm">{UNITS[u.kind].blurb}</p>
        </div>
        <CloseButton onClose={onClose} />
      </div>
      <div className="flex items-center gap-2">
        <Heart className="size-4 shrink-0 text-red-500" aria-hidden />
        <div className="bg-muted h-2.5 flex-1 overflow-hidden rounded-full" role="meter" aria-label="Health" aria-valuemin={0} aria-valuemax={u.max} aria-valuenow={u.hp}>
          <div className={cn('h-full rounded-full', hp > 0.66 ? 'bg-green-500' : hp > 0.33 ? 'bg-amber-400' : 'bg-red-500')} style={{ width: `${hp * 100}%` }} />
        </div>
        <span className="text-sm font-bold tabular-nums">
          {u.hp}/{u.max}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Chip icon={Swords} label="Attack" value={stats.attack} />
        <Chip icon={Shield} label="Defend" value={stats.defense} />
        <Chip icon={Footprints} label="Move" value={stats.move} />
        {stats.range > 1 ? <Chip icon={Crosshair} label="Range" value={stats.range} /> : null}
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

function CityPart({ g, cityId, yourTurn, run, say, onClose }: { g: Game; cityId: number; yourTurn: boolean; run: (a: Action) => Game | null; say: (s: string) => void; onClose?: () => void }) {
  const c = cityById(g, cityId)!;
  const info = tribeInfo(g, c.tribe);
  const mine = c.tribe === ME;
  const keep = upkeep(g, c);
  const need = c.level + 1;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 text-lg font-bold" style={{ background: info.color, borderColor: info.dark, color: '#fff' }} aria-hidden>
          {c.level}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold">
            {c.name}
            {c.capital ? <span className="text-muted-foreground font-normal"> · capital</span> : null}
          </h3>
          <p className="text-muted-foreground text-sm">
            {mine ? 'Your city' : `A ${info.name} city`}, level {c.level}
            {c.walls ? ', with walls' : ''}
          </p>
        </div>
        {onClose ? <CloseButton onClose={onClose} /> : null}
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold">Grows to level {c.level + 1}</span>
          <span className="text-muted-foreground tabular-nums">
            {c.pop} of {need} people
          </span>
        </div>
        <div className="flex gap-1" aria-hidden>
          {Array.from({ length: need }, (_, i) => (
            <span key={i} className={cn('h-2.5 flex-1 rounded-full', i < c.pop ? 'bg-primary' : 'bg-muted')} />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Chip icon={Coins} label="Stars a turn" value={`+${cityIncome(g, c)}`} />
        <Chip icon={Users} label="Units it keeps" value={`${keep.used}/${keep.max}`} />
        {c.walls ? <Chip icon={Castle} label="Walls" value="Walls" /> : null}
      </div>
      {mine && yourTurn ? (
        <div className="flex flex-col gap-1">
          <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Train a unit</p>
          <div className="-mx-1 flex gap-1 overflow-x-auto pb-1">
            {trainFor(g, c.id).map((r) => (
              <ActionTile
                key={r.kind}
                icon={<UnitBadge kind={r.kind} color={info.color} dark={info.dark} className="size-11" />}
                label={UNITS[r.kind].name}
                cost={UNITS[r.kind].cost}
                ok={r.ok}
                why={r.why}
                say={say}
                onPress={() => run({ type: 'train', city: c.id, kind: r.kind })}
              />
            ))}
          </div>
          <p className="text-muted-foreground text-xs">Learn techs to train more kinds. Gather on the land around a city to grow it.</p>
        </div>
      ) : !mine ? (
        <p className="text-muted-foreground text-sm">To take it, end a turn with a unit in it, then press Take. Units inside defend better{c.walls ? ', and walls make that much better' : ''}.</p>
      ) : null}
    </div>
  );
}

/* ---------- Techs: a tree you tap ---------- */

const TECH_ICON: Record<TechId, LucideIcon> = {
  hunting: Rabbit,
  riding: Footprints,
  fishing: Fish,
  climbing: Mountain,
  archery: TargetIcon,
  forestry: Trees,
  shields: Shield,
  commerce: Coins,
  sailing: Sailboat,
  farming: Wheat,
  mining: Pickaxe,
  lore: Landmark,
  engineering: Cog,
  chivalry: Crown,
  navigation: Compass,
  smithing: Anvil,
};

const REWARD_ICON: Record<Reward, LucideIcon> = {
  workshop: Hammer,
  stash: PiggyBank,
  walls: Castle,
  recruit: UserPlus,
  borders: Expand,
  market: Coins,
  champion: Medal,
  park: Flower2,
};

function TechTree({ open, onClose, g, yourTurn, run }: { open: boolean; onClose: () => void; g: Game; yourTurn: boolean; run: (a: Action) => Game | null }) {
  const roots = TECH_ORDER.filter((t) => TECHS[t].needs === null);
  const kids = (t: TechId) => TECH_ORDER.filter((k) => TECHS[k].needs === t);
  const stars = g.tribes[ME]!.stars;
  const [picked, setPicked] = useState<TechId | null>(null);
  useEffect(() => {
    if (!open) setPicked(null);
  }, [open]);

  const state = (t: TechId) => (has(g, ME, t) ? 'known' : canResearch(g, ME, t) ? 'open' : 'locked');

  const Node = ({ tech }: { tech: TechId }) => {
    const s = state(tech);
    const Icon = TECH_ICON[tech];
    const cost = techCost(g, ME, tech);
    return (
      <button
        type="button"
        onClick={() => setPicked(tech)}
        aria-pressed={picked === tech}
        aria-label={`${TECHS[tech].name}: ${s === 'known' ? 'known' : s === 'open' ? `${cost} stars` : `needs ${TECHS[TECHS[tech].needs!]?.name ?? ''}`}`}
        className="focus-visible:ring-ring flex w-[4.75rem] flex-col items-center gap-1 rounded-xl py-1 focus-visible:ring-2 focus-visible:outline-none"
      >
        <span
          className={cn(
            'relative flex size-14 items-center justify-center rounded-full border-2 transition-transform [&_svg]:size-6',
            s === 'known' && 'bg-primary text-primary-foreground border-primary',
            s === 'open' && 'bg-card border-primary text-foreground',
            s === 'locked' && 'bg-muted text-muted-foreground border-transparent',
            picked === tech && 'ring-ring scale-110 ring-2 ring-offset-2',
          )}
        >
          <Icon />
          {s === 'known' ? (
            <span className="bg-card text-primary absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border">
              <Check className="size-3.5!" />
            </span>
          ) : s === 'locked' ? (
            <span className="bg-card absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border">
              <Lock className="size-3!" />
            </span>
          ) : null}
        </span>
        <span className="text-xs leading-tight font-semibold">{TECHS[tech].name}</span>
        {s === 'open' ? (
          <span className={cn('flex items-center gap-0.5 text-xs font-bold tabular-nums', stars < cost && 'text-muted-foreground')}>
            <Star className="size-3.5" />
            {cost}
          </span>
        ) : null}
      </button>
    );
  };

  const Line = ({ on }: { on: boolean }) => <span className={cn('mx-auto block h-3 w-0.5', on ? 'bg-primary' : 'bg-border')} aria-hidden />;

  const detail = picked ? (
    <TechDetail
      tech={picked}
      g={g}
      yourTurn={yourTurn}
      onLearn={() => {
        if (run({ type: 'research', tech: picked })) setPicked(null);
      }}
    />
  ) : (
    <p className="text-muted-foreground w-full text-sm">Tap a tech to see what it gives. Each one costs more the more cities you have.</p>
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Techs"
      description={
        <span className="flex items-center gap-1">
          You have <Star /> <strong className="text-foreground">{stars}</strong> stars.
        </span>
      }
      className="sm:max-w-4xl"
      footer={detail}
    >
      <div className="grid grid-cols-2 gap-x-1 gap-y-5 md:grid-cols-4">
        {roots.map((r) => (
          <section key={r} aria-label={`${TECHS[r].name} and what follows it`} className="flex flex-col items-center">
            <Node tech={r} />
            <Line on={has(g, ME, r)} />
            <div className="relative grid w-full grid-cols-2">
              <span className={cn('absolute top-0 right-1/4 left-1/4 h-0.5', has(g, ME, r) ? 'bg-primary' : 'bg-border')} aria-hidden />
              {kids(r).map((k) => (
                <div key={k} className="flex flex-col items-center">
                  <Line on={has(g, ME, r)} />
                  <Node tech={k} />
                  {kids(k).map((gk) => (
                    <div key={gk} className="flex flex-col items-center">
                      <Line on={has(g, ME, k)} />
                      <Node tech={gk} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Dialog>
  );
}

function TechDetail({ tech, g, yourTurn, onLearn }: { tech: TechId; g: Game; yourTurn: boolean; onLearn: () => void }) {
  const known = has(g, ME, tech);
  const open = canResearch(g, ME, tech);
  const cost = techCost(g, ME, tech);
  const stars = g.tribes[ME]!.stars;
  const need = TECHS[tech].needs;
  const Icon = TECH_ICON[tech];
  const why = known ? null : !open ? `Learn ${need ? TECHS[need].name : ''} first.` : !yourTurn ? 'Wait for your turn.' : stars < cost ? `You need ${cost - stars} more ${cost - stars === 1 ? 'star' : 'stars'}.` : null;
  return (
    <div className="flex w-full items-center gap-3">
      <span className="bg-muted flex size-11 shrink-0 items-center justify-center rounded-full">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{TECHS[tech].name}</p>
        <p className="text-muted-foreground text-sm">{TECHS[tech].gives}</p>
        {why ? <p className="text-sm">{why}</p> : null}
      </div>
      {known ? (
        <span className="text-primary flex items-center gap-1 font-semibold">
          <Check className="size-5" /> Known
        </span>
      ) : (
        <Button disabled={!!why} onClick={onLearn} aria-label={`Learn ${TECHS[tech].name} for ${cost} stars`}>
          Learn <Star /> {cost}
        </Button>
      )}
    </div>
  );
}

/* ---------- Tribes: who's ahead ---------- */

function TribesDialog({ open, onClose, g }: { open: boolean; onClose: () => void; g: Game }) {
  const order = g.tribes.map((_, i) => i).sort((a, b) => score(g, b) - score(g, a));
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Tribes"
      description={`Turn ${g.turn} of ${g.limit}. After turn ${g.limit} the best score wins, unless one tribe beats all the others first.`}
      footer={
        <Button variant="outline" onClick={() => navigate('/ember')}>
          <ArrowLeft /> Leave the game
        </Button>
      }
    >
      <ol className="flex flex-col gap-1.5">
        {order.map((i, rank) => {
          const info = tribeInfo(g, i);
          const alive = g.tribes[i]!.alive;
          return (
            <li key={i} className={cn('flex items-center gap-3 rounded-xl border px-3 py-2', i === ME && 'bg-highlight')}>
              <span className="text-muted-foreground w-4 text-sm font-bold tabular-nums">{rank + 1}</span>
              <span className="size-5 shrink-0 rounded-full border-2" style={{ background: info.color, borderColor: info.dark }} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  The {info.name}
                  {i === ME ? ' (you)' : ''}
                </span>
                <span className="text-muted-foreground text-sm">
                  {alive ? `${citiesOf(g, i).length} ${citiesOf(g, i).length === 1 ? 'city' : 'cities'}, ${g.tribes[i]!.techs.length} techs` : 'Out of the game'}
                </span>
              </span>
              <span className="font-bold tabular-nums">{score(g, i).toLocaleString()}</span>
            </li>
          );
        })}
      </ol>
      <ul className="text-muted-foreground mt-3 flex list-disc flex-col gap-1 pl-5 text-sm">
        <li>Score comes from cities and their size, techs, land, what you've explored and your army.</li>
        <li>On a keyboard: N jumps to your next ready unit, T opens the techs, E ends the turn.</li>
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
