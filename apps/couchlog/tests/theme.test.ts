import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, readTheme, saveTheme, THEME_KEY, THEMES } from '../src/lib/theme';

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe('themes', () => {
  it('starts everyone on Classic', () => {
    expect(DEFAULT_THEME).toBe('classic');
    expect(readTheme(memory())).toBe('classic');
    expect(readTheme(null)).toBe('classic');
  });

  it('reads a saved theme, and ignores anything it does not know', () => {
    expect(readTheme(memory({ [THEME_KEY]: 'slick' }))).toBe('slick');
    expect(readTheme(memory({ [THEME_KEY]: 'neon' }))).toBe('classic');
    // Fantasy and Anime were removed: anyone who picked one is back on Classic.
    expect(readTheme(memory({ [THEME_KEY]: 'fantasy' }))).toBe('classic');
    expect(readTheme(memory({ [THEME_KEY]: 'anime' }))).toBe('classic');
  });

  it('falls back to Classic when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(readTheme(blocked)).toBe('classic');
    expect(() => saveTheme({ setItem: blocked.getItem, removeItem: blocked.getItem }, 'slick')).not.toThrow();
  });

  it('saves a pick, and saves Classic by clearing it', () => {
    const s = memory();
    saveTheme(s, 'slick');
    expect(s.data.get(THEME_KEY)).toBe('slick');
    saveTheme(s, 'classic');
    expect(s.data.has(THEME_KEY)).toBe(false);
  });

  it('has CSS for every theme but Classic, and the boot script knows the same ones', () => {
    const css = readFileSync(join(import.meta.dirname, '..', 'src', 'themes.css'), 'utf8');
    const boot = readFileSync(join(import.meta.dirname, '..', 'public', 'theme-boot.js'), 'utf8');
    for (const t of THEMES) {
      if (t.id === 'classic') {
        expect(css).not.toContain(`data-theme="classic"`);
        continue;
      }
      expect(css).toContain(`:root[data-theme="${t.id}"]`);
      expect(boot).toContain(`'${t.id}': '${t.bar}'`);
    }
    expect(boot).toContain(`'${THEME_KEY}'`);
    for (const gone of ['fantasy', 'anime']) {
      expect(css).not.toContain(`data-theme="${gone}"`);
      expect(boot).not.toContain(`'${gone}'`);
    }
  });
});
