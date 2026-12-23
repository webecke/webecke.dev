import { describe, expect, it } from 'vitest';
import { ACTIVITIES, ACTIVITY_IDS } from '../shared/party/activities';
import { SHELF, SHELF_IDS } from '../src/party/shelf';

// Each game's card on the shelf is written out by hand, so the party's lobby downloads none
// of the games' rules or screens. These keep the cards true to the games.
describe('the party shelf', () => {
  it('lists every game once, in the rules’ order', () => {
    expect(SHELF_IDS).toEqual(ACTIVITY_IDS);
  });

  it.each(ACTIVITY_IDS)('says how many play %s, whether it needs a TV, and where it runs, as its rules do', (id) => {
    const card = SHELF[id];
    const rules = ACTIVITIES[id];
    expect(card.players).toEqual(rules.players);
    expect(card.needsTv).toBe(rules.needsTv);
    expect(card.runsOn).toBe(rules.runsOn);
  });
});
