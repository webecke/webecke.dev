/**
 * How the score races' fields fit the TV (Buzzy Bee's meadow, Turkey Trot's lanes, Dash's
 * floors): plain arithmetic, no drawing, so it can be tested.
 */

/** A name tag beside its own runner, placed by `placeTags`. */
export interface Tag {
  /** The runner it names. */
  x: number;
  y: number;
  gone: boolean;
  w: number;
  /** Where it's drawn: its left edge and its middle. */
  left: number;
  at: number;
}

/**
 * Each runner's name beside it: behind it (or in front, with no room behind), at its
 * height if that's free; where runners are close, the next free place above or below,
 * nearest first, so no two tags cover each other. Those still in are placed first, then
 * those out. Tags are `h` tall, between `top` and `bottom`; `x0` is the left edge of the
 * view and `reach` how far from its runner a tag sits.
 */
export function placeTags<T extends Tag>(tags: T[], h: number, { x0, reach, top, bottom }: { x0: number; reach: number; top: number; bottom: number }): T[] {
  const free = (t: Tag, at: number, placed: Tag[]) =>
    placed.every((o) => o.left + o.w + 3 <= t.left || t.left + t.w + 3 <= o.left || Math.abs(o.at - at) >= h + 3);
  const placed: T[] = [];
  for (const t of [...tags].sort((a, b) => Number(a.gone) - Number(b.gone) || a.y - b.y)) {
    t.left = t.x - reach - t.w >= x0 + 4 ? t.x - reach - t.w : t.x + reach;
    t.at = t.y;
    for (let i = 0; i <= tags.length * 2 + 2; i++) {
      const at = t.y + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (h + 3);
      if (at < top + h / 2 || at > bottom - h / 2) continue;
      if (free(t, at, placed)) {
        t.at = at;
        break;
      }
    }
    placed.push(t);
  }
  return tags;
}

/**
 * `n` things the same shape (`aspect`, width over height, with `extra` pixels of label
 * above each) in a box `w` by `h`, `gap` apart: in one row, or in rows, whichever makes
 * each biggest, at most `most` across. Gives how many across and each one's width.
 */
export function gridFit(n: number, w: number, h: number, { aspect, gap, extra = 0, most = n }: { aspect: number; gap: number; extra?: number; most?: number }) {
  let best = { cols: 1, width: 0 };
  for (let cols = 1; cols <= Math.min(most, Math.max(1, n)); cols++) {
    const rows = Math.ceil(n / cols);
    const width = Math.min((w - (cols - 1) * gap) / cols, ((h - (rows - 1) * gap) / rows - extra) * aspect);
    if (width > best.width) best = { cols, width };
  }
  return { cols: best.cols, width: Math.max(0, Math.floor(best.width)) };
}
