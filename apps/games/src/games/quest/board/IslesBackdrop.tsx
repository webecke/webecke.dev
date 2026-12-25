/**
 * Treasure Isles' scene, behind the route and the spaces: a ring of islands round a
 * turquoise lagoon on a sunny sea. The harbour has a lighthouse and a jetty, the volcano
 * smokes in the north, a wreck sits on the eastern shoal, Turtle Island naps in the
 * south-east, and in the lagoon a pirate ship sails past Skull Island, leaving its wake.
 * Drawn in map units (1600 × 900), shapes only.
 *
 * Each island is the spaces on it, joined into one blob (thick round lines and circles of
 * one color overlap into a single shape), drawn in layers: shallows, surf, wet sand, dry
 * sand, and jungle on the big ones. Palms, rocks and shells are scattered once, by a
 * fixed seed, and kept off the route and the spaces, so they never hide a piece.
 */
import { memo } from 'react';
import { MAP_H, MAP_W } from '../../../../shared/quest/map';
import { ISLES } from '../../../../shared/quest/maps/isles';
import { trailPoints, type XY } from './geometry';
import { useBoardIds } from './ids';
import { n1, seeded } from './seeded';

const at = (id: number): XY => ({ x: ISLES.spaces[id]!.x, y: ISLES.spaces[id]!.y });

interface Island {
  /** Points the island runs through, in order (spaces, and a few of its own). */
  chain: XY[];
  /** How far the sand reaches from the chain. */
  r: number;
  /** Round lumps on it: [x, y, r]. */
  lumps?: [number, number, number][];
  /** Jungle in its middle: lumps of green, [x, y, r]. */
  jungle?: [number, number, number][];
}

const ISLANDS: Island[] = [
  // The harbour, with the lighthouse's point to the south-west.
  { chain: [at(32), at(33), at(0), at(1)], r: 56, lumps: [[120, 846, 62], [300, 860, 50], [470, 862, 40]], jungle: [[200, 846, 34], [404, 870, 22]] },
  // Palm Isle, its beach facing the open sea to the west.
  { chain: [at(2), at(3), at(4)], r: 58, lumps: [[100, 580, 58], [118, 690, 40], [230, 560, 40]], jungle: [[222, 610, 30], [230, 500, 26]] },
  // A sandbar on the way north.
  { chain: [at(5)], r: 50, lumps: [[160, 350, 30]] },
  // Fork Key.
  { chain: [at(6), at(7), at(8)], r: 54, lumps: [[350, 196, 34], [460, 180, 30]] },
  // The volcano, with Lookout Beach on its north shore.
  { chain: [at(11), at(12), at(13), at(14)], r: 54, lumps: [[728, 206, 86], [630, 206, 58], [836, 214, 58]] },
  // Market Isle.
  { chain: [at(15), at(16), at(17)], r: 54, lumps: [[1000, 196, 40], [920, 310, 36]], jungle: [[1010, 204, 22]] },
  // The east island, Lagoon Beach at its north end.
  { chain: [at(18), at(19), at(20), at(21), at(22)], r: 56, lumps: [[1298, 342, 52], [1306, 480, 44], [1290, 620, 40]], jungle: [[1306, 470, 30], [1296, 580, 24]] },
  // Turtle Island, and Shell Beach on its south shore.
  { chain: [at(25), at(26), at(27), at(28)], r: 52, lumps: [[1100, 752, 62], [1240, 820, 40]] },
  // The south shore.
  { chain: [at(29), at(30), at(31)], r: 54, lumps: [[760, 836, 44], [880, 790, 40]] },
];

/** Skull Island, in the middle of the lagoon: [x, y, r]. */
const SKULL: [number, number, number] = [742, 516, 92];
/** The ship in the lagoon, sailing north-east, and its wake behind. */
const SHIP = { x: 470, y: 560, angle: -16 };

/** Which island each space is on, or -1 for open water (the reef). */
const ISLAND_OF: number[] = ISLES.spaces.map((s) => ISLANDS.findIndex((isl) => isl.chain.some((p) => p.x === s.x && p.y === s.y)));
export { ISLAND_OF as ISLES_ISLAND_OF };

const ROUTE = trailPoints(ISLES, 10);
const SPOTS: XY[] = ISLES.spaces.map((s) => ({ x: s.x, y: s.y }));

