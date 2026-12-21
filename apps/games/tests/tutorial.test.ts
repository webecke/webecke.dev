// The tutorial card each game shows the first time it's opened (src/tutorial/steps.ts).
import { describe, expect, it } from 'vitest';
import { GAME_IDS } from '../shared/games';
import { ART_NAMES, TUTORIALS, gameAt, loadSeen, markSeen, showsTutorial } from '../src/tutorial/steps';

function memoryStorage() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe('tutorials', () => {
  it('every game has a short one, each step with its own picture', () => {
    const used = new Set<string>();
    for (const id of GAME_IDS) {
      const steps = TUTORIALS[id];
      expect(steps.length, id).toBeGreaterThanOrEqual(3);
      expect(steps.length, id).toBeLessThanOrEqual(4);
      for (const step of steps) {
        expect(step.art.startsWith(`${id}-`), step.art).toBe(true);
        expect(used.has(step.art), step.art).toBe(false);
        used.add(step.art);
        expect(step.title.length).toBeLessThanOrEqual(30);
        expect(step.text.length).toBeLessThanOrEqual(170);
      }
    }
    expect([...used].sort()).toEqual([...ART_NAMES].sort());
  });

  it('finds the game from the page', () => {
    expect(gameAt('/')).toBeNull();
    expect(gameAt('/waddles/12')).toBe('waddle');
    expect(gameAt('/waddle')).toBeNull();
    expect(gameAt('/tack/new/classic')).toBe('tack');
    expect(gameAt('/weave/leaderbird')).toBe('weave');
    expect(gameAt('/nope')).toBeNull();
  });

  it('stays off TV screens', () => {
    expect(showsTutorial('/mafia/BRWX/tv')).toBe(false);
    expect(showsTutorial('/royale/BRWX/tv')).toBe(false);
    expect(showsTutorial('/undertow/BRWX/tv')).toBe(false);
    expect(showsTutorial('/undertow/BRWX')).toBe(true);
    expect(showsTutorial('/royale/BRWX')).toBe(true);
    expect(showsTutorial('/mafia')).toBe(true);
    expect(showsTutorial('/')).toBe(false);
  });

  it('remembers which games this phone has seen', () => {
    const storage = memoryStorage();
    expect(loadSeen(storage).size).toBe(0);
    markSeen('birdle', storage);
    markSeen('tack', storage);
    markSeen('birdle', storage);
    expect([...loadSeen(storage)].sort()).toEqual(['birdle', 'tack']);
  });

  it('shrugs off a broken or missing store', () => {
    const storage = memoryStorage();
    storage.setItem('games:tutorials-seen:v1', '{oops');
    expect(loadSeen(storage).size).toBe(0);
    storage.setItem('games:tutorials-seen:v1', JSON.stringify(['chess', 'not-a-game', 3]));
    expect([...loadSeen(storage)]).toEqual(['chess']);
    expect(loadSeen(undefined).size).toBe(0);
    expect(() => markSeen('chess', undefined)).not.toThrow();
  });
});
