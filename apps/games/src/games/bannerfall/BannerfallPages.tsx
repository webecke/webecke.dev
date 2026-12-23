/**
 * Bannerfall's pages (they load lazily):
 *
 * - /bannerfall: the front page: the campaign, a battle against the computer, friends on
 *   this device, online, your troops, how to play and your record.
 * - /bannerfall/campaign: the twelve battles;  /bannerfall/campaign/<n>: battle n.
 * - /bannerfall/battle: a battle here, set up seat by seat (people or computer players),
 *   one against one or two against two, on any map. /bannerfall/together starts with two
 *   people.
 * - /bannerfall/troops: your loadout and the forge.
 * - /bannerfall/<CODE>: an online battle: the lobby, then the battle.
 *
 * The rules are shared/bannerfall/; the battle screen is Battle.tsx.
 */
import { Alert, AlertDescription, Button, ButtonLink, Container, Dialog, cn } from '@webecke/ui';
import { useUser } from '@webecke/sdk/react';
import { Anvil, ArrowLeft, Bot, Castle, Crown, Globe, Hammer, LoaderCircle, LogIn, Lock, Pause, Play, RotateCcw, Shield, Star, Swords, User, Users, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BOT_IDS, BOT_LEVELS, type BotLevel } from '../../../shared/bannerfall/ai';
import { BATTLES, starsFor, type Battle as CampaignBattle } from '../../../shared/bannerfall/campaign';
import { SIDE_NAMES, keepOf, type Game, type SeatSetup, type Setup, type Side } from '../../../shared/bannerfall/game';
import { MAPS, mapById } from '../../../shared/bannerfall/maps';
import { parseSnap, playerOfSeat, seatSide, seatsInPlay, type BannerView, type Lobby, type Scene, type ServerMessage } from '../../../shared/bannerfall/online';
import { battleOpen, finishBattle, finishOther, forgeUp, honorLeft, totalStars, unlocked, type Progress } from '../../../shared/bannerfall/save';
import { FIGHTERS, FORGE_COST, FORGE_STEP, LOADOUT_SIZE, MAX_FORGE, TROOPS, cleanLoadout, type Fighter } from '../../../shared/bannerfall/troops';
import { ApiError, api } from '../../api';
import { CodeJoin } from '../../components/CodeJoin';
import { FullScreenButton, PlayFrame, useFullScreenPlay, useInFullScreen, useQuietFocus, type FullScreenPlay } from '../../components/PlayFrame';
import { trackPlay } from '../../plays';
import { Link, navigate } from '../../router';
import { BannerfallIcon, TroopArt } from './art';
import { Battle, type Human } from './Battle';
import { SIDE_COLORS } from './draw';
import { LocalEngine, RemoteEngine, type Engine } from './engine';
import { loadProgress, pageId, saveProgress } from './storage';
import { CopyCode } from '../../components/CopyCode';

const NAME = 'Bannerfall';

// ---------- the front page ----------

export function BannerfallHome() {
  const [progress] = useState(loadProgress);
  const stars = totalStars(progress);
  const next = BATTLES.find((b) => battleOpen(progress, b.n) && !progress.stars[b.n - 1]) ?? null;
  return (
    <Container wide className="flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <section className="bannerfall-sky relative overflow-hidden rounded-3xl p-5 text-white sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <BannerfallIcon className="size-20 shrink-0 shadow-md sm:size-32" />
          <div className="flex flex-col gap-2">
            <h2 className="text-4xl leading-none font-bold sm:text-5xl">{NAME}</h2>
            <p className="max-w-lg opacity-90 sm:text-lg">Two keeps, four gates each, and the roads between. Send squires, archers and knights down the roads, guard your gates, and bring down the other banner.</p>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-4 md:grid md:grid-cols-2 lg:grid-cols-4">
        <ModeCard icon={<Crown className="size-6" />} title="Campaign" text={next ? `Battle ${next.n}: ${next.name}` : 'Every battle won. Go for three stars.'} href={next ? `/bannerfall/campaign/${next.n}` : '/bannerfall/campaign'} action={next ? 'Fight' : 'Battles'} extra={<Link href="/bannerfall/campaign" className="text-sm font-medium underline underline-offset-2">All 12 battles</Link>} />
        <ModeCard icon={<Bot className="size-6" />} title="Against the computer" text="Any map, one on one or two on two, with computer players as foes or friends." href="/bannerfall/battle" action="Set up" />
        <ModeCard icon={<Users className="size-6" />} title="Together, here" text="Two to four people on one phone or tablet: Blue at the bottom, Red across the top." href="/bannerfall/together" action="Set up" />
        <ModeCard icon={<Globe className="size-6" />} title="Online" text="Everyone on their own phone, by a join code. Empty seats get computer players." href="#online" action="Below" />
      </div>

      <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:items-start">
        <div className="flex flex-col gap-5">
          <OnlineStart />
          <section className="flex flex-col gap-2" aria-label="How to play">
            <h3 className="text-lg font-bold">How to play</h3>
            <HowTo />
          </section>
        </div>
        <div className="flex flex-col gap-4">
          <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="Your record">
            <h3 className="text-lg font-bold">Your record</h3>
            <dl className="grid grid-cols-2 gap-3">
              <Stat icon={<Star className="size-4 fill-[#f2b134] text-[#f2b134]" aria-hidden />} label="Campaign stars" value={`${stars} / ${BATTLES.length * 3}`} />
              <Stat icon={<Swords className="size-4 text-[#2f6fdc]" aria-hidden />} label="Battles won" value={`${progress.won} / ${progress.fought}`} />
            </dl>
          </section>
          <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="Your troops">
            <div className="flex items-center gap-2">
              <h3 className="flex-1 text-lg font-bold">Your troops</h3>
              <ButtonLink href="/bannerfall/troops" variant="outline" size="sm">
                <Anvil /> Troops and forge
              </ButtonLink>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {progress.loadout.map((t) => (
                <span key={t} className="bg-muted flex items-center gap-1 rounded-lg py-0.5 pr-2 pl-0.5 text-sm font-medium">
                  <TroopArt troop={t} className="size-7" />
                  {TROOPS[t].name}
                </span>
              ))}
            </div>
            <p className="text-muted-foreground text-sm">Stars in the campaign earn honor for the forge, which makes your troops tougher in battles against the computer.</p>
          </section>
        </div>
      </div>
    </Container>
  );
}

