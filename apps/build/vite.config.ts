import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { webeckeIcons } from '@webecke/ui/vite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

/**
 * The apps builders may ask to change: every app whose app.json says "builders": true.
 * Read when the page is built, so opening an app to builders needs no change here (the
 * deploy rebuilds every app). The list only fills the page's picker; CI's build guard
 * (scripts/build-guard.ts) is what holds the bot to it.
 */
function builderApps(): { slug: string; name: string }[] {
  const appsDir = join(import.meta.dirname, '..');
  const found: { slug: string; name: string }[] = [];
  for (const dir of readdirSync(appsDir, { withFileTypes: true })) {
    if (!dir.isDirectory() || dir.name.startsWith('_')) continue;
    try {
      const app = JSON.parse(readFileSync(join(appsDir, dir.name, 'app.json'), 'utf8')) as { slug?: unknown; name?: unknown; builders?: unknown };
      if (app.builders === true && typeof app.slug === 'string' && typeof app.name === 'string') found.push({ slug: app.slug, name: app.name });
    } catch {
      // No app.json (or not one we can read): not an app builders can pick.
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}

export default defineConfig({
  // webeckeIcons(): the tab icon, home-screen icon and manifest, all from icon.svg.
  plugins: [react(), tailwindcss(), webeckeIcons()],
  define: { __BUILDER_APPS__: JSON.stringify(builderApps()) },
  server: {
    // `npm run dev` runs this app's Worker on :8787 next to Vite. The page calls its own
    // origin and Vite passes these on, so the Worker sees same-site requests.
    proxy: { '/api': 'http://localhost:8787', '/_webecke': 'http://localhost:8787' },
  },
});
