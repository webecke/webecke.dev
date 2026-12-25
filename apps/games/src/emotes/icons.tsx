/**
 * The emotes, drawn for this app: glass marbles with faces (Webecke Quest's marbles), two
 * goat hooves clapping, a gloved thumb, a GG badge, and a few silly things (a potato, some
 * cheese, and Quest's plain brown box). Flat shapes with one dark outline, so they read at
 * 30px on a phone and across the room on a TV. shared/emotes.ts lists them.
 */
import type { ReactNode } from 'react';
import type { Emote } from '../../shared/emotes';

export const EMOTE_NAMES: Record<Emote, string> = {
  smile: 'Smiling',
  laugh: 'Laughing',
  shock: 'Shocked',
  cry: 'Crying',
  heart: 'Heart',
  fire: 'On fire',
  clap: 'Clap',
  up: 'Thumbs up',
  sideways: 'Thumbs sideways',
  down: 'Thumbs down',
  gg: 'Good game',
  potato: 'Potato',
  cheese: 'Cheese',
  box: 'Box',
};

const INK = '#2b1638';
const line = { fill: 'none', stroke: INK, strokeWidth: 3.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** A glass marble: its ribbon of color, a shaded edge and a shine, with a face on it. */
function Marble({ glass, shade, ribbon, children }: { glass: string; shade: string; ribbon: string; children: ReactNode }) {
  return (
    <>
      <circle cx="32" cy="33" r="26" fill={glass} />
      <path d="M12 17 C24 25 40 6 53 18 C56 22 57.5 26 58 31 C46 17 24 36 7.5 24 C8.5 21 10 19 12 17Z" fill={ribbon} />
      <path d="M6 33 A26 26 0 0 0 58 33 A27.5 21 0 0 1 6 33Z" fill={shade} />
      <circle cx="32" cy="33" r="26" {...line} />
      <ellipse cx="20" cy="16.5" rx="6" ry="3.2" transform="rotate(-38 20 16.5)" fill="#fff" />
      {children}
    </>
  );
}

/** One goat hoof, the left of the two. */
const Hoof = () => (
  <g transform="rotate(24 20 40)">
    <path d="M12 41 H29 V59 H12Z" fill="#fff4df" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
    <path d="M10 43 C9 31 13 21 19 18 L21 27 L24 18 C30 22 32 32 31 43 C25 46 16 46 10 43Z" fill="#8a5a3c" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
    <path d="M14.5 34 C14.5 30 15.5 27 17 25" {...line} stroke="#c99470" strokeWidth={3} />
  </g>
);

const edge = { stroke: INK, strokeWidth: 3.5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/** A gloved fist with its thumb up; turned for sideways and down. */
const Thumb = ({ cuff }: { cuff: string }) => (
  <>
    <path d="M5 31 H17 V57 H5Z" fill={cuff} {...edge} />
    <path d="M17 33 C24 29 27 21 28 11 C28 4 38 4 39 13 C39.5 18 38 23 37 27 H52 C59 27 60 35 55 37 C60 39 59 46 54 47 C57 50 55 55 50 55 C50 58 48 59 45 59 H29 C24 59 21 56 17 55Z" fill="#fff4df" {...edge} />
    <path d="M55 37 H44 M54 47 H44" {...line} strokeWidth={3} />
  </>
);

const ART: Record<Emote, ReactNode> = {
  clap: (
    <>
      <path d="M32 3 V11 M17 6 L21 13 M47 6 L43 13" {...line} stroke="#f2a51e" strokeWidth={4.5} />
      <Hoof />
      <g transform="translate(64 0) scale(-1 1)">
        <Hoof />
      </g>
    </>
  ),
  laugh: (
    <Marble glass="#3fdcb8" shade="#1fae92" ribbon="#b9fbe6">
      <path d="M15 31 L23 27 M15 31 L23 34 M49 31 L41 27 M49 31 L41 34" {...line} />
      <path d="M19 39 H45 C45 48 39 54 32 54 C25 54 19 48 19 39Z" fill={INK} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M25 50 C28 45 36 45 39 50 C35 54 29 54 25 50Z" fill="#ff6f91" />
      <path d="M21.5 40 H42.5 V43 H21.500Z" fill="#fff" />
    </Marble>
  ),
  shock: (
    <Marble glass="#b48cff" shade="#8558dc" ribbon="#e6d6ff">
      <circle cx="22" cy="31" r="8" fill="#fff" stroke={INK} strokeWidth="3" />
      <circle cx="42" cy="31" r="8" fill="#fff" stroke={INK} strokeWidth="3" />
      <circle cx="23" cy="31" r="2.8" fill={INK} />
      <circle cx="41" cy="31" r="2.8" fill={INK} />
      <ellipse cx="32" cy="48" rx="5" ry="6.5" fill={INK} />
    </Marble>
  ),
  cry: (
    <Marble glass="#62b5ff" shade="#2f83da" ribbon="#cfe8ff">
      <path d="M15 26 L24 23 M49 26 L40 23" {...line} />
      <path d="M16 32 C18 35.5 23 35.5 25 32 M39 32 C41 35.5 46 35.5 48 32" {...line} />
      <path d="M17 38 H24 V55 C21 54 19 52.5 17 50.500Z M47 38 H40 V55 C43 54 45 52.5 47 50.500Z" fill="#e8f7ff" />
      <path d="M27 49 C28 43.5 36 43.5 37 49" {...line} />
    </Marble>
  ),
  fire: (
    <>
      <path d="M32 2 C34 9 42 10 44 17 C46 15 47 12 47 9 C56 17 61 28 59 39 C57 53 46 61 32 61 C18 61 7 53 5 39 C4 30 8 22 13 17 C14 20 15 22 17 23 C18 13 28 11 32 2Z" fill="#ff7a1f" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M32 14 C34 20 41 22 44 28 C46 27 47 25 48 23 C54 33 54 46 46 52 C38 57 26 57 18 52 C11 46 10 36 14 29 C16 31 17 32 19 32 C20 24 29 22 32 14Z" fill="#ffd23f" />
      <circle cx="32" cy="42" r="15.5" fill="#f0405a" stroke={INK} strokeWidth="3.5" />
      <path d="M22 38 L30 40.5 M42 38 L34 40.5" {...line} />
      <path d="M25 47 C29 51.5 36 51 40 45.5" {...line} />
      <ellipse cx="25" cy="32.5" rx="3.5" ry="1.8" transform="rotate(-38 25 32.5)" fill="#fff" />
    </>
  ),
  smile: (
    <Marble glass="#ff9ecb" shade="#e5689f" ribbon="#ffe0ef">
      <ellipse cx="23" cy="31" rx="3.2" ry="4.5" fill={INK} />
      <ellipse cx="41" cy="31" rx="3.2" ry="4.5" fill={INK} />
      <path d="M20 41 C25 50 39 50 44 41" {...line} />
      <ellipse cx="14.5" cy="39" rx="3.5" ry="2.3" fill="#ff5d8f" />
      <ellipse cx="49.5" cy="39" rx="3.5" ry="2.3" fill="#ff5d8f" />
    </Marble>
  ),
  heart: (
    <>
      <path d="M32 58 C14 45 4 34 5 21 C6 7 24 3 32 16 C40 3 58 7 59 21 C60 34 50 45 32 58Z" fill="#ff4a6b" />
      <path d="M32 58 C14 45 4 34 5 21 C8 36 20 45 32 49 C44 45 56 36 59 21 C60 34 50 45 32 58Z" fill="#d32a50" />
      <path d="M32 58 C14 45 4 34 5 21 C6 7 24 3 32 16 C40 3 58 7 59 21 C60 34 50 45 32 58Z" {...line} />
      <ellipse cx="17" cy="17" rx="6" ry="3.4" transform="rotate(-38 17 17)" fill="#fff" />
    </>
  ),
  up: <Thumb cuff="#2fc98f" />,
  sideways: (
    <g transform="rotate(90 32 32)">
      <Thumb cuff="#ffc934" />
    </g>
  ),
  down: (
    <g transform="translate(0 64) scale(1 -1)">
      <Thumb cuff="#f0405a" />
    </g>
  ),
  potato: (
    <>
      <path d="M22 9 C33 2 47 7 53 18 C60 30 60 46 49 54 C39 62 23 61 13 52 C3 43 5 32 11 25 C15 20 16 13 22 9Z" fill="#d9a05b" />
      <path d="M7 37 C10 52 34 58 57 38 C56 45 54 50 49 54 C39 62 23 61 13 52 C8 48 6 42 7 37Z" fill="#b87b3a" />
      <path d="M22 9 C33 2 47 7 53 18 C60 30 60 46 49 54 C39 62 23 61 13 52 C3 43 5 32 11 25 C15 20 16 13 22 9Z" {...line} />
      <path d="M39 14 L43 16 M15 44 L19 46 M46 46 L49 43 M21 18 L23 15" {...line} stroke="#8a5424" strokeWidth={3} />
      <circle cx="25" cy="31" r="2.8" fill={INK} />
      <circle cx="42" cy="31" r="2.8" fill={INK} />
      <path d="M29 38 C31 41 36 41 38 38" {...line} strokeWidth={3} />
    </>
  ),
  cheese: (
    <>
      <path d="M5 31 L43 9 C53 12 59 21 59 31Z" fill="#ffe47a" {...edge} />
      <path d="M5 31 H59 V55 H5 V48 C11 48 11 39 5 39Z" fill="#ffc22e" {...edge} />
      <circle cx="26" cy="43" r="5" fill="#e5951a" />
      <circle cx="46" cy="47" r="4" fill="#e5951a" />
      <circle cx="41" cy="37" r="2.5" fill="#e5951a" />
      <ellipse cx="42" cy="21" rx="5" ry="3" fill="#f3bd35" />
    </>
  ),
  box: (
    <>
      <path d="M32 6 L58 18 L32 30 L6 18Z" fill="#e0b07a" />
      <path d="M6 18 L32 30 V60 L6 47Z" fill="#c48d53" />
      <path d="M58 18 L32 30 V60 L58 47Z" fill="#a8713b" />
      <path d="M16 13.5 L42 25.5 V35 L48 32 V22.5 L22 10.500Z" fill="#f4dcb0" />
      <path d="M32 6 L58 18 V47 L32 60 L6 47 V18Z M6 18 L32 30 L58 18 M32 30 V60" {...line} />
    </>
  ),
  gg: (
    <>
      <path d="M14 42 L6 60 L17 56 L23 62 L30 46Z M50 42 L58 60 L47 56 L41 62 L34 46Z" fill="#f0405a" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <path
        d="M32 3 L38 7.5 L45.5 6.5 L48.5 13.5 L55.5 16.5 L54.5 24 L59 30 L54.5 36 L55.5 43.5 L48.5 46.5 L45.5 53.5 L38 52.5 L32 57 L26 52.5 L18.5 53.5 L15.5 46.5 L8.5 43.5 L9.5 36 L5 30 L9.5 24 L8.5 16.5 L15.5 13.5 L18.5 6.5 L26 7.500Z"
        fill="#ffc934"
        stroke={INK}
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="30" r="18.5" fill="#fff2c2" />
      <path d="M29 25.5 C27 21.5 18.5 22 18.5 30 C18.5 38 28 39 29 34.5 V31.5 H25 M45.5 25.5 C43.5 21.5 35 22 35 30 C35 38 44.5 39 45.5 34.5 V31.5 H41.5" {...line} strokeWidth={4} />
    </>
  ),
};

/** One emote. A picture only: whatever holds it says its name. */
export function EmoteIcon({ emote, className }: { emote: Emote; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      {ART[emote]}
    </svg>
  );
}
