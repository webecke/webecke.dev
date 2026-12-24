import { describe, expect, it } from 'vitest';
import { closedLine, turnLine, turnOf } from '../src/status';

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

describe('who closed it', () => {
  const asked = { userId: 'u:sam', approvedAt: null };
  it('says you, the builder or an admin, and that nothing was merged', () => {
    expect(closedLine({ ...asked, closedBy: 'u:sam' }, 'u:sam', undefined)).toBe('You closed this without shipping. Nothing from it was merged.');
    expect(closedLine({ ...asked, closedBy: 'u:dallin' }, 'u:sam', 'dallin')).toMatch(/^dallin closed this/);
    expect(closedLine({ ...asked, closedBy: 'u:sam' }, 'u:admin', undefined)).toMatch(/^The builder closed this/);
    expect(closedLine({ ...asked, closedBy: 'u:dallin' }, 'u:sam', undefined)).toMatch(/^An admin closed this/);
    expect(closedLine({ ...asked, closedBy: null }, 'u:sam', undefined)).toMatch(/^Closed without shipping/);
  });

  it('doesn’t promise nothing merged when it was closed while shipping', () => {
    const line = closedLine({ userId: 'u:sam', approvedAt: '2026-12-18T00:00:00Z', closedBy: 'u:sam' }, 'u:sam', undefined);
    expect(line).not.toMatch(/Nothing from it was merged/);
    expect(line).toMatch(/changes to live/);
  });
});