function clear(p: XY, route: number, space: number): boolean {
  for (const t of ROUTE) if (Math.hypot(t.x - p.x, t.y - p.y) < route) return false;
  for (const s of SPOTS) if (Math.hypot(s.x - p.x, s.y - p.y) < space) return false;
  return true;
}

/** Is a point on an island's sand (for scattering things on land)? `inset` keeps it in from the shore. */
function onLand(p: XY, inset: number): boolean {
  const near = (q: XY, r: number) => Math.hypot(q.x - p.x, q.y - p.y) < r - inset;
  for (const isl of ISLANDS) {
    if (isl.lumps?.some(([x, y, r]) => near({ x, y }, r))) return true;
    for (let i = 0; i < isl.chain.length; i++) {
      const a = isl.chain[i]!;
      if (near(a, isl.r)) return true;
      const b = isl.chain[i + 1];
      if (!b) continue;
      // Distance to the segment a–b.
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
      if (near({ x: a.x + dx * t, y: a.y + dy * t }, isl.r)) return true;
    }
  }
  return Math.hypot(p.x - SKULL[0], p.y - SKULL[1]) < SKULL[2] - inset;
}

/** An island's outline as one path: the chain as a thick line, and its lumps. Drawn with `stroke-width` 2r. */
const chainPath = (isl: Island) => (isl.chain.length > 1 ? 'M' + isl.chain.map((p) => `${p.x} ${p.y}`).join('L') : `M${isl.chain[0]!.x} ${isl.chain[0]!.y}h0.1`);

/** Palms on the islands: big ones in from the shore, kept off the route. */
const PALMS: { x: number; y: number; s: number; flip: boolean; lean: number }[] = (() => {
  const rnd = seeded(808);
  const out: { x: number; y: number; s: number; flip: boolean; lean: number }[] = [];
  for (let tries = 0; tries < 2600 && out.length < 34; tries++) {
    const p = { x: 40 + rnd() * 1300, y: 90 + rnd() * 800 };
    if (!onLand(p, 18)) continue;
    // The trunk and the crown, both clear.
    if (!clear(p, 40, 62) || !clear({ x: p.x, y: p.y - 46 }, 36, 58)) continue;
    if (out.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 46)) continue;
    if (Math.hypot(p.x - 730, p.y - 210) < 70) continue; // not on the volcano
    out.push({ x: n1(p.x), y: n1(p.y), s: 0.75 + rnd() * 0.4, flip: rnd() < 0.5, lean: -10 + rnd() * 20 });
  }
  return out.sort((a, b) => a.y - b.y);
})();

/** Shells and starfish on the sand: [x, y, kind]. */
const SHELLS: [number, number, number][] = (() => {
  const rnd = seeded(31);
  const out: [number, number, number][] = [];
  for (let tries = 0; tries < 3000 && out.length < 40; tries++) {
    const p = { x: 40 + rnd() * 1300, y: 90 + rnd() * 800 };
    if (!onLand(p, 6) || !clear(p, 26, 42)) continue;
    out.push([n1(p.x), n1(p.y), Math.floor(rnd() * 3)]);
  }
  return out;
})();

/** Little waves on the open sea: [x, y, size]. */
const WAVES: [number, number, number][] = (() => {
  const rnd = seeded(5150);
  const out: [number, number, number][] = [];
  for (let tries = 0; tries < 4000 && out.length < 120; tries++) {
    const p = { x: rnd() * MAP_W, y: rnd() * MAP_H };
    if (onLand(p, -36) || !clear(p, 30, 48)) continue;
    if (Math.hypot(p.x - SHIP.x, p.y - SHIP.y) < 120) continue;
    out.push([n1(p.x), n1(p.y), n1(0.7 + rnd() * 0.7)]);
  }
  return out;
})();

/** Coral on the reefs the short cuts cross: [x, y, r, color]. */
const CORAL: [number, number, number, number][] = (() => {
  const rnd = seeded(77);
  const out: [number, number, number, number][] = [];
  const reefs: [number, number, number][] = [
    [660, 318, 110],
    [1030, 668, 100],
    [540, 380, 60],
    [930, 620, 60],
  ];
  for (const [cx, cy, spread] of reefs) {
    for (let i = 0, tries = 0; i < 10 && tries < 80; tries++) {
      const p = { x: cx + (rnd() - 0.5) * spread * 2, y: cy + (rnd() - 0.5) * spread };
      if (!clear(p, 26, 40) || onLand(p, -6)) continue;
      out.push([n1(p.x), n1(p.y), n1(7 + rnd() * 8), Math.floor(rnd() * 3)]);
      i++;
    }
  }
  return out;
})();
const CORAL_COLORS = ['#ff8fa3', '#ffb35c', '#c18cff'];

