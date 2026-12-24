/**
 * Lowstar's pictures, all drawn from shapes: the icon, each hero's portrait (from its
 * `look` in shared/lowstar/data.ts), the monsters, and the six element marks.
 */
import { cn } from '@webecke/ui';
import type { ReactElement } from 'react';
import { ELEMENT_INFO, type Element, type HeroDef, type Shape } from '../../../shared/lowstar/data';

/** The icon: a slim tower under a falling star. */
export function LowstarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <defs>
        <linearGradient id="lowstar-icon-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a1650" />
          <stop offset="0.6" stopColor="#5a1f56" />
          <stop offset="1" stopColor="#a3245f" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" fill="url(#lowstar-icon-sky)" />
      <circle cx="80" cy="90" r="5" fill="#ffffff" />
      <circle cx="150" cy="190" r="3" fill="#ffffff" />
      <circle cx="430" cy="250" r="4" fill="#ffffff" />
      <circle cx="400" cy="70" r="3" fill="#ffffff" />
      <polygon points="300,200 340,95 470,40 360,120" fill="#ffd166" opacity="0.35" />
      <polygon points="340,40 356,84 402,86 366,114 378,158 340,132 302,158 314,114 278,86 324,84" fill="#ffd166" />
      <polygon points="196,512 216,250 296,250 316,512" fill="#2b1838" />
      <polygon points="206,250 256,170 306,250" fill="#3d2350" />
      <rect x="226" y="290" width="22" height="34" rx="11" fill="#ffd166" />
      <rect x="264" y="360" width="22" height="34" rx="11" fill="#ffd166" opacity="0.8" />
      <rect x="232" y="430" width="22" height="34" rx="11" fill="#ffd166" opacity="0.6" />
      <ellipse cx="256" cy="512" rx="220" ry="40" fill="#2b1838" />
    </svg>
  );
}

/** An element's mark: a small colored disc with its sign. */
export function ElementMark({ element, className }: { element: Element; className?: string }) {
  const info = ELEMENT_INFO[element];
  return (
    <svg viewBox="0 0 24 24" className={cn('size-5 shrink-0', className)} role="img" aria-label={info.name}>
      <circle cx="12" cy="12" r="11" fill={info.color} stroke={info.dark} strokeWidth="1.5" />
      <g fill="#ffffff">{SIGNS[element]}</g>
    </svg>
  );
}

const SIGNS: Record<Element, ReactElement> = {
  ember: <path d="M12 4c1 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3-1-3 0-6 1-8z" />,
  tide: <path d="M12 4c2 4 5 6 5 9a5 5 0 0 1-10 0c0-3 3-5 5-9z" />,
  spark: <path d="M13 3 6 13h5l-1 8 7-10h-5z" />,
  gale: <path d="M5 9h9a2.5 2.5 0 1 0-2.5-2.5h-1.8A4.3 4.3 0 1 1 14 11H5zm0 4h11a3 3 0 1 1-3 3h1.8a1.2 1.2 0 1 0 1.2-1.2H5z" />,
  stone: <path d="M12 4 19 10 15 20H9L5 10z" />,
  dusk: <path d="M14 4a8 8 0 1 0 6 12A7 7 0 0 1 14 4z" />,
};

