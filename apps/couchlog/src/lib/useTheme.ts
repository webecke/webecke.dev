/** The theme on the page: the one in use, and a setter that applies and saves it. */
import { useCallback, useState } from 'react';
import { DEFAULT_THEME, readTheme, saveTheme, THEMES, type ThemeId } from './theme';

/** Puts the theme on the page: `data-theme` on <html> (none for Classic) and the browser bar color. */
export function applyTheme(id: ThemeId) {
  const root = document.documentElement;
  if (id === DEFAULT_THEME) root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', id);
  const bar = THEMES.find((t) => t.id === id)?.bar ?? THEMES[0].bar;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar);
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeId>(() => readTheme(storage()));
  const setTheme = useCallback((id: ThemeId) => {
    applyTheme(id);
    saveTheme(storage(), id);
    setThemeState(id);
  }, []);
  return [theme, setTheme] as const;
}
