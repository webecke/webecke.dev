/**
 * The emotes, drawn for this app: flat shapes, no outlines, a few colors each and nothing
 * smaller than reads at 32px. Every shape is a middling color, so it shows on a light page
 * and on a dark one alike: no near-white or near-black at an edge. shared/emotes.ts lists them.
 */
import type { ReactNode } from 'react';
import type { Emote } from '../../shared/emotes';

export const EMOTE_NAMES: Record<Emote, string> = {
  smile: 'Smiling',
  grin: 'Big smile',
  laugh: 'Laughing',
  shock: 'Shocked',
  cry: 'Sad',
  sob: 'Crying',
  angry: 'Angry',
  bruv: 'Bruv',
  gross: 'Gross',
  heart: 'Heart',
  fire: 'On fire',
  clap: 'Clap',
  up: 'Thumbs up',
  sideways: 'Thumbs sideways',
  down: 'Thumbs down',
  gg: 'Good game',
  w: 'W',
  l: 'L',
  goat: 'Goat',
  skull: 'Dead',
  potato: 'Potato',
  cheese: 'Cheese',
  box: 'Box',
};

/** A round face, its features in a deep shade of its own color. */
const Face = ({ color, ink, d, children }: { color: string; ink: string; d: string; children?: ReactNode }) => (
  <>
    <circle cx="32" cy="32" r="28" fill={color} />
    {children}
    <path d={d} fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
  </>
);

const Hand = () => (
  <>
    <rect x="4" y="31" width="12" height="27" rx="3" fill="#3b82d6" />
    <path d="M19 34 C25 30 28 22 28 12 C28 4 39 4 39 13 C39 18 38 23 37 27 H52 C59 27 60 35 55 37 C60 39 59 46 54 47 C57 50 55 55 50 55 C50 58 48 59 45 59 H29 C25 59 22 57 19 56Z" fill="#ffb84d" />
    <path d="M55 37 H45 M54 47 H45" stroke="#d98a1f" strokeWidth="2.5" strokeLinecap="round" />
  </>
);

const Hoof = ({ color, split }: { color: string; split: string }) => (
  <g transform="rotate(24 20 40)">
    <path d="M13 44 H28 V61 H13Z" fill="#e8c99a" />
    <path d="M10 45 C8 32 12 21 20 17 C29 21 33 32 31 45Z" fill={color} />
    <path d="M20 18 V29" stroke={split} strokeWidth="3" strokeLinecap="round" />
  </g>
);

