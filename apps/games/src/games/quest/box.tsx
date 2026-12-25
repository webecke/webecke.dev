/**
 * The Box: what Webecke Quest is won with. Always a plain brown cardboard shipping box with
 * packing tape (no logo, no store, no smile: it's a family joke about getting excited over a
 * delivery). Inside a Box is another, smaller Box. Shapes only.
 *
 * The box is drawn in a 3/4 view from its front corner. Each face is drawn flat in its own
 * little grid and slanted into place with a transform, so the tape, the label and the flaps
 * line up by construction.
 */
import { useEffect, useId, useRef, type CSSProperties } from 'react';
import { cn } from '@webecke/ui';
import { Marble } from './marbles';

/** The box's corners on screen: the top's front, left, right and back, and the height. */
const F = [84, 92] as const;
const LT = [26, 62] as const;
const RT = [176, 68] as const;
const BK = [118, 38] as const;
const H = 78;

/** The top, 92 along the box's length by 58 across; the front (right) face, 92 by 78; the left face, 58 by 78. */
const TOP = 'matrix(1 -0.26087 1 0.51724 26 62)';
const FRONT = 'matrix(1 -0.26087 0 1 84 92)';
const LEFT = 'matrix(1 0.51724 0 1 26 62)';

/** The flaps when open: where each one's free edge ends up from its hinge. */
const OPEN_BACK = [-9.9, -32.4] as const;
const OPEN_RIGHT = [9.9, -29.8] as const;
const OPEN_LEFT = [-27.25, 17] as const;
const OPEN_FRONT = [27.25, 24] as const;

/** One flap's grid: 92 (or 58) along its hinge, 29 out to its free edge. */
function flap(origin: readonly [number, number], along: readonly [number, number], out: readonly [number, number]) {
  return `matrix(${along[0]} ${along[1]} ${out[0] / 29} ${out[1] / 29} ${origin[0]} ${origin[1]})`;
}

const add = (a: readonly [number, number], b: readonly [number, number]) => [a[0] + b[0], a[1] + b[1]] as const;
const pts = (...p: (readonly [number, number])[]) => p.map(([x, y]) => `${x},${y}`).join(' ');

/** A straight edge torn into teeth: from x0 to x1 at y, the teeth reaching `depth` toward y + depth. */
function torn(x0: number, x1: number, y: number, depth: number) {
  const n = Math.max(2, Math.round(Math.abs(x1 - x0) / 2.2));
  let d = '';
  for (let i = 1; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const wob = ((i * 37) % 7) / 7;
    d += ` L${x.toFixed(2)} ${(y + (i % 2 ? depth * (0.5 + wob * 0.5) : 0)).toFixed(2)}`;
  }
  return d;
}

/** Faint vertical flutes, the corrugation showing through the paper. */
function Flutes({ w, h, step = 3.4, opacity = 0.06 }: { w: number; h: number; step?: number; opacity?: number }) {
  const xs: number[] = [];
  for (let x = step; x < w; x += step) xs.push(x);
  return <path d={xs.map((x) => `M${x.toFixed(1)} 0V${h}`).join('')} stroke="#3d2408" strokeOpacity={opacity} strokeWidth={0.8} />;
}

/** The gradients, defined once per picture and shared by the box and the box inside it. */
export function BoxDefs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-front`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#d9a466" />
        <stop offset="1" stopColor="#bb8248" />
      </linearGradient>
      <linearGradient id={`${id}-left`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#a56d39" />
        <stop offset="1" stopColor="#8b5a2c" />
      </linearGradient>
      <linearGradient id={`${id}-flapB`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#dfae70" />
        <stop offset="1" stopColor="#d3a064" />
      </linearGradient>
      <linearGradient id={`${id}-flapF`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ebbd80" />
        <stop offset="1" stopColor="#e0ad71" />
      </linearGradient>
      <linearGradient id={`${id}-inside`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#e9c48d" />
        <stop offset="1" stopColor="#cf9f63" />
      </linearGradient>
      <linearGradient id={`${id}-wallL`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#b98450" />
        <stop offset="0.7" stopColor="#6d4520" />
      </linearGradient>
      <linearGradient id={`${id}-wallR`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#8e5f32" />
        <stop offset="0.7" stopColor="#4a2d12" />
      </linearGradient>
      <linearGradient id={`${id}-tape`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#f3dcaa" />
        <stop offset="0.45" stopColor="#e8c98f" />
        <stop offset="1" stopColor="#dcb87a" />
      </linearGradient>
      <radialGradient id={`${id}-shadow`}>
        <stop offset="0" stopColor="#1a0f05" stopOpacity="0.42" />
        <stop offset="0.6" stopColor="#1a0f05" stopOpacity="0.18" />
        <stop offset="1" stopColor="#1a0f05" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${id}-glow`}>
        <stop offset="0" stopColor="#fffbe6" stopOpacity="1" />
        <stop offset="0.35" stopColor="#ffe48a" stopOpacity="0.85" />
        <stop offset="1" stopColor="#ffb938" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`${id}-ray`} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stopColor="#fff3b8" stopOpacity="0.95" />
        <stop offset="1" stopColor="#ffd25e" stopOpacity="0" />
      </linearGradient>
      <clipPath id={`${id}-mouth`}>
        <polygon points={pts(LT, BK, RT, F)} />
      </clipPath>
    </defs>
  );
}