/** The lagoon inside the ring: lighter, shallower water. */
const LAGOON =
  'M262 712C214 640 214 520 250 430C286 350 360 320 450 330C560 344 640 372 760 380C880 388 960 340 1060 330C1160 322 1196 420 1190 520C1186 610 1120 620 1040 626C960 632 900 690 820 706C700 730 560 744 440 748C350 752 300 760 262 712Z';

function Palm() {
  const { id } = useBoardIds();
  return (
    <g id={id('palm')}>
      <ellipse cx="10" cy="2" rx="26" ry="6" fill="#0b4f5c" opacity="0.28" />
      <path d="M-2 0C-4 -16 -2 -34 8 -50" fill="none" stroke="#6b3e1c" strokeWidth="8" strokeLinecap="round" />
      <path d="M-2 0C-4 -16 -2 -34 8 -50" fill="none" stroke="#b07a45" strokeWidth="4.6" strokeLinecap="round" strokeDasharray="4 3" />
      <g strokeLinejoin="round">
        <path d="M8 -50C-6 -58 -24 -54 -32 -40C-20 -46 -6 -46 8 -50Z" fill="#1f7a3a" />
        <path d="M8 -50C22 -60 40 -56 46 -42C34 -48 20 -48 8 -50Z" fill="#2f9a4a" />
        <path d="M8 -50C4 -64 -6 -72 -20 -72C-8 -64 0 -58 8 -50Z" fill="#3fae52" />
        <path d="M8 -50C16 -64 28 -70 40 -66C28 -62 18 -58 8 -50Z" fill="#46b85a" />
        <path d="M8 -50C2 -42 -8 -30 -10 -20C-2 -30 4 -38 8 -50Z" fill="#1f7a3a" />
        <path d="M8 -50C18 -42 24 -30 24 -20C18 -30 12 -38 8 -50Z" fill="#268a42" />
        <path d="M8 -50C-4 -56 -18 -54 -26 -44M8 -50C20 -58 34 -56 40 -46M8 -50C4 -60 -6 -66 -16 -68M8 -50C16 -60 26 -66 36 -64" fill="none" stroke="#c6ec8a" strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
      </g>
      <circle cx="4" cy="-48" r="3.6" fill="#7a4a24" />
      <circle cx="11" cy="-47" r="3.4" fill="#8a5a2c" />
    </g>
  );
}

function Wave({ x, y, s }: { x: number; y: number; s: number }) {
  return <path d={`M${x - 12 * s} ${y}q${6 * s} ${-6 * s} ${12 * s} 0q${6 * s} ${-6 * s} ${12 * s} 0`} />;
}

