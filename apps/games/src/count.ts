/**
 * What a number counting up on a TV shows at a moment: no React and nothing of the browser,
 * so the tests can check it. `useCountUp` in countUp.ts puts it on screen.
 */
export interface Count {
  /** Where it starts: the total before this, or 0 when it really was 0. */
  from: number;
  to: number;
  /** Seconds from when it's on screen until it starts moving. */
  delay?: number;
  /** How long it takes to get there, in ms. */
  ms?: number;
}

/**
 * What a count shows `t` seconds after it's on screen: `from` until it starts, then on to
 * `to`, quick at first and slowing as it lands. It moves a whole number at once, never goes
 * past `to` and never comes back.
 */
export function countAt({ from, to, delay = 0, ms = 1000 }: Count, t: number): number {
  const p = ms <= 0 ? 1 : (t - delay) / (ms / 1000);
  if (!(p > 0)) return from;
  if (p >= 1) return to;
  const step = (to - from) * (1 - (1 - p) ** 3);
  // Away from the start: it moves the moment it starts, and stops on `to`.
  return from + (to >= from ? Math.ceil(step) : Math.floor(step));
}

/** Whether a count has started moving `t` seconds after it's on screen. Before that, a count that builds suspense is hidden. */
export function countStarted({ delay = 0 }: Count, t: number): boolean {
  return t > delay;
}
