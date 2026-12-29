/**
 * How to play a Quest minigame (src/games/quest/howto.ts): every minigame brings tips, the
 * phone's ? and the TV's how-to box get their lines from it, and the box moves on every few
 * seconds on the screens' clock, holding while the party is paused.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MINIGAMES } from '../shared/quest/minigames/index';
import { PAYOUT, PAYOUT_REST } from '../shared/quest/rules';
import { HOWTO_MAX_CHARS, HOWTO_STEP_MS, howToAt, howToLines, inParts, scoringLine } from '../src/games/quest/howto';
import { holdScreens, screenNow } from '../src/party/clock';

describe.each(Object.values(MINIGAMES).map((g) => [g.id, g] as const))('how to play: %s', (_id, game) => {
  it('has a few tips: short, plain sentences', () => {
    const tips = game.tips ?? [];
    expect(tips.length).toBeGreaterThanOrEqual(2);
    expect(tips.length).toBeLessThanOrEqual(6);
    for (const tip of tips) {
      expect(tip.length, tip).toBeLessThanOrEqual(HOWTO_MAX_CHARS);
      expect(tip, tip).toMatch(/^[A-Z0-9]/);
      expect(tip, tip).toMatch(/[.!?]$/);
      // Typographic apostrophes, as in the rest of the app's words.
      expect(tip, tip).not.toContain("'");
    }
    expect(new Set(tips).size).toBe(tips.length);
  });

  it('gives the TV its how, controls, scoring and every tip, none too long for the box', () => {
    const lines = howToLines(game, { double: false, teams: false });
    expect(lines.map((l) => l.label)).toEqual([...inParts(game.how).map(() => 'How to play'), 'Controls', 'Scoring', ...(game.tips ?? []).map(() => 'Tip')]);
    expect(
      lines
        .filter((l) => l.label === 'How to play')
        .map((l) => l.text)
        .join(' '),
    ).toBe(game.how);
    for (const l of lines.filter((x) => x.label !== 'Scoring')) expect(l.text.length, l.text).toBeLessThanOrEqual(HOWTO_MAX_CHARS);
  });
});

describe('how to play', () => {
  afterEach(() => {
    holdScreens(false);
    vi.useRealTimers();
  });

  it('splits a long how into whole sentences that fit', () => {
    expect(inParts('Short one.')).toEqual(['Short one.']);
    const long = `${'A'.repeat(90)}. ${'B'.repeat(40)}. ${'C'.repeat(60)}!`;
    expect(inParts(long)).toEqual([`${'A'.repeat(90)}. ${'B'.repeat(40)}.`, `${'C'.repeat(60)}!`]);
  });

  it('says what each side is paid, when there are two', () => {
    const { sides } = MINIGAMES.trollbridge;
    expect(scoringLine({ double: false, teams: false }, sides)).toBe('Winning pays 12 marbles each for the Trolls, 6 each for the Goats. The losing side gets 2 each.');
    expect(scoringLine({ double: true, teams: true }, sides)).toBe('Winning pays 24 marbles each for the Trolls, 12 each for the Goats. The losing side gets 4 each. Double marbles this round! Each team is paid once.');
    expect(scoringLine({ double: false, teams: false }, { ...sides!, shape: 'half' })).toBe('The winning side gets 8 marbles each. The losing side gets 2 each.');
    expect(howToLines(MINIGAMES.trollbridge, { double: false, teams: false }).find((l) => l.label === 'Scoring')!.text).toContain('Trolls');
    expect(howToLines(MINIGAMES.tiles, { double: false, teams: false }).find((l) => l.label === 'Scoring')!.text).toContain('for 1st');
  });

  it('says how places pay: doubled in the last rounds, and a team’s best place', () => {
    const plain = scoringLine({ double: false, teams: false });
    expect(plain).toBe(`Your place pays marbles: ${PAYOUT[0]} for 1st, then ${PAYOUT[1]}, ${PAYOUT[2]} and ${PAYOUT[3]}, and ${PAYOUT_REST} for everyone else.`);
    const double = scoringLine({ double: true, teams: true });
    expect(double).toContain(`${PAYOUT[0] * 2} for 1st`);
    expect(double).toContain(`${PAYOUT_REST * 2} for everyone else`);
    expect(double).toContain('Double marbles');
    expect(double).toContain('best player’s place');
  });

  it('moves the TV’s box on one line every few seconds, round and round', () => {
    expect(HOWTO_STEP_MS).toBe(5_000);
    expect([0, 4_999, 5_000, 9_999, 10_000, 14_999].map((ms) => howToAt(ms, 3))).toEqual([0, 0, 1, 1, 2, 2]);
    expect(howToAt(15_000, 3)).toBe(0);
    expect(howToAt(-50, 3)).toBe(0);
    expect(howToAt(12_345, 0)).toBe(0);
    // Over a whole lap, every line shows for the same time.
    const shown = new Map<number, number>();
    for (let ms = 0; ms < 7 * HOWTO_STEP_MS; ms += 250) shown.set(howToAt(ms, 7), (shown.get(howToAt(ms, 7)) ?? 0) + 1);
    expect([...shown.keys()].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(new Set(shown.values()).size).toBe(1);
  });

  it('holds the box on its line while the party is paused', () => {
    vi.useFakeTimers({ toFake: ['Date', 'performance'] });
    expect(scoringLine({ double: true, teams: true, duel: 'marbles' })).toContain('up to 10 marbles');
    expect(scoringLine({ double: true, teams: true, duel: 'box' })).toContain('a Box');
    const lines = howToLines(MINIGAMES.tiles, { double: false, teams: false });
    const since = screenNow();
    vi.advanceTimersByTime(6_000);
    expect(howToAt(screenNow() - since, lines.length)).toBe(1);
    holdScreens(true);
    vi.advanceTimersByTime(60_000);
    expect(howToAt(screenNow() - since, lines.length)).toBe(1);
    holdScreens(false);
    vi.advanceTimersByTime(4_500);
    expect(howToAt(screenNow() - since, lines.length)).toBe(2);
  });
});