/** The pirate ship, side on, about 170 wide, facing right. */
function Ship() {
  const { url } = useBoardIds();
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="0" cy="26" rx="92" ry="12" fill="#0a3550" opacity="0.35" />
      {/* Hull. */}
      <path d="M-84 0H82L70 26C40 34 -40 34 -70 26Z" fill="#6b3a1e" stroke="#2c1608" strokeWidth="2.4" />
      <path d="M-82 4H80" stroke="#c48a4e" strokeWidth="3" />
      <path d="M-76 14H74" stroke="#4a2410" strokeWidth="2" opacity="0.7" />
      <path d="M-90 -6H-60V2H-84Z" fill="#7a4424" stroke="#2c1608" strokeWidth="2" />
      <g fill="#ffd36b">
        <circle cx="-40" cy="12" r="3" />
        <circle cx="-14" cy="12" r="3" />
        <circle cx="12" cy="12" r="3" />
        <circle cx="38" cy="12" r="3" />
      </g>
      {/* The bowsprit and masts. */}
      <path d="M82 0L114 -16" stroke="#4a2410" strokeWidth="3" />
      <path d="M-34 0V-104M22 0V-120" stroke="#4a2410" strokeWidth="4.4" />
      {/* Sails, full of wind. */}
      <path d="M-60 -92C-50 -98 -18 -98 -8 -92C-4 -74 -4 -50 -8 -32C-18 -26 -50 -26 -60 -32C-64 -50 -64 -74 -60 -92Z" fill={url('sail')} stroke="#8a7a66" strokeWidth="1.6" />
      <path d="M-4 -110C8 -116 36 -116 48 -110C52 -88 52 -60 48 -38C36 -32 8 -32 -4 -38C-8 -60 -8 -88 -4 -110Z" fill={url('sail')} stroke="#8a7a66" strokeWidth="1.6" />
      <path d="M-62 -62C-44 -58 -26 -58 -6 -62M-6 -74C14 -70 32 -70 50 -74" stroke="#d63b3b" strokeWidth="6" fill="none" />
      <path d="M30 -10L104 -10L36 -64Z" fill="#fff8ea" stroke="#8a7a66" strokeWidth="1.6" />
      {/* The flag: a white goat skull and crossed bones on black. */}
      <path d="M22 -120L50 -126L48 -106L22 -102Z" fill="#111827" />
      <g fill="#fff" transform="translate(36 -114)">
        <circle r="3.4" />
        <path d="M-6 -6l12 12M6 -6l-12 12" stroke="#fff" strokeWidth="1.6" />
        <path d="M-3 -2.4l-3 -3M3 -2.4l3 -3" stroke="#fff" strokeWidth="1.4" />
      </g>
      <path d="M-34 -104L-20 -100L-34 -96Z" fill="#d63b3b" />
    </g>
  );
}

function Volcano() {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M640 262L700 176Q730 160 760 176L820 262Z" fill="#7b4a3a" />
      <path d="M640 262L700 176Q716 168 730 170L708 262Z" fill="#a86a4c" />
      <path d="M700 176Q730 160 760 176L748 184Q730 176 712 184Z" fill="#ff7a2e" />
      <path d="M712 184Q730 176 748 184L740 192Q730 188 720 192Z" fill="#ffd166" />
      <g stroke="#ff7a2e" strokeWidth="4" fill="none" opacity="0.85">
        <path d="M722 190C716 206 724 222 714 240" />
        <path d="M744 190C752 204 746 216 756 232" />
      </g>
      <g stroke="#5a3428" strokeWidth="2" opacity="0.45" fill="none">
        <path d="M676 232l14 -8M780 240l-12 -10M700 252l10 -4" />
      </g>
      <g fill="#f1ece6" className="qb-smoke">
        <circle cx="732" cy="152" r="13" opacity="0.85" />
        <circle cx="744" cy="130" r="17" opacity="0.7" />
        <circle cx="760" cy="104" r="20" opacity="0.55" />
        <circle cx="782" cy="80" r="22" opacity="0.4" />
      </g>
    </g>
  );
}

function Lighthouse() {
  return (
    <g transform="translate(96 836)" strokeLinejoin="round">
      <ellipse cx="4" cy="2" rx="30" ry="7" fill="#0b4f5c" opacity="0.3" />
      <path d="M-20 0H20L14 -14H-14Z" fill="#8a8f9c" stroke="#3a3f4c" strokeWidth="1.6" />
      <path d="M-13 -14L-9 -86H9L13 -14Z" fill="#fff" stroke="#3a3f4c" strokeWidth="1.8" />
      <path d="M-12.2 -30L-11.4 -46H11.4L12.2 -30ZM-10.6 -62L-9.8 -76H9.8L10.6 -62Z" fill="#e23b3b" />
      <rect x="-12" y="-100" width="24" height="14" rx="2" fill="#ffe28a" stroke="#3a3f4c" strokeWidth="1.8" />
      <path d="M-14 -100H14L0 -114Z" fill="#e23b3b" stroke="#3a3f4c" strokeWidth="1.8" />
      <path d="M12 -93L120 -128L120 -62Z" fill="#fff6c8" opacity="0.28" className="qb-glow" />
    </g>
  );
}

/** A jetty off the harbour, with a rowing boat tied up. */
function Jetty() {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M414 868V900" stroke="#5a3416" strokeWidth="28" />
      <path d="M414 868V900" stroke="#b07a45" strokeWidth="22" strokeDasharray="6 3" strokeLinecap="butt" />
      <g transform="translate(470 890) rotate(-8)">
        <path d="M-26 -6H26L20 6C8 10 -8 10 -20 6Z" fill="#c25b3a" stroke="#4a1e10" strokeWidth="1.8" />
        <path d="M-22 -4H22" stroke="#f3c79a" strokeWidth="2" />
        <path d="M-6 -6V4M8 -6V4" stroke="#7a3420" strokeWidth="2" />
      </g>
    </g>
  );
}

