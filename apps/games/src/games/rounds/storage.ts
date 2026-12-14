/**
 * What Rounds keeps on this phone (localStorage, keys start `games:rounds:v1:`): your
 * progress (`progress`: each case's attempts and best run, each diagnosis's mastery) and
 * the cases you've written (`custom`: an array of case JSON, checked again when read).
 */
import { CASES } from '../../../shared/rounds/cases';
import { emptyProgress, validateCase, type Progress, type RoundsCase } from '../../../shared/rounds/rules';

const PREFIX = 'games:rounds:v1:';

function read(key: string): unknown {
  try {
    const v = localStorage.getItem(PREFIX + key);
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Private mode or a full phone: progress just isn't kept.
  }
}

export function loadProgress(): Progress {
  const p = read('progress') as Partial<Progress> | null;
  if (!p || typeof p !== 'object') return emptyProgress();
  return {
    cases: p.cases && typeof p.cases === 'object' ? p.cases : {},
    diagnoses: p.diagnoses && typeof p.diagnoses === 'object' ? p.diagnoses : {},
  };
}

export function saveProgress(p: Progress) {
  write('progress', p);
}

export function clearProgress() {
  try {
    localStorage.removeItem(PREFIX + 'progress');
  } catch {
    // Nothing to clear.
  }
}

/** The cases you've written that still check out. */
export function loadCustom(): RoundsCase[] {
  const list = read('custom');
  if (!Array.isArray(list)) return [];
  const builtIn = new Set(CASES.map((c) => c.id));
  return list.filter((c): c is RoundsCase => validateCase(c).length === 0 && !builtIn.has((c as RoundsCase).id));
}

export function saveCustom(list: RoundsCase[]) {
  write('custom', list);
}