/** The shipping label: shapes only, an address block and a barcode. In the front face's grid. */
function Label({ x, y }: { x: number; y: number }) {
  const bars = [1.2, 0.6, 0.6, 1.6, 0.6, 1, 0.6, 1.6, 1.2, 0.6, 0.6, 1, 1.6, 0.6, 1, 0.6, 1.2, 0.6, 1.6, 0.6];
  let bx = x + 3.5;
  return (
    <g>
      <rect x={x + 0.8} y={y + 1} width={38} height={28} rx={1.6} fill="#5a3714" opacity={0.18} />
      <rect x={x} y={y} width={38} height={28} rx={1.6} fill="#fbf7ee" />
      <rect x={x} y={y} width={38} height={5.5} rx={1.6} fill="#ece4d3" />
      <rect x={x + 3} y={y + 8} width={7} height={7} rx={0.8} fill="#3a3129" />
      <rect x={x + 4.6} y={y + 9.6} width={3.8} height={3.8} rx={0.4} fill="#fbf7ee" />
      <path d={`M${x + 13} ${y + 9}h20M${x + 13} ${y + 12.2}h15M${x + 13} ${y + 15.4}h18`} stroke="#9b8f7e" strokeWidth={1.3} strokeLinecap="round" />
      <path d={`M${x + 4} ${y + 2.8}h9M${x + 26} ${y + 2.8}h8`} stroke="#b3a691" strokeWidth={1.1} strokeLinecap="round" />
      {bars.map((w, i) => {
        const r = <rect key={i} x={bx} y={y + 18.5} width={w} height={7} fill="#2f2822" />;
        bx += w + 0.75;
        return i % 3 === 2 ? null : r;
      })}
    </g>
  );
}

