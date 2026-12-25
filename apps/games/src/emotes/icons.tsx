/**
 * The emotes, drawn for this app as doodles: wobbly pen lines that don't quite close, over
 * loose color that doesn't quite line up. Keep a new one like that, and simple enough to
 * read at 32px. The lines are dark, so they always sit on white paper (`EmotePaper`, or the
 * floating bubble), in dark mode too. shared/emotes.ts lists them.
 */
import { cn } from '@webecke/ui';
import type { ReactNode } from 'react';
import type { Emote } from '../../shared/emotes';

export const EMOTE_NAMES: Record<Emote, string> = {
  smile: 'Smiling',
  grin: 'Big smile',
  laugh: 'Laughing',
  shock: 'Shocked',
  cry: 'Sad',
  sob: 'Crying',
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

const INK = '#2a2a33';
const TEAR = '#7cc8f7';

/** Loose color under, pen lines (`d`) over, and anything solid black (`dots`) last. */
function Doodle({ color, d, dots }: { color: ReactNode; d: string; dots?: string }) {
  return (
    <>
      {color}
      <path d={d} fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      {dots && <path d={dots} fill={INK} />}
    </>
  );
}

/** A round face: one trip round with the pen, ending past where it began. `turn` starts it elsewhere, so no two look traced. */
function Face({ color, turn, under, d, dots }: { color: string; turn: number; under?: ReactNode; d: string; dots?: string }) {
  return (
    <>
      <path d="M36 10 C50 9 61 20 60 35 C60 50 49 60 35 60 C20 60 9 50 10 35 C10 21 21 11 36 10Z" fill={color} />
      {under}
      <g transform={`rotate(${turn} 32 32)`}>
        <Doodle color={null} d="M36 5 C19 3 5 15 6 33 C7 49 19 59 33 58 C49 58 59 46 58 30 C57 14 45 5 29 8" />
      </g>
      <Doodle color={null} d={d} dots={dots} />
    </>
  );
}

const HAND = 'M17 34 C24 30 28 22 27 12 C28 4 38 5 39 13 C40 18 38 22 37 28 C42 27 47 27 52 27 C59 28 60 36 54 37 C60 39 58 47 53 47 C56 51 54 56 49 56 C48 59 46 59 43 59 C38 60 33 59 28 59 C24 58 21 56 17 56';

const Hand = ({ color }: { color: string }) => (
  <Doodle
    color={<path d="M20 36 C28 32 31 24 31 14 C34 9 41 11 41 17 L40 29 H55 C61 31 61 38 57 40 C61 43 59 49 55 50 C56 56 52 60 47 61 H30 L20 58Z" fill={color} />}
    d={`${HAND} M54 37 L45 38 M53 47 L45 47 M6 33 L17 31 L17 58 L5 57 L6 32`}
  />
);

/** Fat letters: the line, then the color inside it. */
const Letters = ({ d, color, wide }: { d: string; color: string; wide: number }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} stroke={INK} strokeWidth={wide + 5.5} />
    <path d={d} stroke="#fff" strokeWidth={wide} />
    <path d={d} stroke={color} strokeWidth={wide - 1.5} transform="translate(1 1)" />
  </g>
);

const Hoof = () => (
  <Doodle
    color={
      <>
        <path d="M10 45 C8 33 13 24 20 21 L24 27 L28 23 C33 28 32 38 31 46Z" fill="#c99b72" />
        <path d="M13 47 H30 V60 H13Z" fill="#fbe9c8" />
      </>
    }
    d="M9 44 C7 32 12 22 19 18 C20 21 20 25 21 28 C22 25 23 21 25 19 C31 24 32 34 30 44 C24 46 15 47 8 44 M12 46 L12 60 M28 46 L29 59"
  />
);

