/**
 * Rounds' pictures: the flat portraits on the cards (a preset per kind of person, which a
 * case's `cast` can change), the meter icons, and the game's icon. Plain SVG elements,
 * so nothing here needs inline styles.
 */
import { cn } from '@webecke/ui';
import { useId } from 'react';
import type { CastMember, Meter, RoundsCase } from '../../../shared/rounds/rules';

/** Lighter (amt > 0) or darker (amt < 0) by a share of the way to white or black. */
function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  return '#' + ((1 << 24) | (f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).slice(1);
}

type Look = Required<Omit<CastMember, 'preset' | 'capColor'>> & { capColor?: string };

export const PRESETS: Record<string, Look> = {
  default: { skin: '#d9a27e', hair: '#3b2a1e', hairStyle: 'short', top: 'scrubs', topColor: '#5b8fb0', extras: [], mood: 'neutral', bg: '#dfe7ea' },
  medic: { skin: '#c98e6b', hair: '#2b1d14', hairStyle: 'long', top: 'uniform', topColor: '#1f3a5f', extras: ['radio'], mood: 'neutral', bg: '#f6c445' },
  nurse: { skin: '#8d5a3b', hair: '#1a1210', hairStyle: 'cap', capColor: '#e4572e', top: 'scrubs', topColor: '#2d6f9a', extras: [], mood: 'neutral', bg: '#ffb4a2' },
  resident: { skin: '#f1c7a5', hair: '#6b3d1f', hairStyle: 'short', top: 'coat', topColor: '#6fa8dc', extras: ['stetho'], mood: 'neutral', bg: '#9fd3ff' },
  attending: { skin: '#e0a983', hair: '#a3a3a3', hairStyle: 'short', top: 'coat', topColor: '#2f4858', extras: ['glasses', 'stetho', 'tie'], mood: 'neutral', bg: '#ffd166' },
  pharmacist: { skin: '#b97a56', hair: '#151515', hairStyle: 'bun', top: 'coat', topColor: '#e76f51', extras: ['glasses'], mood: 'smile', bg: '#b8e0d2' },
  neurologist: { skin: '#6b4430', hair: '#121212', hairStyle: 'curly', top: 'coat', topColor: '#264653', extras: ['stetho'], mood: 'neutral', bg: '#c3b5ff' },
  patient: { skin: '#e8b796', hair: '#3a2618', hairStyle: 'short', top: 'gown', topColor: '#9cc9e3', extras: [], mood: 'worry', bg: '#dfe7ea' },
  friend: { skin: '#a86b4c', hair: '#1b1b1b', hairStyle: 'curly', top: 'hoodie', topColor: '#f08a24', extras: [], mood: 'worry', bg: '#a7d8ff' },
  dean: { skin: '#efc19f', hair: '#c9c3b8', hairStyle: 'short', top: 'suit', topColor: '#2e3440', extras: ['tie', 'glasses'], mood: 'neutral', bg: '#f1d6a6' },
  family: { skin: '#d9a07a', hair: '#cfcfcf', hairStyle: 'bald', top: 'cardigan', topColor: '#7a4e2d', extras: ['glasses'], mood: 'worry', bg: '#ffcf9e' },
};

const HEX = /^#[0-9a-f]{6}$/i;

/** How a card's speaker looks: the case's cast entry over its preset, or a preset by name. */
export function lookOf(c: RoundsCase, speaker: string | undefined): Look {
  const sp = speaker || 'default';
  const fromCase = c.cast?.[sp];
  const base = PRESETS[fromCase?.preset ?? sp] ?? PRESETS.default!;
  const look: Look = { ...base, ...fromCase } as Look;
  // Colors come from JSON people paste in: keep only real ones.
  for (const k of ['skin', 'hair', 'topColor', 'bg', 'capColor'] as const) if (look[k] !== undefined && !HEX.test(look[k]!)) look[k] = base[k] ?? PRESETS.default![k as 'skin'];
  if (!Array.isArray(look.extras)) look.extras = [];
  return look;
}

const INK = '#0b1d26';