/** A closed box, in the box's own coordinates (about 26 to 176 across, 38 to 170 down). */
export function ClosedBody({ id, label = true }: { id: string; label?: boolean }) {
  return (
    <g>
      {/* The left face, in shade, with the tape coming down over its top edge. */}
      <g transform={LEFT}>
        <rect width={58} height={H} fill={`url(#${id}-left)`} />
        <Flutes w={58} h={H} />
        <path className="quest-tape" d={`M25 0H33V22${torn(33, 25, 22, 2.6)}Z`} fill={`url(#${id}-tape)`} opacity={0.9} />
        <path d="M25 0V22M33 0V22" stroke="#9c7643" strokeOpacity={0.35} strokeWidth={0.6} />
        <path d="M0 1.2H58" stroke="#e9bd84" strokeOpacity={0.55} strokeWidth={1.2} strokeDasharray="1.4 1.1" />
      </g>
      {/* The front face, in the light, with the label and the this-way-up arrows. */}
      <g transform={FRONT}>
        <rect width={92} height={H} fill={`url(#${id}-front)`} />
        <Flutes w={92} h={H} />
        <rect width={92} height={5} fill="#fff" opacity={0.08} />
        <g stroke="#5c3816" strokeOpacity={0.5} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M11 22V13M8 16l3-3.4 3 3.4M18 22V13M15 16l3-3.4 3 3.4M7.5 25H21.5" />
        </g>
        {label && <Label x={44} y={36} />}
        <path d="M0 1.2H92" stroke="#f0c891" strokeOpacity={0.55} strokeWidth={1.2} strokeDasharray="1.4 1.1" />
      </g>
      {/* The top: two flaps meeting at the seam, taped shut. */}
      <g transform={TOP}>
        <rect width={92} height={29} fill={`url(#${id}-flapB)`} />
        <rect y={29} width={92} height={29} fill={`url(#${id}-flapF)`} />
        <Flutes w={92} h={58} step={4} opacity={0.045} />
        <path d="M0 29H92" stroke="#7a4d22" strokeOpacity={0.7} strokeWidth={0.9} />
        <path d="M0 30H92" stroke="#fff" strokeOpacity={0.25} strokeWidth={0.6} />
        <g className="quest-tape">
          <rect y={24.6} width={92} height={8.8} fill={`url(#${id}-tape)`} opacity={0.94} />
          <rect y={25.6} width={92} height={1.5} fill="#fff" opacity={0.45} />
          <path d="M0 24.6H92M0 33.4H92" stroke="#a98249" strokeOpacity={0.45} strokeWidth={0.5} />
          <path d="M14 27.8h18M50 30.6h26" stroke="#fff" strokeOpacity={0.3} strokeWidth={0.8} strokeLinecap="round" />
        </g>
      </g>
      {/* Edges: the front corner catches the light; a dark line keeps the shape crisp. */}
      <path d={`M${F[0]} ${F[1] + 1}V${F[1] + H - 1}`} stroke="#f4cf9a" strokeOpacity={0.75} strokeWidth={1.4} />
      <path d={`M${LT[0]} ${LT[1]}L${F[0]} ${F[1]}L${RT[0]} ${RT[1]}`} stroke="#f7d6a4" strokeOpacity={0.6} strokeWidth={1} fill="none" />
      <polygon
        points={pts(LT, BK, RT, add(RT, [0, H]), add(F, [0, H]), add(LT, [0, H]))}
        fill="none"
        stroke="#4f3014"
        strokeWidth={2.6}
        strokeLinejoin="round"
      />
    </g>
  );
}

/** The ground shadow under a box. */
export function BoxShadow({ id }: { id: string }) {
  return <ellipse cx={104} cy={152} rx={96} ry={30} fill={`url(#${id}-shadow)`} />;
}

/** The box inside the box, scaled into the mouth of the open one. */
const INNER = 'translate(54 4) scale(0.46)';

