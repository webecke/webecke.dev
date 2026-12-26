/**
 * Webecke Quest's pieces: fourteen little game tokens, everyday things (never the Box: that's the prize), each drawn in its team's color with dark
 * outlines and a shine, standing on a round base in the same color, like shiny metal tokens
 * on a board. Shapes only. The rules know them by id (`TOKEN_IDS` in shared/quest/tokens.ts).
 *
 * Every token is drawn in the same frame as the old goat piece (`viewBox="0 -16 100 146"`):
 * the token in the 100 × 108 square at the top, the base at y 108 to 118, and room above for
 * the bounce and a hat. On each map a token wears the map's outfit where it fits (`HAT_AT`).
 */
import { memo, useId, type ReactNode } from 'react';
import { cn } from '@webecke/ui';
import type { TokenId } from '../../../shared/quest/tokens';
import { TOKEN_IDS } from '../../../shared/quest/tokens';
import { Outfit, OUTLINE, shade, type PieceOutfit } from './piece';

/** Each token's name, for the picker and screen readers. */
export const TOKEN_NAMES: Record<TokenId, string> = {
  lantern: 'Lantern',
  potato: 'Potato',
  surfboat: 'Surf boat',
  cheese: 'Cheese',
  marble: 'Marble',
  bell: 'Goat bell',
  duck: 'Duck',
  truck: 'Truck',
  rocket: 'Rocket',
  pinecone: 'Pinecone',
  sushi: 'Sushi roll',
  cactus: 'Cactus',
  teapot: 'Teapot',
  mushroom: 'Mushroom',
};

/** The shades of one team color a token is drawn in, and its gradients' ids. */
interface Ink {
  light: string;
  mid: string;
  dark: string;
  deep: string;
  /** The body's gradient (light top left to dark bottom right) and a round one for spheres. */
  body: string;
  ball: string;
}