const ART: Record<Emote, ReactNode> = {
  smile: <Face color="#ffd86b" turn={0} d="M23 24 L23 31 M41 23 L42 30 M19 39 C25 48 39 49 46 37" />,
  grin: (
    <Face
      color="#ffb46b"
      turn={70}
      under={<path d="M13 34 C25 38 40 38 51 33 C50 47 43 53 32 53 C21 53 14 46 13 34Z" fill="#fff" />}
      d="M18 26 C20 20 25 20 27 26 M37 25 C39 19 45 19 46 25 M13 34 C25 38 40 38 51 33 C50 47 43 53 32 53 C21 53 14 46 13 34 M15 43 C27 46 39 46 49 42 M24 37 L25 51 M33 37 L33 53 M42 36 L41 50"
    />
  ),
  laugh: (
    <Face
      color="#8fe3cf"
      turn={200}
      under={
        <>
          <path d="M18 36 C28 39 38 39 47 35 C46 48 40 53 32 53 C24 53 19 47 18 36Z" fill={INK} />
          <path d="M25 49 C29 43 36 43 40 48 C35 53 29 53 25 49Z" fill="#ff8b9f" />
          <path d="M10 33 C4 37 1 43 5 46 C10 48 12 41 10 33Z M55 32 C60 36 63 42 59 45 C54 47 52 40 55 32Z" fill={TEAR} />
        </>
      }
      d="M16 23 L25 27 L16 31 M48 22 L39 26 L48 30 M18 36 C28 39 38 39 47 35 C46 48 40 53 32 53 C24 53 19 47 18 36 M10 33 C4 37 1 43 5 46 C10 48 12 41 10 33 M55 32 C60 36 63 42 59 45 C54 47 52 40 55 32"
    />
  ),
  shock: (
    <Face
      color="#c9b3f5"
      turn={130}
      under={<path d="M22 21 A8 8 0 1 0 22 37 A8 8 0 1 0 22 21Z M43 20 A8 8 0 1 0 43 36 A8 8 0 1 0 43 20Z" fill="#fff" />}
      d="M24 21 C16 19 13 25 14 30 C15 37 25 39 29 33 C32 27 28 21 21 21 M45 20 C37 18 34 24 35 29 C36 37 46 38 50 32 C53 26 49 20 42 20 M17 15 L23 12 M41 11 L47 14"
      dots="M21 27 A2.6 2.6 0 1 0 21 32.2 A2.6 2.6 0 1 0 21 27Z M43 26 A2.6 2.6 0 1 0 43 31.2 A2.6 2.6 0 1 0 43 26Z M32 41 C26 41 26 54 33 54 C39 54 38 41 32 41Z"
    />
  ),
  cry: (
    <Face
      color="#a9cdf7"
      turn={300}
      under={<path d="M46 34 C41 40 40 47 45 48 C51 48 50 41 46 34Z" fill="#fff" />}
      d="M15 22 L24 18 M48 21 L40 17 M22 26 L23 32 M41 25 L41 31 M22 48 C25 41 34 40 38 46 M46 34 C41 40 40 47 45 48 C51 48 50 41 46 34"
    />
  ),
  sob: (
    <Face
      color="#a9cdf7"
      turn={160}
      under={
        <>
          <path d="M14 30 C15 40 13 50 11 60 L23 61 C22 50 23 40 23 30Z M41 30 C42 40 42 50 42 61 L54 59 C51 50 50 40 50 29Z" fill={TEAR} />
          <path d="M26 53 C23 39 41 38 39 53 C35 50 30 50 26 53Z" fill={INK} />
        </>
      }
      d="M14 21 L24 17 M50 20 L41 16 M13 27 C16 32 22 32 25 27 M39 27 C42 32 48 31 51 26 M14 32 C15 42 13 51 11 60 M23 32 C22 42 22 51 23 61 M41 32 C42 42 42 51 42 61 M50 31 C51 41 52 50 54 59 M26 53 C23 39 41 38 39 53 C35 50 30 50 26 53"
    />
  ),
  gross: (
    <Face
      color="#b5dd7c"
      turn={40}
      under={<path d="M31 42 C31 50 30 59 37 60 C45 60 44 50 43 41Z" fill="#ff8b9f" />}
      d="M15 20 L25 25 M49 18 L40 24 M17 30 C20 27 23 27 26 30 M38 29 C41 26 45 26 47 29 M16 42 C20 37 23 46 28 41 C32 37 35 46 40 41 C43 38 46 42 49 39 M31 43 C31 50 30 59 37 60 C45 60 44 50 43 41 M37 45 L37 52"
    />
  ),
  heart: (
    <Doodle
      color={<path d="M35 60 C17 47 8 36 9 24 C10 11 27 7 35 20 C43 7 60 11 61 24 C61 37 52 48 35 60Z" fill="#ff8094" />}
      d="M33 57 C15 45 3 33 5 20 C7 7 25 4 31 19 C38 4 57 6 58 20 C60 34 48 46 31 58 M13 22 C13 17 16 14 20 13"
    />
  ),
  fire: (
    <Doodle
      color={
        <>
          <path d="M36 6 C38 15 47 17 49 26 L53 19 C62 32 63 44 56 53 C48 63 24 63 15 54 C6 44 10 32 18 24 L22 30 C23 19 33 15 36 6Z" fill="#ff9a4d" />
          <path d="M35 28 C37 36 47 39 46 49 C45 60 25 60 24 49 C23 40 33 36 35 28Z" fill="#ffe07a" />
        </>
      }
      d="M32 3 C34 12 44 15 46 25 C48 22 49 19 49 15 C58 26 62 40 55 50 C46 63 20 62 11 51 C4 41 7 29 15 21 C16 25 17 27 20 28 C20 17 30 13 33 2 M26 43 L27 48 M40 42 L40 47 M28 53 C32 57 37 56 41 52"
    />
  ),
  clap: (
    <>
      <g transform="rotate(22 20 42)">
        <Hoof />
      </g>
      <g transform="translate(64 1) scale(-1 1) rotate(25 20 42)">
        <Hoof />
      </g>
      <Doodle color={null} d="M32 2 L32 10 M16 6 L20 13 M49 5 L44 12" />
    </>
  ),
  up: <Hand color="#ffcf70" />,
  sideways: (
    <g transform="rotate(88 32 32)">
      <Hand color="#ffcf70" />
    </g>
  ),
  down: (
    <g transform="translate(1 64) scale(1 -1)">
      <Hand color="#ffcf70" />
    </g>
  ),
  gg: (
    <>
      <Letters d="M26 20 C21 11 8 15 8 28 C8 42 23 44 27 35 L26 29 L20 30 M54 18 C48 10 36 14 36 27 C37 41 52 42 55 33 L54 27 L48 28" color="#ff8094" wide={7} />
      <Doodle color={null} d="M8 53 C22 49 40 49 57 51 C46 52 35 54 24 59" />
    </>
  ),
  w: (
    <>
      <Letters d="M9 21 L20 52 L31 29 L43 52 L55 20" color="#ffd347" wide={8.5} />
      <Doodle color={null} d="M31 4 L31 13 M18 6 L21 13 M44 5 L41 12" />
    </>
  ),
  l: (
    <>
      <Letters d="M20 11 L21 50 L45 48" color="#9db4d8" wide={9.5} />
      <Doodle color={<path d="M46 22 C41 29 41 36 46 36 C52 36 51 29 46 22Z" fill={TEAR} />} d="M45 20 C40 27 39 35 45 36 C51 36 50 28 45 20" />
    </>
  ),
  goat: (
    <Doodle
      color={
        <>
          <path d="M25 19 C24 10 19 5 11 6 C17 10 17 16 19 23Z M41 19 C42 10 47 5 55 6 C49 10 49 16 47 23Z" fill="#c99b72" />
          <path d="M22 21 C30 17 38 17 45 21 C48 32 45 42 42 50 C40 55 28 55 25 50 C21 42 19 32 22 21Z M19 26 C13 24 8 26 5 31 C10 35 16 34 20 31Z M47 26 C53 24 58 26 61 31 C56 35 50 34 46 31Z" fill="#f3e6d0" />
          <path d="M27 43 C31 40 36 40 39 43 C38 49 29 49 27 43Z" fill="#ffb9c0" />
          <path d="M25 27 C20 27 20 36 25 36 C31 36 31 27 25 27Z M40 26 C35 26 35 36 40 36 C46 36 46 26 40 26Z" fill="#ffe07a" />
        </>
      }
      d="M24 18 C23 9 17 3 8 5 C14 8 15 15 18 22 M39 18 C41 9 47 3 56 4 C50 8 49 14 46 22 M18 22 C26 15 38 15 46 21 C48 31 45 41 41 49 C38 54 27 54 24 49 C19 41 16 32 18 21 M18 25 C12 22 6 24 3 29 C8 34 14 33 18 30 M46 24 C52 22 58 24 61 28 C56 33 50 33 46 29 M27 53 C28 58 30 61 33 63 C35 60 37 57 38 52 M29 43 L30 44 M36 43 L35 44 M25 27 C20 27 20 36 25 36 C31 36 31 27 24 27 M40 26 C35 26 35 35 40 36 C46 36 46 27 39 26"
      dots="M22.5 30.5 H27.5 V33 H22.5Z M37.5 30 H42.5 V32.5 H37.5Z"
    />
  ),
  skull: (
    <Doodle
      color={<path d="M35 8 C50 8 60 18 59 32 C58 40 54 43 49 46 L48 59 H24 L23 47 C16 43 12 39 12 31 C12 17 21 8 35 8Z" fill="#e4e2ee" />}
      d="M34 5 C17 3 5 15 7 30 C8 38 12 41 18 44 L20 58 C27 59 37 60 45 57 L46 44 C53 41 57 36 57 28 C57 13 46 4 30 6 M28 49 L28 58 M37 49 L37 58"
      dots="M22 23 C14 23 13 36 21 37 C29 37 30 24 22 23Z M43 22 C35 22 34 35 42 36 C50 36 51 23 43 22Z M32 37 L28 44 L36 44Z"
    />
  ),
  potato: (
    <Doodle
      color={<path d="M25 12 C36 5 50 10 56 21 C63 33 62 48 52 56 C42 64 26 63 16 54 C6 45 9 34 15 27 C18 22 19 16 25 12Z" fill="#dfb67c" />}
      d="M24 8 C34 2 47 6 53 17 C60 30 58 46 49 53 C38 62 22 60 12 51 C2 42 5 31 11 24 C15 19 15 12 26 7 M25 28 L25 34 M41 27 L42 33 M27 40 C31 45 36 45 40 39 M39 13 L43 15 M14 44 L18 46 M46 47 L49 44"
    />
  ),
  cheese: (
    <Doodle
      color={<path d="M8 35 L46 12 C56 15 62 24 62 34 L61 59 L8 58Z" fill="#ffdd70" />}
      d="M4 32 L43 8 C53 11 59 20 60 31 L58 55 C41 57 23 56 5 55 L5 31 C23 33 42 32 60 31 M22 39 C16 38 13 43 15 47 C18 51 25 49 25 44 C25 41 23 39 20 39 M39 37 C35 37 35 42 39 42 C42 42 42 37 38 37 M49 43 C44 43 43 50 48 51 C53 51 54 44 48 43 M42 17 C38 18 39 23 43 23 C48 23 48 17 41 17"
    />
  ),
  box: (
    <Doodle
      color={
        <>
          <path d="M36 9 L61 21 L60 50 L36 62 L10 50 L10 21Z" fill="#dcb285" />
          <path d="M20 16 L47 28 V38 L53 35 V25 L27 12Z" fill="#fbf0dc" />
        </>
      }
      d="M32 5 L59 17 C57 27 58 37 57 47 L32 60 L6 47 C7 37 5 28 6 17 L34 4 M5 17 L32 30 L59 17 M32 30 L31 60 M16 12 L43 25 L43 34 M23 9 L49 22 L49 31"
    />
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

/** An emote on its scrap of paper, for anywhere that isn't already white. */
export function EmotePaper({ emote, className }: { emote: Emote; className?: string }) {
  return (
    <span className={cn('flex items-center justify-center rounded-lg bg-white p-1 ring-1 ring-black/10', className)}>
      <EmoteIcon emote={emote} className="size-full" />
    </span>
  );
}