/** The wreck on the eastern shoal: a broken hull, a snapped mast and a tattered sail. */
function Wreck() {
  return (
    <g transform="translate(1012 606) rotate(-14)" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="0" cy="12" rx="54" ry="10" fill="#0a3550" opacity="0.3" />
      <path d="M-50 0L-38 -12L30 -16L46 -6L40 10L-40 12Z" fill="#5a3420" stroke="#24120a" strokeWidth="2" />
      <path d="M-30 -10L-26 10M-10 -12L-8 12M10 -14L10 12M28 -14L28 10" stroke="#8a5a34" strokeWidth="2.4" />
      <path d="M-8 -12L4 -58" stroke="#3e2412" strokeWidth="5" />
      <path d="M4 -58L30 -44L14 -36L22 -26L2 -30Z" fill="#e9dcc4" stroke="#8a7a66" strokeWidth="1.4" />
      <path d="M-46 4q10 -6 20 0q10 -6 20 0q10 -6 20 0q10 -6 20 0" fill="none" stroke="#e8fbff" strokeWidth="2.4" opacity="0.8" />
    </g>
  );
}

/** Turtle Island's turtle: a big sleepy sea turtle, its shell the island's middle. */
function Turtle() {
  return (
    <g transform="translate(1100 760)" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="-58" cy="-6" rx="16" ry="12" fill="#6fae5a" stroke="#2d5a24" strokeWidth="2" />
      <circle cx="-64" cy="-9" r="2.4" fill="#1d2a1c" />
      <path d="M-66 -2q4 2 8 0" stroke="#2d5a24" strokeWidth="1.6" fill="none" />
      <ellipse cx="-30" cy="-34" rx="14" ry="8" transform="rotate(-30 -30 -34)" fill="#6fae5a" stroke="#2d5a24" strokeWidth="2" />
      <ellipse cx="30" cy="30" rx="14" ry="8" transform="rotate(-30 30 30)" fill="#6fae5a" stroke="#2d5a24" strokeWidth="2" />
      <ellipse cx="0" cy="0" rx="48" ry="36" fill="#7a5a2e" stroke="#3b2a14" strokeWidth="2.4" />
      <ellipse cx="-4" cy="-4" rx="40" ry="28" fill="#a07a3c" />
      <g fill="#c4a05a" stroke="#6b4a20" strokeWidth="1.6">
        <path d="M-12 -14L4 -20L18 -10L12 6L-6 8L-16 -4Z" />
        <path d="M-34 -6L-18 -6L-12 8L-24 18L-36 8Z" />
        <path d="M22 -12L36 -4L34 12L18 14L14 2Z" />
      </g>
      <path d="M-20 -22C-10 -28 10 -28 20 -22" stroke="#fff" strokeWidth="2" opacity="0.35" fill="none" />
    </g>
  );
}