const W = 2.6;
const line = { stroke: OUTLINE, strokeWidth: W, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
const shine = { stroke: '#fff', strokeOpacity: 0.75, strokeWidth: 3.2, strokeLinecap: 'round', fill: 'none' } as const;

const DRAW: Record<TokenId, (k: Ink) => ReactNode> = {
  // A camping lantern: a frame in the team's color round a glass with a flame lit inside.
  lantern: (k) => (
    <g>
      <path d="M36 30C36 9 64 9 64 30" fill="none" stroke={OUTLINE} strokeWidth={8} strokeLinecap="round" />
      <path d="M36 30C36 9 64 9 64 30" fill="none" stroke={k.dark} strokeWidth={4} strokeLinecap="round" />
      <path d="M33 42H67Q75 54 73 64Q75 75 67 86H33Q25 75 27 64Q25 54 33 42Z" fill="#fff4c2" {...line} />
      <ellipse cx={50} cy={66} rx={18} ry={17} fill="#ffd34d" opacity={0.75} />
      <path d="M50 50C57 58 60 67 50 78C40 67 43 58 50 50Z" fill="#ff8f1f" stroke={OUTLINE} strokeWidth={1.6} strokeLinejoin="round" />
      <path d="M50 60C54 64 55 69 50 75C45 69 46 64 50 60Z" fill="#fff6b0" />
      <path d="M50 78V84" stroke={OUTLINE} strokeWidth={2.4} strokeLinecap="round" />
      <path d="M39 42V86M61 42V86" stroke={k.dark} strokeWidth={3.4} />
      <path d="M39 42V86M61 42V86" stroke={OUTLINE} strokeWidth={1} strokeOpacity={0.5} />
      <path d="M28 42Q50 20 72 42Z" fill={`url(#${k.body})`} {...line} />
      <circle cx={50} cy={28} r={4.4} fill={k.deep} {...line} strokeWidth={1.8} />
      <path d="M27 86H73L77 100Q50 107 23 100Z" fill={`url(#${k.body})`} {...line} />
      <path d="M27 91.5H73" stroke={k.light} strokeWidth={3} />
      <path d="M33 50C30 60 30 72 34 81" {...shine} />
      <path d="M36 37Q44 31 52 30" {...shine} strokeOpacity={0.6} />
    </g>
  ),
  // A big glass marble with a swirl.
  marble: (k) => (
    <g>
      <circle cx={50} cy={68} r={37} fill={`url(#${k.ball})`} {...line} />
      <path d="M22 70C30 52 46 80 60 60S78 56 82 64" fill="none" stroke={k.deep} strokeWidth={6} strokeLinecap="round" opacity={0.55} />
      <path d="M26 82C38 70 50 92 66 80" fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" opacity={0.45} />
      <ellipse cx={36} cy={50} rx={11} ry={7} fill="#fff" opacity={0.8} transform="rotate(-30 36 50)" />
      <circle cx={52} cy={42} r={3} fill="#fff" opacity={0.7} />
    </g>
  ),
  // A goat's bell on its strap, with the clapper peeking out.
  bell: (k) => (
    <g>
      <path d="M40 34V20A10 10 0 0 1 60 20V34" fill="none" stroke={OUTLINE} strokeWidth={9} strokeLinecap="round" />
      <path d="M40 34V20A10 10 0 0 1 60 20V34" fill="none" stroke={k.dark} strokeWidth={5} strokeLinecap="round" />
      <circle cx={50} cy={100} r={7} fill={k.deep} {...line} />
      <path d="M32 32Q50 25 68 32L80 92Q50 104 20 92Z" fill={`url(#${k.body})`} {...line} />
      <ellipse cx={50} cy={92.5} rx={30} ry={7} fill={k.deep} {...line} />
      <path d="M29 46Q50 40 71 46" fill="none" stroke={k.light} strokeWidth={5} />
      <path d="M29 46Q50 40 71 46" fill="none" stroke={OUTLINE} strokeWidth={1.2} strokeOpacity={0.5} />
      <path d="M33 38L26 84" {...shine} />
      <circle cx={50} cy={60} r={4} fill={k.deep} />
    </g>
  ),
  // A 'Duck', facing right.
  duck: (k) => (
    <g>
      <path d="M14 70C10 60 14 54 20 58C24 62 28 64 34 64H66C82 64 90 74 86 88C82 100 68 104 50 104C30 104 16 96 14 84Z" fill={`url(#${k.body})`} {...line} />
      <circle cx={60} cy={42} r={20} fill={`url(#${k.body})`} {...line} />
      <path d="M76 40C86 38 94 42 94 46C94 50 86 54 76 52Z" fill="#FF9F1C" {...line} />
      <path d="M78 46H92" stroke={OUTLINE} strokeWidth={1.4} strokeLinecap="round" />
      <circle cx={65} cy={37} r={4.2} fill={OUTLINE} />
      <circle cx={66.4} cy={35.6} r={1.4} fill="#fff" />
      <path d="M34 78C42 90 58 90 66 80" fill={k.dark} {...line} strokeWidth={2} />
      <path d="M48 28C52 24 58 23 62 24" {...shine} />
      <path d="M22 74C24 84 32 92 40 95" {...shine} strokeOpacity={0.55} />
    </g>
  ),
  // A pickup truck, facing right.
  truck: (k) => (
    <g transform="translate(0 6)">
      <path d="M6 82V66Q6 62 10 62H48L54 44Q56 40 60 40H74Q78 40 80 44L88 60Q94 61 94 66V82Q94 86 90 86H10Q6 86 6 82Z" fill={`url(#${k.body})`} {...line} />
      <path d="M60 46H73L80 60H60Z" fill="#dff3ff" {...line} strokeWidth={2} />
      <path d="M62 49L66 49" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" />
      <path d="M10 68H48" stroke={k.dark} strokeWidth={3} strokeLinecap="round" />
      <rect x={86} y={66} width={6} height={6} rx={2} fill="#ffe27a" stroke={OUTLINE} strokeWidth={1.4} />
      <circle cx={28} cy={88} r={12} fill="#2b2a33" {...line} />
      <circle cx={28} cy={88} r={4.6} fill="#c9ced8" />
      <circle cx={74} cy={88} r={12} fill="#2b2a33" {...line} />
      <circle cx={74} cy={88} r={4.6} fill="#c9ced8" />
      <path d="M12 64L46 64" {...shine} strokeOpacity={0.6} />
      <path d="M57 43L73 43" {...shine} strokeOpacity={0.6} />
    </g>
  ),
  // A rocket, standing on its fins.
  rocket: (k) => (
    <g>
      <path d="M36 66L18 96L36 90Z" fill={k.dark} {...line} />
      <path d="M64 66L82 96L64 90Z" fill={k.dark} {...line} />
      <path d="M42 90L44 102H56L58 90Z" fill="#5b6070" {...line} />
      <path d="M50 4C68 18 72 46 66 92H34C28 46 32 18 50 4Z" fill={`url(#${k.body})`} {...line} />
      <path d="M50 4C56 9 60 15 63 22H37C40 15 44 9 50 4Z" fill={k.deep} {...line} />
      <circle cx={50} cy={48} r={10} fill="#dff3ff" {...line} />
      <path d="M45 44A6 6 0 0 1 51 41" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" fill="none" />
      <path d="M34.6 74H65.4" stroke={k.light} strokeWidth={5} />
      <path d="M40 28C38 44 38 62 39 82" {...shine} />
      <path d="M50 92V102" stroke={k.deep} strokeWidth={4} />
    </g>
  ),
  // A pinecone, scale by scale.
  pinecone: (k) => (
    <g>
      <path d="M50 4V14" stroke={OUTLINE} strokeWidth={7} strokeLinecap="round" />
      <path d="M50 4V14" stroke={k.deep} strokeWidth={3.4} strokeLinecap="round" />
      <path d="M50 12C72 22 82 52 72 80C66 98 34 98 28 80C18 52 28 22 50 12Z" fill={`url(#${k.body})`} {...line} />
      <g fill="none" stroke={k.deep} strokeWidth={2.2} strokeLinecap="round">
        {[
          [24, [44, 56]],
          [36, [36, 50, 64]],
          [48, [30, 44, 58, 72]],
          [60, [30, 44, 58, 72]],
          [72, [34, 50, 66]],
          [84, [42, 58]],
        ].map(([y, xs]) =>
          (xs as number[]).map((x) => <path key={`${y}-${x}`} d={`M${x - 6} ${y as number}Q${x} ${(y as number) + 8} ${x + 6} ${y as number}`} />),
        )}
      </g>
      <g fill={k.light} opacity={0.6}>
        {[
          [44, 27],
          [36, 39],
          [30, 51],
          [44, 63],
          [50, 75],
        ].map(([x, y]) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={3.4} ry={1.8} />
        ))}
      </g>
      <path d="M36 30C30 44 28 60 32 76" {...shine} />
    </g>
  ),
  // A sushi roll: nori in the team's color, rice, and the filling.
  sushi: (k) => (
    <g>
      <path d="M14 46V90A36 14 0 0 0 86 90V46Z" fill={`url(#${k.body})`} {...line} />
      <ellipse cx={50} cy={46} rx={36} ry={15} fill={k.dark} {...line} />
      <ellipse cx={50} cy={46} rx={30} ry={11.5} fill="#fbf8f0" stroke={OUTLINE} strokeWidth={1.6} />
      <g fill="#e2dccb">
        {[
          [32, 44],
          [38, 51],
          [62, 52],
          [68, 44],
          [44, 39],
          [58, 38],
          [36, 47.5],
          [64, 48],
        ].map(([x, y]) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={2.6} ry={1.4} />
        ))}
      </g>
      <ellipse cx={50} cy={46} rx={12} ry={5.4} fill="#ff8a65" stroke={OUTLINE} strokeWidth={1.4} />
      <ellipse cx={46} cy={46} rx={4} ry={2.4} fill="#7ccf6a" />
      <path d="M20 56V88" {...shine} />
      <path d="M30 98Q50 106 70 98" fill="none" stroke={k.deep} strokeWidth={2} opacity={0.6} />
    </g>
  ),
  // A saguaro with a flower on top.
  cactus: (k) => (
    <g>
      <path d="M40 68H28Q20 68 20 60V40Q20 34 26 34Q32 34 32 40V56H40" fill={`url(#${k.body})`} {...line} />
      <path d="M60 58H72Q80 58 80 50V30Q80 24 74 24Q68 24 68 30V46H60" fill={`url(#${k.body})`} {...line} />
      <path d="M38 104V22Q38 12 50 12Q62 12 62 22V104Z" fill={`url(#${k.body})`} {...line} />
      <path d="M50 18V100M44 22V100M56 22V100" stroke={k.dark} strokeWidth={1.6} opacity={0.7} />
      <g stroke={OUTLINE} strokeWidth={1.6} strokeLinecap="round">
        <path d="M37 40L34 39M37 60L34 59M37 80L34 79M63 34L66 33M63 70L66 69M63 90L66 89M20 46L17 45M80 36L83 35" />
      </g>
      <g transform="translate(50 11)">
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx={0} cy={-5} rx={3.6} ry={5.4} fill="#ff6fa8" stroke={OUTLINE} strokeWidth={1.2} transform={`rotate(${a})`} />
        ))}
        <circle r={2.6} fill="#ffd34d" />
      </g>
      <path d="M42 26V96" {...shine} />
    </g>
  ),
  // A potato, lumpy, with its eyes.
  potato: (k) => (
    <g>
      <path d="M16 72C12 50 26 30 50 30C68 30 80 36 86 50C92 64 86 86 72 96C58 106 34 104 24 94C18 88 17 80 16 72Z" fill={`url(#${k.body})`} {...line} />
      <g fill="none" stroke={k.deep} strokeWidth={2.4} strokeLinecap="round">
        <path d="M34 52q3 -3 6 0" />
        <path d="M64 46q3 -3 6 0" />
        <path d="M54 72q3 -3 6 0" />
        <path d="M30 82q3 -3 6 0" />
        <path d="M72 80q3 -3 6 0" />
      </g>
      <g fill={k.deep} opacity={0.55}>
        <circle cx={46} cy={60} r={1.8} />
        <circle cx={78} cy={62} r={1.6} />
        <circle cx={44} cy={90} r={1.8} />
        <circle cx={62} cy={58} r={1.4} />
      </g>
      <path d="M26 56C30 44 38 38 48 36" {...shine} />
    </g>
  ),
  // A little surf boat riding a wave, its surfboard standing up in it.
  surfboat: (k) => (
    <g>
      <path d="M60 4C70 10 74 34 70 62C68 74 64 80 60 80C56 80 52 74 50 62C46 34 50 10 60 4Z" fill="#fbf6ea" {...line} transform="rotate(10 60 44)" />
      <path d="M60 8C64 20 66 42 63 70" fill="none" stroke={k.mid} strokeWidth={5} strokeLinecap="round" transform="rotate(10 60 44)" />
      <path d="M54 16C52 28 52 44 54 58" {...shine} strokeOpacity={0.9} transform="rotate(10 60 44)" />
      <path d="M6 66H94L82 92Q50 100 18 92Z" fill={`url(#${k.body})`} {...line} />
      <path d="M10 72H90" stroke={k.light} strokeWidth={4} />
      <path d="M12 66H92" stroke="#fff" strokeOpacity={0.6} strokeWidth={2} />
      <circle cx={30} cy={80} r={3.4} fill="#fbf6ea" stroke={OUTLINE} strokeWidth={1.4} />
      <circle cx={46} cy={82} r={3.4} fill="#fbf6ea" stroke={OUTLINE} strokeWidth={1.4} />
      {/* The wave under it. */}
      <path d="M4 98C14 90 22 92 28 98C36 104 44 92 52 98S70 104 76 98S90 92 96 98V106H4Z" fill="#5fc4ef" stroke={OUTLINE} strokeWidth={2} strokeLinejoin="round" />
      <path d="M10 98C16 94 22 95 26 99M48 97C52 94 56 95 60 99M74 97C80 93 86 94 90 98" stroke="#fff" strokeWidth={2.4} fill="none" strokeLinecap="round" />
    </g>
  ),
  // A wedge of cheese, full of holes.
  cheese: (k) => (
    <g>
      <path d="M8 62L90 66V100L8 92Z" fill={k.mid} {...line} />
      <path d="M90 66L80 36V72L90 100Z" fill={k.deep} {...line} />
      <path d="M8 62L80 36L90 66Z" fill={k.light} {...line} />
      <g fill={k.dark} stroke={OUTLINE} strokeWidth={1.4}>
        <ellipse cx={28} cy={76} rx={6} ry={5} />
        <ellipse cx={56} cy={84} rx={7.5} ry={6} />
        <ellipse cx={76} cy={76} rx={4} ry={3.4} />
        <ellipse cx={44} cy={70} rx={3} ry={2.6} />
        <ellipse cx={62} cy={54} rx={5} ry={2.6} />
        <ellipse cx={44} cy={58} rx={3} ry={1.6} />
      </g>
      <path d="M8 84Q14 80 18 86Q14 92 8 90Z" fill={k.dark} stroke={OUTLINE} strokeWidth={1.4} />
      <path d="M14 61L74 39" {...shine} />
      <path d="M12 68V86" {...shine} strokeOpacity={0.5} />
    </g>
  ),
  // A round teapot with its lid on.
  teapot: (k) => (
    <g>
      <path d="M24 60C10 60 8 84 24 86" fill="none" stroke={OUTLINE} strokeWidth={10} strokeLinecap="round" />
      <path d="M24 60C10 60 8 84 24 86" fill="none" stroke={k.dark} strokeWidth={5} strokeLinecap="round" />
      <path d="M74 70C84 68 86 54 94 46L98 50C92 60 92 84 74 90Z" fill={k.mid} {...line} />
      <ellipse cx={50} cy={74} rx={30} ry={28} fill={`url(#${k.ball})`} {...line} />
      <path d="M30 50Q50 40 70 50Q50 58 30 50Z" fill={k.dark} {...line} />
      <path d="M36 48Q50 34 64 48" fill={k.light} {...line} />
      <circle cx={50} cy={36} r={5} fill={k.dark} {...line} />
      <path d="M22 72Q50 82 78 72" fill="none" stroke={k.light} strokeWidth={4} />
      <path d="M30 62C26 72 28 84 34 92" {...shine} />
      <ellipse cx={50} cy={101} rx={18} ry={3} fill={k.deep} />
    </g>
  ),
  // A toadstool: a cap in the team's color with white spots.
  mushroom: (k) => (
    <g>
      <path d="M38 58Q34 86 30 104H70Q66 86 62 58Z" fill="#f4ecdc" {...line} />
      <path d="M40 66Q38 84 36 100" stroke="#fff" strokeWidth={3} strokeLinecap="round" fill="none" />
      <path d="M8 58C8 26 30 12 50 12S92 26 92 58Q50 70 8 58Z" fill={`url(#${k.body})`} {...line} />
      <g fill="#fff" stroke={OUTLINE} strokeWidth={1.4}>
        <circle cx={50} cy={26} r={7} />
        <circle cx={28} cy={40} r={6} />
        <circle cx={72} cy={40} r={6} />
        <circle cx={46} cy={50} r={4.4} />
        <circle cx={84} cy={54} r={3.4} />
        <circle cx={16} cy={53} r={3.4} />
      </g>
      <path d="M18 40C22 30 30 22 40 18" {...shine} />
    </g>
  ),
};

