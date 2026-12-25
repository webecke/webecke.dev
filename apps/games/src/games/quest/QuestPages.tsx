/**
 * Webecke Quest's pages (docs/quest.md). It's played only in a Webecke Party room, on a TV:
 *
 * - /quest      how to play, and Start a party (it loads lazily, from src/App.tsx).
 * - In a room:  its banner, settings, phone and TV screens (src/party/screens/quest.tsx).
 *
 * The TV is the board: every goat on the map, hopping along as the game's events come in
 * (`usePlayback`), the standings beside it, and the round's minigame over it. A phone is
 * your goat's purse, power-ups and turn: roll, pick a way, shop, call a duel, say Ready,
 * and play the minigame.
 */
import { Avatar, Button, ButtonLink, Container, cn } from '@webecke/ui';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Dices,
  Gift,
  Maximize,
  Mountain,
  OctagonX,
  PartyPopper,
  Shield,
  ShoppingBag,
  SkipForward,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { POWER_UP_IDS, POWER_UPS, type PowerUpId } from '../../../shared/quest/items';
import type { QuestMap } from '../../../shared/quest/map';
import { MAPS } from '../../../shared/quest/maps/index';
import { MINIGAMES } from '../../../shared/quest/minigames/index';
import {
  BOX_PRICE,
  DOUBLE_ROUNDS,
  DUEL_MARBLES,
  MAX_PIECES,
  PAYOUT,
  PAYOUT_REST,
  ROUNDS,
  TEAM_SIZES,
  type PieceView,
  type QuestEvent,
  type QuestMessage,
  type QuestSettings,
  type QuestView,
  type Teams,
} from '../../../shared/quest/rules';
import { trackPlay } from '../../plays';
import { Link } from '../../router';
import { useFullscreen } from '../../tv';
import { MountainBoard } from './board/index';
import { MINIGAME_SCREENS, useSecondsLeft } from './MinigameScreens';
import { useSound, type Cue } from './sound';
import { usePlayback, type Playback } from './usePlayback';

type Send = (m: RoomMessage) => void;
const act = (send: Send, m: QuestMessage) => send({ t: 'act', m });

// ---------- Pieces ----------

/** Each goat's color, by its place in the game. */
export const GOAT_COLORS = ['#e4572e', '#2e86de', '#38b000', '#f4a300', '#9b5de5', '#00b8a9', '#ef476f', '#8d6e63'];
const colorOf = (i: number) => GOAT_COLORS[i % GOAT_COLORS.length]!;

/** A goat's name: its person, or its team ("Ann & Ben"), or "Goat 3" when nobody's left on it. */
export function pieceName(p: PieceView | undefined, i: number, you?: number | null): string {
  if (!p) return 'Someone';
  if (i === you) return p.players.length > 1 ? 'Your team' : 'You';
  return p.players.length ? p.players.map((q) => q.name).join(' & ') : `Goat ${i + 1}`;
}

function GoatBadge({ p, i, className }: { p: PieceView; i: number; className?: string }) {
  const first = p.players[0];
  return (
    <span className={cn('relative inline-flex shrink-0 rounded-full p-0.5', className)} style={{ background: colorOf(i) }}>
      <Avatar name={first?.name ?? `Goat ${i + 1}`} src={first?.picture ?? null} className="size-full" />
    </span>
  );
}

function Marbles({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 tabular-nums', className)}>
      <span aria-hidden className="inline-block size-[0.8em] rounded-full bg-[radial-gradient(circle_at_30%_30%,#fff,#38bdf8_45%,#0c4a6e)]" />
      {n}
      <span className="sr-only"> marbles</span>
    </span>
  );
}

function Boxes({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 tabular-nums', className)}>
      <BoxGlyph className="size-[1em]" />
      {n}
      <span className="sr-only"> Boxes</span>
    </span>
  );
}

/** The Box: a plain brown shipping box with packing tape. */
export function BoxGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M3 8 12 4l9 4v9l-9 4-9-4Z" fill="#c08a4f" />
      <path d="M3 8l9 4 9-4M12 12v9" fill="none" stroke="#8a5a2b" strokeWidth="1.2" />
      <path d="M7.5 6 16.5 10v3" fill="none" stroke="#e8d3a6" strokeWidth="2" />
    </svg>
  );
}

const ITEM_ICONS: Record<PowerUpId, ReactNode> = {
  double: <Dices className="size-5" />,
  steady: <Dices className="size-5" />,
  gamble: <Dices className="size-5" />,
  extra: <SkipForward className="size-5" />,
  shield: <Shield className="size-5" />,
};

// ---------- The board ----------

/** Where a goat is drawn: between two spaces, hopping. Goats on one space share it in a ring. */
function goatXY(map: QuestMap, at: Playback['at'][number], i: number, all: Playback['at']) {
  const a = map.spaces[at.from]!;
  const b = map.spaces[at.to]!;
  // A negative t slides flat; a positive one hops in an arc.
  const t = Math.abs(at.t);
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t - (at.t > 0 ? Math.sin(Math.PI * t) * 50 : 0);
  if (at.t < 1) return { x, y: y - 24 };
  const here = all.map((p, j) => (p.t >= 1 && p.to === at.to ? j : -1)).filter((j) => j >= 0);
  if (here.length < 2) return { x, y: y - 24 };
  const k = here.indexOf(i);
  const angle = (k / here.length) * Math.PI * 2 - Math.PI / 2;
  return { x: x + Math.cos(angle) * 38, y: y - 24 + Math.sin(angle) * 30 };
}

