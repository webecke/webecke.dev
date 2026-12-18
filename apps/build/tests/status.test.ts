import { describe, expect, it } from 'vitest';
import { turnLine, turnOf } from '../src/status';

describe('whose turn it is', () => {
  it('is the builder’s when the bot handed the turn back, whatever the status says', () => {
    expect(turnOf({ status: 'working', botTurn: false })).toBe('you');
    expect(turnOf({ status: 'question', botTurn: false })).toBe('you');
    expect(turnOf({ status: 'review', botTurn: false })).toBe('you');
  });

  it('is the bot’s once the builder replies, even on a request ready to review', () => {
    expect(turnOf({ status: 'review', botTurn: true })).toBe('bot');
    expect(turnLine({ status: 'review', botTurn: true })).toMatch(/^The bot’s turn/);
  });

  it('is nobody’s once the request is finished, even while the bot tidies up', () => {
    expect(turnOf({ status: 'cancelled', botTurn: true })).toBe('done');
    expect(turnOf({ status: 'live', botTurn: false })).toBe('done');
    expect(turnOf({ status: 'declined', botTurn: false })).toBe('done');
  });

  it('speaks of the builder, not “you”, to an admin reading someone else’s', () => {
    expect(turnLine({ status: 'review', botTurn: false }, false)).toMatch(/^The builder’s turn/);
    expect(turnLine({ status: 'question', botTurn: false })).toMatch(/^Your turn/);
  });
});