/**
 * Where a hat sits on each token, and how big: translate (x, y), turn and scale. Left out,
 * the token wears none (the surf boat's board has nowhere to put one).
 */
const HAT_AT: Partial<Record<TokenId, { x: number; y: number; r: number; s: number }>> = {
  lantern: { x: 51, y: 16, r: 8, s: 0.6 },
  potato: { x: 56, y: 34, r: 12, s: 0.74 },
  cheese: { x: 66, y: 45, r: 14, s: 0.62 },
  marble: { x: 54, y: 35, r: 14, s: 0.8 },
  bell: { x: 52, y: 16, r: 10, s: 0.66 },
  duck: { x: 58, y: 24, r: 8, s: 0.72 },
  truck: { x: 68, y: 43, r: 6, s: 0.6 },
  rocket: { x: 51, y: 10, r: 6, s: 0.55 },
  pinecone: { x: 52, y: 15, r: 10, s: 0.62 },
  sushi: { x: 54, y: 37, r: 10, s: 0.74 },
  cactus: { x: 52, y: 13, r: 8, s: 0.6 },
  teapot: { x: 52, y: 37, r: 10, s: 0.62 },
  mushroom: { x: 56, y: 15, r: 14, s: 0.7 },
};

/** The token alone, for a page that draws its own gradients' ids: no base, no hat. */
function TokenBody({ token, color, ids }: { token: TokenId; color: string; ids: string }) {
  const k: Ink = { light: shade(color, 0.32), mid: color, dark: shade(color, -0.25), deep: shade(color, -0.48), body: `${ids}-body`, ball: `${ids}-ball` };
  return <>{DRAW[token](k)}</>;
}