export function Portrait({ look: p, className }: { look: Look; className?: string }) {
  const id = 'rp' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const s = p.skin;
  const sd = shade(s, -0.16);
  const tc = p.topColor;
  const tcd = shade(tc, -0.25);
  const hair = p.hair;
  const ex = new Set(p.extras);
  const brow = shade(hair, -0.35);
  const torso = p.top === 'gown' ? `url(#${id})` : p.top === 'coat' ? '#f7f8f6' : tc;
  const shortHair = <path d="M72 66c-3-26 12-38 30-38 18 0 30 12 26 38-4-12-14-20-28-20s-24 8-28 20z" fill={hair} />;
  const mouth = { smile: 'M91 87q9 6 18 0', worry: 'M92 90q8-5 16 0', droop: 'M91 92q8 0 17-5', neutral: 'M92 88h16' }[p.mood] ?? 'M92 88h16';
  return (
    <svg viewBox="0 0 200 160" preserveAspectRatio="xMidYMax meet" aria-hidden className={className}>
      <rect width="200" height="160" fill={p.bg} />
      {p.top === 'gown' && (
        <defs>
          <pattern id={id} width="10" height="10" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill={tc} />
            <circle cx="5" cy="5" r="1.4" fill={tcd} />
          </pattern>
        </defs>
      )}
      <circle cx="100" cy="76" r="66" fill="#fff" opacity=".35" />
      {/* hair behind the head */}
      {p.hairStyle === 'long' && <path d="M66 66C62 26 138 26 134 66l6 58c-20 10-60 10-80 0z" fill={hair} />}
      {p.hairStyle === 'bun' && <circle cx="100" cy="31" r="12" fill={hair} />}
      {/* neck and body */}
      <path d="M88 84h24v26c-6 5-18 5-24 0z" fill={s} />
      <path d="M88 96h24v7H88z" fill={INK} opacity=".12" />
      <path d="M26 160c2-34 30-52 74-52s72 18 74 52z" fill={torso} />
      <path d="M100 108c44 0 72 18 74 52h-74z" fill={INK} opacity=".12" />
      {p.top === 'scrubs' && (
        <>
          <path d="M86 109l14 20 14-20z" fill={s} />
          <path d="M124 132h16v10h-16z" fill={tcd} opacity=".6" />
        </>
      )}
      {p.top === 'coat' && (
        <>
          <path d="M84 109l16 40 16-40z" fill={tc} />
          <path d="M84 109l12 51M116 109l-12 51" stroke="#c6ccd0" strokeWidth="2.5" fill="none" />
        </>
      )}
      {p.top === 'gown' && <path d="M84 109q16 14 32 0z" fill={s} />}
      {p.top === 'hoodie' && (
        <>
          <path d="M70 114q30 20 60 0l-6-8q-24 14-48 0z" fill={tcd} />
          <path d="M92 122v18M108 122v18" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
      {p.top === 'suit' && (
        <>
          <path d="M86 109l14 36 14-36z" fill="#fff" />
          <path d="M86 109l10 30-8 21M114 109l-10 30 8 21" stroke={tcd} strokeWidth="3" fill="none" />
        </>
      )}
      {p.top === 'uniform' && (
        <>
          <path d="M86 109l14 14 14-14z" fill={s} />
          <path d="M82 108l18 16-10 7zM118 108l-18 16 10 7z" fill={tcd} />
          <circle cx="146" cy="136" r="8" fill="#f6c445" />
          <path d="M146 131v10M141 136h10" stroke="#1f3a5f" strokeWidth="2.5" />
        </>
      )}
      {p.top === 'cardigan' && (
        <>
          <path d="M86 109l14 38 14-38z" fill="#efe6d6" />
          <circle cx="100" cy="152" r="2.2" fill={tcd} />
        </>
      )}
      {ex.has('tie') && <path d="M97 113h6l3 28-6 7-6-7z" fill="#b23a48" />}
      {ex.has('stetho') && (
        <>
          <path d="M82 110c-4 22 2 34 16 38M118 110c4 22-2 34-16 38" stroke="#2b2f33" strokeWidth="3" fill="none" />
          <circle cx="100" cy="150" r="5" fill="#a7b1b8" stroke="#2b2f33" strokeWidth="2" />
        </>
      )}
      {ex.has('radio') && (
        <>
          <rect x="52" y="120" width="13" height="19" rx="2" fill="#1b1f22" />
          <rect x="55" y="110" width="3" height="11" fill="#1b1f22" />
        </>
      )}
      {/* head */}
      <circle cx="72" cy="72" r="6.5" fill={s} />
      <circle cx="128" cy="72" r="6.5" fill={sd} />
      <ellipse cx="100" cy="68" rx="28" ry="32" fill={s} />
      <path d="M100 36a28 32 0 0 1 0 64a20 32 0 0 0 0-64z" fill={INK} opacity=".08" />
      {/* hair in front */}
      {(p.hairStyle === 'short' || p.hairStyle === 'bun' || p.hairStyle === 'long') && shortHair}
      {p.hairStyle === 'long' && <path d="M72 64c-4 14-4 30 0 40l6-2c-2-12-2-26 0-38zM128 64c4 14 4 30 0 40l-6-2c2-12 2-26 0-38z" fill={hair} />}
      {p.hairStyle === 'curly' &&
        [
          [76, 55, 9],
          [82, 43, 10],
          [94, 36, 10],
          [106, 36, 10],
          [118, 43, 10],
          [124, 55, 9],
        ].map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={hair} />)}
      {p.hairStyle === 'cap' && (
        <>
          <path d="M70 64c-2-30 14-38 30-38s32 8 30 38c-8-8-18-11-30-11s-22 3-30 11z" fill={p.capColor ?? '#4b7bec'} />
          <path d="M80 44h40" stroke="#fff" strokeWidth="2" opacity=".5" />
        </>
      )}
      {p.hairStyle === 'bald' && <path d="M74 58c-2 8-1 16 1 22M126 58c2 8 1 16-1 22" stroke={hair} strokeWidth="7" strokeLinecap="round" fill="none" />}
      {/* face */}
      <path d={p.mood === 'worry' ? 'M82 62l12-4M106 58l12 4' : 'M82 61h12M106 61h12'} stroke={brow} strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <circle cx="89" cy="70" r="3" fill="#1b1b1b" />
      <circle cx="111" cy="70" r="3" fill="#1b1b1b" />
      <path d="M100 72q4 8-1 10" stroke={sd} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      {ex.has('flush') && (
        <>
          <circle cx="82" cy="81" r="6" fill="#e4572e" opacity=".3" />
          <circle cx="118" cy="81" r="6" fill="#e4572e" opacity=".3" />
        </>
      )}
      <path d={mouth} stroke="#7a3b2e" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      {ex.has('sweat') && <path d="M124 47q4 6 0 9q-4-3 0-9zM77 53q3 5 0 7q-3-2 0-7z" fill="#5ab4e5" />}
      {ex.has('glasses') && (
        <g fill="none" stroke="#1f2428" strokeWidth="2.4">
          <circle cx="89" cy="70" r="8" />
          <circle cx="111" cy="70" r="8" />
          <path d="M97 70h6M81 69l-8-2M119 69l8-2" />
        </g>
      )}
      {ex.has('mask') && (
        <>
          <path d="M78 78q22-6 44 0l-2 14q-20 10-40 0z" fill="#cfe6f3" />
          <path d="M78 80l-6-6M122 80l6-6" stroke="#cfe6f3" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

const ICONS: Record<Meter, string> = {
  stability: 'M12 21s-7.5-4.6-9.6-9.3C.9 8.1 3.3 4 7.1 4c2.1 0 3.7 1.1 4.9 2.8C13.2 5.1 14.8 4 16.9 4c3.8 0 6.2 4.1 4.7 7.7C19.5 16.4 12 21 12 21z',
  time: 'M6 2h12v2.5c0 3-2.6 5.2-4.6 7.5 2 2.3 4.6 4.5 4.6 7.5V22H6v-2.5c0-3 2.6-5.2 4.6-7.5C8.6 9.7 6 7.5 6 4.5z',
  trust: 'M3 3.5h18v12.5H10.5L5 21v-5H3z',
  resources: 'M2 22V8l10-6 10 6v14zM10.5 9v3h-3v3h3v3h3v-3h3v-3h-3V9z',
};

export function MeterIcon({ meter, className }: { meter: Meter; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path d={ICONS[meter]} fillRule="evenodd" fill="currentColor" />
    </svg>
  );
}

/** The game's icon: a swipe card with an ECG trace, on clinical teal. */
export function RoundsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" aria-hidden className={cn('rounded-2xl', className)}>
      <rect width="512" height="512" fill="#145c74" />
      <rect x="128" y="104" width="250" height="320" rx="34" fill="#0d4254" transform="rotate(-10 253 264)" />
      <rect x="142" y="96" width="250" height="320" rx="34" fill="#fff" transform="rotate(6 267 256)" />
      <g transform="rotate(6 267 256)">
        <rect x="142" y="96" width="250" height="132" rx="34" fill="#8fd0e8" />
        <rect x="142" y="190" width="250" height="38" fill="#8fd0e8" />
        <path d="M168 300h52l18-46 28 98 26-74 14 22h64" fill="none" stroke="#e63946" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="176" y="366" width="130" height="16" rx="8" fill="#c4dde7" />
        <path d="M255 122h24v30h30v24h-30v30h-24v-30h-30v-24h30z" fill="#fff" />
      </g>
    </svg>
  );
}