function ModeCard({ icon, title, text, href, action, extra }: { icon: ReactNode; title: string; text: string; href: string; action: string; extra?: ReactNode }) {
  return (
    <section className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-4">
      <div className="text-brand flex items-center gap-2">
        {icon}
        <h3 className="text-foreground text-lg font-bold">{title}</h3>
      </div>
      <p className="text-muted-foreground flex-1 text-sm">{text}</p>
      <div className="flex flex-wrap items-center gap-3">
        <ButtonLink href={href} className="self-start">
          {action === 'Below' ? <Globe /> : <Play />} {action === 'Below' ? 'Play online' : action}
        </ButtonLink>
        {extra}
      </div>
    </section>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="bg-muted/50 flex flex-col gap-0.5 rounded-xl p-3">
      <dt className="text-muted-foreground flex items-center gap-1.5 text-sm">
        {icon}
        {label}
      </dt>
      <dd className="text-2xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function HowTo() {
  return (
    <ul className="text-muted-foreground flex list-disc flex-col gap-1.5 pl-5 text-sm [&_b]:text-foreground">
      <li>
        <b>Send troops:</b> tap a troop card, then tap one of your <b>gates</b> (they glow). The troop marches that gate’s road to the enemy keep on its own, and fights whatever it meets. The card stays picked, so more taps send more.
      </li>
      <li>
        <b>Gold</b> comes in by itself. <b>Farmhands</b> bring in more: they gather grain from the fields behind your keep. Keep them safe.
      </li>
      <li>
        <b>Pikemen</b> beat knights, <b>knights</b> beat archers, <b>archers</b> thin out crowds from behind. <b>Friars</b> heal, <b>sappers</b> run past the fight to blow up a gate, <b>mangonels</b> throw stones at walls, and <b>champions</b> hit everyone around them.
      </li>
      <li>
        A fallen <b>gate</b> can’t send troops until it’s rebuilt. The <b>catapult</b> throws a boulder anywhere; the <b>rally horn</b> speeds your whole side up. Bring down the enemy <b>keep</b> to win.
      </li>
      <li>
        With a keyboard: <b>1–5</b> pick a troop, <b>Q W E R</b> send it from a gate, <b>F</b> a farmhand, <b>C</b> aim the catapult, <b>V</b> the horn, <b>Esc</b> pauses.
      </li>
    </ul>
  );
}

// ---------- the campaign ----------

export function BannerfallCampaign() {
  const [progress] = useState(loadProgress);
  return (
    <Page title="Campaign" back="/bannerfall" wide>
      <p className="text-muted-foreground max-w-2xl">The Ashen Banner marches on the kingdom. Win each battle to open the next and to unlock new troops. Stars: one for winning, one for keeping at least half your keep, one for winning within the time.</p>
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {BATTLES.map((b) => {
          const open = battleOpen(progress, b.n);
          const stars = progress.stars[b.n - 1] ?? 0;
          const map = mapById(b.map);
          return (
            <li key={b.n}>
              <Link
                href={open ? `/bannerfall/campaign/${b.n}` : '/bannerfall/campaign'}
                aria-disabled={!open}
                className={cn('bg-card shadow-card flex h-full flex-col gap-1 rounded-2xl border p-4 transition-colors', open ? 'hover:border-brand focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none' : 'pointer-events-none opacity-55')}
              >
                <span className="flex items-center gap-2">
                  <span className="bg-brand text-brand-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold">{b.n}</span>
                  <span className="min-w-0 flex-1 truncate font-bold">{b.name}</span>
                  {open ? <Stars n={stars} /> : <Lock className="text-muted-foreground size-4" aria-label="Locked" />}
                </span>
                <span className="text-muted-foreground text-sm">
                  {map.name} · {BOT_LEVELS[b.bot].name} foe{b.unlocks ? ` · unlocks ${TROOPS[b.unlocks].name}` : ''}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </Page>
  );
}

function Stars({ n, size = 'size-4' }: { n: number; size?: string }) {
  return (
    <span className="flex shrink-0 gap-0.5" aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <Star key={i} className={cn(size, i < n ? 'fill-[#f2b134] text-[#f2b134]' : 'text-muted-foreground/40')} aria-hidden />
      ))}
    </span>
  );
}

export function BannerfallCampaignBattle({ n }: { n: number }) {
  const battle = BATTLES[n - 1];
  const [progress, setProgress] = useState(loadProgress);
  const [go, setGo] = useState(0);
  if (!battle || !battleOpen(progress, n)) {
    return (
      <Page title="Campaign" back="/bannerfall/campaign">
        <p>Win the battles before this one first.</p>
        <ButtonLink href="/bannerfall/campaign" className="self-start">
          The campaign
        </ButtonLink>
      </Page>
    );
  }
  const have = unlocked(progress);
  const loadout = cleanLoadout(progress.loadout, have);
  if (!go) return <Briefing battle={battle} progress={progress} have={have} loadout={loadout} onLoadout={(l) => setProgress(saveProgress({ ...progress, loadout: mergeLoadout(progress.loadout, l, have) }))} onStart={() => setGo(1)} />;
  const setup: Setup = {
    map: battle.map,
    seed: (n * 7919 + go * 104729 + Date.now()) % 2147483647,
    seats: [
      { side: 0, troops: loadout, forge: progress.forge, name: 'You' },
      { side: 1, troops: battle.enemy, bot: battle.bot, name: 'Ashen Banner' },
    ],
    edge: battle.edge ? { side: 1, ...battle.edge } : undefined,
  };
  return (
    <LocalBattle
      key={go}
      title={`${battle.n}. ${battle.name}`}
      back={`/bannerfall/campaign/${n}`}
      setup={setup}
      humans={[{ player: 0, bar: 'bottom', name: 'You' }]}
      end={(game, winner) => <CampaignEnd battle={battle} game={game} winner={winner} onAgain={() => setGo((g) => g + 1)} />}
    />
  );
}

/** A campaign loadout chosen from what's unlocked, kept in the full loadout's place. */
function mergeLoadout(all: Fighter[], chosen: Fighter[], have: Fighter[]): Fighter[] {
  const keep = all.filter((t) => !have.includes(t));
  return cleanLoadout([...chosen, ...keep]);
}

function Briefing({ battle, progress, have, loadout, onLoadout, onStart }: { battle: CampaignBattle; progress: Progress; have: Fighter[]; loadout: Fighter[]; onLoadout: (l: Fighter[]) => void; onStart: () => void }) {
  const map = mapById(battle.map);
  const [picking, setPicking] = useState(false);
  const short = have.length < LOADOUT_SIZE;
  const ref = useQuietFocus<HTMLButtonElement>(50);
  return (
    <Page title={`Battle ${battle.n}: ${battle.name}`} back="/bannerfall/campaign">
      <section className="bannerfall-sky flex flex-col gap-2 rounded-2xl p-4 text-white sm:p-6">
        <p className="text-lg sm:text-xl">{battle.story}</p>
        <p className="text-sm opacity-85">
          {map.name}: {map.blurb}
        </p>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-4">
          <h3 className="font-bold">Red brings</h3>
          <TroopRow troops={battle.enemy} color={SIDE_COLORS[1].main} />
          <p className="text-muted-foreground text-sm">
            {BOT_LEVELS[battle.bot].name} commander{battle.edge ? ', with extra gold' : ''}. Win within {Math.round(battle.par / 60)} minutes for the third star.
          </p>
          <p className="text-sm">
            Best: <Stars n={progress.stars[battle.n - 1] ?? 0} />
          </p>
        </section>
        <section className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-4">
          <div className="flex items-center gap-2">
            <h3 className="flex-1 font-bold">You bring</h3>
            {!short && (
              <Button variant="outline" size="sm" onClick={() => setPicking(true)}>
                Change
              </Button>
            )}
          </div>
          <TroopRow troops={loadout} color={SIDE_COLORS[0].main} />
          {battle.unlocks && <p className="text-sm font-medium">Win to unlock the {TROOPS[battle.unlocks].name.toLowerCase()}.</p>}
        </section>
      </div>
      <Button ref={ref} size="lg" className="self-start" onClick={onStart}>
        <Swords /> To battle
      </Button>
      <LoadoutDialog open={picking} have={have} value={loadout} onClose={() => setPicking(false)} onSave={(l) => (onLoadout(l), setPicking(false))} />
    </Page>
  );
}

export function TroopRow({ troops, color }: { troops: readonly Fighter[]; color: string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {troops.map((t) => (
        <span key={t} className="bg-muted flex items-center gap-1 rounded-lg py-0.5 pr-2 pl-0.5 text-sm font-medium" title={TROOPS[t].blurb}>
          <TroopArt troop={t} color={color} className="size-7" />
          {TROOPS[t].name}
        </span>
      ))}
    </div>
  );
}

function CampaignEnd({ battle, game, winner, onAgain }: { battle: CampaignBattle; game: Game; winner: Side; onAgain: () => void }) {
  const [result] = useState(() => {
    const keep = keepOf(game, 0);
    const before = loadProgress();
    const stars = starsFor(battle, { won: winner === 0, keepShare: keep.hp / keep.max, seconds: game.t });
    const after = saveProgress(finishBattle(before, battle.n, stars));
    const newly = battle.unlocks && stars > 0 && !before.stars[battle.n - 1] ? battle.unlocks : null;
    const honor = honorLeft(after) - honorLeft(before);
    return { stars, newly, honor };
  });
  const next = BATTLES[battle.n];
  return (
    <>
      <p className="text-3xl font-bold">{winner === 0 ? 'Victory!' : 'Your keep fell'}</p>
      {winner === 0 && <Stars n={result.stars} size="size-8" />}
      <p className="opacity-90">{winner === 0 ? `Won in ${clock(game.t)}.` : 'Try other troops, or guard the gate they keep hitting.'}</p>
      {result.newly && (
        <p className="flex items-center gap-2 font-semibold text-[#ffd166]">
          <TroopArt troop={result.newly} className="size-8" /> {TROOPS[result.newly].name} unlocked!
        </p>
      )}
      {result.honor > 0 && <p className="text-sm text-[#ffd166]">+{result.honor} honor for the forge</p>}
      <EndButtons>
        {winner === 0 && next ? (
          <FocusedLink href={`/bannerfall/campaign/${next.n}`}>
            <Play /> Battle {next.n}
          </FocusedLink>
        ) : (
          <FocusedButton onClick={onAgain}>
            <RotateCcw /> Try again
          </FocusedButton>
        )}
        {winner === 0 && next && (
          <Button variant="outline" className="text-foreground" onClick={onAgain}>
            <RotateCcw /> Play it again
          </Button>
        )}
        <ButtonLink href="/bannerfall/campaign" variant="outline" className="text-foreground">
          The campaign
        </ButtonLink>
      </EndButtons>
    </>
  );
}

export const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;

// ---------- a battle on this device ----------

type SeatKind = 'person' | 'computer' | 'empty';
interface SeatPlan {
  kind: SeatKind;
  bot: BotLevel;
  troops: Fighter[];
  name: string;
}

export const SEAT_NAMES = ['Blue left', 'Blue right', 'Red left', 'Red right'];

export function BannerfallSetup({ together }: { together: boolean }) {
  const [progress] = useState(loadProgress);
  const [map, setMap] = useState(MAPS[0]!.id);
  const [teams, setTeams] = useState(false);
  const [seats, setSeats] = useState<SeatPlan[]>(() => [
    { kind: 'person', bot: 'normal', troops: progress.loadout, name: together ? 'Blue' : 'You' },
    { kind: 'computer', bot: 'normal', troops: progress.loadout, name: 'Blue 2' },
    { kind: together ? 'person' : 'computer', bot: 'normal', troops: progress.loadout, name: 'Red' },
    { kind: 'computer', bot: 'normal', troops: progress.loadout, name: 'Red 2' },
  ]);
  const [picking, setPicking] = useState<number | null>(null);
  const [go, setGo] = useState(0);
  const inPlay = seatsInPlay(teams);
  const people = inPlay.filter((i) => seats[i]!.kind === 'person');

  if (go) {
    // Forge levels count only for one person against the computer.
    const forge = people.length === 1 && inPlay.every((i) => seats[i]!.kind !== 'person' || seatSide(i) === seatSide(people[0]!)) ? progress.forge : undefined;
    const setup: Setup = {
      map,
      seed: (go * 7919 + Date.now()) % 2147483647,
      seats: inPlay.map((i): SeatSetup => {
        const s = seats[i]!;
        return { side: seatSide(i), troops: s.troops, bot: s.kind === 'computer' ? s.bot : null, forge: s.kind === 'person' && forge ? forge : undefined, name: s.kind === 'person' ? s.name : `${BOT_LEVELS[s.bot].name} computer` };
      }),
    };
    // Players on this device: Blue's bars at the bottom, Red's across the top. With only Red people, Red sits at the bottom.
    const redOnly = people.every((i) => seatSide(i) === 1);
    const humans: Human[] = people.map((i) => ({ player: playerOfSeat(teams, i), bar: seatSide(i) === 0 || redOnly ? 'bottom' : 'top', name: seats[i]!.name }));
    const solo = people.length === 1;
    return (
      <LocalBattle
        key={go}
        title={mapById(map).name}
        back={together ? '/bannerfall/together' : '/bannerfall/battle'}
        setup={setup}
        humans={humans}
        flip={redOnly && people.length > 0}
        end={(game, winner) => <SkirmishEnd game={game} winner={winner} youSide={solo ? seatSide(people[0]!) : null} onAgain={() => setGo((g) => g + 1)} onSetup={() => setGo(0)} />}
      />
    );
  }

  const set = (i: number, patch: Partial<SeatPlan>) => setSeats((list) => list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  return (
    <Page title={together ? 'Together, here' : 'Against the computer'} back="/bannerfall" wide>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex flex-col gap-4">
          <section className="flex flex-col gap-2">
            <h3 className="font-bold">Map</h3>
            <MapPicker value={map} onChange={setMap} />
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="font-bold">Sides</h3>
            <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label="Sides">
              {[false, true].map((t) => (
                <Button key={String(t)} className="flex-1" variant={teams === t ? 'default' : 'ghost'} aria-pressed={teams === t} onClick={() => setTeams(t)}>
                  {t ? <Users /> : <User />} {t ? 'Two on two' : 'One on one'}
                </Button>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {inPlay.map((i) => (
                <SeatCard key={i} index={i} teams={teams} seat={seats[i]!} onChange={(p) => set(i, p)} onTroops={() => setPicking(i)} />
              ))}
            </div>
            {people.length === 0 && <p className="text-muted-foreground text-sm">No people: the computer players fight it out while you watch.</p>}
            {people.length > 1 && <p className="text-muted-foreground text-sm">Blue’s people play from the bottom of the screen, Red’s from the top. A tablet lying flat between you works best.</p>}
          </section>
        </div>
        <aside className="flex flex-col gap-3">
          <Button size="lg" onClick={() => setGo(1)}>
            <Swords /> To battle
          </Button>
          <p className="text-muted-foreground text-sm">Every troop is open here, whatever the campaign has unlocked. The forge counts only for one person against the computer.</p>
        </aside>
      </div>
      <LoadoutDialog open={picking !== null} have={FIGHTERS} value={picking !== null ? seats[picking]!.troops : []} onClose={() => setPicking(null)} onSave={(l) => (picking !== null && set(picking, { troops: l }), setPicking(null))} />
    </Page>
  );
}

function SeatCard({ index, teams, seat, onChange, onTroops }: { index: number; teams: boolean; seat: SeatPlan; onChange: (p: Partial<SeatPlan>) => void; onTroops: () => void }) {
  const side = seatSide(index);
  const c = SIDE_COLORS[side];
  return (
    <div className="bg-card flex flex-col gap-2 rounded-xl border-2 p-3" style={{ borderColor: c.main }}>
      <p className="flex items-center gap-2 font-bold">
        <span className="size-3 rounded-full" style={{ background: c.main }} aria-hidden />
        {teams ? SEAT_NAMES[index] : SIDE_NAMES[side]}
      </p>
      <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label={`Who plays ${SEAT_NAMES[index]}`}>
        <Button size="sm" className="flex-1" variant={seat.kind === 'person' ? 'default' : 'ghost'} aria-pressed={seat.kind === 'person'} onClick={() => onChange({ kind: 'person' })}>
          <User /> Person
        </Button>
        <Button size="sm" className="flex-1" variant={seat.kind === 'computer' ? 'default' : 'ghost'} aria-pressed={seat.kind === 'computer'} onClick={() => onChange({ kind: 'computer' })}>
          <Bot /> Computer
        </Button>
      </div>
      {seat.kind === 'computer' ? (
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">How good</span>
          <select className="border-input bg-background h-11 flex-1 rounded-md border px-2 text-base" value={seat.bot} onChange={(e) => onChange({ bot: e.target.value as BotLevel })}>
            {BOT_IDS.map((b) => (
              <option key={b} value={b}>
                {BOT_LEVELS[b].name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input className="border-input bg-background h-11 rounded-md border px-3 text-base" value={seat.name} maxLength={16} aria-label="Name" onChange={(e) => onChange({ name: e.target.value })} />
      )}
      <button type="button" onClick={onTroops} className="hover:bg-muted flex flex-wrap items-center gap-0.5 rounded-lg p-1 text-left" aria-label={`Troops for ${SEAT_NAMES[index]}: change`}>
        {seat.troops.map((t) => (
          <TroopArt key={t} troop={t} color={c.main} className="size-8" />
        ))}
        <span className="text-muted-foreground ml-1 text-sm underline underline-offset-2">Troops</span>
      </button>
    </div>
  );
}

export function MapPicker({ value, onChange, disabled }: { value: string; onChange: (id: string) => void; disabled?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Map">
      {MAPS.map((m) => (
        <button
          key={m.id}
          type="button"
          role="radio"
          aria-checked={value === m.id}
          disabled={disabled}
          onClick={() => onChange(m.id)}
          className={cn('bg-card flex flex-col gap-0.5 rounded-xl border-2 p-3 text-left transition-colors disabled:opacity-60', value === m.id ? 'border-brand' : 'border-border hover:border-brand/50')}
        >
          <span className="font-bold">{m.name}</span>
          <span className="text-muted-foreground text-xs">{m.blurb}</span>
        </button>
      ))}
    </div>
  );
}

function SkirmishEnd({ game, winner, youSide, onAgain, onSetup }: { game: Game; winner: Side; youSide: Side | null; onAgain: () => void; onSetup: () => void }) {
  useState(() => {
    if (youSide !== null) saveProgress(finishOther(loadProgress(), winner === youSide));
    return null;
  });
  const s = game.sides;
  return (
    <>
      <p className="text-3xl font-bold" style={{ color: SIDE_COLORS[winner].light }}>
        {youSide === null ? `${SIDE_NAMES[winner]} wins!` : winner === youSide ? 'Victory!' : 'Your keep fell'}
      </p>
      <p className="opacity-90">After {clock(game.t)}.</p>
      <dl className="grid w-full grid-cols-3 gap-1 text-sm">
        <dt />
        <dt className="font-semibold" style={{ color: SIDE_COLORS[0].light }}>
          Blue
        </dt>
        <dt className="font-semibold" style={{ color: SIDE_COLORS[1].light }}>
          Red
        </dt>
        <dd className="text-left opacity-80">Sent</dd>
        <dd className="tabular-nums">{s[0].sent}</dd>
        <dd className="tabular-nums">{s[1].sent}</dd>
        <dd className="text-left opacity-80">Felled</dd>
        <dd className="tabular-nums">{s[0].felled}</dd>
        <dd className="tabular-nums">{s[1].felled}</dd>
      </dl>
      <EndButtons>
        <FocusedButton onClick={onAgain}>
          <RotateCcw /> Play again
        </FocusedButton>
        <Button variant="outline" className="text-foreground" onClick={onSetup}>
          Change the setup
        </Button>
      </EndButtons>
    </>
  );
}

/** The battle on this device, filling the screen: pause, and a card when it's over. */
function LocalBattle({ title, back, setup, humans, flip = false, end }: { title: string; back: string; setup: Setup; humans: Human[]; flip?: boolean; end: (game: Game, winner: Side) => ReactNode }) {
  const [engine] = useState(() => new LocalEngine(setup));
  const [paused, setPaused] = useState(false);
  const [winner, setWinner] = useState<Side | null>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const counted = useRef(false);
  if (!counted.current) {
    counted.current = true;
    trackPlay('bannerfall');
  }
  // Leaving the page pauses.
  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && setPaused(true);
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  return (
    <BattleFrame
      title={title}
      back={back}
      scene={scene}
      bars={new Set(humans.map((h) => h.bar)).size}
      compact={humans.some((h, i) => humans.findIndex((o) => o.bar === h.bar) !== i)}
      action={
        <Button variant="outline" size="icon" aria-label={paused ? 'Carry on' : 'Pause'} aria-pressed={paused} disabled={winner !== null} onClick={() => setPaused((p) => !p)}>
          {paused ? <Play /> : <Pause />}
        </Button>
      }
      overlay={
        winner !== null ? (
          <Overlay>{end(engine.game, winner)}</Overlay>
        ) : paused ? (
          <Overlay>
            <p className="text-2xl font-bold">Paused</p>
            <p className="opacity-80">Both sides wait.</p>
            <EndButtons>
              <FocusedButton onClick={() => setPaused(false)}>
                <Play /> Carry on
              </FocusedButton>
              <ButtonLink href={back} variant="outline" className="text-foreground">
                Leave the battle
              </ButtonLink>
            </EndButtons>
          </Overlay>
        ) : null
      }
    >
      {(fieldMax) => <Battle engine={engine} humans={humans} flip={flip} fieldMax={fieldMax} paused={paused || winner !== null} onOver={setWinner} onPause={() => setPaused((p) => !p)} onScene={setScene} />}
    </BattleFrame>
  );
}

/** What's around a battle: the title and way back, both keeps' health, full screen, and the field sized to fit. */
function BattleFrame({ title, back, scene, action, bars, compact, overlay, children }: { title: string; back: string; scene: Scene | null; action?: ReactNode; bars: number; compact: boolean; overlay: ReactNode; children: (fieldMax: string) => ReactNode }) {
  const play = useFullScreenPlay({ touchDefault: true });
  return (
    <Container className="flex flex-1 flex-col gap-2 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-5">
      <div className="flex items-center gap-2">
        <Link href={back} aria-label="Back" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
        <FullScreenButton play={play} className="-mr-2 shrink-0" />
      </div>
      <BattlePlay play={play} title={title} scene={scene} action={action} bars={bars} compact={compact} overlay={overlay}>
        {children}
      </BattlePlay>
    </Container>
  );
}

/**
 * The battle itself, in place on a page or filling the screen: both keeps' health, the
 * field sized to fit and what's over it. `above` is how much (rem) the page shows over it
 * outside full screen, beyond the usual header (a Webecke Party room's own bar).
 */
export function BattlePlay({ play, title, scene, action, bars, compact, overlay, above = 0, children }: { play: FullScreenPlay; title: ReactNode; scene: Scene | null; action?: ReactNode; bars: number; compact: boolean; overlay: ReactNode; above?: number; children: (fieldMax: string) => ReactNode }) {
  return (
    <PlayFrame
      play={play}
      bar={
        <>
          <FullScreenButton play={play} className="-ml-2 shrink-0" />
          <span className="min-w-0 flex-1 truncate font-bold">{title}</span>
          {action}
        </>
      }
      className="mx-auto w-full"
    >
      <Sized bars={bars} compact={compact} above={above} status={<KeepStatus scene={scene} action={play.on ? null : action} />} overlay={overlay}>
        {children}
      </Sized>
    </PlayFrame>
  );
}

/** Keeps the battle within the screen's height: the field narrows, the bars keep the width. */
function Sized({ bars, compact, above, status, overlay, children }: { bars: number; compact: boolean; above: number; status: ReactNode; overlay: ReactNode; children: (fieldMax: string) => ReactNode }) {
  const full = useInFullScreen();
  // What the bars, the status line and (outside full screen) the page's header take.
  const barRem = (compact ? 8.6 : 5.4) * bars;
  const reserve = `${barRem + (full ? 6 : 13.5 + above)}rem`;
  return (
    <div className={cn('relative mx-auto w-full', full ? 'max-w-xl' : 'max-w-lg')}>
      {status}
      <div className="relative">
        {children(`max(15rem, calc((100svh - ${reserve}) * 0.625))`)}
        {overlay}
      </div>
    </div>
  );
}

function KeepStatus({ scene, action }: { scene: Scene | null; action?: ReactNode }) {
  const keeps = scene ? ([0, 1] as Side[]).map((s) => scene.buildings.find((b) => b.kind === 'keep' && b.side === s)!) : null;
  return (
    <div className="mb-1.5 flex items-center gap-2">
      {([0, 1] as Side[]).map((s) => {
        const k = keeps?.[s];
        const share = k ? Math.max(0, k.hp / k.max) : 1;
        return (
          <div key={s} className="flex min-w-0 flex-1 items-center gap-1.5" aria-label={`${SIDE_NAMES[s]} keep ${Math.round(share * 100)}%`}>
            <Castle className="size-4 shrink-0" style={{ color: SIDE_COLORS[s].main }} aria-hidden />
            <div className="bg-muted h-2.5 flex-1 overflow-hidden rounded-full">
              <div className="h-full rounded-full transition-[width]" style={{ width: `${share * 100}%`, background: SIDE_COLORS[s].main }} />
            </div>
          </div>
        );
      })}
      <span className="text-muted-foreground w-11 text-right text-sm tabular-nums">{scene ? clock(scene.t) : '0:00'}</span>
      {action}
    </div>
  );
}

export function Overlay({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto rounded-xl bg-[#101626]/80 p-4 text-center text-white" role="dialog" aria-modal="false">
      <div className="flex w-full max-w-xs flex-col items-center gap-2">{children}</div>
    </div>
  );
}

export function EndButtons({ children }: { children: ReactNode }) {
  return <div className="mt-2 flex w-full flex-col gap-2 text-left [&>*]:w-full">{children}</div>;
}

export function FocusedButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  const ref = useQuietFocus<HTMLButtonElement>(50);
  return (
    <Button ref={ref} onClick={onClick}>
      {children}
    </Button>
  );
}

function FocusedLink({ href, children }: { href: string; children: ReactNode }) {
  const ref = useQuietFocus<HTMLAnchorElement>(50);
  return (
    <ButtonLink ref={ref} href={href}>
      {children}
    </ButtonLink>
  );
}

// ---------- troops and the forge ----------

export function BannerfallTroops() {
  const [progress, setProgress] = useState(loadProgress);
  const [picking, setPicking] = useState(false);
  const honor = honorLeft(progress);
  const have = unlocked(progress);
  return (
    <Page title="Troops and forge" back="/bannerfall" wide>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4">
          <div className="flex items-center gap-2">
            <h3 className="flex-1 text-lg font-bold">Your loadout</h3>
            <Button variant="outline" size="sm" onClick={() => setPicking(true)}>
              Change
            </Button>
          </div>
          <TroopRow troops={progress.loadout} color={SIDE_COLORS[0].main} />
          <p className="text-muted-foreground text-sm">You take five fighters into battle, and farmhands always come. In the campaign, troops you haven’t unlocked yet are swapped for ones you have.</p>
        </section>
        <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4">
          <div className="flex items-center gap-2">
            <Hammer className="size-5 text-[#b4651e]" aria-hidden />
            <h3 className="flex-1 text-lg font-bold">The forge</h3>
            <span className="flex items-center gap-1 font-bold tabular-nums">
              <Shield className="size-4 text-[#f2b134]" aria-hidden /> {honor} honor
            </span>
          </div>
          <p className="text-muted-foreground text-sm">Each level adds {Math.round(FORGE_STEP * 100)}% health and strength, in the campaign and against the computer. Earn honor with campaign stars ({2} for each).</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {FIGHTERS.map((f) => {
              const level = progress.forge[f] ?? 1;
              const cost = level < MAX_FORGE ? FORGE_COST[(level + 1) as 2 | 3] : null;
              const open = have.includes(f);
              return (
                <li key={f} className={cn('bg-muted/40 flex items-center gap-2 rounded-xl p-2', !open && 'opacity-60')}>
                  <TroopArt troop={f} className="size-11 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{TROOPS[f].name}</p>
                    <p className="text-muted-foreground text-xs">
                      Level {level}
                      {open ? '' : ' · not unlocked yet'}
                    </p>
                  </div>
                  {cost !== null ? (
                    <Button size="sm" variant="outline" disabled={honor < cost} onClick={() => setProgress((p) => saveProgress(forgeUp(p, f) ?? p))} aria-label={`Forge ${TROOPS[f].name} to level ${level + 1} for ${cost} honor`}>
                      <Anvil /> {cost}
                    </Button>
                  ) : (
                    <span className="text-muted-foreground text-sm font-semibold">Max</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
      <LoadoutDialog open={picking} have={FIGHTERS} value={progress.loadout} onClose={() => setPicking(false)} onSave={(l) => (setProgress((p) => saveProgress({ ...p, loadout: l })), setPicking(false))} />
    </Page>
  );
}

/** Picks five fighters from those you have. */
export function LoadoutDialog({ open, have, value, onClose, onSave }: { open: boolean; have: readonly Fighter[]; value: Fighter[]; onClose: () => void; onSave: (l: Fighter[]) => void }) {
  const [chosen, setChosen] = useState<Fighter[]>(value);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setChosen(value);
      setNote(null);
    }
    // Only when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const toggle = (f: Fighter) => {
    setNote(null);
    if (chosen.includes(f)) setChosen(chosen.filter((x) => x !== f));
    else if (chosen.length >= LOADOUT_SIZE) setNote(`That’s ${LOADOUT_SIZE}. Take one out first.`);
    else setChosen([...chosen, f]);
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Choose five troops"
      description="Farmhands always come too."
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={chosen.length !== LOADOUT_SIZE} onClick={() => onSave(cleanLoadout(chosen, have))}>
            Use these {chosen.length}/{LOADOUT_SIZE}
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        {FIGHTERS.map((f) => {
          const on = chosen.includes(f);
          const can = have.includes(f);
          return (
            <button
              key={f}
              type="button"
              disabled={!can}
              aria-pressed={on}
              onClick={() => toggle(f)}
              className={cn('flex min-h-11 items-start gap-2 rounded-xl border-2 p-2 text-left disabled:opacity-45', on ? 'border-brand bg-brand/10' : 'border-border')}
            >
              <TroopArt troop={f} className="size-10 shrink-0" />
              <span className="min-w-0">
                <span className="flex items-baseline gap-1.5 font-semibold">
                  {TROOPS[f].name} <span className="text-muted-foreground text-xs tabular-nums">{TROOPS[f].cost}</span>
                </span>
                <span className="text-muted-foreground block text-xs leading-snug">{can ? TROOPS[f].blurb : 'Unlock it in the campaign.'}</span>
              </span>
            </button>
          );
        })}
      </div>
      {note && (
        <p className="mt-2 text-sm font-medium" role="status">
          {note}
        </p>
      )}
    </Dialog>
  );
}

// ---------- online ----------

function OnlineStart() {
  const { user, loading, login } = useUser();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async () => {
    setBusy(true);
    setError(null);
    try {
      const { code } = await api<{ code: string }>('/api/bannerfall/games', { method: 'POST' });
      navigate(`/bannerfall/${code}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t open a battle. Try again.');
      setBusy(false);
    }
  };
  return (
    <section id="online" className="bg-card shadow-card flex scroll-mt-20 flex-col gap-3 rounded-2xl border p-4" aria-label="Online">
      <div className="flex items-center gap-2">
        <Globe className="text-brand size-5" aria-hidden />
        <h3 className="flex-1 text-lg font-bold">Online</h3>
      </div>
      <p className="text-muted-foreground text-sm">Open a battle and share its code. Everyone joins on their own phone and picks a seat; computer players fill the rest. Your phone runs the battle, so keep it open.</p>
      {loading ? null : user ? (
        <Button className="self-start" onClick={open} disabled={busy}>
          {busy ? <LoaderCircle className="animate-spin" /> : <Swords />} Open a battle
        </Button>
      ) : (
        <Button variant="outline" className="self-start" onClick={() => login()}>
          <LogIn /> Sign in to open a battle
        </Button>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold">Got a code? Anyone can join, signed in or not.</p>
        <CodeJoin label="Battle code" />
      </div>
    </section>
  );
}

function useBannerSocket(path: string | null, onMessage: (m: ServerMessage) => void) {
  const [view, setView] = useState<BannerView | null>(null);
  const [gone, setGone] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const handler = useRef(onMessage);
  handler.current = onMessage;
  useEffect(() => {
    if (!path) return;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let failures = 0;
    const connect = () => {
      if (stopped || (socket.current && socket.current.readyState <= WebSocket.OPEN)) return;
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`);
      socket.current = ws;
      let opened = false;
      ws.onopen = () => {
        opened = true;
        failures = 0;
        setConnected(true);
        clearInterval(ping);
        ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), 25_000);
      };
      ws.onmessage = (e: MessageEvent<string>) => {
        if (e.data === 'pong') return;
        let m: ServerMessage;
        try {
          m = JSON.parse(e.data) as ServerMessage;
        } catch {
          return;
        }
        if (m.t === 'view') {
          setView(m.view);
          setError(null);
        } else if (m.t === 'error') setError(m.message);
        else if (m.t === 'gone') {
          setGone(true);
          stopped = true;
          ws.close();
        }
        handler.current(m);
      };
      ws.onclose = () => {
        clearInterval(ping);
        if (socket.current === ws) socket.current = null;
        setConnected(false);
        if (stopped) return;
        failures++;
        if (!opened && failures === 2)
          void fetch(path.replace(/\/socket\?.*$/, '')).then(
            (r) => {
              if (r.status === 404) {
                setGone(true);
                stopped = true;
              }
            },
            () => {},
          );
        retry = setTimeout(connect, Math.min(10_000, 400 * 2 ** Math.min(failures, 5)));
      };
    };
    const onShow = () => document.visibilityState === 'visible' && connect();
    connect();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      stopped = true;
      clearTimeout(retry);
      clearInterval(ping);
      document.removeEventListener('visibilitychange', onShow);
      socket.current?.close();
      socket.current = null;
    };
  }, [path]);
  const send = useCallback((m: unknown) => {
    const ws = socket.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  }, []);
  return { view, gone, connected, error, send };
}

export function BannerfallOnline({ code }: { code: string }) {
  const { loading } = useUser();
  const [progress] = useState(loadProgress);
  const path = loading ? null : `/api/bannerfall/games/${code}/socket?page=${pageId()}`;
  // The battle this page runs (the host's) or draws (everyone else's).
  const host = useRef<{ engine: LocalEngine; teams: boolean; battle: number } | null>(null);
  const remote = useRef<RemoteEngine | null>(null);
  const remoteBattle = useRef(-1);
  const [battleKey, setBattleKey] = useState('');
  const [winner, setWinner] = useState<Side | null>(null);
  const viewRef = useRef<BannerView | null>(null);

  const onMessage = (m: ServerMessage) => {
    if (m.t === 'ask') {
      const h = host.current;
      if (!h) return;
      const player = playerOfSeat(h.teams, m.seat);
      if (player >= 0) h.engine.ask(player, m.ask);
    } else if (m.t === 'snap') {
      const snap = parseSnap(m.snap);
      const v = viewRef.current;
      if (!snap || !v || v.host) return;
      if (v.lobby.phase !== 'battle' && !remote.current) return;
      if (!remote.current || remote.current.map.id !== snap.map || remoteBattle.current !== v.lobby.battle) {
        remoteBattle.current = v.lobby.battle;
        remote.current = new RemoteEngine(snap.map, v.lobby.teams, (a) => sock.send({ t: 'ask', ask: a }));
        setBattleKey(`r:${v.lobby.battle}:${snap.map}`);
        setWinner(null);
      }
      remote.current.take(snap, performance.now());
    }
  };
  const sock = useBannerSocket(path, onMessage);
  const view = sock.view;
  viewRef.current = view;

  // Send my loadout once I'm seated, if the seat has the default.
  const sentLoadout = useRef(false);
  useEffect(() => {
    if (!view || view.you === null || sentLoadout.current) return;
    sentLoadout.current = true;
    sock.send({ t: 'loadout', troops: progress.loadout });
  }, [view, sock, progress.loadout]);

  // A new battle: the host's page starts running it; others wait for its first snap.
  useEffect(() => {
    if (!view) return;
    if (view.lobby.phase !== 'battle') return;
    if (view.host) {
      if (host.current?.battle === view.lobby.battle) return;
      const lobby = view.lobby;
      const seats = seatsInPlay(lobby.teams).map((i): SeatSetup => {
        const s = view.seats[i];
        return s ? { side: seatSide(i), troops: s.loadout, name: s.name || 'Player' } : { side: seatSide(i), troops: cleanLoadout(null), bot: lobby.bots, name: `${BOT_LEVELS[lobby.bots].name} computer` };
      });
      const setup: Setup = { map: lobby.map, seats, seed: (Date.now() % 2147483647) | 1 };
      const engine = new LocalEngine(setup, (snap) => sock.send({ t: 'snap', snap }));
      host.current = { engine, teams: lobby.teams, battle: lobby.battle };
      setBattleKey(`h:${lobby.battle}`);
      setWinner(null);
      trackPlay('bannerfall', `${code}:${lobby.battle}`);
    } else {
      trackPlay('bannerfall', `${code}:${view.lobby.battle}`);
    }
  }, [view, sock, code]);

  const onOver = (w: Side) => {
    setWinner(w);
    const v = viewRef.current;
    if (!v) return;
    if (v.you !== null && seatsInPlay(v.lobby.teams).includes(v.you)) saveProgress(finishOther(loadProgress(), seatSide(v.you) === w));
    if (v.host) sock.send({ t: 'lobby', lobby: { ...v.lobby, phase: 'over', winner: w } satisfies Lobby });
  };

  if (sock.gone) {
    return (
      <Page title={NAME} back="/bannerfall">
        <p className="text-lg font-semibold">There’s no battle {code} (or it’s over a day old).</p>
        <p className="text-muted-foreground">Open a new one, or check the code with whoever sent it.</p>
        <ButtonLink href="/bannerfall" className="self-start">
          Back to {NAME}
        </ButtonLink>
      </Page>
    );
  }
  if (!view) {
    return (
      <Page title={`${NAME} · ${code}`} back="/bannerfall">
        <p className="text-muted-foreground flex items-center gap-2">
          <LoaderCircle className="size-5 animate-spin" /> Joining…
        </p>
      </Page>
    );
  }

  const inBattle = view.lobby.phase === 'battle' || (view.lobby.phase === 'over' && battleKey !== '');
  const engine: Engine | null = view.host ? (host.current?.engine ?? null) : remote.current;
  if (inBattle && engine && battleKey) {
    const teams = view.lobby.teams;
    const mine = view.you !== null && seatsInPlay(teams).includes(view.you) ? view.you : null;
    const humans: Human[] = mine !== null ? [{ player: playerOfSeat(teams, mine), bar: 'bottom', name: view.seats[mine]?.name || 'You' }] : [];
    const flip = mine !== null && seatSide(mine) === 1;
    const over = winner ?? (view.lobby.phase === 'over' ? view.lobby.winner : null);
    return (
      <OnlineBattle
        key={battleKey}
        code={code}
        engine={engine}
        humans={humans}
        flip={flip}
        hostOnline={view.hostOnline || view.host}
        connected={sock.connected}
        over={over}
        youSide={mine !== null ? seatSide(mine) : null}
        isHost={view.host}
        onOver={onOver}
        onLobby={() => {
          if (view.host) sock.send({ t: 'lobby', lobby: { ...view.lobby, phase: 'lobby' } satisfies Lobby });
          setBattleKey('');
          host.current = null;
          remote.current = null;
        }}
      />
    );
  }
  return <OnlineLobby code={code} view={view} send={sock.send} error={sock.error} connected={sock.connected} waiting={view.lobby.phase === 'battle' && !engine} />;
}

function OnlineBattle({
  code,
  engine,
  humans,
  flip,
  hostOnline,
  connected,
  over,
  youSide,
  isHost,
  onOver,
  onLobby,
}: {
  code: string;
  engine: Engine;
  humans: Human[];
  flip: boolean;
  hostOnline: boolean;
  connected: boolean;
  over: Side | null;
  youSide: Side | null;
  isHost: boolean;
  onOver: (w: Side) => void;
  onLobby: () => void;
}) {
  const [scene, setScene] = useState<Scene | null>(null);
  const ended = useRef(false);
  const end = (w: Side) => {
    if (ended.current) return;
    ended.current = true;
    onOver(w);
  };
  const stalled = !connected || !hostOnline;
  return (
    <BattleFrame
      title={`${NAME} · ${code}`}
      back="/bannerfall"
      scene={scene}
      bars={humans.length ? 1 : 0}
      compact={false}
      overlay={
        over !== null ? (
          <Overlay>
            <p className="text-3xl font-bold" style={{ color: SIDE_COLORS[over].light }}>
              {youSide === null ? `${SIDE_NAMES[over]} wins!` : youSide === over ? 'Victory!' : 'Your keep fell'}
            </p>
            {scene && <p className="opacity-90">After {clock(scene.t)}.</p>}
            <EndButtons>
              <FocusedButton onClick={onLobby}>{isHost ? 'Back to the lobby' : 'Back to the lobby'}</FocusedButton>
            </EndButtons>
          </Overlay>
        ) : stalled ? (
          <Overlay>
            <WifiOff className="size-8" aria-hidden />
            <p className="text-xl font-bold">{connected ? 'Waiting for the host' : 'Reconnecting…'}</p>
            <p className="opacity-85">{connected ? 'The battle runs on the host’s phone. It carries on when they’re back.' : 'Hold on: the battle carries on as soon as you’re back.'}</p>
          </Overlay>
        ) : null
      }
    >
      {(fieldMax) => <Battle engine={engine} humans={humans} flip={flip} fieldMax={fieldMax} paused={false} onOver={end} onScene={setScene} />}
    </BattleFrame>
  );
}

function OnlineLobby({ code, view, send, error, connected, waiting }: { code: string; view: BannerView; send: (m: unknown) => void; error: string | null; connected: boolean; waiting: boolean }) {
  const lobby = view.lobby;
  const inPlay = seatsInPlay(lobby.teams);
  const [picking, setPicking] = useState(false);
  const mine = view.you;
  const setLobby = (patch: Partial<Lobby>) => send({ t: 'lobby', lobby: { ...lobby, ...patch } satisfies Lobby });
  const url = typeof location !== 'undefined' ? `${location.origin}/bannerfall/${code}` : '';
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: NAME, text: `Join my Bannerfall battle: ${code}`, url });
      else await navigator.clipboard.writeText(url);
    } catch {
      // Cancelled.
    }
  };
  return (
    <Page title={`${NAME} · online`} back="/bannerfall" wide>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex flex-col gap-4">
          <section className="bannerfall-sky flex flex-wrap items-center gap-4 rounded-2xl p-4 text-white">
            <div>
              <p className="text-sm opacity-85">Join code</p>
              <CopyCode code={code} className="block font-mono text-4xl font-bold tracking-[0.2em]" />
              <p className="text-sm opacity-85">Join at {location.host}</p>
            </div>
            <Button variant="outline" className="text-foreground ml-auto" onClick={share}>
              Share the link
            </Button>
          </section>
          {!connected && (
            <Alert>
              <AlertDescription>Reconnecting…</AlertDescription>
            </Alert>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {waiting && (
            <Alert>
              <AlertDescription>The battle has started. Waiting for the host’s phone…</AlertDescription>
            </Alert>
          )}
          <section className="flex flex-col gap-2">
            <h3 className="font-bold">Seats</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {inPlay.map((i) => {
                const s = view.seats[i];
                const c = SIDE_COLORS[seatSide(i)];
                return (
                  <div key={i} className="bg-card flex flex-col gap-2 rounded-xl border-2 p-3" style={{ borderColor: c.main }}>
                    <p className="flex items-center gap-2 font-bold">
                      <span className="size-3 rounded-full" style={{ background: c.main }} aria-hidden />
                      {lobby.teams ? SEAT_NAMES[i] : SIDE_NAMES[seatSide(i)]}
                      {s?.host && <Crown className="size-4 text-[#f2b134]" aria-label="Host" />}
                    </p>
                    {s ? (
                      <div className="flex items-center gap-2">
                        <span className={cn('size-2 rounded-full', s.online ? 'bg-green-500' : 'bg-muted-foreground/40')} aria-label={s.online ? 'Online' : 'Away'} />
                        <span className="min-w-0 flex-1 truncate">{s.name || 'Player'}{mine === i ? ' (you)' : ''}</span>
                        <span className="flex">
                          {s.loadout.map((t) => (
                            <TroopArt key={t} troop={t} color={c.main} className="size-6" />
                          ))}
                        </span>
                      </div>
                    ) : (
                      <p className="text-muted-foreground flex items-center gap-2 text-sm">
                        <Bot className="size-4" /> {BOT_LEVELS[lobby.bots].name} computer, unless someone sits
                      </p>
                    )}
                    {mine === i ? (
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => setPicking(true)} disabled={lobby.phase === 'battle'}>
                          Troops
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => send({ t: 'stand' })} disabled={lobby.phase === 'battle'}>
                          Stand up
                        </Button>
                      </div>
                    ) : (
                      !s && (
                        <Button size="sm" className="self-start" onClick={() => send({ t: 'sit', seat: i })} disabled={lobby.phase === 'battle'}>
                          Sit here
                        </Button>
                      )
                    )}
                  </div>
                );
              })}
            </div>
            {mine === null && <p className="text-muted-foreground text-sm">Pick a seat to play. Without one, you watch.</p>}
          </section>
        </div>
        <aside className="flex flex-col gap-3">
          {view.host ? (
            <>
              <section className="flex flex-col gap-2">
                <h3 className="font-bold">Sides</h3>
                <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label="Sides">
                  {[false, true].map((t) => (
                    <Button key={String(t)} className="flex-1" variant={lobby.teams === t ? 'default' : 'ghost'} aria-pressed={lobby.teams === t} onClick={() => setLobby({ teams: t })} disabled={lobby.phase === 'battle'}>
                      {t ? 'Two on two' : 'One on one'}
                    </Button>
                  ))}
                </div>
              </section>
              <label className="flex flex-col gap-1">
                <span className="font-bold">Computer players</span>
                <select className="border-input bg-background h-11 rounded-md border px-2 text-base" value={lobby.bots} onChange={(e) => setLobby({ bots: e.target.value as BotLevel })} disabled={lobby.phase === 'battle'}>
                  {BOT_IDS.map((b) => (
                    <option key={b} value={b}>
                      {BOT_LEVELS[b].name}
                    </option>
                  ))}
                </select>
              </label>
              <section className="flex flex-col gap-2">
                <h3 className="font-bold">Map</h3>
                <MapPicker value={lobby.map} onChange={(m) => setLobby({ map: m })} disabled={lobby.phase === 'battle'} />
              </section>
              <Button size="lg" onClick={() => setLobby({ phase: 'battle', battle: lobby.battle + 1, winner: null })} disabled={lobby.phase === 'battle'}>
                <Swords /> Start the battle
              </Button>
              <p className="text-muted-foreground text-sm">Your phone runs the battle: keep this page open until it’s over.</p>
            </>
          ) : (
            <section className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-4">
              <p className="font-bold">{mapById(lobby.map).name}</p>
              <p className="text-muted-foreground text-sm">{mapById(lobby.map).blurb}</p>
              <p className="text-sm">{lobby.teams ? 'Two on two' : 'One on one'}. The host starts the battle.</p>
              {!view.hostOnline && <p className="text-sm font-medium">The host isn’t here right now.</p>}
            </section>
          )}
        </aside>
      </div>
      <LoadoutDialog open={picking} have={FIGHTERS} value={mine !== null ? (view.seats[mine]?.loadout ?? []) : []} onClose={() => setPicking(false)} onSave={(l) => (send({ t: 'loadout', troops: l }), setPicking(false))} />
    </Page>
  );
}

// ---------- shared bits ----------

function Page({ title, back, wide, children }: { title: string; back: string; wide?: boolean; children: ReactNode }) {
  return (
    <Container wide={wide} className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link href={back} aria-label="Back" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
      </div>
      {children}
    </Container>
  );
}