const ART: Record<Emote, ReactNode> = {
  smile: (
    <Face color="#ffc93c" ink="#7a4a00" d="M19 38 Q32 52 45 38">
      <circle cx="23" cy="26" r="3.5" fill="#7a4a00" />
      <circle cx="41" cy="26" r="3.5" fill="#7a4a00" />
    </Face>
  ),
  grin: (
    <Face color="#ff9f45" ink="#7a3500" d="M17 25 Q22 18 27 25 M37 25 Q42 18 47 25">
      <path d="M13 34 H51 A19 18 0 0 1 13 34Z" fill="#7a3500" />
      <path d="M16.5 37 H47.5 A16 14.5 0 0 1 45 43 H19 A16 14.5 0 0 1 16.5 37Z" fill="#fff" />
    </Face>
  ),
  laugh: (
    <Face color="#2ec4a6" ink="#0d4d43" d="M17 21 L25 25.5 L17 30 M47 21 L39 25.5 L47 30">
      <path d="M17 36 H47 A15 16 0 0 1 17 36Z" fill="#0d4d43" />
      <path d="M22.5 47 Q32 39 41.5 47 Q32 56 22.5 47Z" fill="#ff8fa3" />
    </Face>
  ),
  shock: (
    <Face color="#9d7bea" ink="#3a2170" d="M17 14 L24 11.5 M47 14 L40 11.5">
      <circle cx="21.5" cy="27" r="8" fill="#fff" />
      <circle cx="42.5" cy="27" r="8" fill="#fff" />
      <circle cx="21.5" cy="27" r="3.5" fill="#3a2170" />
      <circle cx="42.5" cy="27" r="3.5" fill="#3a2170" />
      <ellipse cx="32" cy="47" rx="5.5" ry="7" fill="#3a2170" />
    </Face>
  ),
  cry: (
    <Face color="#5aa9f0" ink="#123f70" d="M15 21 L24 17 M49 21 L40 17 M23 47 Q32 39 41 47">
      <circle cx="22" cy="29" r="3.5" fill="#123f70" />
      <circle cx="42" cy="29" r="3.5" fill="#123f70" />
      <path d="M48 34 Q55 43 53 47 A5 5 0 0 1 43 47 Q41 43 48 34Z" fill="#d5edff" />
    </Face>
  ),
  sob: (
    <Face color="#5aa9f0" ink="#123f70" d="M14 27 Q20 33 26 27 M38 27 Q44 33 50 27">
      <path d="M15 32 H25 V59 Q19 57 15 54Z M49 32 H39 V59 Q45 57 49 54Z" fill="#d5edff" />
      <path d="M27 52 V46 A5 6 0 0 1 37 46 V52 Q32 49 27 52Z" fill="#123f70" />
    </Face>
  ),
  angry: (
    <Face color="#f0504d" ink="#6b1010" d="M15 19 L27 25 M49 19 L37 25 M21 47 Q32 37 43 47">
      <circle cx="23" cy="30" r="3.8" fill="#6b1010" />
      <circle cx="41" cy="30" r="3.8" fill="#6b1010" />
    </Face>
  ),
  bruv: (
    <>
      <circle cx="32" cy="29" r="26" fill="#f58db0" />
      <path d="M13 23 H29 A8 8 0 0 1 13 23Z M35 23 H51 A8 8 0 0 1 35 23Z" fill="#fff" />
      <path d="M21 23 H28.5 A4 4.5 0 0 1 21 23Z M43 23 H50.5 A4 4.5 0 0 1 43 23Z" fill="#6b1f3f" />
      <path d="M13 22.5 H29 M35 22.5 H51 M36 14 Q43 8 50 13 M26 38 H39" fill="none" stroke="#6b1f3f" strokeWidth="3.5" strokeLinecap="round" />
      <rect x="1" y="43" width="62" height="19" rx="6" fill="#c2377a" />
      <path d="M8 47.5 V57.5 H12.5 A2.5 2.5 0 0 0 12.5 52.5 H8 M12 52.5 A2.5 2.5 0 0 0 12 47.5 H8 M22.5 57.5 V47.5 H27 A2.7 2.7 0 0 1 27 53 H22.5 M26.5 53 L30 57.5 M36.5 47.5 V53.5 A3.7 4 0 0 0 44 53.5 V47.5 M49.5 47.5 L53.5 57.5 L57.5 47.5" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  gross: (
    <Face color="#8ccb4a" ink="#2f5410" d="M15 19 L25 25 L15 29 M49 19 L39 25 L49 29 M16 42 Q20 36 24 41 T32 41 T40 41 T48 40">
      <path d="M30 42 H44 V53 A7 7 0 0 1 30 53Z" fill="#ff7a94" />
      <path d="M37 45 V52" stroke="#d94f6d" strokeWidth="2.5" strokeLinecap="round" />
    </Face>
  ),
  heart: <path d="M32 58 C14 45 4 34 5 21 C6 7 24 3 32 16 C40 3 58 7 59 21 C60 34 50 45 32 58Z" fill="#ff4d6d" />,
  fire: (
    <>
      <path d="M33 3 C35 12 44 15 46 25 C48 22 49 19 49 15 C58 25 62 39 56 49 C46 65 18 65 8 49 C3 39 6 29 14 21 C15 25 17 27 20 28 C20 17 31 13 33 3Z" fill="#ff7a2f" />
      <path d="M33 26 C35 35 48 39 46 50 C43 63 21 63 18 50 C16 40 31 36 33 26Z" fill="#ffcf4a" />
    </>
  ),
  clap: (
    <>
      <path d="M32 3 V10 M17 6 L20.5 12 M47 6 L43.5 12" stroke="#ffb524" strokeWidth="4" strokeLinecap="round" />
      <Hoof color="#a86f45" split="#74452a" />
      <g transform="translate(64 0) scale(-1 1)">
        <Hoof color="#8f5a36" split="#5f3720" />
      </g>
    </>
  ),
  up: <Hand />,
  sideways: (
    <g transform="rotate(90 32 32)">
      <Hand />
    </g>
  ),
  down: (
    <g transform="translate(0 64) scale(1 -1)">
      <Hand />
    </g>
  ),
  gg: (
    <>
      <rect x="2" y="12" width="60" height="40" rx="12" fill="#7c5ce0" />
      <path d="M27 27 C24 20 11 21 11 32 C11 43 25 44 27 37 V33 H21 M53 27 C50 20 37 21 37 32 C37 43 51 44 53 37 V33 H47" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  w: (
    <>
      <rect x="5" y="5" width="54" height="54" rx="14" fill="#1fb573" />
      <path d="M15 20 L23 45 L32 26 L41 45 L49 20" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  l: (
    <>
      <rect x="5" y="5" width="54" height="54" rx="14" fill="#e5484d" />
      <path d="M24 18 V46 H43" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  goat: (
    <>
      <path d="M29 20 C29 8 21 1 9 3 C17 7 19 14 20 24Z M35 20 C35 8 43 1 55 3 C47 7 45 14 44 24Z" fill="#8f5a36" />
      <path d="M20 26 C13 24 6 28 4 37 C11 39 18 36 22 31Z M44 26 C51 24 58 28 60 37 C53 39 46 36 42 31Z" fill="#c9a06c" />
      <path d="M25 48 H39 C39 55 36 60 31 63 C31 60 26 56 25 48Z" fill="#a87b48" />
      <path d="M19 23 C24 15 40 15 45 23 C47 33 42 42 40 49 C38 54 26 54 24 49 C22 42 17 33 19 23Z" fill="#e8c99a" />
      <path d="M28 43 H36 L32 47Z" fill="#8a4a3a" stroke="#8a4a3a" strokeWidth="2" strokeLinejoin="round" />
      <path d="M25 27 V32 M39 27 V32" stroke="#4d2f12" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  skull: (
    <>
      <path d="M32 4 C48 4 59 15 58 29 C58 37 53 42 47 45 V55 Q47 59 43 59 H21 Q17 59 17 55 V45 C11 42 6 37 6 29 C5 15 16 4 32 4Z" fill="#aab2cf" />
      <circle cx="21.5" cy="31" r="7" fill="#363c5a" />
      <circle cx="42.5" cy="31" r="7" fill="#363c5a" />
      <path d="M32 38 L36 45 H28Z" fill="#363c5a" />
      <path d="M27 52 V59 M37 52 V59" stroke="#363c5a" strokeWidth="3" />
    </>
  ),
  potato: (
    <>
      <path d="M22 9 C33 2 47 7 53 18 C60 30 60 46 49 54 C39 62 23 61 13 52 C3 43 5 32 11 25 C15 20 16 13 22 9Z" fill="#cf9655" />
      <g fill="#a46b36">
        <ellipse cx="41" cy="16" rx="3.5" ry="2.3" />
        <ellipse cx="16" cy="45" rx="3" ry="2.3" />
        <ellipse cx="47" cy="47" rx="3" ry="2.3" />
      </g>
      <circle cx="25" cy="31" r="3.2" fill="#4d2f12" />
      <circle cx="41" cy="31" r="3.2" fill="#4d2f12" />
      <path d="M27 38 Q33 44 39 38" fill="none" stroke="#4d2f12" strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  cheese: (
    <>
      <path d="M4 32 L43 9 Q60 13 60 32Z" fill="#ffd970" />
      <path d="M4 31 H60 V52 Q60 55 57 55 H7 Q4 55 4 52Z" fill="#ffb92e" />
      <g fill="#dc8f14">
        <circle cx="19" cy="43" r="5" />
        <circle cx="36" cy="39" r="3" />
        <circle cx="48" cy="46" r="4.5" />
      </g>
    </>
  ),
  box: (
    <>
      <path d="M32 5 L59 18 L32 31 L5 18Z" fill="#dfb07a" />
      <path d="M5 18 L32 31 V61 L5 48Z" fill="#c48b52" />
      <path d="M59 18 L32 31 V61 L59 48Z" fill="#a56d39" />
      <path d="M15 13 L42 26 V37 L49 33.5 V23 L22 9.800Z" fill="#f2dbb4" />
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

/**
 * An emote as a cut-out sticker, for floating over anything: the same shapes drawn fat and
 * white underneath (`.emote-cut` in styles.css) make an outline that follows its edge.
 */
export function EmoteSticker({ emote, className }: { emote: Emote; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" overflow="visible" className={className} aria-hidden>
      <g className="emote-cut">{ART[emote]}</g>
      {ART[emote]}
    </svg>
  );
}
