/**
 * When a watch game's show starts on a page's own clock (src/games/quest/kits/watch-clock.ts):
 * the TV draws Follow the Box, Count the Flock and Copycat from it, so it mustn't move when
 * views keep coming after the show (each answer brings one).
 */
import { describe, expect, it } from 'vitest';
import { showStartOf, steadyStart, type ShowStart } from '../src/games/quest/kits/watch-clock';

const SHOW = 5_000;
/** A view as the server would send it at `server` ms, for a show from 10 000 to 15 000. */
const viewAt = (server: number, round = 0) => ({ round, showIn: Math.max(0, 10_000 - server), showEndsIn: Math.max(0, 15_000 - server), showMs: SHOW });

describe('the watch kit’s show clock', () => {
  it('works out the start from a view before the show, during it, and guesses after it', () => {
    // Views reach this page 100 ms after the server sends them, on a clock 1 000 000 ms ahead.
    const page = (server: number) => server + 1_000_100;
    expect(showStartOf(viewAt(8_000), page(8_000))).toEqual({ round: 0, at: page(10_000), sure: true });
    expect(showStartOf(viewAt(12_000), page(12_000))).toEqual({ round: 0, at: page(10_000), sure: true });
    // After the show, a view only knows it was at least the show's length ago.
    expect(showStartOf(viewAt(18_000), page(18_000))).toEqual({ round: 0, at: page(13_000), sure: false });
  });

  it('keeps the start it had when views come after the show, so the show doesn’t jump', () => {
    const page = (server: number) => server + 1_000_100;
    let s: ShowStart | null = null;
    for (const at of [8_000, 12_000, 15_500, 17_000, 19_000, 21_000]) s = steadyStart(s, showStartOf(viewAt(at), page(at)));
    expect(s).toEqual({ round: 0, at: page(10_000), sure: true });
  });

  it('keeps the earliest sure start: the view that came quickest', () => {
    let s = steadyStart(null, showStartOf(viewAt(11_000), 11_300));
    s = steadyStart(s, showStartOf(viewAt(12_000), 12_050));
    s = steadyStart(s, showStartOf(viewAt(13_000), 13_400));
    expect(s.at).toBe(10_050);
  });

  it('starts afresh each round, and takes a guess on a page that came after the show', () => {
    let s = steadyStart(null, showStartOf(viewAt(16_000), 16_000));
    expect(s).toEqual({ round: 0, at: 11_000, sure: false });
    s = steadyStart(s, showStartOf(viewAt(17_000), 17_000));
    expect(s.at).toBe(11_000);
    s = steadyStart(s, showStartOf(viewAt(12_000, 1), 30_000));
    expect(s).toEqual({ round: 1, at: 28_000, sure: true });
  });
});