/** Skull Island: a rock shaped like a goat's skull, a palm and a treasure chest. */
function SkullIsland() {
  const [x, y] = SKULL;
  const { href } = useBoardIds();
  return (
    <g transform={`translate(${x} ${y})`} strokeLinejoin="round" strokeLinecap="round">
      {/* The rock. */}
      <path d="M-50 10C-56 -20 -40 -52 -4 -56C30 -58 52 -34 50 -6C48 10 36 18 24 20L20 34H-24L-28 22C-40 20 -48 16 -50 10Z" fill="#b9b1a4" stroke="#4b4540" strokeWidth="2.4" />
      <path d="M-50 10C-56 -20 -40 -52 -4 -56C-24 -46 -36 -26 -34 0C-32 14 -26 22 -28 22C-40 20 -48 16 -50 10Z" fill="#ddd6ca" />
      <path d="M-28 -16C-22 -26 -8 -26 -6 -14C-4 -4 -22 0 -28 -6Z" fill="#2c2620" />
      <path d="M8 -16C12 -26 28 -26 30 -14C32 -4 14 0 8 -6Z" fill="#2c2620" />
      <path d="M-4 0L2 10L8 0Z" fill="#2c2620" />
      <path d="M-14 22V32M-4 24V34M6 24V34M14 22V32" stroke="#4b4540" strokeWidth="2" />
      {/* Horns. */}
      <path d="M-34 -42C-50 -60 -46 -80 -30 -86C-38 -72 -32 -60 -22 -50Z" fill="#efe6d6" stroke="#4b4540" strokeWidth="2" />
      <path d="M26 -46C40 -64 34 -82 18 -88C28 -74 22 -62 12 -54Z" fill="#efe6d6" stroke="#4b4540" strokeWidth="2" />
      {/* The chest, spilling marbles. */}
      <g transform="translate(-72 44)">
        <rect x="-18" y="-12" width="36" height="22" rx="3" fill="#8a4f24" stroke="#3b1e0a" strokeWidth="2" />
        <path d="M-18 -12C-18 -26 18 -26 18 -12Z" fill="#a8602c" stroke="#3b1e0a" strokeWidth="2" transform="rotate(-24 -18 -12)" />
        <path d="M-18 -2H18M-6 -12V10M6 -12V10" stroke="#e0a83a" strokeWidth="2.4" />
        <circle cx="-8" cy="-14" r="4" fill="#ff4d4d" />
        <circle cx="2" cy="-16" r="4" fill="#ffcc33" />
        <circle cx="10" cy="-13" r="3.6" fill="#3ee08f" />
        <circle cx="24" cy="8" r="3.4" fill="#6cc0ff" />
      </g>
      <use href={href('palm')} transform="translate(58 30) scale(0.95)" />
    </g>
  );
}