/** An open box: flaps folded out, a smaller box rising from inside in a glow. */
function OpenBody({ id, inner = true }: { id: string; inner?: boolean }) {
  return (
    <g>
      {/* The two far flaps lean back, their unprinted insides toward us. */}
      <g className="quest-flap quest-flap-back">
        <g transform={flap(LT, [1, -0.26087], OPEN_BACK)}>
          <rect width={92} height={29} fill={`url(#${id}-inside)`} />
          <Flutes w={92} h={29} step={3} opacity={0.08} />
          <path d={`M0 25H92${torn(92, 0, 29, -1.8)}V25Z`} fill={`url(#${id}-tape)`} opacity={0.9} />
          <polygon points="0,0 92,0 92,29 0,29" fill="none" stroke="#4f3014" strokeWidth={2.2} strokeLinejoin="round" />
        </g>
      </g>
      <g className="quest-flap quest-flap-right">
        <g transform={flap(BK, [1, 0.51724], OPEN_RIGHT)}>
          <rect width={58} height={29} fill="#cf9e62" />
          <rect width={58} height={29} fill="#000" opacity={0.06} />
          <Flutes w={58} h={29} step={3} opacity={0.08} />
          <polygon points="0,0 58,0 58,29 0,29" fill="none" stroke="#4f3014" strokeWidth={2.2} strokeLinejoin="round" />
        </g>
      </g>
      {/* The mouth: the far walls' insides, darker the deeper they go. */}
      <g clipPath={`url(#${id}-mouth)`}>
        <polygon points={pts(LT, BK, add(BK, [0, H]), add(LT, [0, H]))} fill={`url(#${id}-wallL)`} />
        <polygon points={pts(BK, RT, add(RT, [0, H]), add(BK, [0, H]))} fill={`url(#${id}-wallR)`} />
        <path d={`M${BK[0]} ${BK[1]}V${BK[1] + H}`} stroke="#2e1a08" strokeOpacity={0.4} strokeWidth={1} />
        <ellipse className="quest-box-glow" cx={101} cy={74} rx={70} ry={34} fill={`url(#${id}-glow)`} />
      </g>
      {/* The far rim, the paper's cut edge catching the light. */}
      <path d={`M${LT[0]} ${LT[1]}L${BK[0]} ${BK[1]}L${RT[0]} ${RT[1]}`} stroke="#e9c28a" strokeWidth={1.8} fill="none" strokeLinejoin="round" />
      {inner && (
        <>
          {/* Light pours out around the box inside. */}
          <g className="quest-box-rays" opacity={0.9}>
            <polygon points="78,74 60,-6 86,-6" fill={`url(#${id}-ray)`} />
            <polygon points="96,70 98,-8 118,-8" fill={`url(#${id}-ray)`} />
            <polygon points="114,72 140,-6 162,0" fill={`url(#${id}-ray)`} />
            <polygon points="70,76 20,10 40,4" fill={`url(#${id}-ray)`} opacity={0.6} />
            <polygon points="128,74 182,14 194,28" fill={`url(#${id}-ray)`} opacity={0.6} />
          </g>
          <ellipse className="quest-box-glow" cx={101} cy={58} rx={54} ry={40} fill={`url(#${id}-glow)`} />
          <g className="quest-box-inner">
            <g transform={INNER}>
              <ClosedBody id={id} label={false} />
            </g>
          </g>
        </>
      )}
      {/* The walls, over the bottom of the box inside. */}
      <g transform={LEFT}>
        <rect width={58} height={H} fill={`url(#${id}-left)`} />
        <Flutes w={58} h={H} />
        <path d={`M25 3.5${torn(25, 33, 1, 2.4)}V22${torn(33, 25, 22, 2.6)}Z`} fill={`url(#${id}-tape)`} opacity={0.9} />
      </g>
      <g transform={FRONT}>
        <rect width={92} height={H} fill={`url(#${id}-front)`} />
        <Flutes w={92} h={H} />
        <Label x={44} y={36} />
      </g>
      {/* The near rim. */}
      <path d={`M${LT[0]} ${LT[1]}L${F[0]} ${F[1]}L${RT[0]} ${RT[1]}`} stroke="#f2cf9a" strokeWidth={2.4} fill="none" strokeLinejoin="round" />
      {/* The near flaps fold out and down, their printed outsides up. */}
      <g className="quest-flap quest-flap-left">
        <g transform={flap(LT, [1, 0.51724], OPEN_LEFT)}>
          <rect width={58} height={29} fill="#c08a50" />
          <Flutes w={58} h={29} step={3} opacity={0.07} />
          <rect width={58} height={3} fill="#fff" opacity={0.1} />
          <polygon points="0,0 58,0 58,29 0,29" fill="none" stroke="#4f3014" strokeWidth={2.2} strokeLinejoin="round" />
        </g>
      </g>
      <g className="quest-flap quest-flap-front">
        <g transform={flap(F, [1, -0.26087], OPEN_FRONT)}>
          <rect width={92} height={29} fill={`url(#${id}-flapF)`} />
          <Flutes w={92} h={29} step={3.4} opacity={0.06} />
          <path d={`M0 24.6H92${torn(92, 0, 29, -1.8)}Z`} fill={`url(#${id}-tape)`} opacity={0.94} />
          <rect y={25.4} width={92} height={1} fill="#fff" opacity={0.4} />
          <polygon points="0,0 92,0 92,29 0,29" fill="none" stroke="#4f3014" strokeWidth={2.2} strokeLinejoin="round" />
        </g>
      </g>
      <polyline points={pts(add(RT, [0, H]), add(F, [0, H]), add(LT, [0, H]))} fill="none" stroke="#4f3014" strokeWidth={2.6} strokeLinejoin="round" />
      <path d={`M${LT[0]} ${LT[1]}V${LT[1] + H}M${RT[0]} ${RT[1]}V${RT[1] + H}`} stroke="#4f3014" strokeWidth={2.6} strokeLinecap="round" />
      <path d={`M${F[0]} ${F[1] + 2}V${F[1] + H - 1}`} stroke="#f4cf9a" strokeOpacity={0.75} strokeWidth={1.4} />
    </g>
  );
}

/** Every box picture shares this frame, so the closed and open boxes line up. */
const VIEW = '-14 -10 228 196';

/**
 * The Box, the trophy: a plain cardboard shipping box. Closed, it's taped shut; open, its
 * flaps are folded out and inside, glowing, is another Box.
 */
export function TheBox({ state = 'closed', className }: { state?: 'closed' | 'open'; className?: string }) {
  const id = useId();
  return (
    <svg viewBox={VIEW} className={cn('block', className)} aria-hidden>
      <BoxDefs id={id} />
      <BoxShadow id={id} />
      {state === 'open' ? <OpenBody id={id} /> : <ClosedBody id={id} />}
    </svg>
  );
}

