import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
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
  it('starts everyone on Retro TV', () => {
    expect(DEFAULT_THEME).toBe('retro-tv');
    expect(readTheme(memory())).toBe('retro-tv');
    expect(readTheme(null)).toBe('retro-tv');
  });

  it('reads a saved theme, and ignores anything it does not know', () => {
    expect(readTheme(memory({ [THEME_KEY]: 'slick' }))).toBe('slick');
    expect(readTheme(memory({ [THEME_KEY]: 'classic' }))).toBe('classic');
    expect(readTheme(memory({ [THEME_KEY]: 'neon' }))).toBe('retro-tv');
    // Fantasy and Anime were removed: anyone who picked one gets the default.
    expect(readTheme(memory({ [THEME_KEY]: 'fantasy' }))).toBe('retro-tv');
    expect(readTheme(memory({ [THEME_KEY]: 'anime' }))).toBe('retro-tv');
  });

  it('falls back to the default when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(readTheme(blocked)).toBe('retro-tv');
    expect(() => saveTheme({ setItem: blocked.getItem, removeItem: blocked.getItem }, 'slick')).not.toThrow();
  });

  it('saves a pick, Classic included, and saves the default by clearing it', () => {
    const s = memory();
    saveTheme(s, 'slick');
    expect(s.data.get(THEME_KEY)).toBe('slick');
    saveTheme(s, 'classic');
    expect(s.data.get(THEME_KEY)).toBe('classic');
    saveTheme(s, 'retro-tv');
    expect(s.data.has(THEME_KEY)).toBe(false);
  });

  describe('the boot script', () => {
    const source = readFileSync(join(import.meta.dirname, '..', 'public', 'theme-boot.js'), 'utf8');
    /** Runs public/theme-boot.js as the page would, and says what it put on <html> and the browser bar. */
    function boot(saved: string | null | Error) {
      const attrs = new Map<string, string>();
      const meta = { content: '#3b2a5c', setAttribute: (_: string, v: string) => void (meta.content = v) };
      const context = {
        localStorage: {
          getItem: () => {
            if (saved instanceof Error) throw saved;
            return saved;
          },
        },
        document: {
          documentElement: { setAttribute: (k: string, v: string) => void attrs.set(k, v) },
          querySelector: () => meta,
        },
      };
      runInNewContext(source, context);
      return { theme: attrs.get('data-theme') ?? null, bar: meta.content };
    }

    it('puts Retro TV on the page when nothing is saved', () => {
      expect(boot(null)).toEqual({ theme: 'retro-tv', bar: '#1d3fcf' });
    });

    it('puts a saved theme on the page, and leaves Classic as plain styles.css', () => {
      expect(boot('slick')).toEqual({ theme: 'slick', bar: '#0f0f14' });
      expect(boot('classic')).toEqual({ theme: null, bar: '#3b2a5c' });
    });

    it('falls back to Retro TV for a theme it does not know, or blocked storage', () => {
      for (const odd of ['fantasy', 'neon', 'constructor', '__proto__', '']) expect(boot(odd).theme).toBe('retro-tv');
      expect(boot(new Error('SecurityError')).theme).toBe('retro-tv');
    });
  });

  it('has CSS for every theme but Classic, and the boot script knows the same ones and the same default', () => {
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
    expect(boot).toContain(`var DEFAULT = '${DEFAULT_THEME}';`);
    expect(boot).toContain(`'classic': null`);
    for (const gone of ['fantasy', 'anime']) {
      expect(css).not.toContain(`data-theme="${gone}"`);
      expect(boot).not.toContain(`'${gone}'`);
    }
  });
});
