/**
 * Orbit Artillery's aim handle, worked out with no page: where the handle sits for an aim,
 * the aim a handle position means, and small turns and power changes. The board
 * (`Field.tsx`) draws and drags it.
 */
import type { Aim } from '../../../shared/orbit';

/** The aim handle's distance from your moon, in field units: this at 0 power, plus SPAN at full. */
const HANDLE_MIN = 50;
const HANDLE_SPAN = 190;
/** A mouse press this close to the handle grabs it instead of moving it there. */
export const GRAB_R = 44;

/** Where the handle sits for an aim. */
export function handleAt(from: { x: number; y: number }, aim: Aim): { x: number; y: number } {
  const a = (aim.angle * Math.PI) / 180;
  const d = HANDLE_MIN + aim.power * HANDLE_SPAN;
  return { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d };
}

/** The aim a handle at (x, y) means: its direction from the moon, and its distance as power. */
export function aimToward(from: { x: number; y: number }, x: number, y: number): Aim {
  const angle = (((Math.atan2(y - from.y, x - from.x) * 180) / Math.PI) % 360 + 360) % 360;
  const power = Math.min(1, Math.max(0.1, (Math.hypot(x - from.x, y - from.y) - HANDLE_MIN) / HANDLE_SPAN));
  return { angle: roundAngle(angle), power: Math.round(power * 100) / 100 };
}

/** Half degrees, kept in [0, 360). */
const roundAngle = (a: number) => {
  const r = Math.round((((a % 360) + 360) % 360) * 2) / 2;
  return r >= 360 ? 0 : r;
};

/** Turn an aim by some degrees (positive is clockwise on the field) and change its power by some percent. */
export function nudge(aim: Aim, degrees: number, percent: number): Aim {
  return {
    angle: roundAngle(aim.angle + degrees),
    power: Math.min(1, Math.max(0.1, Math.round(aim.power * 100 + percent) / 100)),
  };
}