export const IslesBackdrop = memo(function IslesBackdrop() {
  const { id, url, href } = useBoardIds();
  const layer = (fill: string, grow: number, opacity = 1, extra?: (isl: Island) => [number, number, number][] | undefined) => (
    <g fill={fill} stroke={fill} strokeLinecap="round" strokeLinejoin="round" opacity={opacity}>
      {ISLANDS.map((isl, i) => (
        <g key={i}>
          <path d={chainPath(isl)} strokeWidth={2 * (isl.r + grow)} fill="none" />
          {(extra ? extra(isl) : isl.lumps)?.map(([x, y, r], j) => (
            <circle key={j} cx={x} cy={y} r={Math.max(0, r + grow)} stroke="none" />
          ))}
        </g>
      ))}
      <circle cx={SKULL[0]} cy={SKULL[1]} r={SKULL[2] + grow} stroke="none" />
    </g>
  );
  return (
    <g aria-hidden>
      <defs>
        <linearGradient id={id('sea')} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#0b4f86" />
          <stop offset="0.5" stopColor="#0f6fa6" />
          <stop offset="1" stopColor="#1689b8" />
        </linearGradient>
        <radialGradient id={id('lagoon')} cx="0.5" cy="0.5" r="0.6">
          <stop offset="0" stopColor="#5fe0d8" />
          <stop offset="0.7" stopColor="#2fc0cf" />
          <stop offset="1" stopColor="#1aa2c4" />
        </radialGradient>
        <radialGradient id={id('sun-glint')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fffbe0" stopOpacity="0.5" />
          <stop offset="1" stopColor="#fffbe0" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('sail')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#e9dcc4" />
          <stop offset="0.5" stopColor="#fffaf0" />
          <stop offset="1" stopColor="#ded0b6" />
        </linearGradient>
        <radialGradient id={id('isles-vignette')} cx="0.45" cy="0.5" r="0.78">
          <stop offset="0.65" stopColor="#03263f" stopOpacity="0" />
          <stop offset="1" stopColor="#03263f" stopOpacity="0.4" />
        </radialGradient>
        <filter id={id('soft')} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="26" />
        </filter>
        <Palm />
      </defs>

      {/* The sea, and the lagoon inside the ring. */}
      <rect width={MAP_W} height={MAP_H} fill={url('sea')} />
      <path d={LAGOON} fill={url('lagoon')} filter={url('soft')} opacity="0.95" />
      <circle cx="1180" cy="120" r="260" fill={url('sun-glint')} />

      {/* Waves on the open water. */}
      <g fill="none" stroke="#bfefff" strokeWidth="2.6" strokeLinecap="round" opacity="0.4" className="qb-swell">
        {WAVES.map(([x, y, s], i) => (
          <Wave key={i} x={x} y={y} s={s} />
        ))}
      </g>

      {/* Coral on the reefs. */}
      <g opacity="0.85">
        {CORAL.map(([x, y, r, c], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r={r} fill={CORAL_COLORS[c]} opacity="0.55" />
            <circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.45} fill="#fff" opacity="0.3" />
          </g>
        ))}
      </g>

      {/* The ship's wake, then the ship. */}
      <g transform={`translate(${SHIP.x} ${SHIP.y}) rotate(${SHIP.angle})`}>
        <g fill="none" stroke="#f2fdff" strokeLinecap="round" className="qb-wake">
          <path d="M-80 22C-140 34 -200 60 -270 96" strokeWidth="7" opacity="0.75" />
          <path d="M-80 30C-130 60 -170 100 -220 150" strokeWidth="5" opacity="0.55" />
          <path d="M-96 26C-150 50 -200 84 -250 120" strokeWidth="3" opacity="0.5" strokeDasharray="14 10" />
        </g>
        <path d="M-84 24C-110 30 -130 40 -150 54L-140 60C-120 46 -100 38 -80 34Z" fill="#e9fbff" opacity="0.7" />
        <g className="qb-bob">
          <Ship />
        </g>
      </g>

      {/* The islands: shallows, surf, wet sand, dry sand, jungle. */}
      {layer('#7fe3e0', 34, 0.55)}
      {layer('#f4fdff', 8, 0.85)}
      {layer('#d9b06a', 2)}
      {layer('#f6dca0', -4)}
      {layer('#fbe9bf', -18, 0.7)}
      <g fill="#4f9f45">
        {ISLANDS.flatMap((isl, i) => (isl.jungle ?? []).map(([x, y, r], j) => <circle key={`${i}-${j}`} cx={x} cy={y} r={r} />))}
      </g>
      <g fill="#7cc35a">
        {ISLANDS.flatMap((isl, i) => (isl.jungle ?? []).map(([x, y, r], j) => <circle key={`${i}-${j}`} cx={x - r * 0.25} cy={y - r * 0.3} r={r * 0.55} />))}
      </g>

      <Volcano />
      <Turtle />
      <Wreck />
      <SkullIsland />
      <Lighthouse />
      <Jetty />

      {/* Shells and starfish. */}
      <g>
        {SHELLS.map(([x, y, k], i) =>
          k === 0 ? (
            <path key={i} transform={`translate(${x} ${y})`} d="M0 -6L1.8 -2L6 -1.6L2.8 1.4L3.6 5.6L0 3.4L-3.6 5.6L-2.8 1.4L-6 -1.6L-1.8 -2Z" fill="#ff8a5c" stroke="#a8401c" strokeWidth="0.8" />
          ) : k === 1 ? (
            <path key={i} transform={`translate(${x} ${y})`} d="M-5 3C-5 -3 5 -3 5 3Z" fill="#fff1e6" stroke="#c49a7a" strokeWidth="0.8" />
          ) : (
            <circle key={i} cx={x} cy={y} r="2.2" fill="#c9b08a" />
          ),
        )}
      </g>

      {/* Palms, back to front. */}
      {PALMS.map((p, i) => (
        <use key={i} href={href('palm')} transform={`translate(${p.x} ${p.y}) rotate(${n1(p.lean)}) scale(${(p.flip ? -p.s : p.s).toFixed(2)} ${p.s.toFixed(2)})`} />
      ))}

      {/* Gulls, and a little sailing boat out past the east island. */}
      <g stroke="#f8fafc" strokeWidth="2.6" fill="none" strokeLinecap="round" opacity="0.9">
        <path d="M980 470q7 -7 14 0q7 -7 14 0" />
        <path d="M1010 446q5 -5 10 0q5 -5 10 0" />
        <path d="M420 410q6 -6 12 0q6 -6 12 0" />
      </g>
      <g transform="translate(1316 864)" strokeLinejoin="round">
        <path d="M-20 0H20L14 8H-14Z" fill="#f4f1ea" stroke="#4b5563" strokeWidth="1.4" />
        <path d="M0 -2V-34L18 -6Z" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.2" />
        <path d="M-2 -6V-30L-16 -6Z" fill="#fff" stroke="#9ca3af" strokeWidth="1.2" />
      </g>

      <rect width={MAP_W} height={MAP_H} fill={url('isles-vignette')} />
    </g>
  );
});
