/**
 * Webecke Quest's pages (docs/quest.md). It's played only in a Webecke Party room, on a TV:
 *
 * - /quest      how to play, and Start a party (it loads lazily, from src/App.tsx).
 * - In a room:  its banner, settings, phone and TV screens (src/party/screens/quest.tsx).
 *
 * First everyone picks (`pick`): their team, and each team's piece and color
 * (`PickPhone`; the TV's `Picking`). Then the TV is the board: every team's piece on the map,
 * hopping along as the game's events come in (`usePlayback`), the standings beside it, and the
 * round's minigame over it. A phone is your team's purse, power-ups and turn: roll, pick a
 * way, shop, call a duel, say Ready, and play the minigame (with everyone's own pictures).
 */
import { Avatar, Button, ButtonLink, Container, cn } from '@webecke/ui';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Crown,
  Dices,
  Dumbbell,
  Gift,
  Maximize,
  ZoomIn,
  Map as MapGlyph,
  Mountain,
  OctagonX,
  PartyPopper,
  Play,
  ShoppingBag,
  SkipForward,
  Swords,
  Trophy,
  Users,
  WifiOff,
  Loader2,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { MAX_POWER_UPS, POWER_UP_IDS, POWER_UPS, type PowerUpId } from '../../../shared/quest/items';
import { MAP_H, MAP_IDS, stepsFrom, type QuestMap } from '../../../shared/quest/map';
import { MAPS } from '../../../shared/quest/maps/index';
import { MINIGAMES, type MinigameId } from '../../../shared/quest/minigames/index';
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
  DELIVER_MS,
  canHalve,
  canPutBack,
  choosingPhase,
  gameFor,
  SIDES_MS,
  type Phase,
} from '../../../shared/quest/rules';
import type { SideColor } from '../../../shared/quest/sides';
import type { StreamPort } from '../../party/stream';
import { trackPlay } from '../../plays';
import { Link } from '../../router';
import { useTimed } from '../../countUp';
import { useFullscreen } from '../../tv';
import { PowerUpIcon } from './art';
import { ForkArrowBodies, ForkArrowHeads, QuestBoard, WayBadge } from './board/index';
import { BUBBLE_R, bubbleAt, questShot } from './board/camera';
import type { XY } from './board/geometry';
import { usePieces } from './board/usePieces';
import { boxFoot, boxLayer } from './board/motion';
import { MAP_WORDS, wayDirection } from './maps';
import { BoxReveal, TheBox } from './box';
import { Die, type DieFace } from './dice';
import { Marble } from './marbles';
import { LibraryPhone, LibraryTv, PracticeResults, TvResults } from './Library';
import { PickPhone } from './Pick';
import { howToLines } from './howto';
import { HowToPlay, PracticeBanner, TvPracticeBanner } from './Practice';
import { screenNow, screenPerf, screensHeld, useScreenNow } from '../../party/clock';
import { colorFor } from './props';
import { useOnScreen } from './onScreen';
import { TOKEN_NAMES, Token, TokenChip } from './tokens';
import {
  BoxBought,
  DuelCard,
  ShieldCard,
  FinalStandings,
  MinigameIntro,
  MomentScene,
  Payout as PayoutMoment,
  Picking,
  SLIDE_MS,
  payoutPlan,
  payoutTotals,
  standingsOf,
  RoundCard,
  SIDES_SHOWN_MS,
  SIDE_LOOK,
  SideMark,
  sideWins,
  TakingSides,
  TurnBanner as MomentTurn,
  type IntroSide,
  type BonusAward,
  type PayoutPlan,
  type PayoutRow,
  type StandingRow,
  type Who,
} from './moments';
import { Wheel as MomentWheel } from './moments/Wheel';
import { loadMinigame, minigameIcon, useMinigameScreens } from './minigames/index';
import { useSecondsLeft, type MinigameProps } from './minigames/types';
import { soundAhead } from '../../party/ahead';
import { playCountdown, useSound, type Cue } from './sound';
import { TvSoundButton } from '../../components/TvSoundButton';
import { MARKS, PHONE_MARKS, useCountdownAlerts, type Mark } from '../../party/countdown';
import { loadHaptics } from '../waddle/storage';
import { usePlayback, type Playback } from './usePlayback';
import { forkSigns, wayLabel } from './ways';

type Send = (m: RoomMessage) => void;
const act = (send: Send, m: QuestMessage) => send({ t: 'act', m });

// ---------- Pieces ----------

/** A team's color, as CSS (props.ts); grey until it's picked. */
const colorOf = (p: PieceView | undefined) => colorFor(p?.color).hex;

/** A piece's name: its person, or its team ("Ann & Ben"), or "The duck" when nobody's left on it. */
export function pieceName(p: PieceView | undefined, i: number, you?: number | null): string {
  if (!p) return 'Someone';
  if (i === you) return p.players.length > 1 ? 'Your team' : 'You';
  if (p.players.length) return p.players.map((q) => q.name).join(' & ');
  return p.token ? `The ${TOKEN_NAMES[p.token].toLowerCase()}` : `Team ${i + 1}`;
}

/** "Ann", "Ann and Ben", "Ann, Ben and Cat". */
const andList = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** Who's in the duel that's on, and what for: "You against Ben, for up to 10 marbles." */
function duelLine(v: QuestView): string {
  const { a, b, stakes } = v.duel!;
  return `${pieceName(v.pieces[a], a, v.you)} against ${pieceName(v.pieces[b], b, v.you)}, for ${stakes === 'box' ? 'a Box' : `up to ${DUEL_MARBLES} marbles`}.`;
}

/** For someone sitting the round's minigame out (uneven teams): who on their team to cheer on. */
export function sitOutLine(v: QuestView, you: string | null): string | null {
  const mg = v.minigame;
  if (!mg || you === null || !mg.out.includes(you)) return null;
  const team = v.you === null ? [] : v.pieces[v.you]!.players.filter((q) => mg.players.includes(q.key)).map((q) => q.name);
  return team.length ? `You’re sitting this one out. Cheer on ${andList(team)}!` : 'You’re sitting this one out.';
}

/** The color of each side of the minigame that's up: the round's split, or red for the few in The Library, which has none. */
export function sideColors(v: QuestView): { a: SideColor; b: SideColor } {
  const a = v.split?.a ?? 'red';
  return { a, b: a === 'red' ? 'blue' : 'red' };
}

/** A minigame's two sides for the TV's intro card: who's on each, and their teammates sitting out. */
export function introSides(v: QuestView): [IntroSide, IntroSide] | undefined {
  const mg = v.minigame;
  if (!mg?.sides) return undefined;
  const { sides } = mg;
  const side = (s: 'a' | 'b'): IntroSide => {
    const teams = v.pieces.filter((p) => p.players.some((q) => sides[s].includes(q.key)));
    return {
      color: sideColors(v)[s],
      role: sides[s].length === 1 ? sides.roles[s].one : sides.roles[s].many,
      how: sides.roles[s].how,
      in: teams.flatMap((p) => p.players.filter((q) => sides[s].includes(q.key)).map((q) => ({ name: q.name, picture: q.picture, ready: mg.ready.includes(q.key) }))),
      out: teams.flatMap((p) => p.players.filter((q) => mg.out.includes(q.key)).map((q) => ({ name: q.name, picture: q.picture }))),
    };
  };
  return [side('a'), side('b')];
}

/** The side that won a round's payout, or null in a free-for-all. */
const sideWon = (v: QuestView): SideColor | null => (v.split && v.payout?.places.length ? (v.split.color[v.payout.places[0]![0]!] ?? null) : null);

/** A team's piece in a little round chip, in its color. */
function TeamChip({ p, className }: { p: PieceView; className?: string }) {
  return <TokenChip token={p.token} color={colorOf(p)} className={className} />;
}

/** Someone's own picture (minigames show people, not pieces), ringed in their team's color. */
export function Face({ name, picture, color, className }: { name: string; picture: string | null; color: string; className?: string }) {
  return (
    <span className={cn('relative inline-flex shrink-0 rounded-full p-[3px]', className)} style={{ background: color }}>
      <Avatar name={name} src={picture} className="size-full" />
    </span>
  );
}

