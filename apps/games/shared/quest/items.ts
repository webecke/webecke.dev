/** Webecke Quest's power-ups (docs/quest.md, "Power-ups"). No React. */

export const POWER_UP_IDS = ['double', 'steady', 'gamble', 'extra', 'shield'] as const;
export type PowerUpId = (typeof POWER_UP_IDS)[number];

/** A piece carries at most this many. */
export const MAX_POWER_UPS = 3;

export const POWER_UPS: Record<PowerUpId, { name: string; does: string }> = {
  double: { name: 'Double die', does: 'Roll two dice and add them.' },
  steady: { name: 'Steady die', does: 'Rolls only 1 to 3.' },
  gamble: { name: 'Gamble die', does: 'Rolls 0 or 10.' },
  extra: { name: 'Extra roll', does: 'Roll again after you move.' },
  shield: { name: 'Shield', does: 'Turn down one duel.' },
};

/** Which die a roll uses: the plain one, or one a power-up gives. */
export type DieKind = 'plain' | 'double' | 'steady' | 'gamble';
