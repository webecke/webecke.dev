/**
 * Webecke Quest's layers (shared/quest/minigame.ts says why): dependencies only ever point
 * one way, so Quest can use any game and no game ever needs to know about Quest.
 *
 *   the spec and the kits  ←  a minigame (a game's rules fitted to a kit)  ←  the list  ←  Quest's rules
 *
 * - No game imports Quest: only the app's own lists of games do.
 * - A kit knows no game: it imports only Quest's spec, the party's and table's shapes,
 *   and the shared look.
 * - The spec and the kits never read the list of minigames or Quest's rules.
 * - Every minigame's id is its key in the list.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MINIGAMES } from '../shared/quest/minigames/index';

const APP = resolve(__dirname, '..');
const QUEST = ['shared/quest', 'src/games/quest'];

/** The files outside Quest that may import it: where the app lists its games. */
const MAY_IMPORT_QUEST = new Set(['src/App.tsx', 'src/games/index.ts', 'src/party/screens/quest.tsx', 'shared/party/activities.ts']);

function files(dir: string): string[] {
  return readdirSync(join(APP, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(join(APP, path)).isDirectory()) return files(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Every relative import in a file, as a path from the app's folder. */
function imports(file: string): string[] {
  const src = readFileSync(join(APP, file), 'utf8');
  const out: string[] = [];
  for (const m of src.matchAll(/(?:from\s+|import\s*\(\s*)'(\.[^']+)'/g)) out.push(relative(APP, resolve(join(APP, dirname(file)), m[1]!)));
  return out;
}

const inQuest = (path: string) => QUEST.some((q) => path === q || path.startsWith(`${q}/`));
const ALL = ['src', 'shared', 'worker'].flatMap(files);

describe('Webecke Quest’s layers', () => {
  it('no game imports Quest; only the app’s lists of games do', () => {
    const offenders = ALL.filter((f) => !inQuest(f) && !MAY_IMPORT_QUEST.has(f) && !f.endsWith('quest-preview.tsx') && imports(f).some(inQuest));
    expect(offenders).toEqual([]);
  });

  it('the kits know no game', () => {
    // The two sides' colors and shapes (sideLook) are Quest's look, not a game's.
    // The party's screens' clock (it holds while the host has the game paused) and its stream port know no game either.
    const allowed = ['shared/quest/minigame', 'shared/quest/kits/', 'shared/party/activity', 'shared/table/rules', 'src/games/quest/kits/', 'src/games/quest/minigames/types', 'src/games/quest/moments/sideLook', 'src/party/clock', 'src/party/stream'];
    const kits = [...files('shared/quest/kits'), ...files('src/games/quest/kits')];
    expect(kits.length).toBeGreaterThan(0);
    const bad = kits.flatMap((f) => imports(f).filter((i) => !allowed.some((a) => i.startsWith(a))).map((i) => `${f} → ${i}`));
    expect(bad).toEqual([]);
  });

  it('the spec and the kits never read the list of minigames or Quest’s rules', () => {
    const lower = ['shared/quest/minigame.ts', ...files('shared/quest/kits'), ...files('src/games/quest/kits'), 'src/games/quest/minigames/types.tsx'];
    const bad = lower.flatMap((f) => imports(f).filter((i) => /quest\/(minigames\/index|rules|activity)$/.test(i)).map((i) => `${f} → ${i}`));
    expect(bad).toEqual([]);
  });

  it('every minigame is listed under its own id, with a screens file of the same name', () => {
    for (const [key, game] of Object.entries(MINIGAMES)) {
      expect(game.id).toBe(key);
      expect(() => statSync(join(APP, `src/games/quest/minigames/${key}.tsx`))).not.toThrow();
    }
  });
});