function Board({ v, play, className }: { v: QuestView; play: Playback; className?: string }) {
  const map = MAPS[v.map];
  const t = v.turn;
  // At a fork, both ways glow; otherwise the space the goat whose turn it is stands on.
  const highlight = t && v.phase === 'fork' ? map.spaces[v.pieces[t.piece]!.at]!.next : [];
  const box = map.spaces[v.box.space]!;
  return (
    <MountainBoard map={map} highlight={highlight} className={className}>
      <g transform={`translate(${box.x + 50} ${box.y - 120}) scale(4.5)`} className="quest-tv-float">
        <ellipse cx="12" cy="23" rx="9" ry="2" fill="#000" opacity="0.25" />
        <path d="M3 8 12 4l9 4v9l-9 4-9-4Z" fill="#c08a4f" />
        <path d="M12 12 21 8v9l-9 4Z" fill="#a8743f" />
        <path d="M3 8l9 4 9-4M12 12v9" fill="none" stroke="#8a5a2b" strokeWidth="0.8" />
        <path d="M7.5 6 16.5 10v3" fill="none" stroke="#e8d3a6" strokeWidth="2" />
      </g>
      {play.at.map((at, i) => {
        const p = v.pieces[i];
        if (!p || !map.spaces[at.from] || !map.spaces[at.to]) return null;
        const { x, y } = goatXY(map, at, i, play.at);
        const turn = t?.piece === i;
        const first = p.players[0];
        return (
          <g key={i} transform={`translate(${x} ${y})`} className={cn(play.hopping === i && 'quest-hopping')}>
            <ellipse cx="0" cy="44" rx="26" ry="7" fill="#000" opacity="0.25" />
            {turn && <circle r="46" fill="none" stroke="#fde047" strokeWidth="8" className="quest-pulse" />}
            <circle r="36" fill={colorOf(i)} stroke="#fff" strokeWidth="5" />
            <clipPath id={`quest-goat-${i}`}>
              <circle r="29" />
            </clipPath>
            {first?.picture ? (
              <image href={first.picture} x="-29" y="-29" width="58" height="58" clipPath={`url(#quest-goat-${i})`} preserveAspectRatio="xMidYMid slice" />
            ) : (
              <text textAnchor="middle" dominantBaseline="central" fontSize="32" fontWeight="800" fill="#fff">
                {(first?.name ?? String(i + 1)).slice(0, 1)}
              </text>
            )}
            {p.players.length > 1 && (
              <g transform="translate(26 -26)">
                <circle r="15" fill="#0f172a" stroke="#fff" strokeWidth="3" />
                <text textAnchor="middle" dominantBaseline="central" fontSize="16" fontWeight="800" fill="#fff">
                  {p.players.length}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </MountainBoard>
  );
}

// ---------- Banner and /quest ----------

export function QuestBanner({ tv = false, children }: { tv?: boolean; children?: ReactNode }) {
  return (
    <div className={cn('quest-banner overflow-hidden border', tv ? 'rounded-[2rem]' : 'rounded-3xl')}>
      <div className={cn('grid items-center', tv ? 'grid-cols-[1fr_16rem] gap-8 p-10' : 'grid-cols-[1fr_5.5rem] gap-4 p-5 sm:grid-cols-[1fr_11rem] sm:p-8')}>
        <div className="flex min-w-0 flex-col gap-2">
          <p className={cn('text-(--brand-accent) font-semibold tracking-[0.25em] uppercase', tv ? 'text-xl' : 'text-xs sm:text-sm')}>Win all the marbles</p>
          <h1 className={cn('font-heading leading-none font-bold', tv ? 'text-8xl' : 'text-4xl sm:text-6xl')}>Webecke Quest</h1>
          {children && <div className={cn('max-w-xl opacity-90', tv ? 'text-3xl' : 'sm:text-lg')}>{children}</div>}
        </div>
        <BoxGlyph className="w-full drop-shadow-lg" />
      </div>
    </div>
  );
}

function Panel({ title, icon, children, className }: { title?: ReactNode; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('bg-card flex flex-col gap-3 rounded-3xl border p-4 sm:p-5', className)}>
      {title && (
        <h3 className="flex items-center gap-2 font-bold">
          {icon}
          {title}
        </h3>
      )}
      {children}
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-1">
      <span className="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-full text-sm font-semibold">{n}</span>
      <span className="font-bold">{title}</span>
      <span className="text-muted-foreground text-sm">{children}</span>
    </li>
  );
}

export function QuestHome() {
  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link
          href="/"
          aria-label="All games"
          className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">Webecke Quest</h2>
      </div>
      <QuestBanner>A board game on the TV with a minigame every round. Collect marbles, buy Boxes, and whoever has the most Boxes wins. 2 to 8 goats, each on their own phone.</QuestBanner>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel title="How it plays" icon={<Mountain className="text-primary size-5" />}>
          <ol className="grid gap-4 sm:grid-cols-2">
            <Step n={1} title="Roll">
              Each round every goat takes a turn, last place first. Roll on your phone and hop up Goat Mountain. At a fork, pick the steep way or the easy one.
            </Step>
            <Step n={2} title="Land">
              Marbles spaces pay 3, thorns cost 3. Power-ups, the Shop, Surprise cards and Duels change things up.
            </Step>
            <Step n={3} title="Play">
              After every turn, everyone plays a minigame on their phone. First place gets {PAYOUT[0]} marbles, then {PAYOUT.slice(1).join(', ')}, and {PAYOUT_REST} for everyone else.
            </Step>
            <Step n={4} title="Buy a Box">
              Pass the summit with {BOX_PRICE} marbles and you buy a Box. Then it’s back to the start. The most Boxes wins.
            </Step>
          </ol>
        </Panel>
        <Panel title="Play it" icon={<PartyPopper className="text-primary size-5" />}>
          <p className="text-muted-foreground">Quest is played in a Webecke Party with a TV. Start one, put it on the TV, get everyone in with the code, and pick Webecke Quest.</p>
          <ButtonLink href="/party" size="lg">
            Start a party <ArrowRight />
          </ButtonLink>
        </Panel>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Power-ups" icon={<Gift className="text-primary size-5" />}>
          <ul className="grid gap-2">
            {POWER_UP_IDS.map((id) => (
              <li key={id} className="bg-muted/60 flex items-start gap-3 rounded-xl px-3 py-2">
                <span className="text-primary mt-0.5">{ITEM_ICONS[id]}</span>
                <span>
                  <span className="font-semibold">{POWER_UPS[id].name}</span>
                  <span className="text-muted-foreground block text-sm">{POWER_UPS[id].does}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground text-sm">Carry up to 3. Use one a turn, before you roll.</p>
        </Panel>
        <Panel title="Teams and duels" icon={<Swords className="text-primary size-5" />}>
          <p className="text-muted-foreground text-sm">
            Play solo, in pairs or in threes. A team shares one goat, one purse and its Boxes, and takes turns rolling. In a minigame, a team places as its best player does.
          </p>
          <p className="text-muted-foreground text-sm">
            Land on a Duel space and pick a rival: you two play a quick minigame for {DUEL_MARBLES} marbles, or for a Box if you both have one. A Shield turns a duel down.
          </p>
          <p className="text-muted-foreground text-sm">The last {DOUBLE_ROUNDS} rounds pay double.</p>
        </Panel>
      </div>
    </Container>
  );
}

// ---------- Settings ----------

function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode; off?: boolean }[];
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label={label}>
      {options.map((o) => (
        <Button
          key={o.value}
          className="min-w-0 flex-1 px-2"
          disabled={disabled || o.off}
          variant={value === o.value ? 'default' : 'ghost'}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </Button>
      ))}
    </div>
  );
}

const TEAM_NAMES: Record<Teams, string> = { solo: 'Solo', pairs: 'Pairs', threes: 'Threes' };

/** How many goats `players` people make with these teams. */
const goatsFor = (players: number, teams: Teams) => Math.ceil(players / TEAM_SIZES[teams]);

export function QuestSettings({ settings, players, onChange, disabled }: { settings: QuestSettings; players: number; onChange: (s: QuestSettings) => void; disabled?: boolean }) {
  const goats = goatsFor(players, settings.teams);
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Map</span>
        <p className="bg-muted flex items-center gap-2 rounded-lg px-3 py-2">
          <Mountain className="size-5" /> Goat Mountain
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Rounds</span>
        <Segmented label="Rounds" value={settings.rounds} options={ROUNDS.map((r) => ({ value: r, label: String(r) }))} onChange={(rounds) => onChange({ ...settings, rounds })} disabled={disabled} />
        <span className="text-muted-foreground text-sm">About {settings.rounds * 4} minutes. The last {DOUBLE_ROUNDS} pay double.</span>
      </div>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Teams</span>
        <Segmented
          label="Teams"
          value={settings.teams}
          options={(Object.keys(TEAM_SIZES) as Teams[]).map((t) => ({ value: t, label: TEAM_NAMES[t] }))}
          onChange={(teams) => onChange({ ...settings, teams })}
          disabled={disabled}
        />
        <span className={cn('text-sm', goats > MAX_PIECES || goats < 2 ? 'text-destructive' : 'text-muted-foreground')}>
          {goats > MAX_PIECES
            ? `${players} people make ${goats} goats: at most ${MAX_PIECES}. Try bigger teams.`
            : goats < 2
              ? 'That’s only one team. Play solo, or with more people.'
              : `${players} ${players === 1 ? 'person' : 'people'}: ${goats} goats.`}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Bonus Boxes</span>
        <Segmented
          label="Bonus Boxes"
          value={settings.bonus ? 'on' : 'off'}
          options={[
            { value: 'off', label: 'Off' },
            { value: 'on', label: 'On' },
          ]}
          onChange={(b) => onChange({ ...settings, bonus: b === 'on' })}
          disabled={disabled}
        />
        <span className="text-muted-foreground text-sm">At the end, a Box each for the most minigames won, the most marbles found and the most duels won.</span>
      </div>
    </>
  );
}

// ---------- What happened, in words ----------

export function eventLine(e: QuestEvent, v: QuestView): string | null {
  const who = pieceName(v.pieces[e.piece], e.piece);
  switch (e.t) {
    case 'space':
      return e.marbles > 0 ? `${who} found ${e.marbles} marbles` : e.marbles < 0 ? `${who} hit thorns: ${-e.marbles} marbles lost` : `${who} got pricked by thorns`;
    case 'item':
      return e.how === 'found'
        ? `${who} found a ${POWER_UPS[e.item].name}`
        : e.how === 'bought'
          ? `${who} bought a ${POWER_UPS[e.item].name}`
          : e.how === 'used'
            ? `${who} used a ${POWER_UPS[e.item].name}`
            : `${who}’s pockets are full: 3 marbles instead`;
    case 'box':
      return e.bought ? `${who} bought a Box!` : `${who} reached the summit without ${v.box.price} marbles`;
    case 'surprise': {
      const other = e.other === null ? '' : pieceName(v.pieces[e.other], e.other);
      return {
        shower: `Marble shower! Everyone gets ${e.marbles}`,
        treasure: `${who} dug up ${e.marbles} marbles`,
        rockslide: `Rockslide! ${who} slides back`,
        gust: `A gust swaps ${who} and ${other}`,
        gift: `${who} gives ${e.marbles} marbles to ${other}`,
      }[e.card];
    }
    case 'duel': {
      const other = pieceName(v.pieces[e.other], e.other);
      const prize = e.stakes === 'box' ? 'a Box' : `${e.amount} marbles`;
      return {
        won: `${who} beat ${other} and takes ${prize}`,
        lost: `${other} beat ${who} and takes ${prize}`,
        tie: `${who} and ${other} tied: nothing changes hands`,
        shield: `${other}’s Shield turns down ${who}’s duel`,
        passed: `${who} let the duel go`,
      }[e.outcome];
    }
    default:
      return null;
  }
}

// ---------- On a phone ----------

export function QuestPhone({ view, room, send, disabled }: { view: unknown; room: RoomView; send: Send; disabled: boolean }) {
  const v = view as QuestView;
  const game = room.activity?.game;
  useEffect(() => {
    if (game && room.you) trackPlay('quest', `party:${room.code}:${game}`);
  }, [room.code, game, room.you]);

  const mine = v.you === null ? null : v.pieces[v.you]!;
  const host = room.you !== null && room.you === room.host;
  const playing = v.phase === 'minigame' && v.minigame && room.you !== null && v.minigame.players.includes(room.you);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <p className="font-heading text-lg font-bold">
            {v.phase === 'over' || v.phase === 'bonus' ? 'The end' : `Round ${v.round} of ${v.rounds}`}
            {v.double && v.phase !== 'over' && <span className="text-(--brand-accent) ml-2 text-sm">Double marbles</span>}
          </p>
          {mine && (
            <span className="flex items-center gap-3 text-lg font-semibold">
              <Marbles n={mine.marbles} />
              <Boxes n={mine.boxes} />
            </span>
          )}
        </div>
        {playing ? (
          <MinigamePhone v={v} room={room} send={send} disabled={disabled} />
        ) : (
          <PhaseCard v={v} room={room} send={send} disabled={disabled} host={host} />
        )}
        {mine && v.phase !== 'minigame' && <Items v={v} mine={mine} room={room} send={send} disabled={disabled} />}
      </div>
      <aside className="flex flex-col gap-4">
        <Standings v={v} />
        {host && v.phase !== 'over' && <EndGame send={send} disabled={disabled} />}
      </aside>
    </div>
  );
}

function MinigamePhone({ v, room, send, disabled }: { v: QuestView; room: RoomView; send: Send; disabled: boolean }) {
  const mg = v.minigame!;
  const S = MINIGAME_SCREENS[mg.id];
  const people = Object.fromEntries(v.pieces.flatMap((p) => p.players.map((q) => [q.key, { name: q.name, picture: q.picture }])));
  return (
    <Panel title={mg.name} icon={<S.Icon className="text-primary size-5" />}>
      <S.Phone view={mg.view} people={people} players={mg.players} you={room.you} send={(m) => act(send, { t: 'mg', m })} disabled={disabled} />
    </Panel>
  );
}

function Countdown({ ms }: { ms: number | null }) {
  const left = useSecondsLeft(ms);
  return left === null ? null : <span className="text-muted-foreground tabular-nums">{left}s</span>;
}

function PhaseCard({ v, room, send, disabled, host }: { v: QuestView; room: RoomView; send: Send; disabled: boolean; host: boolean }) {
  const t = v.turn;
  const turnName = t ? pieceName(v.pieces[t.piece], t.piece, v.you) : '';
  const myTurn = t !== null && t.piece === v.you;
  const rolling = myTurn && t.roller === room.you;
  const map = MAPS[v.map];

  switch (v.phase) {
    case 'round':
      return (
        <Panel>
          <p className="font-heading text-3xl font-bold">Round {v.round}</p>
          <p className="text-muted-foreground">{v.round === 1 ? 'Goats go in a random order.' : 'Last place goes first.'}</p>
        </Panel>
      );
    case 'roll':
      return (
        <Panel title={myTurn ? 'Your turn' : `${turnName}’s turn`} icon={<Dices className="text-primary size-5" />}>
          {rolling ? (
            <>
              <p className="text-muted-foreground">
                {t.die === 'plain' ? 'Roll a die: 1 to 6.' : `${POWER_UPS[t.die].name}: ${POWER_UPS[t.die].does}`}
                {t.extra && ' Then an extra roll.'}
              </p>
              <Button size="lg" onClick={() => act(send, { t: 'roll' })} disabled={disabled} autoFocus>
                <Dices /> Roll
              </Button>
            </>
          ) : (
            <p className="text-muted-foreground">
              {myTurn ? `${v.pieces.flatMap((p) => p.players).find((q) => q.key === t!.roller)?.name ?? 'Your teammate'} rolls this time.` : 'Watch the TV.'}
            </p>
          )}
          <Countdown ms={v.endsIn} />
        </Panel>
      );
    case 'fork': {
      const here = map.spaces[v.pieces[t!.piece]!.at]!;
      return (
        <Panel title={myTurn ? 'Pick a way' : `${turnName} is picking a way`} icon={<Mountain className="text-primary size-5" />}>
          {myTurn ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <Button size="lg" onClick={() => act(send, { t: 'way', i: 0 })} disabled={disabled}>
                The steep way <span className="opacity-80">(shorter)</span>
              </Button>
              <Button size="lg" variant="outline" onClick={() => act(send, { t: 'way', i: 1 })} disabled={disabled || here.next.length < 2}>
                The easy way <span className="opacity-80">(longer)</span>
              </Button>
            </div>
          ) : (
            <p className="text-muted-foreground">Watch the TV.</p>
          )}
          <p className="text-muted-foreground text-sm">{t!.left} steps left.</p>
          <Countdown ms={v.endsIn} />
        </Panel>
      );
    }
    case 'shop':
      return <Shop v={v} myTurn={myTurn} turnName={turnName} send={send} disabled={disabled} />;
    case 'duel':
      return <DuelPick v={v} myTurn={myTurn} turnName={turnName} send={send} disabled={disabled} />;
    case 'moved':
      return (
        <Panel>
          <p className="text-muted-foreground">{myTurn ? 'Watch your goat on the TV.' : `${turnName} is moving. Watch the TV.`}</p>
        </Panel>
      );
    case 'intro': {
      const mg = v.minigame!;
      const S = MINIGAME_SCREENS[mg.id];
      const ready = room.you !== null && mg.ready.includes(room.you);
      const playing = room.you !== null && mg.players.includes(room.you);
      return (
        <Panel title={`Next: ${mg.name}`} icon={<S.Icon className="text-primary size-5" />}>
          <p>{mg.how}</p>
          <p className="text-muted-foreground text-sm">{mg.controls}</p>
          {playing && (
            <Button size="lg" onClick={() => act(send, { t: 'ready' })} disabled={disabled || ready} autoFocus>
              {ready ? (
                <>
                  <Check /> Ready
                </>
              ) : (
                'I’m ready'
              )}
            </Button>
          )}
          <p className="text-muted-foreground text-sm">
            {mg.ready.length} of {mg.players.length} ready · starts in <Countdown ms={v.endsIn} />
          </p>
          {host && (
            <Button variant="outline" onClick={() => act(send, { t: 'skip' })} disabled={disabled} className="self-start">
              <SkipForward /> A different minigame
            </Button>
          )}
        </Panel>
      );
    }
    case 'minigame':
      return (
        <Panel title={v.minigame?.name}>
          <p className="text-muted-foreground">{v.minigame?.duel ? 'A duel is on. Watch the TV.' : 'Watch the TV.'}</p>
        </Panel>
      );
    case 'payout':
      return <Payout v={v} />;
    case 'bonus':
      return (
        <Panel title="Bonus Boxes" icon={<Gift className="text-primary size-5" />}>
          <BonusList v={v} />
        </Panel>
      );
    case 'over':
      return <Over v={v} />;
  }
}

function Items({ v, mine, room, send, disabled }: { v: QuestView; mine: PieceView; room: RoomView; send: Send; disabled: boolean }) {
  const t = v.turn;
  const canUse = v.phase === 'roll' && t !== null && t.piece === v.you && !t.used && !t.rolled && room.you !== null;
  return (
    <Panel title="Power-ups" icon={<Gift className="text-primary size-5" />}>
      {mine.items.length === 0 ? (
        <p className="text-muted-foreground text-sm">None yet. Land on a Power-up space or stop at the Shop.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-3">
          {mine.items.map((id, i) => (
            <li key={`${id}-${i}`}>
              <Button
                variant="outline"
                className="h-auto w-full flex-col items-start gap-0.5 py-2 text-left whitespace-normal"
                disabled={disabled || !canUse || id === 'shield'}
                onClick={() => act(send, { t: 'use', item: id })}
                aria-label={`Use ${POWER_UPS[id].name}`}
              >
                <span className="flex items-center gap-2 font-semibold">
                  {ITEM_ICONS[id]} {POWER_UPS[id].name}
                </span>
                <span className="text-muted-foreground text-xs">{id === 'shield' ? 'Works by itself' : POWER_UPS[id].does}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {canUse && mine.items.some((i) => i !== 'shield') && <p className="text-muted-foreground text-sm">Use one before you roll.</p>}
    </Panel>
  );
}

function Shop({ v, myTurn, turnName, send, disabled }: { v: QuestView; myTurn: boolean; turnName: string; send: Send; disabled: boolean }) {
  const mine = v.you === null ? null : v.pieces[v.you]!;
  if (!myTurn || !mine)
    return (
      <Panel title={`${turnName} is at the Shop`} icon={<ShoppingBag className="text-primary size-5" />}>
        <p className="text-muted-foreground">Watch the TV.</p>
      </Panel>
    );
  const full = mine.items.length >= 3;
  return (
    <Panel title="The Shop" icon={<ShoppingBag className="text-primary size-5" />}>
      <ul className="grid gap-2">
        {POWER_UP_IDS.map((id) => (
          <li key={id} className="flex items-center gap-3">
            <span className="text-primary">{ITEM_ICONS[id]}</span>
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{POWER_UPS[id].name}</span>
              <span className="text-muted-foreground block text-sm">{POWER_UPS[id].does}</span>
            </span>
            <Button variant="outline" onClick={() => act(send, { t: 'buy', item: id })} disabled={disabled || full || mine.marbles < v.prices[id]}>
              <Marbles n={v.prices[id]} />
            </Button>
          </li>
        ))}
      </ul>
      {full && <p className="text-muted-foreground text-sm">Your pockets are full: 3 at most.</p>}
      <Button size="lg" onClick={() => act(send, { t: 'done' })} disabled={disabled}>
        {v.turn!.left > 0 ? 'Done: keep going' : 'Done'}
      </Button>
      <Countdown ms={v.endsIn} />
    </Panel>
  );
}

function DuelPick({ v, myTurn, turnName, send, disabled }: { v: QuestView; myTurn: boolean; turnName: string; send: Send; disabled: boolean }) {
  const [stakes, setStakes] = useState<'marbles' | 'box'>('marbles');
  if (!myTurn)
    return (
      <Panel title={`${turnName} is calling a duel`} icon={<Swords className="text-primary size-5" />}>
        <p className="text-muted-foreground">Will it be you?</p>
      </Panel>
    );
  const me = v.pieces[v.you!]!;
  return (
    <Panel title="Duel!" icon={<Swords className="text-primary size-5" />}>
      <Segmented
        label="Stakes"
        value={stakes}
        options={[
          { value: 'marbles', label: `${DUEL_MARBLES} marbles` },
          { value: 'box', label: 'A Box', off: me.boxes < 1 },
        ]}
        onChange={setStakes}
        disabled={disabled}
      />
      <ul className="grid gap-2 sm:grid-cols-2">
        {v.pieces.map((p, i) =>
          i === v.you || !p.players.length ? null : (
            <li key={i}>
              <Button
                variant="outline"
                className="h-auto w-full justify-start gap-3 py-2"
                disabled={disabled || (stakes === 'box' && p.boxes < 1)}
                onClick={() => act(send, { t: 'duel', piece: i, stakes })}
              >
                <GoatBadge p={p} i={i} className="size-9" />
                <span className="min-w-0 flex-1 truncate text-left">{pieceName(p, i)}</span>
                {stakes === 'box' ? <Boxes n={p.boxes} /> : <Marbles n={p.marbles} />}
              </Button>
            </li>
          ),
        )}
      </ul>
      <Button variant="ghost" onClick={() => act(send, { t: 'pass' })} disabled={disabled}>
        No duel
      </Button>
      <Countdown ms={v.endsIn} />
    </Panel>
  );
}

function Payout({ v, big }: { v: QuestView; big?: boolean }) {
  const pay = v.payout;
  if (!pay) return null;
  return (
    <Panel title={pay.double ? 'Double marbles!' : 'Marbles won'} icon={<Trophy className="text-primary size-5" />} className={big ? 'border-white/15 bg-white/10 text-3xl' : undefined}>
      {pay.places.length === 0 ? (
        <p>No minigame this time.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {pay.places.flatMap((tie, place) =>
            tie.map((i) => (
              <li key={i} className={cn('flex items-center gap-3 rounded-2xl px-3 py-2', place === 0 ? 'bg-(--brand-accent)/25 font-bold' : 'bg-muted/50')}>
                <span className="w-6 tabular-nums">{place + 1 + pay.places.slice(0, place).reduce((n, t) => n + t.length - 1, 0)}</span>
                <GoatBadge p={v.pieces[i]!} i={i} className={big ? 'size-14' : 'size-8'} />
                <span className="min-w-0 flex-1 truncate">{pieceName(v.pieces[i], i, big ? null : v.you)}</span>
                <span className="font-semibold">+{pay.earned[i]}</span>
              </li>
            )),
          )}
        </ol>
      )}
    </Panel>
  );
}

function BonusList({ v, big }: { v: QuestView; big?: boolean }) {
  if (!v.bonus.length) return <p>Nobody earned one.</p>;
  return (
    <ul className={cn('flex flex-col', big ? 'gap-4 text-3xl' : 'gap-2')}>
      {v.bonus.map((b) => (
        <li key={b.title} className="flex flex-wrap items-center gap-3">
          <BoxGlyph className={big ? 'size-12' : 'size-6'} />
          <span className="font-semibold">{b.title}:</span>
          <span>{b.pieces.map((i) => pieceName(v.pieces[i], i)).join(', ')}</span>
        </li>
      ))}
    </ul>
  );
}

function winnerLine(v: QuestView) {
  const top = v.pieces.map((p, i) => ({ p, i })).filter(({ p }) => p.place === 1);
  const names = top.map(({ p, i }) => pieceName(p, i, v.you));
  if (!names.length) return 'The end';
  const verb = names.length === 1 && names[0] !== 'You' && names[0] !== 'Your team' && top[0]!.p.players.length <= 1 ? 'wins' : 'win';
  return `${names.join(' and ')} ${verb} all the marbles!`;
}

function Over({ v }: { v: QuestView }) {
  return (
    <Panel>
      <p className="font-heading text-3xl font-bold text-balance">{winnerLine(v)}</p>
      <p className="text-muted-foreground">The host picks what’s next.</p>
    </Panel>
  );
}

function Standings({ v, big, tv, counts }: { v: QuestView; big?: boolean; tv?: boolean; counts?: Playback['counts'] }) {
  const list = v.pieces.map((p, i) => ({ p, i })).sort((a, b) => a.p.place - b.p.place);
  return (
    <ol className={cn('flex flex-col', big ? 'gap-2' : 'gap-1.5')} aria-label="Standings">
      {list.map(({ p, i }) => (
        <li
          key={i}
          className={cn(
            'flex items-center gap-3 rounded-2xl px-3',
            tv ? 'gap-2 bg-white/10 px-2 py-1.5 text-lg' : 'bg-muted/50 py-1.5',
            v.turn?.piece === i && 'ring-2 ring-(--brand-accent)',
            !p.players.length && 'opacity-60',
          )}
        >
          <span className="w-5 text-center font-bold tabular-nums">{p.place}</span>
          <GoatBadge p={p} i={i} className={tv ? 'size-10' : 'size-8'} />
          <span className="min-w-0 flex-1 truncate font-semibold">{pieceName(p, i, tv ? null : v.you)}</span>
          <Bump n={counts?.[i]?.marbles ?? p.marbles}>
            <Marbles n={counts?.[i]?.marbles ?? p.marbles} className={tv ? 'text-base' : 'text-sm'} />
          </Bump>
          <Bump n={counts?.[i]?.boxes ?? p.boxes}>
            <Boxes n={counts?.[i]?.boxes ?? p.boxes} className={cn('font-bold', tv ? 'text-xl' : '')} />
          </Bump>
        </li>
      ))}
      {v.waiting.length > 0 && (
        <li className="text-muted-foreground flex items-center gap-2 px-3 text-sm">
          <Users className="size-4" /> {v.waiting.length} joining next round
        </li>
      )}
    </ol>
  );
}

/** Bumps its children when `n` changes: a count going up or down. */
function Bump({ n, children }: { n: number; children: ReactNode }) {
  const [was, setWas] = useState(n);
  const [k, setK] = useState(0);
  if (was !== n) {
    setWas(n);
    setK((x) => x + 1);
  }
  return (
    <span key={k} className={cn('inline-block', k > 0 && 'quest-bump')}>
      {children}
    </span>
  );
}

function EndGame({ send, disabled }: { send: Send; disabled: boolean }) {
  const [sure, setSure] = useState(false);
  return (
    <Button
      variant={sure ? 'destructive' : 'outline'}
      onClick={() => (sure ? send({ t: 'end' }) : setSure(true))}
      onBlur={() => setSure(false)}
      disabled={disabled}
      className="self-start"
    >
      <OctagonX /> {sure ? 'Tap again to end it' : 'End the game'}
    </Button>
  );
}

// ---------- On the TV ----------

const PIPS: Record<number, [number, number][]> = {
  0: [],
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [26, 26],
    [50, 50],
    [74, 74],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [26, 26],
    [74, 26],
    [50, 50],
    [26, 74],
    [74, 74],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

/** A die's face: pips for 0 to 6, the number for more (a Gamble die's 10). */
function DieFace({ n, kind, className }: { n: number; kind: string; className?: string }) {
  const color = kind === 'gamble' ? '#7c3aed' : kind === 'steady' ? '#0d9488' : kind === 'double' ? '#2563eb' : '#ffffff';
  const ink = kind === 'plain' ? '#0f172a' : '#ffffff';
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect x="4" y="4" width="92" height="92" rx="20" fill={color} stroke="#0f172a" strokeWidth="5" />
      {PIPS[n] ? (
        PIPS[n].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="9" fill={ink} />)
      ) : (
        <text x="50" y="54" textAnchor="middle" dominantBaseline="central" fontSize="56" fontWeight="800" fill={ink}>
          {n}
        </text>
      )}
    </svg>
  );
}

/** The die, big, for the turn being played: tumbling through faces, then landing on its roll. */
function BigDie({ die }: { die: NonNullable<Playback['die']> }) {
  const [face, setFace] = useState(1);
  const e = die.event;
  const max = e.die === 'steady' ? 3 : 6;
  useEffect(() => {
    if (!die.rolling) return;
    const id = setInterval(() => setFace(e.die === 'gamble' ? (Math.random() < 0.5 ? 0 : 10) : 1 + Math.floor(Math.random() * max)), 90);
    return () => clearInterval(id);
  }, [die.rolling, e.die, max]);
  const total = e.roll.reduce((a, b) => a + b, 0);
  return (
    <div className="flex items-center gap-4" aria-live="polite">
      {e.roll.map((r, i) => (
        <div key={i} className={die.rolling ? 'quest-tv-tumble' : 'quest-tv-land'} style={{ animationDelay: `${i * 60}ms` }}>
          <DieFace n={die.rolling ? face : r} kind={e.die} className="size-32 drop-shadow-[0_8px_16px_rgb(0_0_0/0.45)]" />
        </div>
      ))}
      {!die.rolling && e.roll.length > 1 && <span className="font-heading quest-tv-land text-8xl font-bold drop-shadow-lg">= {total}</span>}
      {!die.rolling && <span className="sr-only">Rolled {total}</span>}
    </div>
  );
}

/** What just happened, big, over the bottom of the board. */
function Toast({ e, v }: { e: QuestEvent; v: QuestView }) {
  const line = eventLine(e, v);
  if (!line) return null;
  const p = v.pieces[e.piece];
  const good = (e.t === 'space' && e.marbles > 0) || (e.t === 'box' && e.bought) || e.t === 'item' || (e.t === 'surprise' && e.card !== 'rockslide');
  const big = e.t === 'box' && e.bought;
  return (
    <div
      key={e.n}
      className={cn(
        'quest-toast absolute inset-x-0 mx-auto flex w-fit max-w-[92%] items-center gap-5 rounded-[2rem] px-8 py-4 text-white shadow-2xl',
        big ? 'top-1/2 -translate-y-1/2 bg-amber-600/95 py-8 text-6xl' : 'bottom-6 text-4xl',
        !big && (good ? 'bg-emerald-700/90' : e.t === 'duel' ? 'bg-slate-900/90' : 'bg-rose-800/90'),
      )}
    >
      {p && <GoatBadge p={p} i={e.piece} className={big ? 'size-24' : 'size-16'} />}
      {e.t === 'box' && <BoxGlyph className={big ? 'size-28' : 'size-14'} />}
      {e.t === 'space' && e.marbles > 0 && <Marbles n={e.marbles} className="text-5xl" />}
      {e.t === 'item' && <span className="text-(--brand-accent)">{ITEM_ICONS[e.item]}</span>}
      {e.t === 'duel' && <Swords className="size-12" />}
      <span className="font-heading font-bold text-balance">{line}</span>
    </div>
  );
}

/** "Ann's turn", sweeping across the board when a goat's turn starts. */
function TurnBanner({ v }: { v: QuestView }) {
  const t = v.turn;
  if (!t) return null;
  const p = v.pieces[t.piece]!;
  return (
    <div key={`${v.round}-${t.piece}-${v.order.indexOf(t.piece)}`} className="quest-banner-in pointer-events-none absolute inset-x-0 top-[38%] flex justify-center">
      <div className="flex items-center gap-6 rounded-full py-3 pr-12 pl-3 text-white shadow-2xl" style={{ background: colorOf(t.piece) }}>
        <GoatBadge p={p} i={t.piece} className="size-24 ring-4 ring-white" />
        <span className="font-heading text-7xl font-bold">{pieceName(p, t.piece)}’s turn</span>
      </div>
    </div>
  );
}

/** Plays a cue once each time `key` changes to a new value (not on the first render). */
function useCueOn(key: string, cue: Cue | null, play: (c: Cue) => void) {
  const was = useRef(key);
  useEffect(() => {
    if (was.current === key) return;
    was.current = key;
    if (cue) play(cue);
  }, [key, cue, play]);
}

/** Ticks through the last 5 seconds of a clock someone's waiting on. */
function useTicks(ms: number | null, on: boolean, play: (c: Cue) => void) {
  const left = useSecondsLeft(ms);
  useEffect(() => {
    if (on && left !== null && left > 0 && left <= 5) play('tick');
  }, [left, on, play]);
}

export function QuestTv({ view, room, connected, corner }: { view: unknown; room: RoomView; connected: boolean; corner: ReactNode }) {
  const v = view as QuestView;
  const full = useFullscreen();
  const sound = useSound();
  const play = usePlayback(v, sound.play);
  const t = v.turn;
  const people = Object.fromEntries(v.pieces.flatMap((p) => p.players.map((q) => [q.key, { name: q.name, picture: q.picture }])));
  const mg = v.minigame;
  void room;

  useCueOn(`${v.round}-${v.phase === 'round'}`, v.phase === 'round' ? 'round' : null, sound.play);
  useCueOn(`${v.round}-${v.turnAt}-${t?.piece ?? -1}`, t && v.phase === 'roll' ? 'turn' : null, sound.play);
  useCueOn(`${v.phase}`, v.phase === 'payout' ? 'payout' : v.phase === 'over' ? 'win' : v.phase === 'intro' ? 'go' : null, sound.play);
  useTicks(v.endsIn, v.phase === 'roll' || v.phase === 'intro' || v.phase === 'fork' || v.phase === 'duel', sound.play);

  let over: ReactNode = null;
  if (v.phase === 'round')
    over = (
      <TvCard key={`round-${v.round}`}>
        <p className="text-3xl tracking-[0.3em] uppercase opacity-80">{v.double ? 'Double marbles!' : v.round === v.rounds ? 'The last round' : 'Webecke Quest'}</p>
        <p className="font-heading text-[10rem] leading-none font-bold">Round {v.round}</p>
        <p className="text-3xl opacity-80">
          of {v.rounds} · {v.round === 1 ? 'goats go in a random order' : 'last place goes first'}
        </p>
      </TvCard>
    );
  else if (v.phase === 'intro' && mg) {
    const S = MINIGAME_SCREENS[mg.id];
    over = (
      <TvCard key={`intro-${mg.id}`}>
        <p className="text-3xl tracking-[0.3em] uppercase opacity-80">{v.double ? 'Minigame · double marbles' : 'Minigame'}</p>
        <S.Icon className="text-(--brand-accent) size-28" />
        <p className="font-heading text-8xl font-bold">{mg.name}</p>
        <p className="max-w-4xl text-4xl text-balance">{mg.how}</p>
        <p className="text-2xl opacity-80">{mg.controls}</p>
        <ul className="flex max-w-6xl flex-wrap justify-center gap-3">
          {mg.players.map((k) => (
            <li key={k} className={cn('flex items-center gap-2 rounded-full px-4 py-2 text-2xl transition', mg.ready.includes(k) ? 'bg-emerald-500/35' : 'bg-white/10 opacity-60')}>
              <Avatar name={people[k]?.name ?? ''} src={people[k]?.picture ?? null} className="size-10" />
              {people[k]?.name}
              {mg.ready.includes(k) && <Check className="size-6" />}
            </li>
          ))}
        </ul>
        <p className="text-3xl tabular-nums opacity-80">
          Say you’re ready on your phone · <TvSeconds ms={v.endsIn} />
        </p>
      </TvCard>
    );
  } else if (v.phase === 'minigame' && mg) {
    const S = MINIGAME_SCREENS[mg.id];
    over = (
      <div className="quest-card absolute inset-0 overflow-hidden rounded-[2rem] bg-slate-950/92 text-white">
        {mg.duel && (
          <div className="absolute inset-x-0 top-4 flex items-center justify-center gap-6 text-4xl font-bold">
            <GoatBadge p={v.pieces[mg.duel.a]!} i={mg.duel.a} className="size-16" />
            <span className="font-heading">{pieceName(v.pieces[mg.duel.a], mg.duel.a)}</span>
            <Swords className="text-(--brand-accent) size-12" />
            <span className="font-heading">{pieceName(v.pieces[mg.duel.b], mg.duel.b)}</span>
            <GoatBadge p={v.pieces[mg.duel.b]!} i={mg.duel.b} className="size-16" />
            <span className="text-2xl opacity-80">for {mg.duel.stakes === 'box' ? 'a Box' : `${DUEL_MARBLES} marbles`}</span>
          </div>
        )}
        <S.Tv view={mg.view} people={people} players={mg.players} you={null} send={() => {}} disabled />
      </div>
    );
  } else if (v.phase === 'payout')
    over = (
      <TvCard key="payout">
        <div className="w-full max-w-4xl">
          <Payout v={v} big />
        </div>
      </TvCard>
    );
  else if (v.phase === 'bonus')
    over = (
      <TvCard key="bonus">
        <p className="font-heading text-8xl font-bold">Bonus Boxes</p>
        <BonusList v={v} big />
      </TvCard>
    );
  else if (v.phase === 'over')
    over = (
      <TvCard key="over">
        <Trophy className="text-(--brand-accent) size-32" />
        <p className="font-heading max-w-5xl text-8xl font-bold text-balance">{winnerLine({ ...v, you: null })}</p>
        <Podium v={v} />
      </TvCard>
    );

  let status: ReactNode = null;
  if (t && (v.phase === 'roll' || v.phase === 'fork' || v.phase === 'shop' || v.phase === 'duel' || v.phase === 'moved')) {
    const who = pieceName(v.pieces[t.piece], t.piece);
    const roller = people[t.roller ?? '']?.name;
    const team = v.pieces[t.piece]!.players.length > 1;
    status = (
      <span className="flex min-w-0 items-center justify-end gap-3">
        <GoatBadge p={v.pieces[t.piece]!} i={t.piece} className="size-12" />
        <span className="truncate">
          {v.phase === 'roll'
            ? `${team && roller ? roller : who}: roll on your phone`
            : v.phase === 'fork'
              ? `${who}: steep way or easy way?`
              : v.phase === 'shop'
                ? `${who} is shopping`
                : v.phase === 'duel'
                  ? `${who} is picking a rival…`
                  : who}
        </span>
      </span>
    );
  }
  const boardLive = !over || v.phase === 'minigame';

  return (
    <main className="quest-tv relative h-svh w-full overflow-hidden text-white">
      {/* The board fills the TV; the map keeps its right edge clear for the standings. */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="relative aspect-[16/9] max-h-full w-full">
          <Board v={v} play={play} />
        </div>
      </div>

      <header className="absolute top-4 left-4 right-[calc(17%+1rem)] flex items-center gap-3 text-3xl">
        <span className="quest-glass font-heading shrink-0 rounded-full px-6 py-2 font-bold">
          Round {v.round} <span className="opacity-70">of {v.rounds}</span>
        </span>
        {v.double && <span className="quest-glass text-(--brand-accent) shrink-0 rounded-full px-5 py-2 font-semibold">Double marbles</span>}
        {status && <span className="quest-glass flex min-w-0 items-center rounded-full py-1.5 pr-6 pl-2">{status}</span>}
        <span className="flex-1" />
        {v.phase !== 'minigame' && v.phase !== 'over' && v.phase !== 'moved' && v.endsIn !== null && (
          <span className="quest-glass shrink-0 rounded-full px-5 py-2 tabular-nums">
            <TvSeconds ms={v.endsIn} />
          </span>
        )}
      </header>

      <div className="absolute inset-y-0 left-0 right-[17%]">
        {boardLive && play.die && v.phase !== 'round' && (
          <div className="absolute top-24 left-6">
            <BigDie die={play.die} />
          </div>
        )}
        {boardLive && v.phase === 'roll' && <TurnBanner v={v} />}
        {boardLive && play.showing && <Toast e={play.showing} v={v} />}
        {over && <div className="absolute inset-4 top-20">{over}</div>}
      </div>

      <aside className="quest-glass absolute top-4 right-4 bottom-4 flex w-[calc(17%-1rem)] flex-col gap-3 rounded-[2rem] p-4">
        <div className="flex items-center justify-between gap-1">
          {corner}
          <span className="flex items-center">
            <Button
              variant="ghost"
              size={sound.blocked ? 'sm' : 'icon'}
              aria-label={sound.on && !sound.blocked ? 'Turn off sound' : 'Turn on sound'}
              onClick={sound.toggle}
              className={cn('hover:bg-white/10', sound.blocked ? 'text-(--brand-accent)' : 'text-white')}
            >
              {sound.on && !sound.blocked ? <Volume2 /> : <VolumeX />}
              {sound.blocked && 'Sound'}
            </Button>
            {full.can && (
              <Button variant="ghost" size="icon" aria-label={full.on ? 'Leave full screen' : 'Full screen'} onClick={full.toggle} className="text-white hover:bg-white/10">
                <Maximize />
              </Button>
            )}
          </span>
        </div>
        <p className="flex items-center gap-2 rounded-2xl bg-black/25 px-3 py-2 text-lg">
          <BoxGlyph className="size-8 shrink-0" />
          <span className="min-w-0">
            A Box: <Marbles n={v.box.price} className="font-bold" />
          </span>
        </p>
        <div className="min-h-0 flex-1 overflow-hidden">
          <Standings v={v} big tv counts={play.counts} />
        </div>
        {!connected && (
          <p className="flex items-center gap-2 opacity-75">
            <WifiOff className="size-5" /> Reconnecting…
          </p>
        )}
      </aside>
    </main>
  );
}

/** The top three goats, at the end. */
function Podium({ v }: { v: QuestView }) {
  const top = v.pieces
    .map((p, i) => ({ p, i }))
    .sort((a, b) => a.p.place - b.p.place)
    .slice(0, 3);
  return (
    <ol className="flex items-end justify-center gap-6">
      {top.map(({ p, i }) => (
        <li key={i} className={cn('flex w-64 flex-col items-center gap-3 rounded-3xl border border-white/15 bg-white/10 p-6', p.place === 1 && 'ring-(--brand-accent) ring-4')}>
          <span className="font-heading text-(--brand-accent) text-4xl font-bold">{p.place}</span>
          <GoatBadge p={p} i={i} className={p.place === 1 ? 'size-24' : 'size-16'} />
          <span className="w-full truncate text-3xl font-semibold">{pieceName(p, i)}</span>
          <span className="flex items-center gap-4 text-3xl">
            <Boxes n={p.boxes} className="font-bold" />
            <Marbles n={p.marbles} />
          </span>
        </li>
      ))}
    </ol>
  );
}

function TvCard({ children }: { children: ReactNode }) {
  return <div className="quest-card absolute inset-0 flex flex-col items-center justify-center gap-6 rounded-[2rem] bg-slate-950/85 p-10 text-center text-white backdrop-blur-sm">{children}</div>;
}

function TvSeconds({ ms }: { ms: number | null }) {
  const left = useSecondsLeft(ms);
  return left === null ? null : <span className="tabular-nums">{left}</span>;
}

/** Every minigame's name, for the how-to page and tests. */
export const MINIGAME_NAMES = Object.values(MINIGAMES).map((m) => m.name);
