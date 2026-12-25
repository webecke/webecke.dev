/** Where Sol & Nox's camera goes: which part of a level a screen shows, and how big (no React, no canvas). */
import type { Level } from '../../../shared/solnox/level';

export interface Camera {
  /** Pixels per tile. */
  tile: number;
  /** The tile at the view's top-left corner (fractions allowed). */
  x0: number;
  y0: number;
}

/** Where the camera goes: the level's height fills the view if it can, following `focus` across (and down, on a short screen). */
export function frameCamera(level: Level, w: number, h: number, focus: { x: number; y: number }[], minTile = 22, maxTile = 54): Camera {
  let tile = Math.max(minTile, Math.min(maxTile, h / level.h));
  // Two players on one screen: zoom out until both fit.
  if (focus.length > 1) {
    const xs = focus.map((f) => f.x);
    const spread = Math.max(...xs) - Math.min(...xs) + 8;
    if (spread * tile > w) tile = Math.max(14, w / spread);
  }
  const vw = w / tile;
  const vh = h / tile;
  const cx = focus.reduce((s, f) => s + f.x, 0) / Math.max(1, focus.length);
  const cy = focus.reduce((s, f) => s + f.y, 0) / Math.max(1, focus.length);
  const fit = (c: number, view: number, size: number) => (size <= view ? (size - view) / 2 : Math.min(size - view, Math.max(0, c - view / 2)));
  return { tile, x0: fit(cx, vw, level.w), y0: fit(cy, vh, level.h) };
}

/**
 * The camera on a phone: one character, at least `PHONE_TILES` across, so an upright phone
 * sees what's coming. The level sits at the top, with room under it for the controls.
 */
export function framePhone(level: Level, w: number, h: number, focus: { x: number; y: number }): Camera {
  const tile = Math.max(18, Math.min(54, h / level.h, w / PHONE_TILES));
  const vw = w / tile;
  const vh = h / tile;
  const x0 = Math.max(0, Math.min(level.w - vw, focus.x - vw / 2));
  // The lowest floor stays above the buttons.
  const y0 = Math.max(0, Math.min(level.h + PHONE_BELOW / tile - vh, focus.y - vh / 2));
  return { tile, x0, y0 };
}
const PHONE_TILES = 14;
/** CSS pixels kept under the level for thumbs. */
const PHONE_BELOW = 72;

/** Moves a camera part of the way toward another, so it glides. */
export const easeCamera = (from: Camera, to: Camera, k: number): Camera => ({
  tile: from.tile + (to.tile - from.tile) * k,
  x0: from.x0 + (to.x0 - from.x0) * k,
  y0: from.y0 + (to.y0 - from.y0) * k,
});