function Gradients({ ids, color }: { ids: string; color: string }) {
  return (
    <defs>
      <linearGradient id={`${ids}-body`} x1="0.15" y1="0" x2="0.85" y2="1">
        <stop offset="0" stopColor={shade(color, 0.35)} />
        <stop offset="0.5" stopColor={color} />
        <stop offset="1" stopColor={shade(color, -0.3)} />
      </linearGradient>
      <radialGradient id={`${ids}-ball`} cx="0.36" cy="0.3" r="0.78">
        <stop offset="0" stopColor={shade(color, 0.55)} />
        <stop offset="0.45" stopColor={color} />
        <stop offset="1" stopColor={shade(color, -0.42)} />
      </radialGradient>
      <linearGradient id={`${ids}-base`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor={shade(color, -0.45)} />
        <stop offset="0.4" stopColor={shade(color, -0.08)} />
        <stop offset="1" stopColor={shade(color, -0.5)} />
      </linearGradient>
      <radialGradient id={`${ids}-glow`}>
        <stop offset="0.5" stopColor={shade(color, 0.35)} stopOpacity="0.85" />
        <stop offset="1" stopColor={color} stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

/**
 * How a token is drawn on top of where it stands (`board/motion.ts`' `Pose`): lifted off
 * the ground in token units (its shadow stays down and shrinks), squashed or stretched and
 * leaning, all about the bottom of its base.
 */
export interface TokenPose {
  lift: number;
  sx: number;
  sy: number;
  tilt: number;
}

/** Where the token stands in its frame: the middle of the bottom of its base. */
const FOOT = { x: 50, y: 118 };

/** The token itself (base, body, hat), drawn once: a pose only moves it. */
const TokenArt = memo(function TokenArt({ token, color, ids, outfit, active }: { token: TokenId; color: string; ids: string; outfit?: PieceOutfit; active?: boolean }) {
  const hat = outfit ? HAT_AT[token] : undefined;
  return (
    <>
      {active && <circle className="quest-piece-glow" cx={50} cy={62} r={60} fill={`url(#${ids}-glow)`} />}
      {/* The base: a round plinth in the team's color. */}
      <path d="M22 110V115A28 7 0 0 0 78 115V110Z" fill={shade(color, -0.4)} stroke={OUTLINE} strokeWidth={2} />
      <ellipse cx={50} cy={110} rx={28} ry={7} fill={`url(#${ids}-base)`} stroke={OUTLINE} strokeWidth={2} />
      <ellipse cx={45} cy={108.4} rx={13} ry={2.2} fill="#fff" opacity={0.35} />
      <TokenBody token={token} color={color} ids={ids} />
      {hat && outfit && (
        <g transform={`translate(${hat.x} ${hat.y}) rotate(${hat.r}) scale(${hat.s})`}>
          <Outfit outfit={outfit} color={color} />
        </g>
      )}
    </>
  );
});

/**
 * A team's token, standing on its base. `color` is any CSS hex (`colorFor(id).hex`); `name`
 * says whose it is to screen readers (left out, it's decoration). `size` is its width in
 * pixels (it's 1.46 times as tall: room for the bounce and a hat). `outfit` dresses it for
 * the map; `active` gives it a glow and a bounce (just the glow for people who reduce motion).
 * `pose` lifts, squashes and tilts it as it hops (the board's pieces); while it's posed off
 * the ground it doesn't bounce.
 */
export function Token({
  token,
  color,
  name,
  size = 72,
  outfit,
  active,
  pose,
  className,
}: {
  token: TokenId;
  color: string;
  name?: string;
  size?: number;
  outfit?: PieceOutfit;
  active?: boolean;
  pose?: TokenPose;
  className?: string;
}) {
  const ids = useId().replace(/:/g, '');
  const moving = !!pose && (pose.lift > 0.5 || Math.abs(pose.sy - 1) > 0.01 || Math.abs(pose.tilt) > 0.3);
  const r = (n: number) => Math.round(n * 100) / 100;
  // The shadow shrinks and fades as the token rises.
  const shadow = pose ? Math.max(0.45, 1 - pose.lift / 220) : 1;
  return (
    <svg
      viewBox="0 -16 100 146"
      width={size}
      height={size * 1.46}
      className={cn('quest-piece block overflow-visible', active && !moving && 'quest-piece-active', className)}
      role={name ? 'img' : undefined}
      aria-label={name}
      aria-hidden={name ? undefined : true}
    >
      <Gradients ids={ids} color={color} />
      <ellipse
        className="quest-piece-shadow"
        cx={50}
        cy={120}
        rx={30 * shadow * (pose?.sx ?? 1)}
        ry={5.5 * shadow}
        fill="#000"
        opacity={0.3 * shadow}
      />
      <g
        transform={
          moving
            ? `translate(${FOOT.x} ${r(FOOT.y - pose!.lift)}) rotate(${r(pose!.tilt)}) scale(${r(pose!.sx)} ${r(pose!.sy)}) translate(${-FOOT.x} ${-FOOT.y})`
            : undefined
        }
      >
        <g className="quest-piece-bob">
          <TokenArt token={token} color={color} ids={ids} outfit={outfit} active={active} />
        </g>
      </g>
    </svg>
  );
}

/**
 * A token in a round chip, for lists and buttons: its own color behind a dark ring, so it
 * reads small. `size` in CSS (a class like `size-10`).
 */
export function TokenChip({ token, color, name, className }: { token: TokenId | null; color: string; name?: string; className?: string }) {
  const ids = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="-8 -2 116 116"
      className={cn('inline-block shrink-0', className)}
      role={name ? 'img' : undefined}
      aria-label={name}
      aria-hidden={name ? undefined : true}
    >
      <Gradients ids={ids} color={color} />
      <circle cx={50} cy={56} r={56} fill={shade(color, -0.55)} />
      <circle cx={50} cy={56} r={51} fill={shade(color, 0.62)} />
      {token ? (
        <g transform="translate(9 12) scale(0.82)">
          <TokenBody token={token} color={color} ids={ids} />
        </g>
      ) : (
        <path d="M38 46a12 12 0 1 1 18 10c-4 2-6 4-6 8M50 76v1" fill="none" stroke={shade(color, -0.45)} strokeWidth={7} strokeLinecap="round" />
      )}
    </svg>
  );
}

export { TOKEN_IDS };
