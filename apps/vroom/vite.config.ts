import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { webeckeIcons } from '@webecke/ui/vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { fillServiceWorker } from './sw/fill';

/**
 * Writes dist/sw.js from sw/sw.js, filled in with this build's files and a version made
 * from them, so the app opens with no signal (see sw/sw.js). Only for builds: in dev
 * there's no service worker, and the page doesn't register one.
 */
export function vroomServiceWorker(source = readFileSync(new URL('./sw/sw.js', import.meta.url), 'utf8')): Plugin {
  return {
    name: 'vroom-service-worker',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const names = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'sw.js').sort();
        // The page itself is saved as "/", the address every visit starts from.
        const files = ['/', ...names.filter((f) => f !== 'index.html').map((f) => `/${f}`)];
        const hash = createHash('sha256');
        for (const name of names) {
          const out = bundle[name]!;
          hash.update(name).update(out.type === 'chunk' ? out.code : typeof out.source === 'string' ? out.source : Buffer.from(out.source));
        }
        const version = hash.digest('hex').slice(0, 16);
        const code = fillServiceWorker(source, version, files);
        if (!code) this.error('sw/sw.js must have `const VERSION = __VERSION__;` and `const FILES = __FILES__;`');
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: code });
      },
    },
  };
}

export default defineConfig({
  // webeckeIcons(): the tab icon, home-screen icon and manifest, all from icon.svg.
  plugins: [react(), tailwindcss(), webeckeIcons(), vroomServiceWorker()],
  server: {
    // `npm run dev` runs this app's Worker on :8787 next to Vite. The page calls its own
    // origin and Vite passes these on, so the Worker sees same-site requests.
    proxy: { '/api': 'http://localhost:8787', '/_webecke': 'http://localhost:8787' },
  },
  // Show the phone layout on your phone: `npm run dev -- --host`, then open the
  // Network address it prints (sign-in only works on localhost, so you'll be anonymous).
});