/** A hero's portrait: a round face with its hair, eyes and one accessory, on its element's color. */
export function Portrait({ hero, className, gray }: { hero: HeroDef; className?: string; gray?: boolean }) {
  const { skin, hair, style, eyes, acc } = hero.look;
  const el = ELEMENT_INFO[hero.element];
  const id = `lowstar-p-${hero.id}`;
  return (
    <svg viewBox="0 0 100 100" className={cn('shrink-0', gray && 'grayscale', className)} aria-hidden>
      <defs>
        <radialGradient id={id} cx="0.5" cy="0.35" r="0.75">
          <stop offset="0" stopColor={el.color} />
          <stop offset="1" stopColor={el.dark} />
        </radialGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${id})`} />
      {/* Shoulders. */}
      <path d="M18 100c2-16 14-24 32-24s30 8 32 24z" fill={el.dark} />
      <path d="M38 78h24l-4 10h-16z" fill={skin} />
      {/* Hair behind the head. */}
      {style === 2 && <path d="M24 46c0-20 12-30 26-30s26 10 26 30v30c-6 4-12 4-16 2V50H40v28c-4 2-10 2-16-2z" fill={hair} />}
      {style === 3 && <path d="M26 50c-8 10-6 22 0 26 4-6 6-14 6-26zM74 50c8 10 6 22 0 26-4-6-6-14-6-26z" fill={hair} />}
      {style === 5 && <path d="M22 52c0-24 12-36 28-36s28 12 28 36l-6 6-44 0z" fill={hair} />}
      {/* Head. */}
      <ellipse cx="50" cy="50" rx="23" ry="25" fill={skin} />
      <ellipse cx="37" cy="58" rx="4" ry="2.5" fill="#f08fa0" opacity="0.5" />
      <ellipse cx="63" cy="58" rx="4" ry="2.5" fill="#f08fa0" opacity="0.5" />
      {/* Eyes and mouth. */}
      <ellipse cx="41" cy="51" rx="3.4" ry="4.4" fill={eyes} />
      <ellipse cx="59" cy="51" rx="3.4" ry="4.4" fill={eyes} />
      <circle cx="42.2" cy="49.4" r="1.2" fill="#ffffff" />
      <circle cx="60.2" cy="49.4" r="1.2" fill="#ffffff" />
      <path d="M45 62q5 4 10 0" stroke="#7a3b2e" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      {/* Hair in front. */}
      {HAIR_FRONT[style % HAIR_FRONT.length](hair)}
      {/* The accessory. */}
      {ACCESSORIES[acc % ACCESSORIES.length](el.color)}
    </svg>
  );
}

const HAIR_FRONT: ((c: string) => ReactElement)[] = [
  // Short and spiky.
  (c) => <path d="M26 46c-2-18 10-28 24-28s26 8 25 26l-6-6-4 6-5-8-5 7-5-8-5 8-4-6z" fill={c} />,
  // Neat side part.
  (c) => <path d="M27 48c-3-20 9-30 23-30s25 10 23 30c-6-6-16-14-30-12-6 2-10 6-16 12z" fill={c} />,
  // Long with a fringe.
  (c) => <path d="M27 46c-1-18 10-28 23-28s24 10 23 28c-4-4-8-8-12-8-4 4-10 6-22 6-5 0-8 1-12 2z" fill={c} />,
  // Twin tails with bangs.
  (c) => (
    <g fill={c}>
      <path d="M27 46c-1-18 10-28 23-28s24 10 23 28l-5-6-6 4-6-6-6 6-6-4-6 6z" />
      <circle cx="24" cy="34" r="7" />
      <circle cx="76" cy="34" r="7" />
    </g>
  ),
  // A tall swept crest.
  (c) => <path d="M28 46c-2-14 4-22 12-26 2-8 12-12 22-6-4 2-6 4-6 6 10 2 18 10 17 26-6-8-12-12-20-12-10 0-18 6-25 12z" fill={c} />,
  // A heavy hood of hair.
  (c) => <path d="M26 50c-2-20 10-32 24-32s26 12 24 32c-4-8-10-14-24-14S30 42 26 50z" fill={c} />,
];

const ACCESSORIES: ((c: string) => ReactElement | null)[] = [
  () => null,
  // A headband.
  (c) => <rect x="27" y="36" width="46" height="6" rx="3" fill={c} stroke="#ffffff" strokeWidth="1" />,
  // Round glasses.
  () => (
    <g fill="none" stroke="#2b2230" strokeWidth="1.6">
      <circle cx="41" cy="51" r="6" />
      <circle cx="59" cy="51" r="6" />
      <path d="M47 51h6" />
    </g>
  ),
  // A little star crown.
  () => <polygon points="50,14 53,22 61,22 55,27 57,35 50,30 43,35 45,27 39,22 47,22" fill="#ffd166" stroke="#a37400" strokeWidth="1" />,
  // A flower in the hair.
  (c) => (
    <g>
      <circle cx="70" cy="32" r="5" fill="#ffffff" />
      <circle cx="70" cy="32" r="2.5" fill={c} />
    </g>
  ),
  // A pointed hat.
  (c) => <path d="M30 34 50 4l20 30z" fill={c} stroke="#ffffff" strokeWidth="1" />,
];

/** A monster, by its shape and color. Bosses wear a crown and glow. */
export function MonsterArt({ shape, color, boss, className }: { shape: Shape; color: string; boss?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cn('shrink-0 overflow-visible', className)} aria-hidden>
      {boss && <circle cx="50" cy="55" r="46" fill={color} opacity="0.25" />}
      <ellipse cx="50" cy="94" rx="30" ry="5" fill="#000000" opacity="0.25" />
      {BODIES[shape](color)}
      {boss && <polygon points="34,14 40,2 46,12 50,0 54,12 60,2 66,14" fill="#ffd166" stroke="#a37400" strokeWidth="1.5" />}
    </svg>
  );
}

const eyes = (y: number, gap = 10, r = 4) => (
  <g>
    <circle cx={50 - gap} cy={y} r={r} fill="#ffffff" />
    <circle cx={50 + gap} cy={y} r={r} fill="#ffffff" />
    <circle cx={50 - gap + 1} cy={y + 1} r={r / 2} fill="#1c1424" />
    <circle cx={50 + gap + 1} cy={y + 1} r={r / 2} fill="#1c1424" />
  </g>
);

const BODIES: Record<Shape, (c: string) => ReactElement> = {
  blob: (c) => (
    <g>
      <path d="M14 90c0-34 16-58 36-58s36 24 36 58z" fill={c} />
      <ellipse cx="38" cy="52" rx="8" ry="5" fill="#ffffff" opacity="0.35" />
      {eyes(64)}
    </g>
  ),
  winged: (c) => (
    <g>
      <path d="M48 50C30 20 6 26 8 46s22 24 40 14z" fill={c} opacity="0.75" />
      <path d="M52 50c18-30 42-24 40-4s-22 24-40 14z" fill={c} opacity="0.75" />
      <ellipse cx="50" cy="62" rx="12" ry="24" fill={c} />
      <path d="M44 38 38 24M56 38l6-14" stroke={c} strokeWidth="3" strokeLinecap="round" />
      {eyes(52, 5, 3)}
    </g>
  ),
  beast: (c) => (
    <g>
      <ellipse cx="54" cy="66" rx="34" ry="20" fill={c} />
      <circle cx="28" cy="50" r="18" fill={c} />
      <polygon points="16,38 18,20 28,34" fill={c} />
      <polygon points="32,32 40,16 42,34" fill={c} />
      <rect x="30" y="80" width="8" height="12" rx="3" fill={c} />
      <rect x="66" y="80" width="8" height="12" rx="3" fill={c} />
      <circle cx="22" cy="48" r="3" fill="#ffffff" />
      <circle cx="33" cy="48" r="3" fill="#ffffff" />
      <circle cx="22" cy="49" r="1.5" fill="#1c1424" />
      <circle cx="33" cy="49" r="1.5" fill="#1c1424" />
      <path d="M20 58h14" stroke="#ffffff" strokeWidth="2" />
    </g>
  ),
  golem: (c) => (
    <g>
      <rect x="26" y="40" width="48" height="44" rx="6" fill={c} />
      <rect x="34" y="16" width="32" height="28" rx="5" fill={c} />
      <rect x="8" y="42" width="16" height="34" rx="5" fill={c} />
      <rect x="76" y="42" width="16" height="34" rx="5" fill={c} />
      <rect x="30" y="84" width="14" height="10" rx="2" fill={c} />
      <rect x="56" y="84" width="14" height="10" rx="2" fill={c} />
      <rect x="40" y="26" width="20" height="6" rx="3" fill="#ffd166" />
      <circle cx="50" cy="60" r="7" fill="#000000" opacity="0.2" />
    </g>
  ),
  eye: (c) => (
    <g>
      <circle cx="50" cy="52" r="32" fill={c} />
      <ellipse cx="50" cy="52" rx="20" ry="14" fill="#ffffff" />
      <circle cx="50" cy="52" r="9" fill="#1c1424" />
      <circle cx="53" cy="49" r="3" fill="#ffffff" />
      <path d="M20 30 12 20M80 30l8-10M50 18V6" stroke={c} strokeWidth="4" strokeLinecap="round" />
    </g>
  ),
  imp: (c) => (
    <g>
      <ellipse cx="50" cy="70" rx="18" ry="20" fill={c} />
      <circle cx="50" cy="42" r="20" fill={c} />
      <polygon points="32,32 26,12 42,26" fill={c} />
      <polygon points="68,32 74,12 58,26" fill={c} />
      <path d="M68 76q20 0 16-18" stroke={c} strokeWidth="4" fill="none" strokeLinecap="round" />
      {eyes(42, 8, 4)}
      <path d="M42 52q8 6 16 0" stroke="#1c1424" strokeWidth="2" fill="none" />
    </g>
  ),
  jelly: (c) => (
    <g>
      <path d="M18 56c0-22 14-36 32-36s32 14 32 36z" fill={c} opacity="0.9" />
      <path d="M24 56v26M36 56v34M50 56v28M64 56v34M76 56v24" stroke={c} strokeWidth="5" strokeLinecap="round" opacity="0.8" />
      <ellipse cx="38" cy="34" rx="8" ry="4" fill="#ffffff" opacity="0.4" />
      {eyes(44)}
    </g>
  ),
  crab: (c) => (
    <g>
      <ellipse cx="50" cy="64" rx="30" ry="18" fill={c} />
      <circle cx="16" cy="38" r="12" fill={c} />
      <circle cx="84" cy="38" r="12" fill={c} />
      <path d="M10 34h12M78 34h12" stroke="#000000" strokeWidth="3" opacity="0.3" />
      <path d="M22 48l10 10M78 48 68 58M26 78l-8 12M74 78l8 12M38 80l-4 12M62 80l4 12" stroke={c} strokeWidth="4" strokeLinecap="round" />
      <path d="M42 48V40M58 48V40" stroke={c} strokeWidth="3" />
      {eyes(38, 8, 4)}
    </g>
  ),
  mushroom: (c) => (
    <g>
      <rect x="36" y="50" width="28" height="40" rx="10" fill="#f3e6d0" />
      <path d="M10 56c0-26 18-42 40-42s40 16 40 42z" fill={c} />
      <circle cx="32" cy="34" r="5" fill="#ffffff" opacity="0.8" />
      <circle cx="60" cy="28" r="6" fill="#ffffff" opacity="0.8" />
      <circle cx="74" cy="44" r="4" fill="#ffffff" opacity="0.8" />
      <circle cx="44" cy="68" r="3" fill="#1c1424" />
      <circle cx="56" cy="68" r="3" fill="#1c1424" />
    </g>
  ),
  wyrm: (c) => (
    <g>
      <path d="M16 90c0-20 30-16 30-34S30 30 46 18s32 0 30 16-14 16-14 16" stroke={c} strokeWidth="16" fill="none" strokeLinecap="round" />
      <circle cx="62" cy="26" r="16" fill={c} />
      <polygon points="70,12 84,6 76,20" fill={c} />
      <circle cx="58" cy="24" r="3.5" fill="#ffffff" />
      <circle cx="68" cy="24" r="3.5" fill="#ffffff" />
      <circle cx="59" cy="25" r="1.8" fill="#1c1424" />
      <circle cx="69" cy="25" r="1.8" fill="#1c1424" />
    </g>
  ),
  knight: (c) => (
    <g>
      <path d="M26 92 30 48h40l4 44z" fill={c} />
      <path d="M32 50c0-24 8-34 18-34s18 10 18 34z" fill={c} />
      <rect x="38" y="34" width="24" height="5" rx="2" fill="#ffd166" />
      <rect x="74" y="20" width="5" height="64" rx="2" fill="#c8ccd8" />
      <rect x="68" y="76" width="17" height="5" rx="2" fill="#8a6a3a" />
      <path d="M14 56h18v22c0 6-9 10-9 10s-9-4-9-10z" fill={c} stroke="#ffd166" strokeWidth="2" />
    </g>
  ),
  star: (c) => (
    <g>
      <polygon points="50,6 61,36 94,38 68,58 77,90 50,72 23,90 32,58 6,38 39,36" fill={c} />
      <polygon points="50,24 56,40 72,41 59,51 64,68 50,58 36,68 41,51 28,41 44,40" fill="#1c1424" opacity="0.55" />
      {eyes(50, 7, 3.5)}
    </g>
  ),
};

/** A row of small stars. */
export function Stars({ n, of = 5, className }: { n: number; of?: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-px', className)} aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}>
      {Array.from({ length: of }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" className={cn('size-3.5', i < n ? 'fill-[#ffc53d] stroke-[#a37400]' : 'fill-transparent stroke-current opacity-30')} aria-hidden>
          <polygon points="12,2 15,9 22,9.5 16.5,14 18.5,21 12,17 5.5,21 7.5,14 2,9.5 9,9" strokeWidth="1.5" />
        </svg>
      ))}
    </span>
  );
}
