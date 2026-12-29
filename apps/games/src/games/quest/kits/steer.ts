/**
 * Steering by ways, for a live minigame in a maze (`ways` on the pad, kits/live-pad.tsx), where
 * only which way matters, not how far the stick is pushed. No React.
 *
 * - The stick trails the thumb: past its reach, its middle comes along, so turning or going back
 *   is always a short move from where the thumb is, never a trip back to where it landed.
 * - Passing over the middle keeps the last way, so turning round doesn't stop you. Only letting go does.
 */
import type { PadInput } from '../../../../shared/quest/kits/live';

type Push = Pick<PadInput, 'x' | 'y'>;

/** How far the stick goes before its middle follows, in CSS pixels. */
export const WAYS_REACH = 28;
/** Nearer the middle than this (of the reach) says nothing new: a little over what the rules call a push. */
const MIDDLE = 0.35;

/** The stick's middle, and how far the thumb is from it. */
export interface Grip {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** The stick once the thumb is at `x`, `y`. */
export function trail(g: Grip, x: number, y: number, reach = WAYS_REACH): Grip {
  const [dx, dy] = [x - g.x, y - g.y];
  const far = Math.hypot(dx, dy);
  if (far <= reach) return { x: g.x, y: g.y, dx, dy };
  const by = reach / far;
  return { x: x - dx * by, y: y - dy * by, dx: dx * by, dy: dy * by };
}

/** What a stick there says, after it last said `last`. */
export function pushOf(g: Grip, last: Push, reach = WAYS_REACH): Push {
  const [x, y] = [g.dx / reach, g.dy / reach];
  return Math.hypot(x, y) < MIDDLE ? last : { x, y };
}

/** The way it's pushed most: right, down, left, up, or -1 for none. */
export const mainWay = ({ x, y }: Push): number => (!x && !y ? -1 : Math.abs(x) >= Math.abs(y) ? (x > 0 ? 0 : 2) : y > 0 ? 1 : 3);

/** What held keys say, in the order they were pressed: the newest first, and an older one across it second. */
export function pushOfKeys(held: readonly (readonly [number, number])[]): Push {
  const first = held.at(-1);
  if (!first) return { x: 0, y: 0 };
  const across = [...held].reverse().find((k) => !!k[0] !== !!first[0]) ?? [0, 0];
  return { x: first[0] * 0.85 + across[0] * 0.5, y: first[1] * 0.85 + across[1] * 0.5 };
}