/** Where each marble of the confetti flies (in % of the picture) and its color. */
const CONFETTI: { dx: number; dy: number; hue: number; d: number; s: number }[] = [
  { dx: -62, dy: -46, hue: 212, d: 0, s: 1 },
  { dx: 58, dy: -52, hue: 42, d: 0.04, s: 1.1 },
  { dx: -36, dy: -66, hue: 340, d: 0.08, s: 0.85 },
  { dx: 34, dy: -70, hue: 150, d: 0.02, s: 0.9 },
  { dx: -78, dy: -24, hue: 28, d: 0.1, s: 0.85 },
  { dx: 80, dy: -28, hue: 275, d: 0.06, s: 0.95 },
  { dx: -14, dy: -78, hue: 190, d: 0.12, s: 0.75 },
  { dx: 12, dy: -62, hue: 0, d: 0.14, s: 1 },
  { dx: -52, dy: -36, hue: 95, d: 0.16, s: 0.7 },
  { dx: 50, dy: -38, hue: 220, d: 0.18, s: 0.8 },
  { dx: -26, dy: -52, hue: 50, d: 0.2, s: 0.9 },
  { dx: 24, dy: -46, hue: 310, d: 0.22, s: 0.7 },
  { dx: 70, dy: -64, hue: 170, d: 0.1, s: 0.7 },
  { dx: -70, dy: -60, hue: 8, d: 0.12, s: 0.7 },
];

/** How long the reveal takes, start to settled. */
export const BOX_REVEAL_MS = 2500;

/**
 * The moment a Box is bought: the box shakes, the tape rips, the flaps burst open in a flash
 * of light, a smaller Box pops up and marbles fly. About 2.5 seconds, then `onDone`. People
 * who reduce motion see the open box straight away (`onDone` still comes after the same time).
 */
export function BoxReveal({ onDone, className }: { onDone?: () => void; className?: string }) {
  const id = useId();
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => done.current?.(), BOX_REVEAL_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className={cn('quest-reveal relative aspect-[228/196] w-full', className)} role="img" aria-label="The Box opens: inside is another Box">
      {/* Sun rays behind everything, turning slowly once the box is open. */}
      <svg viewBox="-100 -100 200 200" className="quest-reveal-rays pointer-events-none absolute inset-[-25%] h-[150%] w-[150%]" aria-hidden>
        <defs>
          <radialGradient id={`${id}-sun`}>
            <stop offset="0" stopColor="#fff6c9" stopOpacity="0.95" />
            <stop offset="0.5" stopColor="#ffd45c" stopOpacity="0.35" />
            <stop offset="1" stopColor="#ffb938" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle r={70} fill={`url(#${id}-sun)`} />
        <g className="quest-reveal-spin">
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M0 0L-9 -100H9Z" fill="#ffe08a" opacity={i % 2 ? 0.22 : 0.38} transform={`rotate(${i * 30})`} />
          ))}
        </g>
      </svg>
      <svg viewBox={VIEW} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <BoxDefs id={id} />
        <BoxShadow id={id} />
        <g className="quest-reveal-closed">
          <ClosedBody id={id} />
        </g>
        <g className="quest-reveal-open">
          <OpenBody id={id} />
        </g>
        {/* The strip of tape, ripped off and flung away. */}
        <g className="quest-reveal-tape">
          <g transform={TOP}>
            <rect y={24.6} width={92} height={8.8} fill={`url(#${id}-tape)`} />
            <rect y={25.6} width={92} height={1.5} fill="#fff" opacity={0.45} />
          </g>
        </g>
        <circle className="quest-reveal-flash" cx={101} cy={66} r={60} fill={`url(#${id}-glow)`} />
      </svg>
      {/* Marble confetti, out of the box's mouth. */}
      <div className="quest-reveal-confetti pointer-events-none absolute inset-0" aria-hidden>
        {CONFETTI.map((m, i) => (
          <Marble
            key={i}
            hue={m.hue}
            className="quest-confetti absolute left-[45%] top-[31%] w-[8%]"
            style={{ '--dx': `${m.dx * 8}%`, '--dy': `${m.dy * 8}%`, '--d': `${1.05 + m.d}s`, '--s': m.s } as CSSProperties}
          />
        ))}
      </div>
    </div>
  );
}