function Marbles({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 tabular-nums', className)}>
      <Marble className="inline-block size-[0.95em]" />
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

/** The Box: a plain brown shipping box with packing tape (box.tsx). */
export function BoxGlyph({ className }: { className?: string }) {
  return <TheBox className={cn('inline-block', className)} />;
}

const ITEM_ICONS: Record<PowerUpId, ReactNode> = Object.fromEntries(POWER_UP_IDS.map((id) => [id, <PowerUpIcon key={id} id={id} className="h-8 w-auto shrink-0" />])) as Record<PowerUpId, ReactNode>;

// ---------- The board ----------

/** How big the Box is drawn on the board, in map units. */
const BOARD_BOX = 104;
/** Where the bottom of the Box (its footprint's middle) is in its picture, as parts of its size (box.tsx's view). */
const BOX_FOOT = { x: 0.5175, y: 0.78 };

/** The Box standing with its footprint at `base` (scaled by `k` round it), on a space or on its way. */
function BoxAt({ base, k = 1, tilt = 0 }: { base: { x: number; y: number }; k?: number; tilt?: number }) {
  return (
    <g transform={`translate(${base.x} ${base.y}) rotate(${tilt}) scale(${Math.max(0.01, k)})`}>
      <svg x={-BOARD_BOX * BOX_FOOT.x} y={-BOARD_BOX * BOX_FOOT.y} width={BOARD_BOX} height={BOARD_BOX} overflow="visible">
        <TheBox className="h-full w-full" />
      </svg>
    </g>
  );
}

/**
 * The Box where it waits, on its space's tile: the summit on Goat Mountain, in the surf on a
 * beach, or in a room's beam on the station. A piece that gets there is drawn over it.
 */
function BoxOnSpot({ map, space }: { map: QuestMap; space: number }) {
  const b = boxFoot(map, space);
  return (
    <g aria-hidden>
      {map.id === 'station' ? (
        // The beam, rising from the pad through the Box.
        <g className="qb-glow">
          <path d={`M${b.x - 34} ${b.y}L${b.x - 42} ${b.y - BOARD_BOX * 1.05}H${b.x + 42}L${b.x + 34} ${b.y}Z`} fill="#7ee7ff" opacity="0.3" />
          <ellipse cx={b.x} cy={b.y} rx="44" ry="13" fill="none" stroke="#e9fdff" strokeWidth="3" opacity="0.8" />
        </g>
      ) : map.id === 'isles' ? (
        // Washed up: foam round its foot.
        <ellipse cx={b.x} cy={b.y} rx="48" ry="13" fill="#f4fdff" opacity="0.75" className="qb-glow" />
      ) : (
        <ellipse cx={b.x} cy={b.y} rx="42" ry="11" fill="#1a1020" opacity="0.35" />
      )}
      <BoxAt base={b} />
    </g>
  );
}

/** 0 to 1 over `ms`, from when `run` changes (0 while it's null); 1 at once for people who reduce motion. It holds while paused. */
function useProgress(run: number | null, ms: number): number {
  const [at, setAt] = useState({ run, t: 0 });
  useEffect(() => {
    if (run === null) return;
    const setT = (t: number) => setAt({ run, t });
    if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setT(1);
      return;
    }
    setT(0);
    const t0 = screenPerf();
    let raf = 0;
    const frame = () => {
      const p = Math.min(1, (screenPerf() - t0) / ms);
      setT(p);
      if (p < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [run, ms]);
  // A new run starts at 0, not where the last one got to.
  return at.run === run ? at.t : 0;
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * A bought Box going to its new spot. On the isles it drifts across the water to the new
 * beach, bobbing, with foam behind it, and lands with a splash; on the station it fades
 * out in a beam, streaks across, and beams in at the new room. `t` is how far along it is.
 */
function Delivery({ map, from, to, t }: { map: QuestMap; from: number; to: number; t: number }) {
  const a = boxFoot(map, from);
  const b = boxFoot(map, to);
  const half = BOARD_BOX / 2;
  if (map.id === 'station') {
    // Out (0 to 0.4), across (0.35 to 0.65), in (0.6 to 1).
    const out = Math.min(1, t / 0.4);
    const inn = Math.max(0, (t - 0.6) / 0.4);
    const across = Math.min(1, Math.max(0, (t - 0.35) / 0.3));
    const beam = (p: { x: number; y: number }, k: number) => (
      <g opacity={Math.sin(Math.PI * Math.min(1, k)) * 0.9 + 0.1}>
        <path d={`M${p.x - 30} ${p.y}L${p.x - 50} ${p.y - BOARD_BOX * 1.3}H${p.x + 50}L${p.x + 30} ${p.y}Z`} fill="#7ee7ff" opacity="0.4" />
        <path d={`M${p.x - 10} ${p.y}L${p.x - 14} ${p.y - BOARD_BOX * 1.3}H${p.x + 14}L${p.x + 10} ${p.y}Z`} fill="#f0fdff" opacity="0.7" />
      </g>
    );
    // The streak goes from the middle of one Box to the middle of the other.
    const dot = { x: a.x + (b.x - a.x) * ease(across), y: a.y - half + (b.y - a.y) * ease(across) };
    return (
      <g aria-hidden>
        {t < 0.5 && beam(a, out)}
        {t > 0.5 && beam(b, inn)}
        {t < 0.42 && (
          <g opacity={1 - out}>
            <BoxAt base={a} k={1 - out} />
          </g>
        )}
        {across > 0 && across < 1 && (
          <g>
            <circle cx={dot.x} cy={dot.y} r="22" fill="#7ee7ff" opacity="0.35" />
            <circle cx={dot.x} cy={dot.y} r="9" fill="#f0fdff" />
          </g>
        )}
        {t > 0.6 && (
          <g opacity={inn}>
            <BoxAt base={b} k={inn} />
          </g>
        )}
      </g>
    );
  }
  // Across the water: a curve bowed toward the lagoon's middle, from one space's middle to the other's.
  const mid = { x: (a.x + b.x) / 2 + (800 - (a.x + b.x) / 2) * 0.35, y: (a.y + b.y) / 2 + (560 - (a.y + b.y) / 2) * 0.35 };
  const at = (k: number) => ({
    x: (1 - k) * (1 - k) * a.x + 2 * (1 - k) * k * mid.x + k * k * b.x,
    y: (1 - k) * (1 - k) * a.y + 2 * (1 - k) * k * mid.y + k * k * b.y,
  });
  const k = ease(Math.min(1, t / 0.88));
  const p = at(k);
  const bob = Math.sin(t * Math.PI * 7) * 6 * (1 - k * 0.6);
  const tilt = Math.sin(t * Math.PI * 5) * 8;
  const trail = Array.from({ length: 9 }, (_, i) => at(Math.max(0, k - (i + 1) * 0.035)));
  const splash = Math.max(0, (t - 0.86) / 0.14);
  return (
    <g aria-hidden>
      <g fill="#f4fdff">
        {trail.map((q, i) => (
          <circle key={i} cx={q.x} cy={q.y} r={10 - i} opacity={0.6 - i * 0.06} />
        ))}
      </g>
      <BoxAt base={{ x: p.x, y: p.y + bob }} tilt={tilt} />
      {splash > 0 && (
        <g fill="none" stroke="#f4fdff" strokeWidth={6 * (1 - splash) + 1} opacity={1 - splash}>
          <ellipse cx={b.x} cy={b.y} rx={30 + splash * 60} ry={8 + splash * 16} />
          <ellipse cx={b.x} cy={b.y} rx={14 + splash * 34} ry={4 + splash * 9} />
        </g>
      )}
    </g>
  );
}

/** A piece's width on the board, in map units, and how far above its base's foot its frame's top is. */
const PIECE = 92;
const PIECE_FOOT = PIECE * 1.46 * 0.945;
const r1 = (n: number) => Math.round(n * 10) / 10;
const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The TV shows the whole map because whoever's turn it is asked to on their phone
 * (`LookButton`): once their goat has got to where they're choosing, so a walk is still
 * followed in close.
 */
function wideNow(v: QuestView, play: Playback): boolean {
  const t = v.turn;
  if (!t?.wide || !choosingPhase(v.phase) || play.hopping !== null) return false;
  const at = play.at[t.piece];
  return !!at && at.to === v.pieces[t.piece]!.at && at.t >= 1;
}

function Board({ v, play, className }: { v: QuestView; play: Playback; className?: string }) {
  const map = MAPS[v.map];
  const t = v.turn;
  // At a fork, both ways glow; otherwise the space the goat whose turn it is stands on.
  const highlight = t && v.phase === 'fork' ? map.spaces[v.pieces[t.piece]!.at]!.next : [];
  // And once the goat is standing there, an arrow down each way with its letter, as on the phone.
  const fork = t && v.phase === 'fork' ? v.pieces[t.piece]!.at : null;
  const forkShown = fork !== null && play.at[t!.piece]?.to === fork && play.at[t!.piece]!.t >= 1 ? fork : null;
  const box = map.spaces[play.box] ?? map.spaces[v.box.space]!;
  const delivering = play.showing?.t === 'deliver' ? play.showing : null;
  const along = useProgress(delivering?.n ?? null, DELIVER_MS * 0.85);
  const outfit = MAP_WORDS[v.map].outfit;
  // The camera: in close on whoever's turn it is (or the goat hopping), the whole map between turns or when they ask for it.
  const turnOn = t && (v.phase === 'roll' || v.phase === 'fork' || v.phase === 'shop' || v.phase === 'box' || v.phase === 'duel' || v.phase === 'moved');
  const focus = questShot(map, { at: play.at, piece: play.hopping ?? (turnOn ? t.piece : null), fork: forkShown, deliver: delivering, trip: play.trip, wide: wideNow(v, play) });
  const signs = useMemo(() => (forkShown === null ? [] : forkSigns(map, forkShown)), [map, forkShown]);
  const spots = usePieces(map, play.at, reduceMotion);
  // Lower goats in front, by the ground under them (not how high they've hopped).
  const pieces = spots.map((spot, i) => ({ ...spot, i, at: play.at[i]! })).sort((a, b) => a.y - b.y);
  // The Box is under whoever's on its space: the one it left for the first half of a delivery, then the one it's going to.
  const under = boxLayer(map, delivering ? (along < 0.5 ? delivering.from : delivering.to) : box.id, pieces);
  const drawPiece = ({ x, y, pose, i }: (typeof pieces)[number]) => {
    const p = v.pieces[i];
    if (!p?.token) return null;
    return (
      <g key={i} transform={`translate(${r1(x - PIECE / 2)} ${r1(y - PIECE_FOOT)})`}>
        <Token
          token={p.token}
          color={colorOf(p)}
          name={`${pieceName(p, i)}: ${TOKEN_NAMES[p.token].toLowerCase()}`}
          size={PIECE}
          outfit={outfit}
          active={t?.piece === i}
          pose={{ ...pose, lift: pose.lift / (PIECE / 100) }}
        />
      </g>
    );
  };
  return (
    <QuestBoard map={map} highlight={highlight} focus={focus} className={className} under={forkShown !== null && <ForkArrowBodies map={map} fork={forkShown} />}>
      {[
        ...pieces.slice(0, under).map(drawPiece),
        delivering ? <Delivery key="box" map={map} from={delivering.from} to={delivering.to} t={along} /> : <BoxOnSpot key="box" map={map} space={box.id} />,
        ...pieces.slice(under).map(drawPiece),
      ]}
      {forkShown !== null && <ForkArrowHeads map={map} fork={forkShown} />}
      {play.steps && play.steps.left > 0 && v.pieces[play.steps.piece]?.token && spots[play.steps.piece] && (
        <StepsLeft
          x={spots[play.steps.piece]!.x}
          y={spots[play.steps.piece]!.y - spots[play.steps.piece]!.pose.lift}
          left={play.steps.left}
          color={colorOf(v.pieces[play.steps.piece])}
          avoid={signs}
        />
      )}
    </QuestBoard>
  );
}

/** Each digit as strokes, in a box 28 wide and 48 tall centred on 0. */
const DIGITS = [
  'M0 -24C18 -24 18 24 0 24C-18 24 -18 -24 0 -24Z',
  'M-6 -15L6 -24V24',
  'M-13 -12C-13 -28 13 -28 13 -11C13 2 -8 10 -13 24H14',
  'M-12 -18C-5 -27 12 -26 12 -12C12 -3 4 -1 -3 -1C6 -1 14 3 14 12C14 27 -7 28 -14 17',
  'M7 24V-24L-15 11H15',
  'M11 -24H-9L-11 -3C-3 -9 14 -7 14 9C14 27 -7 28 -14 17',
  'M9 -24C-3 -18 -14 -5 -14 9C-14 29 14 29 14 9C14 -9 -11 -10 -14 8',
  'M-14 -24H14L-4 24',
  'M0 -2C-17 -2 -15 -24 0 -24C15 -24 17 -2 0 -2C-19 -2 -19 24 0 24C19 24 19 -2 0 -2Z',
  'M-9 24C3 18 14 5 14 -9C14 -29 -14 -29 -14 -9C-14 9 11 10 14 -8',
];

/**
 * A number drawn round (0, 0) as strokes, like the fork's letters: the same in every browser,
 * with no font or baseline to go wrong. Never HTML in a foreignObject here: Safari can draw
 * that in the wrong place (WebKit bug 23113), which left the bubble blank.
 */
function Digits({ n }: { n: number }) {
  const ds = [...String(n)].map(Number);
  // Two digits, each a little smaller, side by side.
  const [k, step] = ds.length > 1 ? [0.66, 25] : [0.8, 0];
  return (
    <g className="qb-tick" fill="none" stroke="#1e293b" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round">
      {ds.map((d, i) => (
        <path key={i} d={DIGITS[d]} transform={`translate(${(i - (ds.length - 1) / 2) * step} 0) scale(${k})`} />
      ))}
    </g>
  );
}

/** The spaces a roll still has to walk, in a bubble over the walking goat, counting down a hop at a time. */
export function StepsLeft({ x, y, left, color, avoid }: { x: number; y: number; left: number; color: string; avoid: (XY & { r: number })[] }) {
  const r = BUBBLE_R;
  // Over the goat's head; near the map's top (where the camera stops) it eases round to
  // its side instead, pointing at it, so it stays clear of the header; and at a fork, of its signs.
  const { cx, cy, s, side } = bubbleAt(x, y, PIECE_FOOT, PIECE / 2, avoid);
  return (
    <g transform={`translate(${r1(cx)} ${r1(cy)})`} aria-label={`${left} to go`} role="img" className="pointer-events-none">
      <path
        d={`M -12 ${r - 4} L 0 ${r + 14} L 12 ${r - 4} Z`}
        transform={s > 0 ? `rotate(${r1(90 * s * side)})` : undefined}
        fill="white"
        stroke="#1e293b"
        strokeWidth={5}
        strokeLinejoin="round"
      />
      <circle r={r} fill="white" stroke={color} strokeWidth={8} />
      <circle r={r + 4} fill="none" stroke="#1e293b" strokeWidth={3} />
      <Digits key={left} n={left} />
    </g>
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

function Panel({ title, icon, action, children, className }: { title?: ReactNode; icon?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('bg-card flex flex-col gap-3 rounded-3xl border p-4 sm:p-5', className)}>
      {title && (
        <div className="flex items-center gap-2">
          <h3 className="flex min-w-0 flex-1 items-center gap-2 font-bold">
            {icon}
            {title}
          </h3>
          {action}
        </div>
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
      <QuestBanner>A board game on the TV with a minigame every round. Pick a piece, collect marbles, buy Boxes, and whoever has the most Boxes wins. 2 to 24 people, each on their own phone.</QuestBanner>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel title="How it plays" icon={<Mountain className="text-primary size-5" />}>
          <ol className="grid gap-4 sm:grid-cols-2">
            <Step n={1} title="Roll">
              Each round every piece takes a turn, last place first. Roll on your phone and hop along the map. At a fork, pick a way.
            </Step>
            <Step n={2} title="Land">
              Marbles spaces pay 3, thorns cost 3. Power-ups, the Shop, Surprise cards and Duels change things up.
            </Step>
            <Step n={3} title="Play">
              After every turn, everyone plays a minigame on their phone. First place gets {PAYOUT[0]} marbles, then {PAYOUT.slice(1).join(', ')}, and {PAYOUT_REST} for everyone else.
            </Step>
            <Step n={4} title="Buy a Box">
              Pass the Box with {BOX_PRICE} marbles and you buy it. Where it is, and where it goes next, depends on the map. The most Boxes wins.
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

      <Panel title="Three maps" icon={<MapGlyph className="text-primary size-5" />}>
        <ul className="grid gap-3 md:grid-cols-3">
          {MAP_IDS.map((id) => {
            const w = MAP_WORDS[id];
            return (
              <li key={id} className="bg-muted/60 flex items-start gap-3 rounded-xl px-3 py-2">
                <w.icon className="text-primary mt-0.5 size-5 shrink-0" aria-hidden />
                <span>
                  <span className="font-semibold">{MAPS[id].name}</span>
                  <span className="text-muted-foreground block text-sm">
                    {w.blurb} {w.box}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </Panel>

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
            Play solo, or in teams of up to 2 or 3: at the start, everyone makes a team or joins one on their phone. Whoever makes a team picks its piece and color. A team shares one piece, one purse and its Boxes, and takes turns rolling. In a minigame, a team places as its best player does.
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

const TEAM_NAMES: Record<Teams, string> = { solo: 'Solo', pairs: 'Up to 2', threes: 'Up to 3' };

/** Quest's settings: the map, rounds, teams and Bonus Boxes. */
export function QuestSettings({ settings, players, onChange, disabled }: { settings: QuestSettings; players: number; onChange: (s: QuestSettings) => void; disabled?: boolean }) {
  const size = TEAM_SIZES[settings.teams];
  const fewest = Math.ceil(players / size);
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Map</span>
        <div className="grid gap-2" role="group" aria-label="Map">
          {MAP_IDS.map((id) => {
            const w = MAP_WORDS[id];
            const on = settings.map === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                disabled={disabled}
                onClick={() => onChange({ ...settings, map: id })}
                className={cn(
                  'focus-visible:ring-ring flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60',
                  on ? 'border-primary bg-primary/10' : 'bg-muted/50 hover:bg-muted',
                )}
              >
                <w.icon className={cn('size-5 shrink-0', on ? 'text-primary' : 'text-muted-foreground')} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{MAPS[id].name}</span>
                  <span className="text-muted-foreground block text-sm">{w.blurb}</span>
                </span>
                {on && <Check className="text-primary size-5 shrink-0" aria-hidden />}
              </button>
            );
          })}
        </div>
        <span className="text-muted-foreground text-sm">{MAP_WORDS[settings.map].box}</span>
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
        <span className={cn('text-sm', fewest > MAX_PIECES || players < 2 ? 'text-destructive' : 'text-muted-foreground')}>
          {fewest > MAX_PIECES
            ? `${players} people make more than ${MAX_PIECES} ${size === 1 ? 'pieces' : 'teams'}. ${size === 3 ? 'Try fewer people.' : 'Try bigger teams.'}`
            : players < 2
              ? 'Quest needs at least 2 people.'
              : size === 1
                ? `Everyone picks a piece and a color. ${players} ${players === 1 ? 'piece' : 'pieces'}.`
                : `The most on a team. Everyone makes a team or joins one, and each team picks a piece and a color.`}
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
      if (e.kind === 'boxspot' || e.kind === 'summit') return `${who} landed ${MAP_WORDS[v.map].landed}: ${e.marbles} marbles`;
      if (e.kind === 'start') return `${who} landed on Start: ${e.marbles} marbles`;
      return e.marbles > 0 ? `${who} found ${e.marbles} marbles` : e.marbles < 0 ? `${who} hit thorns: ${-e.marbles} marbles lost` : `${who} got pricked by thorns`;
    case 'item':
      return e.how === 'found'
        ? `${who} found a ${POWER_UPS[e.item].name}`
        : e.how === 'bought'
          ? `${who} bought a ${POWER_UPS[e.item].name}`
          : e.how === 'used'
            ? `${who} used a ${POWER_UPS[e.item].name}`
            : e.how === 'back'
              ? `${who} put the ${POWER_UPS[e.item].name} back`
            : `${who}’s pockets are full: 3 marbles instead`;
    case 'box':
      if (e.skipped) return `${who} let the Box go`;
      return e.bought ? `${who} bought a Box!` : `${who} reached ${MAPS[v.map].boxMoves ? 'the Box' : 'the summit'} without ${v.box.price} marbles`;
    case 'deliver':
      return MAP_WORDS[v.map].moved ?? 'The Box moves';
    case 'surprise': {
      const other = e.other === null ? '' : pieceName(v.pieces[e.other], e.other);
      return {
        shower: `Marble shower! Everyone gets ${e.marbles}`,
        treasure: `${who} dug up ${e.marbles} marbles`,
        rockslide: `${MAP_WORDS[v.map].rockslide} ${who} slides back`,
        gust: `${MAP_WORDS[v.map].gust} swaps ${who} and ${other}`,
        gift: e.marbles > 0 ? `${who} gives ${e.marbles} ${e.marbles === 1 ? 'marble' : 'marbles'} to ${other}` : `${who} wants to give ${other} marbles, but has none`,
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

export function QuestPhone({ view, room, send, stream, disabled }: { view: unknown; room: RoomView; send: Send; stream?: StreamPort; disabled: boolean }) {
  const v = view as QuestView;
  const game = room.activity?.game;
  useEffect(() => {
    if (game && room.you) trackPlay('quest', `party:${room.code}:${game}`);
  }, [room.code, game, room.you]);

  const mine = v.you === null ? null : v.pieces[v.you]!;
  const host = room.you !== null && room.you === room.host;
  if (v.phase === 'pick') return <PickPhone v={v} room={room} send={send} disabled={disabled} />;
  if (v.library) return <LibraryPhone v={v} room={room} send={send} stream={stream} disabled={disabled} />;
  const playing = v.phase === 'minigame' && v.minigame && room.you !== null && v.minigame.players.includes(room.you);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <RoomPractice v={v} room={room} send={send} disabled={disabled} />
        <div className="flex items-center justify-between gap-3">
          <p className="font-heading text-lg font-bold">
            {v.phase === 'over' || v.phase === 'bonus' ? 'The end' : `Round ${v.round} of ${v.rounds}`}
            {v.double && v.phase !== 'over' && <span className="text-(--brand-accent) ml-2 text-sm">Double marbles</span>}
          </p>
          {mine && (
            <span className="flex items-center gap-3 text-lg font-semibold">
              <TeamChip p={mine} className="size-9" />
              <Marbles n={mine.marbles} />
              <Boxes n={mine.boxes} />
            </span>
          )}
        </div>
        {playing ? (
          <MinigamePhone v={v} room={room} send={send} stream={stream} disabled={disabled} />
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

/**
 * The room is practicing a minigame (Practice.tsx): the banner across the top of
 * every phone, full Quest's and The Library's, with End practice for anyone in the game or
 * the host. Nothing otherwise.
 */
export function RoomPractice({ v, room, send, disabled }: { v: QuestView; room: RoomView; send: Send; disabled: boolean }) {
  const mg = v.minigame;
  if (!mg?.practice) return null;
  const by = mg.practice === room.you ? 'You' : (v.pieces.flatMap((p) => p.players).find((q) => q.key === mg.practice)?.name ?? null);
  const canEnd = v.you !== null || (room.you !== null && room.you === room.host);
  return <PracticeBanner by={by} onEnd={canEnd ? () => act(send, { t: 'endPractice' }) : null} disabled={disabled} />;
}

/**
 * The room's stream for one minigame: what it sends goes tagged with its id (see
 * shared/quest/activity.ts), and it hears only its own.
 */
function useMinigameStream(stream: StreamPort | undefined, id: MinigameId): StreamPort | undefined {
  return useMemo(
    () =>
      stream && {
        send: (m) => stream.send({ mg: id, m }),
        listen: (fn) =>
          stream.listen((from, raw) => {
            const o = raw as { mg?: unknown; m?: unknown };
            if (o?.mg === id) fn(from, o.m);
          }),
      },
    [stream, id],
  );
}

export function MinigamePhone({ v, room, send, stream, disabled }: { v: QuestView; room: RoomView; send: Send; stream?: StreamPort; disabled: boolean }) {
  const mg = v.minigame!;
  const port = useMinigameStream(stream, mg.id);
  const Icon = minigameIcon(mg.id);
  const S = useMinigameScreens(mg.id);
  const people = Object.fromEntries(v.pieces.flatMap((p) => p.players.map((q) => [q.key, { name: q.name, picture: q.picture }])));
  const box = useRef<HTMLDivElement>(null);
  useOnScreen(box, !!S);
  return (
    <div ref={box}>
      <Panel title={mg.name} icon={<Icon className="text-primary size-5" />}>
        {S ? (
          <S.Phone view={mg.view} people={people} players={mg.players} you={room.you} send={(m) => act(send, { t: 'mg', m })} stream={port} disabled={disabled} />
        ) : (
          <p className="text-muted-foreground flex items-center gap-2">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Getting it ready…
          </p>
        )}
      </Panel>
    </div>
  );
}

/** How the lead TV speaks to the rules (`run` in MinigameProps), or undefined on any other page. */
function useRunner(room: RoomView, connected: boolean, send: Send | undefined): MinigameProps['run'] {
  const on = room.runner && connected && !!send;
  const latest = useRef(send);
  latest.current = send;
  return useMemo(() => (on ? (m: unknown) => latest.current?.({ t: 'run', m }) : undefined), [on]);
}

/** A minigame on the TV, once its screens are here. */
export function MinigameTv({ id, stream, ...props }: MinigameProps & { id: MinigameId }) {
  const S = useMinigameScreens(id);
  const port = useMinigameStream(stream, id);
  return S ? <S.Tv {...props} stream={port} /> : null;
}

/**
 * The phone's buzz, for whoever must choose: two short at 10 seconds, one long at 5. Only
 * on phones that can (Android; iPhones have no `navigator.vibrate`), and not when buzzing
 * is turned off (the games' haptics setting, on Waddles' page).
 */
function buzzCountdown(m: Mark) {
  if (m !== 10 && m !== 5) return;
  try {
    if (!loadHaptics() || typeof navigator.vibrate !== 'function' || !window.matchMedia('(pointer: coarse)').matches) return;
    navigator.vibrate(m === 10 ? [80, 60, 80] : 220);
  } catch {
    // Some browsers throw instead of ignoring it; a missed buzz doesn't matter.
  }
}

/**
 * A choice's time left on a phone, red and pulsing for the last 5 seconds. `act`: this phone
 * is the one that must choose, so it buzzes at 10 seconds and at 5 (the TV beeps).
 */
function Countdown({ ms, act = false }: { ms: number | null; act?: boolean }) {
  const left = useSecondsLeft(ms);
  useCountdownAlerts(useEndAt(act ? ms : null, ms), 'phone', buzzCountdown, PHONE_MARKS);
  if (left === null) return null;
  const close = left > 0 && left <= 5;
  return <span className={cn('tabular-nums', close ? 'text-destructive font-semibold motion-safe:animate-pulse' : 'text-muted-foreground')}>{left}s</span>;
}

/**
 * On your turn, while you choose: zooms the TV out to the whole map, and back in. Its words
 * say what a tap does next, and `role="status"` says what the TV shows to people who can't see it.
 */
function LookButton({ v, send, disabled }: { v: QuestView; send: Send; disabled: boolean }) {
  const wide = !!v.turn?.wide;
  return (
    <>
      <span role="status" className="sr-only">
        {wide ? 'The TV shows the whole map.' : ''}
      </span>
      <Button variant="outline" className="shrink-0 px-3" onClick={() => act(send, { t: 'look', wide: !wide })} disabled={disabled}>
        {wide ? <ZoomIn /> : <MapGlyph />} {wide ? 'Zoom back in' : 'See whole map'}
      </Button>
    </>
  );
}

export function PhaseCard({ v, room, send, disabled, host }: { v: QuestView; room: RoomView; send: Send; disabled: boolean; host: boolean }) {
  const t = v.turn;
  const turnName = t ? pieceName(v.pieces[t.piece], t.piece, v.you) : '';
  const myTurn = t !== null && t.piece === v.you;
  const rolling = myTurn && t.roller === room.you;
  const map = MAPS[v.map];
  const look = myTurn && choosingPhase(v.phase) ? <LookButton v={v} send={send} disabled={disabled} /> : undefined;

  switch (v.phase) {
    case 'round':
      return (
        <Panel>
          <p className="font-heading text-3xl font-bold">Round {v.round}</p>
          <p className="text-muted-foreground">{v.round === 1 ? 'Everyone goes in a random order.' : 'Last place goes first.'}</p>
        </Panel>
      );
    case 'roll':
      return (
        <Panel title={myTurn ? 'Your turn' : `${turnName}’s turn`} icon={<Dices className="text-primary size-5" />} action={look}>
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
          <Countdown ms={v.endsIn} act={rolling} />
        </Panel>
      );
    case 'fork': {
      const here = map.spaces[v.pieces[t!.piece]!.at]!;
      const words = MAP_WORDS[v.map];
      const MapIcon = words.icon;
      // On a map where the Box moves, how far it is down each way.
      const toBox = (i: 0 | 1) => {
        const to = here.next[i];
        if (!map.boxMoves || to === undefined) return null;
        const n = stepsFrom(map, to)[v.box.space]! + 1;
        return n < Infinity ? `The Box is ${n} ${n === 1 ? 'step' : 'steps'} away` : null;
      };
      // Each way's badge (its letter and color) matches the arrow on the TV.
      const said = (i: 0 | 1) => {
        const box = toBox(i);
        const name = words.ways ? `${words.ways[i]}, ${i === 0 ? 'shorter' : 'longer'}` : wayDirection(map, here.id, here.next[i]!);
        return `${wayLabel(i).letter}: ${name}${box ? `. ${box}` : ''}`;
      };
      const label = (i: 0 | 1) => {
        const box = toBox(i);
        let name: ReactNode;
        if (words.ways)
          name = (
            <>
              {words.ways[i]} <span className="opacity-80">({i === 0 ? 'shorter' : 'longer'})</span>
            </>
          );
        else {
          const dir = wayDirection(map, here.id, here.next[i]!);
          const Arrow = { up: ArrowUp, down: ArrowDown, left: ArrowLeft, right: ArrowRight }[dir];
          name = (
            <span className="inline-flex items-center gap-2">
              <Arrow /> {dir[0]!.toUpperCase() + dir.slice(1)}
            </span>
          );
        }
        return (
          <span className="flex w-full items-center gap-3 text-left">
            <WayBadge label={wayLabel(i)} className="size-10" />
            <span className="flex min-w-0 flex-col">
              <span className="whitespace-normal">{name}</span>
              {box && <span className="text-sm font-normal opacity-80">{box}</span>}
            </span>
          </span>
        );
      };
      return (
        <Panel title={myTurn ? 'Pick a way' : `${turnName} is picking a way`} icon={<MapIcon className="text-primary size-5" />} action={look}>
          {myTurn ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <Button size="lg" className="h-auto min-h-14 py-2" aria-label={said(0)} onClick={() => act(send, { t: 'way', i: 0 })} disabled={disabled}>
                {label(0)}
              </Button>
              <Button size="lg" variant="outline" className="h-auto min-h-14 py-2" aria-label={said(1)} onClick={() => act(send, { t: 'way', i: 1 })} disabled={disabled || here.next.length < 2}>
                {label(1)}
              </Button>
            </div>
          ) : (
            <p className="text-muted-foreground">Watch the TV.</p>
          )}
          <p className="text-muted-foreground text-sm">
            {t!.left} {t!.left === 1 ? 'step' : 'steps'} left.
          </p>
          <Countdown ms={v.endsIn} act={myTurn} />
        </Panel>
      );
    }
    case 'shop':
      return <Shop v={v} look={look} myTurn={myTurn} turnName={turnName} send={send} disabled={disabled} />;
    case 'box':
      return <BoxOffer v={v} look={look} myTurn={myTurn} rolling={rolling} turnName={turnName} send={send} disabled={disabled} />;
    case 'duel':
      return <DuelPick v={v} look={look} myTurn={myTurn} turnName={turnName} send={send} disabled={disabled} />;
    case 'moved':
      return (
        <Panel>
          <p className="text-muted-foreground">{myTurn ? 'Watch your piece on the TV.' : `${turnName} is moving. Watch the TV.`}</p>
        </Panel>
      );
    case 'faceoff': {
      const duel = v.duel;
      if (!duel) return null;
      const mine = room.you !== null && [duel.a, duel.b].some((i) => v.pieces[i]?.players.some((q) => q.key === room.you));
      return (
        <Panel title="A duel!" icon={<Swords className="text-primary size-5" />}>
          <p>{duelLine(v)}</p>
          <p className="text-muted-foreground">{mine ? 'Get ready: the wheel picks your minigame next.' : 'Watch the TV.'}</p>
        </Panel>
      );
    }
    case 'sides':
      return <TakingSidesCard v={v} />;
    case 'wheel':
      // The pick stays secret until the TV's wheel lands on it.
      return (
        <Panel title="Spinning the wheel…" icon={<PartyPopper className="text-primary size-5" />}>
          <p className="text-muted-foreground">Watch the TV: the wheel picks {v.duel ? 'the duel’s' : 'this round’s'} minigame.</p>
        </Panel>
      );
    case 'intro': {
      const mg = v.minigame!;
      const Icon = minigameIcon(mg.id);
      void loadMinigame(mg.id).catch(() => {});
      const ready = room.you !== null && mg.ready.includes(room.you);
      const playing = room.you !== null && mg.players.includes(room.you);
      const out = sitOutLine(v, room.you);
      const readyButton = (playing || host) && (
        <div className="flex flex-wrap gap-2">
          {host && (
            <Button size="lg" onClick={() => act(send, { t: 'start' })} disabled={disabled} autoFocus>
              <Play /> Start
            </Button>
          )}
          {playing && (
            <Button size="lg" variant={host ? 'outline' : 'default'} onClick={() => act(send, { t: 'ready' })} disabled={disabled || ready} autoFocus={!host}>
              {ready ? (
                <>
                  <Check /> Ready
                </>
              ) : (
                'I’m ready'
              )}
            </Button>
          )}
        </div>
      );
      const status = (
        <>
          {mg.ready.length} of {mg.players.length} ready{host && ' · start when you like'}
        </>
      );
      const help = <HowToPlay id={mg.id} sided={!!mg.sides} double={v.double} teams={v.settings.teams !== 'solo'} duel={v.duel?.stakes} />;
      const takeHost = room.canTakeHost && (
        // The host's phone has been away a while: someone else can take over and start it.
        <Button variant="outline" onClick={() => send({ t: 'take-host' })} disabled={disabled} className="self-start">
          <Crown /> {room.hostName ? `${room.hostName} is away. Take over as host` : 'Take over as host'}
        </Button>
      );
      return (
        <Panel title={`Next: ${mg.name}`} icon={<Icon className="text-primary size-5" />} action={help}>
          {v.duel && <p className="bg-muted rounded-lg px-3 py-2 font-medium">{duelLine(v)}</p>}
          {out && <p className="bg-muted rounded-lg px-3 py-2 font-medium">{out}</p>}
          {mg.sides ? <SidesCard v={v} you={room.you} /> : <p>{mg.how}</p>}
          <p className="text-muted-foreground text-sm">{mg.controls}</p>
          {readyButton}
          {playing && (
            <Button size="lg" variant="outline" onClick={() => act(send, { t: 'practice' })} disabled={disabled} className="self-start">
              <Dumbbell /> Practice
            </Button>
          )}
          <p className="text-muted-foreground text-sm" aria-live="polite">
            {status}
          </p>
          {takeHost}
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
          <p className="text-muted-foreground">{v.duel ? 'A duel is on. Watch the TV.' : (sitOutLine(v, room.you) ?? 'Watch the TV.')}</p>
        </Panel>
      );
    case 'practiced':
      return <PracticeResults v={v} you={room.you} />;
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

/** The pieces are taking sides on the TV: yours, once the TV has shown it. */
function TakingSidesCard({ v }: { v: QuestView }) {
  const end = useEndAt(v.endsIn, v);
  const now = useScreenNow(true, 250);
  const shown = end !== null && now >= end - SIDES_MS + SIDES_SHOWN_MS;
  const mine = v.you === null ? null : (v.split?.color[v.you] ?? null);
  return (
    <Panel title="Two sides!" icon={<PartyPopper className="text-primary size-5" />}>
      <div aria-live="polite" className="flex flex-col gap-3">
        {shown && mine ? (
          <p className="font-heading flex items-center gap-3 rounded-2xl px-4 py-3 text-xl font-bold text-white" style={{ background: SIDE_LOOK[mine].bg }}>
            <SideMark side={mine} className="size-6" /> {v.pieces[v.you!]!.players.length > 1 ? 'Your team is' : 'You’re'} on the {SIDE_LOOK[mine].word.toLowerCase()} side
          </p>
        ) : (
          <p className="text-muted-foreground">Watch the TV: the space you ended on picks your side.</p>
        )}
      </div>
    </Panel>
  );
}

/** The intro card of a minigame with two sides: what you are and do, and who's on each side. */
function SidesCard({ v, you }: { v: QuestView; you: string | null }) {
  const sides = introSides(v);
  const s = v.minigame?.sides;
  if (!sides || !s) return null;
  const mine = you === null ? null : s.a.includes(you) ? sides[0] : s.b.includes(you) ? sides[1] : null;
  // The same minigame for both sides, named by their colors: how it's played is what matters.
  const halves = canHalve(v.minigame!.id);
  return (
    <>
      {mine ? (
        <div className="rounded-2xl px-4 py-3 text-white" style={{ background: SIDE_LOOK[mine.color].bg }}>
          <p className="font-heading flex items-center gap-2 text-xl font-bold">
            <SideMark side={mine.color} /> {halves ? 'You’re on the' : mine.in.length === 1 ? (mine.role === 'Big Billy' ? 'You’re' : 'You’re the') : 'You’re one of the'} {halves ? mine.role.toLowerCase() : mine.role}
          </p>
          {!halves && <p>{mine.how}</p>}
        </div>
      ) : (
        !halves && <p>{v.minigame!.how}</p>
      )}
      {halves && <p>{v.minigame!.how}</p>}
      <ul className="flex flex-col gap-2" aria-label="The two sides">
        {sides.map((x) => (
          <li key={x.color} className="flex items-start gap-2">
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs text-white" style={{ background: SIDE_LOOK[x.color].bg }}>
              <SideMark side={x.color} />
            </span>
            <span className="min-w-0">
              <span className="font-semibold">{x.role}:</span> {andList(x.in.map((p) => p.name))}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Items({ v, mine, room, send, disabled }: { v: QuestView; mine: PieceView; room: RoomView; send: Send; disabled: boolean }) {
  const t = v.turn;
  const canUse = v.phase === 'roll' && t !== null && t.piece === v.you && !t.used && !t.rolled && room.you !== null;
  // The one picked this turn, still to roll with: tap it again to put it back.
  const picked = v.phase === 'roll' && t !== null && t.piece === v.you && room.you !== null && canPutBack(t) ? t.used : null;
  return (
    <Panel title="Power-ups" icon={<Gift className="text-primary size-5" />}>
      {picked && (
        <Button
          variant="outline"
          className="border-primary bg-primary/10 h-auto w-full flex-col items-start gap-0.5 py-2 text-left whitespace-normal ring-2 ring-primary"
          aria-pressed
          disabled={disabled}
          onClick={() => act(send, { t: 'unuse' })}
          aria-label={`${POWER_UPS[picked].name} picked. Tap to put it back`}
        >
          <span className="flex items-center gap-2 font-semibold">
            {ITEM_ICONS[picked]} {POWER_UPS[picked].name} <Check className="text-primary size-4" aria-hidden />
          </span>
          <span className="text-muted-foreground text-xs">Picked for this roll. Tap to put it back.</span>
        </Button>
      )}
      {mine.items.length === 0 ? (
        !picked && <p className="text-muted-foreground text-sm">None yet. Land on a Power-up space or stop at the Shop.</p>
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

function Shop({ v, look, myTurn, turnName, send, disabled }: { v: QuestView; look: ReactNode; myTurn: boolean; turnName: string; send: Send; disabled: boolean }) {
  const mine = v.you === null ? null : v.pieces[v.you]!;
  if (!myTurn || !mine)
    return (
      <Panel title={`${turnName} is at the Shop`} icon={<ShoppingBag className="text-primary size-5" />}>
        <p className="text-muted-foreground">Watch the TV.</p>
      </Panel>
    );
  const full = mine.items.length >= 3;
  return (
    <Panel title="The Shop" icon={<ShoppingBag className="text-primary size-5" />} action={look}>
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
      <Countdown ms={v.endsIn} act />
    </Panel>
  );
}

/** At the Box with the marbles for it: whoever's rolling buys it or skips it; everyone else watches. */
function BoxOffer({ v, look, myTurn, rolling, turnName, send, disabled }: { v: QuestView; look: ReactNode; myTurn: boolean; rolling: boolean; turnName: string; send: Send; disabled: boolean }) {
  const t = v.turn!;
  const p = v.pieces[t.piece]!;
  const price = v.box.price;
  const roller = p.players.find((q) => q.key === t.roller)?.name ?? 'Your teammate';
  if (!rolling)
    return (
      <Panel title={myTurn ? 'The Box!' : `${turnName} can buy the Box`} icon={<BoxGlyph className="size-6" />} action={look}>
        <p className="text-muted-foreground">{myTurn ? `${roller} decides whether to buy it.` : 'Watch the TV.'}</p>
        <Countdown ms={v.endsIn} />
      </Panel>
    );
  return (
    <Panel title="The Box!" icon={<BoxGlyph className="size-6" />} action={look}>
      <div className="flex items-center gap-4">
        <BoxGlyph className="size-20 shrink-0" />
        <p>
          Buy the Box for <Marbles n={price} className="font-semibold" />? You have <Marbles n={p.marbles} className="font-semibold" />, so{' '}
          <Marbles n={p.marbles - price} className="font-semibold" /> left after.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button size="lg" onClick={() => act(send, { t: 'box', buy: true })} disabled={disabled} autoFocus>
          Buy the Box ({price} marbles)
        </Button>
        <Button size="lg" variant="outline" onClick={() => act(send, { t: 'box', buy: false })} disabled={disabled}>
          <SkipForward /> Skip
        </Button>
      </div>
      <p className="text-muted-foreground text-sm">
        {t.left > 0 ? `Then ${t.left} ${t.left === 1 ? 'step' : 'steps'} more. ` : ''}Time’s up buys it.
      </p>
      <Countdown ms={v.endsIn} act />
    </Panel>
  );
}

function DuelPick({ v, look, myTurn, turnName, send, disabled }: { v: QuestView; look: ReactNode; myTurn: boolean; turnName: string; send: Send; disabled: boolean }) {
  const [stakes, setStakes] = useState<'marbles' | 'box'>('marbles');
  if (!myTurn)
    return (
      <Panel title={`${turnName} is calling a duel`} icon={<Swords className="text-primary size-5" />}>
        <p className="text-muted-foreground">Will it be you?</p>
      </Panel>
    );
  const me = v.pieces[v.you!]!;
  return (
    <Panel title="Duel!" icon={<Swords className="text-primary size-5" />} action={look}>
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
                <TeamChip p={p} className="size-10" />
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
      <Countdown ms={v.endsIn} act />
    </Panel>
  );
}

function Payout({ v, big }: { v: QuestView; big?: boolean }) {
  const pay = v.payout;
  if (!pay) return null;
  const won = sideWon(v);
  return (
    <Panel title={pay.double ? 'Double marbles!' : 'Marbles won'} icon={<Trophy className="text-primary size-5" />} className={big ? 'border-white/15 bg-white/10 text-3xl' : undefined}>
      {won && (
        <p className="flex items-center gap-2 self-start rounded-full px-3 py-1 font-bold text-white" style={{ background: SIDE_LOOK[won].bg }}>
          <SideMark side={won} /> {sideWins(won)}
        </p>
      )}
      {pay.places.length === 0 ? (
        <p>No minigame this time.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {pay.places.flatMap((tie, place) =>
            tie.map((i) => (
              <li key={i} className={cn('flex items-center gap-3 rounded-2xl px-3 py-2', place === 0 ? 'bg-(--brand-accent)/25 font-bold' : 'bg-muted/50')}>
                <span className="w-6 tabular-nums">{place + 1 + pay.places.slice(0, place).reduce((n, t) => n + t.length - 1, 0)}</span>
                <TeamChip p={v.pieces[i]!} className={big ? 'size-14' : 'size-9'} />
                <span className="min-w-0 flex-1 truncate">{pieceName(v.pieces[i], i, big ? null : v.you)}</span>
                <span className="font-semibold tabular-nums">+{pay.earned[i]}</span>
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
    </Panel>
  );
}

/**
 * The TV's standings: the counts as the board has shown them (`usePlayback`), in the order
 * and places those counts give, so they never run ahead of the board. During a payout the
 * marbles tick up as each one lands in its purse (the same plan as the moment's), and once
 * the last has landed the rows slide to their new order.
 */
function TvStandings({ v, counts, payout }: { v: QuestView; counts: Playback['counts']; payout: { plan: PayoutPlan; since: number; earned: number[] } | null }) {
  const shown = v.pieces.map((p, i) => ({ marbles: counts[i]?.marbles ?? p.marbles, boxes: counts[i]?.boxes ?? p.boxes }));
  const after = shown.map((c) => c.marbles);
  const pay = useTimed(
    (t) => (payout ? { marbles: payoutTotals(payout.plan, after, payout.earned, t), settled: t >= payout.plan.settle } : null),
    payout ? payout.plan.settle + 0.05 : 0,
    payout?.since,
  );
  if (!pay) return <Standings v={v} big tv counts={shown} rank={shown} />;
  const ticking = shown.map((c, i) => ({ ...c, marbles: pay.marbles[i] ?? c.marbles }));
  const before = payout ? shown.map((c, i) => ({ ...c, marbles: payoutTotals(payout.plan, after, payout.earned, 0)[i]! })) : shown;
  return <Standings v={v} big tv counts={ticking} rank={pay.settled ? ticking : before} />;
}

/**
 * Everyone's place, Boxes and marbles. `counts` are the numbers to show (the TV's lag the
 * game's) and `rank` the ones to order by (by default the game's places); rows slide to a
 * new order rather than jump.
 */
function Standings({ v, big, tv, counts, rank }: { v: QuestView; big?: boolean; tv?: boolean; counts?: Playback['counts']; rank?: Playback['counts'] }) {
  const ranked = rank && rank.length === v.pieces.length ? standingsOf(rank) : null;
  const list = (ranked ? ranked.order : v.pieces.map((_, i) => i).sort((a, b) => v.pieces[a]!.place - v.pieces[b]!.place)).map((i) => ({ p: v.pieces[i]!, i, place: ranked ? ranked.place[i]! : v.pieces[i]!.place }));
  const ol = useRef<HTMLOListElement>(null);
  useSlide(ol);
  // On the TV the name has the row's whole width over the counts, so "Bartholomew" fits on
  // one line in the narrow column; a full board (7 or 8 pieces) packs the rows a little.
  const packed = tv && v.pieces.length > 6;
  return (
    <ol ref={ol} className={cn('flex flex-col', big ? (packed ? 'gap-1.5' : 'gap-2') : 'gap-1.5')} aria-label="Standings">
      {list.map(({ p, i, place }) =>
        tv ? (
          <li
            key={i}
            data-slide={i}
            className={cn(
              'grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-1.5 rounded-2xl bg-white/10 px-1.5 text-lg leading-tight',
              packed ? 'py-1' : 'py-1.5',
              v.turn?.piece === i && 'ring-2 ring-(--brand-accent)',
              !p.players.length && 'opacity-60',
            )}
          >
            <span className="row-span-2 w-4 text-center font-bold tabular-nums">{place}</span>
            <TeamChip p={p} className="row-span-2 size-9" />
            <span className={cn('col-span-2 line-clamp-2 font-semibold break-words', p.players.length > 1 && (packed ? 'text-sm leading-tight' : 'text-base leading-snug'))}>{pieceName(p, i, null)}</span>
            <span className="flex min-w-0 items-center gap-2">
              <Bump n={counts?.[i]?.marbles ?? p.marbles}>
                <Marbles n={counts?.[i]?.marbles ?? p.marbles} className="text-base" />
              </Bump>
              {p.items.length > 0 && (
                <span className="flex min-w-0 gap-0.5" aria-label={`${p.items.length} power-ups`}>
                  {p.items.map((id, k) => (
                    <PowerUpIcon key={k} id={id} className="h-5 w-auto" />
                  ))}
                </span>
              )}
            </span>
            <Bump n={counts?.[i]?.boxes ?? p.boxes}>
              <Boxes n={counts?.[i]?.boxes ?? p.boxes} className="text-xl font-bold" />
            </Bump>
          </li>
        ) : (
          <li
            key={i}
            data-slide={i}
            className={cn('flex items-center gap-3 rounded-2xl bg-muted/50 px-3 py-1.5', v.turn?.piece === i && 'ring-2 ring-(--brand-accent)', !p.players.length && 'opacity-60')}
          >
            <span className="w-5 text-center font-bold tabular-nums">{place}</span>
            <TeamChip p={p} className="size-9" />
            <span className="min-w-0 flex-1 truncate font-semibold">{pieceName(p, i, v.you)}</span>
            <Bump n={p.marbles}>
              <Marbles n={p.marbles} className="text-sm" />
            </Bump>
            <Bump n={counts?.[i]?.boxes ?? p.boxes}>
              <Boxes n={counts?.[i]?.boxes ?? p.boxes} className="font-bold" />
            </Bump>
          </li>
        ),
      )}
      {v.waiting.length > 0 && (
        <li className="text-muted-foreground flex items-center gap-2 px-3 text-sm">
          <Users className="size-4" /> {v.waiting.length} joining next round
        </li>
      )}
    </ol>
  );
}

/**
 * Slides each row (`data-slide`, a key) from where it was to where it is now when the list's
 * order changes, instead of jumping. People who reduce motion see them jump.
 */
function useSlide(list: RefObject<HTMLElement | null>) {
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const row of el.querySelectorAll<HTMLElement>('[data-slide]')) {
      const k = row.dataset.slide!;
      const top = row.offsetTop;
      const was = tops.current.get(k);
      tops.current.set(k, top);
      if (was === undefined || was === top || still || typeof row.animate !== 'function') continue;
      // The one going up passes over the one going down, which dims as they cross.
      const up = was > top;
      row.animate(
        [
          { transform: `translateY(${was - top}px)`, zIndex: up ? 1 : 0, opacity: 1 },
          { opacity: up ? 1 : 0.3, offset: 0.45 },
          { transform: 'none', zIndex: up ? 1 : 0, opacity: 1 },
        ],
        { duration: SLIDE_MS, easing: 'cubic-bezier(0.3, 0.9, 0.3, 1)' },
      );
    }
  });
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

/** The die, big, for the turn being played: tumbling through faces, then landing on its roll. */
function BigDie({ die }: { die: NonNullable<Playback['die']> }) {
  const e = die.event;
  const pick = (): DieFace => {
    const d6 = () => 1 + Math.floor(Math.random() * 6);
    if (e.die === 'double') return [d6(), d6()];
    if (e.die === 'steady') return 1 + Math.floor(Math.random() * 3);
    if (e.die === 'gamble') return Math.random() < 0.5 ? 0 : 10;
    return d6();
  };
  const [face, setFace] = useState<DieFace>(pick);
  useEffect(() => {
    if (!die.rolling) return;
    const id = setInterval(() => !screensHeld() && setFace(pick()), 110);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [die.rolling, e.n]);
  const landed: DieFace = e.die === 'double' ? [e.roll[0]!, e.roll[1]!] : e.roll[0]!;
  const total = e.roll.reduce((a, b) => a + b, 0);
  return (
    <div className="flex items-center gap-5" aria-live="polite">
      <div key={die.rolling ? 'rolling' : 'landed'} className={die.rolling ? '' : 'quest-tv-land'}>
        <Die kind={e.die} face={die.rolling ? face : landed} rolling={die.rolling} className={cn('drop-shadow-[0_10px_18px_rgb(0_0_0/0.45)]', e.die === 'double' ? 'h-40 w-auto' : 'size-40')} />
      </div>
      {!die.rolling && (
        <span className="quest-glass font-heading quest-tv-land rounded-3xl px-6 py-2 text-7xl font-bold tabular-nums">
          {e.roll.length > 1 ? `= ${total}` : total}
        </span>
      )}
      {!die.rolling && <span className="sr-only">Rolled {total}</span>}
    </div>
  );
}

/** What just happened, big, over the bottom of the board. */
/**
 * Landed on a duel: the TV says so at once, big, while they pick a rival on their phone:
 * who called it, everyone they could pick and what each has to lose (a Shield turns one down).
 */
function TvDuelPick({ v, piece, counts }: { v: QuestView; piece: number; counts: Playback['counts'] }) {
  const me = v.pieces[piece]!;
  const rivals = v.pieces.map((p, i) => ({ p, i })).filter(({ i }) => i !== piece);
  const purse = (i: number) => counts?.[i] ?? v.pieces[i]!;
  return (
    <section className="quest-toast pointer-events-none absolute inset-x-0 top-1/2 mx-auto flex w-fit max-w-[92%] -translate-y-1/2 flex-col items-center gap-5 rounded-[2.5rem] bg-slate-950/88 px-12 py-8 text-white shadow-2xl ring-4 ring-(--brand-accent)/70" aria-label={`${pieceName(me, piece)} landed on a duel`}>
      <div className="flex items-center gap-6">
        <TeamChip p={me} className="size-24" />
        <div>
          <h2 className="font-heading flex items-center gap-4 text-7xl font-bold tracking-tight text-(--brand-accent)">
            <Swords className="quest-pop size-16" aria-hidden /> Duel!
          </h2>
          <p className="mt-1 text-3xl">{pieceName(me, piece)} is picking a rival…</p>
        </div>
      </div>
      <ul className="flex flex-wrap justify-center gap-3">
        {rivals.map(({ p, i }) => (
          <li key={i} className="flex items-center gap-3 rounded-2xl bg-white/10 py-2 pr-5 pl-2">
            <TeamChip p={p} className="size-14" />
            <span className="flex flex-col leading-tight">
              <span className="max-w-[12rem] truncate text-2xl font-semibold">{pieceName(p, i)}</span>
              <span className="flex items-center gap-3 text-xl opacity-90">
                <Marbles n={purse(i).marbles} />
                {purse(i).boxes > 0 && (
                  <span className="flex items-center gap-1">
                    <BoxGlyph className="size-6" /> {purse(i).boxes}
                  </span>
                )}
                {p.items.includes('shield') && <PowerUpIcon id="shield" className="h-7 w-auto" />}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xl opacity-75">Up to {DUEL_MARBLES} marbles, or a Box if both have one</p>
    </section>
  );
}

/** On a card that can cover the goat and its count (the Shop, the Box): the steps it walks on with after. */
function ThenSteps({ left, className }: { left: number; className?: string }) {
  return left > 0 ? (
    <p className={cn('text-(--brand-accent) font-bold', className)}>
      Then {left} {left === 1 ? 'step' : 'steps'} more
    </p>
  ) : null;
}

/**
 * The Shop on the TV while someone's in it: who's shopping and their marbles, what's for sale
 * and what it costs (dimmed when they can't afford it), and their pockets filling as they buy.
 */
function TvShop({ v, piece, marbles, left }: { v: QuestView; piece: number; marbles: number; left: number }) {
  const p = v.pieces[piece]!;
  const full = p.items.length >= MAX_POWER_UPS;
  return (
    <section className="quest-glass quest-toast flex w-[34rem] flex-col gap-4 rounded-[2rem] p-6 text-white shadow-2xl" aria-label={`${pieceName(p, piece)} is at the Shop`}>
      <header className="flex items-center gap-4">
        <ShoppingBag className="text-(--brand-accent) size-12 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-4xl leading-tight font-bold">The Shop</h2>
          <p className="truncate text-xl opacity-85">{pieceName(p, piece)} is shopping</p>
          <ThenSteps left={left} className="text-xl" />
        </div>
        <TeamChip p={p} className="size-16" />
      </header>
      <p className="flex items-center justify-between rounded-2xl bg-black/25 px-4 py-2 text-2xl">
        <span>To spend</span>
        <Marbles n={marbles} className="font-bold" />
      </p>
      <ul className="flex flex-col gap-2">
        {POWER_UP_IDS.map((id) => {
          const can = !full && marbles >= v.prices[id];
          return (
            <li key={id} className={cn('flex items-center gap-4 rounded-2xl bg-white/8 px-4 py-2.5 transition-opacity', !can && 'opacity-45')}>
              <PowerUpIcon id={id} className="size-14 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-2xl font-semibold">{POWER_UPS[id].name}</span>
                <span className="block text-lg opacity-80">{POWER_UPS[id].does}</span>
              </span>
              <Marbles n={v.prices[id]} className="text-2xl font-bold" />
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-3">
        <span className="text-xl opacity-85">Pockets</span>
        {Array.from({ length: MAX_POWER_UPS }, (_, i) => {
          const id = p.items[i];
          return (
            <span key={i} className={cn('flex size-16 items-center justify-center rounded-2xl', id ? 'bg-white/15' : 'border-2 border-dashed border-white/30')}>
              {id && <PowerUpIcon key={`${id}-${i}`} id={id} className="quest-pop size-12" />}
            </span>
          );
        })}
        {full && <span className="text-lg opacity-85">Full</span>}
      </div>
    </section>
  );
}

/** The TV has played a goat's way to `space`, and is showing nothing else: its die has landed, it's standing there, no toast. */
const arrived = (play: Playback, piece: number, space: number) =>
  !play.die?.rolling && play.hopping === null && !play.showing && play.at[piece]?.to === space && play.at[piece]!.t >= 1;

/**
 * The Box offered, on the TV, while whoever's rolling decides on their phone: who, what it
 * costs, what they have and what they'd have left, so the room sees the moment. A strip
 * across the bottom of the board, or across the top when the Box is low on the map, so the
 * camera's view of the goat on the Box's space stays clear.
 */
function TvBoxOffer({ v, piece, marbles, left }: { v: QuestView; piece: number; marbles: number; left: number }) {
  const p = v.pieces[piece]!;
  const price = v.box.price;
  const roller = p.players.length > 1 ? p.players.find((q) => q.key === p.roller) : undefined;
  const name = pieceName(p, piece);
  const low = (MAPS[v.map].spaces[v.box.space]?.y ?? 0) > MAP_H * 0.75;
  return (
    <section
      className={cn(
        'quest-glass quest-toast absolute inset-x-0 mx-auto flex w-fit max-w-[94%] items-center gap-6 rounded-[2rem] py-4 pr-8 pl-5 text-white shadow-2xl ring-4 ring-(--brand-accent)/60',
        low ? 'top-24' : 'bottom-6',
      )}
      aria-label={`${name} can buy the Box`}
    >
      <BoxGlyph className="quest-pop size-24 shrink-0 drop-shadow-lg" />
      <div className="min-w-0">
        <h2 className="font-heading flex items-center gap-3 text-5xl leading-tight font-bold">
          <TeamChip p={p} className="size-14" /> {name}: buy the Box?
        </h2>
        <p className="mt-1 text-2xl opacity-85">{roller ? `${roller.name} decides on their phone.` : 'Buy it or skip it on the phone.'} Time’s up buys it.</p>
        <ThenSteps left={left} className="text-2xl" />
      </div>
      <dl className="flex shrink-0 gap-2 text-2xl">
        {(
          [
            ['It costs', price, true],
            ['Has', marbles, true],
            ['Left after', Math.max(0, marbles - price), false],
          ] as const
        ).map(([label, n, bold]) => (
          <div key={label} className="flex flex-col items-center rounded-2xl bg-black/25 px-4 py-2">
            <dt className="text-lg opacity-80">{label}</dt>
            <dd>
              <Marbles n={n} className={bold ? 'font-bold' : undefined} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Toast({ e, v }: { e: QuestEvent; v: QuestView }) {
  const line = eventLine(e, v);
  if (!line) return null;
  // A delivery is the Box's news, not the buyer's: no goat on it.
  const p = e.t === 'deliver' ? undefined : v.pieces[e.piece];
  const good = (e.t === 'space' && e.marbles > 0) || (e.t === 'box' && e.bought) || e.t === 'item' || (e.t === 'surprise' && e.card !== 'rockslide') || e.t === 'deliver';
  const big = e.t === 'box' && e.bought;
  if (big && p) return null;
  // ShieldCard has the whole TV.
  if (e.t === 'duel' && e.outcome === 'shield') return null;
  return (
    <div
      key={e.n}
      className={cn(
        'quest-toast absolute inset-x-0 mx-auto flex w-fit max-w-[92%] items-center gap-5 rounded-[2rem] px-8 py-4 text-white shadow-2xl',
        big ? 'top-1/2 -translate-y-1/2 bg-amber-600/95 py-8 text-6xl' : 'bottom-6 text-4xl',
        !big && (good ? 'bg-emerald-700/90' : e.t === 'duel' || (e.t === 'box' && e.skipped) ? 'bg-slate-900/90' : 'bg-rose-800/90'),
      )}
    >
      {p && <TeamChip p={p} className={big ? 'size-24' : 'size-16'} />}
      {(e.t === 'box' || e.t === 'deliver') && <BoxGlyph className={big ? 'size-28' : 'size-14'} />}
      {e.t === 'space' && e.marbles > 0 && <Marbles n={e.marbles} className="text-5xl" />}
      {e.t === 'item' && <span className="text-(--brand-accent)">{ITEM_ICONS[e.item]}</span>}
      {e.t === 'duel' && <Swords className="size-12" />}
      <span className="font-heading font-bold text-balance">{line}</span>
    </div>
  );
}

/** The sound a phase opens with, played as `key` changes. A duel landed on waits for the goat to get there (`there`), like its card. */
export function phaseSound(phase: Phase, there: boolean): { key: string; cue: Cue | null } {
  if (phase === 'duel' && !there) return { key: 'duel-coming', cue: null };
  const cues: Partial<Record<Phase, Cue>> = { practiced: 'payout', sides: 'surprise', over: 'win', intro: 'go', faceoff: 'duel', duel: 'duel' };
  return { key: phase, cue: cues[phase] ?? null };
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

/** When the view's countdown ends on the screens' clock (null with none), fresh with each view. */
function useEndAt(ms: number | null, view: unknown): number | null {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (ms === null ? null : screenNow() + ms), [ms, view]);
}

export function QuestTv({ view, room, connected, corner, send, stream }: { view: unknown; room: RoomView; connected: boolean; corner: ReactNode; send?: Send; stream?: StreamPort }) {
  const v = view as QuestView;
  // The lead TV runs a minigame that runs on the TV, and tells the rules what happened.
  const run = useRunner(room, connected, send);
  const full = useFullscreen();
  const sound = useSound();
  const play = usePlayback(v, sound.play);
  const t = v.turn;
  const people = Object.fromEntries(v.pieces.flatMap((p) => p.players.map((q) => [q.key, { name: q.name, picture: q.picture }])));
  const mg = v.minigame;

  // The rules know where a roll ends as it's rolled: nothing says so until the TV has shown the goat getting there.
  const there = !!t && arrived(play, t.piece, v.pieces[t.piece]!.at);

  useCueOn(`${v.round}-${v.phase === 'round'}`, v.phase === 'round' ? 'round' : null, sound.play);
  useCueOn(`${v.round}-${v.turnAt}-${t?.piece ?? -1}`, t && v.phase === 'roll' ? 'turn' : null, sound.play);
  // The payout clinks as each marble lands (moments/Payout.tsx).
  const phaseCue = phaseSound(v.phase, there);
  useCueOn(phaseCue.key, phaseCue.cue, sound.play);
  // Quick Draw: GO, and each tap as it lands.
  const draw = mg?.id === 'quickdraw' && v.phase === 'minigame' ? (mg.view as { phase?: string; taps?: unknown[] } | null) : null;
  useCueOn(`draw-${draw?.phase ?? ''}`, draw?.phase === 'go' ? 'go' : null, sound.play);
  useCueOn(`draw-taps-${draw?.taps?.length ?? 0}`, draw?.taps?.length ? 'land' : null, sound.play);
  // A choice someone's phone is waiting on (not a goat nobody holds): alerts at 10 seconds, each of the last 5, and 0.
  const choosing = (v.phase === 'roll' || v.phase === 'fork' || v.phase === 'shop' || v.phase === 'box' || v.phase === 'duel') && !!t && !!v.pieces[t.piece]?.players.length;
  useCountdownAlerts(useEndAt(choosing ? v.endsIn : null, v), `${v.round}-${v.turnAt}-${v.phase}-${t?.left ?? ''}`, playCountdown, MARKS, soundAhead);

  // A team as the big moments show it: its piece in its color, and its name.
  const who = (i: number): Who => ({ name: pieceName(v.pieces[i], i), token: v.pieces[i]?.token ?? null, color: colorOf(v.pieces[i]) });
  const pieceOfKey = (k: string) => v.pieces.findIndex((p) => p.players.some((q) => q.key === k));
  // The payout: who gets what, when each marble lands, and when it started, shared by the
  // moment's purses and the standings beside it so they tick up together.
  const pay = v.phase === 'payout' ? v.payout : null;
  const payRows = useMemo(() => {
    if (!pay) return null;
    let place = 1;
    const rows: PayoutRow[] = [];
    for (const group of pay.places) {
      for (const i of group) rows.push({ key: String(i), ...who(i), place, marbles: pay.earned[i] ?? 0, double: pay.double });
      place += group.length;
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.round, JSON.stringify(pay), JSON.stringify(v.pieces.map((p) => [p.token, p.color, p.players.map((q) => q.name)]))]);
  const payPlan = useMemo(() => (payRows ? payoutPlan(payRows) : null), [payRows]);
  const paySince = useMemo(() => (pay ? performance.now() : 0), [pay ? v.round : null]); // eslint-disable-line react-hooks/exhaustive-deps
  const payout = pay && payRows && payPlan ? { rows: payRows, plan: payPlan, since: paySince, earned: pay.earned } : null;

  if (v.phase === 'pick')
    return (
      <main className="quest-tv relative h-svh w-full overflow-hidden text-white">
        <MomentScene.Provider value={v.map}>
          <Picking
            teams={v.pieces.map((p, i) => ({
              key: p.players[0]?.key ?? `team-${i}`,
              token: p.token,
              color: p.color ? colorFor(p.color).hex : null,
              colorName: p.color ? colorFor(p.color).name : null,
              people: p.players.map((q) => ({ key: q.key, name: q.name, picture: q.picture })),
            }))}
            waiting={v.waiting.map((w) => ({ key: w.key, name: w.name, picture: w.picture }))}
            size={v.pick?.size ?? 1}
            ready={!!v.pick?.ready}
            outfit={MAP_WORDS[v.map].outfit}
            canMake={v.pieces.length < MAX_PIECES}
            code={room.code}
            joinAt={location.host}
            host={room.host}
            tools={
              <span className="flex items-center">
                <TvSoundButton sound={sound} className="text-white hover:bg-white/10 hover:text-white" />
                <Button variant="ghost" size="icon" aria-label={full.on ? 'Leave full screen' : 'Full screen'} onClick={full.toggle} className={cn('text-white hover:bg-white/10', !full.can && 'hidden')}>
                  <Maximize />
                </Button>
              </span>
            }
          />
        </MomentScene.Provider>
        {!connected && (
          <p className="absolute bottom-4 left-4 z-30 flex items-center gap-2 rounded-full bg-black/50 px-4 py-2 text-lg">
            <WifiOff className="size-5" /> Reconnecting…
          </p>
        )}
      </main>
    );

  if (v.library) return <LibraryTv v={v} connected={connected} corner={corner} run={run} stream={stream} sound={sound} full={full} />;
  // The big moments fill the whole TV; the minigame itself sits beside the standings.
  let moment: ReactNode = null;
  let over: ReactNode = null;
  if (v.phase === 'round') moment = <RoundCard key={`round-${v.round}`} round={v.round} rounds={v.rounds} double={v.double} />;
  else if (v.phase === 'sides' && v.split) moment = <TakingSides key={`sides-${v.round}`} split={v.split} who={v.pieces.map((_, i) => who(i))} endsIn={v.endsIn} />;
  else if (v.phase === 'wheel' && v.wheel) moment = <MomentWheel key={`wheel-${v.round}-${v.wheel.slices.map((s) => s.id).join()}-${v.wheel.land}`} wheel={v.wheel} />;
  else if (v.phase === 'faceoff' && v.duel)
    moment = <DuelCard key={`duel-${v.round}-${v.turnAt}`} a={who(v.duel.a)} b={who(v.duel.b)} stakes={v.duel.stakes} />;
  else if (v.phase === 'intro' && mg) {
    const Icon = minigameIcon(mg.id);
    void loadMinigame(mg.id).catch(() => {});
    moment = (
      <MinigameIntro
        key={`intro-${v.round}`}
        name={mg.name}
        how={mg.how}
        controls={mg.controls}
        icon={<Icon className="size-full" />}
        ready={mg.players.map((k) => {
          const i = pieceOfKey(k);
          return { name: people[k]?.name ?? '', picture: people[k]?.picture ?? null, color: i >= 0 ? colorOf(v.pieces[i]) : undefined, ready: mg.ready.includes(k) };
        })}
        lines={howToLines(gameFor(mg.id, !!mg.sides), { double: v.double, teams: v.settings.teams !== 'solo', duel: v.duel?.stakes })}
        label={v.duel ? `Duel · for ${v.duel.stakes === 'box' ? 'a Box' : `${DUEL_MARBLES} marbles`}` : undefined}
        sides={introSides(v)}
        teams={
          mg.out.length
            ? v.pieces
                .filter((p) => p.players.length)
                .map((p) => ({
                  token: p.token,
                  color: colorOf(p),
                  in: p.players.filter((q) => mg.players.includes(q.key)).map((q) => ({ name: q.name, picture: q.picture, color: colorOf(p), ready: mg.ready.includes(q.key) })),
                  out: p.players.filter((q) => mg.out.includes(q.key)).map((q) => ({ name: q.name, picture: q.picture })),
                }))
            : undefined
        }
      />
    );
  } else if (v.phase === 'minigame' && mg) {
    over = (
      <div className="quest-card absolute inset-0 overflow-hidden rounded-[2rem] bg-slate-950/92 text-white">
        {v.duel && (
          <div className="absolute inset-x-0 top-4 z-10 flex items-center justify-center gap-6 text-4xl font-bold">
            <DuelFace v={v} piece={v.duel.a} keys={mg.players} />
            <span className="font-heading">{pieceName(v.pieces[v.duel.a], v.duel.a)}</span>
            <Swords className="text-(--brand-accent) size-12" />
            <span className="font-heading">{pieceName(v.pieces[v.duel.b], v.duel.b)}</span>
            <DuelFace v={v} piece={v.duel.b} keys={mg.players} />
            {!mg.practice && <span className="text-2xl opacity-80">for {v.duel.stakes === 'box' ? 'a Box' : `${DUEL_MARBLES} marbles`}</span>}
          </div>
        )}
        <MinigameTv id={mg.id} view={mg.view} people={people} players={mg.players} you={null} send={() => {}} run={run} stream={stream} disabled colors={Object.fromEntries(mg.players.map((k) => [k, colorOf(v.pieces[pieceOfKey(k)])]))} />
      </div>
    );
  } else if (v.phase === 'practiced' && v.last) {
    // A practice run's places, where the minigame was: nothing's paid, so no payout.
    over = <TvResults v={v} className="mt-0 h-full max-w-none bg-[#1b0f36]/95" />;
  } else if (v.phase === 'payout' && payout) {
    moment = <PayoutMoment key={`payout-${v.round}`} rows={payout.rows} plan={payout.plan} since={payout.since} won={sideWon(v)} beside />;
  } else if (v.phase === 'bonus' || v.phase === 'over') {
    // One card from the bonus Boxes to the winner, so it doesn't start over between them.
    const rows: StandingRow[] = v.pieces.map((p, i) => ({ key: String(i), ...who(i), boxes: p.boxes, marbles: p.marbles, boxesBefore: p.boxes - v.bonus.filter((b) => b.pieces.includes(i)).length }));
    const bonus: BonusAward[] = v.bonus.flatMap((b) => b.pieces.map((i) => ({ title: b.title, ...who(i) })));
    moment = <FinalStandings key="final" rows={rows} bonus={bonus} />;
  }

  let status: ReactNode = null;
  if (t && (v.phase === 'roll' || v.phase === 'fork' || v.phase === 'shop' || v.phase === 'box' || v.phase === 'duel' || v.phase === 'moved')) {
    const who = pieceName(v.pieces[t.piece], t.piece);
    const roller = people[t.roller ?? '']?.name;
    const team = v.pieces[t.piece]!.players.length > 1;
    status = (
      <span className="flex min-w-0 items-center justify-end gap-3">
        <TeamChip p={v.pieces[t.piece]!} className="size-12" />
        {team && roller && <Face name={roller} picture={people[t.roller ?? '']?.picture ?? null} color={colorOf(v.pieces[t.piece])} className="-ml-5 size-9 self-end" />}
        <span className="truncate">
          {v.phase === 'roll'
            ? `${team && roller ? roller : who}: roll on your phone`
            : !there
              ? who
              : v.phase === 'fork'
              ? `${who}: ${MAP_WORDS[v.map].picking}`
              : v.phase === 'shop'
                ? `${who} is shopping`
                : v.phase === 'box'
                  ? `${team && roller ? roller : who}: buy the Box for ${v.box.price} marbles?`
                : v.phase === 'duel'
                  ? `${who} is picking a rival…`
                  : who}
        </span>
      </span>
    );
  }
  const boardLive = !moment;
  // They asked for the whole map: the turn's ribbon, the Shop, the Box offer and the duel's pick get out of its way (the header still says what's on).
  const wide = wideNow(v, play);
  const boxNow = play.showing?.t === 'box' && play.showing.bought ? play.showing : null;
  if (boardLive && boxNow)
    moment = (
      <BoxBought key={`box-${boxNow.n}`} {...who(boxNow.piece)} boxes={play.counts?.[boxNow.piece]?.boxes ?? v.pieces[boxNow.piece]!.boxes}>
        <BoxReveal className="w-[24rem]" />
      </BoxBought>
    );
  const blocked = play.showing?.t === 'duel' && play.showing.outcome === 'shield' ? play.showing : null;
  if (boardLive && blocked)
    moment = (
      <ShieldCard key={`shield-${blocked.n}`} a={who(blocked.piece)} b={who(blocked.other)}>
        <PowerUpIcon id="shield" className="h-[17rem] w-auto" />
      </ShieldCard>
    );

  return (
    <main className="quest-tv relative h-svh w-full overflow-hidden text-white">
      {/* The board fills the TV; the map keeps its right edge clear for the standings. */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="relative aspect-[16/9] max-h-full w-full">
          <Board v={v} play={play} />
        </div>
      </div>

      <header className="absolute top-4 left-4 right-[max(calc(17%+1rem),16.5rem)] flex items-center gap-3 text-3xl">
        {mg?.practice && <TvPracticeBanner name={mg.name} className="h-12 flex-1" />}
        {!mg?.practice && (
          <span className="quest-glass font-heading shrink-0 rounded-full px-6 py-2 font-bold">
            Round {v.round} <span className="opacity-70">of {v.rounds}</span>
          </span>
        )}
        {v.double && !mg?.practice && <span className="quest-glass text-(--brand-accent) shrink-0 rounded-full px-5 py-2 font-semibold">Double marbles</span>}
        {status && <span className="quest-glass flex min-w-0 items-center rounded-full py-1.5 pr-6 pl-2">{status}</span>}
        {!mg?.practice && <span className="flex-1" />}
        {v.phase !== 'minigame' && v.phase !== 'practiced' && v.phase !== 'over' && v.phase !== 'moved' && v.endsIn !== null && (
          <span className="quest-glass shrink-0 rounded-full px-5 py-2 tabular-nums">
            <TvSeconds ms={v.endsIn} />
          </span>
        )}
      </header>

      <div className="absolute inset-y-0 left-0 right-[17%]">
        {boardLive && play.die && v.phase !== 'round' && (v.phase !== 'roll' || play.die.rolling) && (
          <div className="absolute top-24 left-6">
            <BigDie die={play.die} />
          </div>
        )}
        {boardLive && !wide && v.phase === 'roll' && t && !play.die?.rolling && (
          <div className="pointer-events-none absolute inset-0">
            <TurnMoment v={v} piece={t.piece} roller={t.roller} who={who(t.piece)} />
          </div>
        )}
        {boardLive && !wide && v.phase === 'shop' && there && (
          <div className="absolute top-24 left-6">
            <TvShop v={v} piece={t.piece} left={play.steps?.left ?? 0} marbles={play.counts[t.piece]?.marbles ?? v.pieces[t.piece]!.marbles} />
          </div>
        )}
        {boardLive && !wide && v.phase === 'duel' && there && <TvDuelPick v={v} piece={t.piece} counts={play.counts} />}
        {boardLive && !wide && v.phase === 'box' && there && (
          <TvBoxOffer v={v} piece={t.piece} left={play.steps?.left ?? 0} marbles={play.counts[t.piece]?.marbles ?? v.pieces[t.piece]!.marbles} />
        )}
        {boardLive && play.showing && <Toast e={play.showing} v={v} />}
        {over && <div className="absolute inset-4 top-20">{over}</div>}
      </div>

      {moment && (
        <div className="absolute inset-0 z-20 overflow-hidden">
          <MomentScene.Provider value={v.map}>{moment}</MomentScene.Provider>
        </div>
      )}
      {/* A moment covers the standings: the TV's sound and full screen stay where they were, over it. */}
      {moment && !payout && (
        <span className="absolute top-8 right-8 z-30 flex items-center">
          <TvSoundButton sound={sound} className="text-white hover:bg-white/10 hover:text-white" />
          {full.can && (
            <Button variant="ghost" size="icon" aria-label={full.on ? 'Leave full screen' : 'Full screen'} onClick={full.toggle} className="text-white hover:bg-white/10">
              <Maximize />
            </Button>
          )}
        </span>
      )}

      {/* Over the payout too, so its marbles can be seen landing in the totals. */}
      <aside className={cn('quest-glass absolute top-4 right-4 bottom-4 flex w-[max(calc(17%-1rem),14.5rem)] flex-col gap-3 rounded-[2rem] p-3', moment && payout && 'z-30')}>
        <div className="flex items-center justify-between gap-1">{corner}</div>
        {/* The column is narrow: the sound's words get their own line, wrapping if they must. */}
        <div className="-my-1 flex items-center justify-between gap-1">
          <span className="flex min-w-0 flex-1 items-center">
            <TvSoundButton sound={sound} className="h-auto min-h-11 min-w-0 shrink justify-start px-2 text-left whitespace-normal text-white hover:bg-white/10 hover:text-white" />
          </span>
          <span className="flex shrink-0 items-center">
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
          <TvStandings v={v} counts={play.counts} payout={moment ? payout : null} />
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

/** Whose turn: the team's piece, big; in a team, the name and a small picture of who rolls, so they know to pick up their phone. */
function TurnMoment({ v, piece, roller, who }: { v: QuestView; piece: number; roller: string | null; who: Who }) {
  const p = v.pieces[piece];
  const r = p && p.players.length > 1 ? p.players.find((q) => q.key === roller) : undefined;
  return <MomentTurn key={`${v.round}-${v.turnAt}-${piece}`} {...who} {...(r ? { name: r.name, face: r.picture } : {})} />;
}

/** Who plays a duel for a team (its roller), as their own picture: minigames show people. */
function DuelFace({ v, piece, keys }: { v: QuestView; piece: number; keys: string[] }) {
  const p = v.pieces[piece];
  const q = p?.players.find((x) => keys.includes(x.key)) ?? p?.players[0];
  if (!p || !q) return null;
  return <Face name={q.name} picture={q.picture} color={colorOf(p)} className="size-16" />;
}

function TvSeconds({ ms }: { ms: number | null }) {
  const left = useSecondsLeft(ms);
  return left === null ? null : <span className="tabular-nums">{left}</span>;
}

/** Every minigame's name, for the how-to page and tests. */
export const MINIGAME_NAMES = Object.values(MINIGAMES).map((m) => m.name);
