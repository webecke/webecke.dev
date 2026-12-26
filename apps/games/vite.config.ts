import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { webeckeOffline } from '@webecke/sdk/vite';
import { webeckeIcons } from '@webecke/ui/vite';
import { createReadStream, cpSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

/**
 * The songs (music/, listed in src/music/tracks.ts), at /music/<file>. Not in public/:
 * the offline service worker keeps every file the build has (webeckeOffline() below), and
 * every phone would download them all. So they're copied into dist/music/ once the build
 * is written, after the service worker has its list, and `npm run dev` serves them itself.
 * Only a TV that plays a song fetches it.
 */
function webeckeMusic(): Plugin {
  const dir = fileURLToPath(new URL('./music', import.meta.url));
  const song = /^[a-z0-9-]+\.(m4a|mp3)$/;
  return {
    name: 'games-music',
    configureServer(server) {
      server.middlewares.use('/music', (req, res, next) => {
        const name = decodeURIComponent((req.url ?? '').split('?')[0]!.replace(/^\//, ''));
        const path = join(dir, name);
        if (!song.test(name) || !existsSync(path)) return next();
        res.setHeader('Content-Type', name.endsWith('.mp3') ? 'audio/mpeg' : 'audio/mp4');
        res.setHeader('Content-Length', String(statSync(path).size));
        createReadStream(path).pipe(res);
      });
    },
    writeBundle(options) {
      if (options.dir && existsSync(dir)) cpSync(dir, join(options.dir, 'music'), { recursive: true });
    },
  };
}

export default defineConfig({
  // webeckeIcons(): the tab icon, home-screen icon and manifest, all from icon.svg.
  // webeckeOffline(): dist/sw.js, which keeps this build's files so the app opens with no signal.
  // webeckeMusic(): the songs, copied in after (see above), so it doesn't keep them.
  plugins: [react(), tailwindcss(), webeckeIcons(), webeckeOffline(), webeckeMusic()],
  server: {
    // `npm run dev` runs this app's Worker on :8787 next to Vite. The page calls its own
    // origin and Vite passes these on, so the Worker sees same-site requests.
    // ws: Tack's online games use WebSockets.
    proxy: { '/api': { target: 'http://localhost:8787', ws: true }, '/_webecke': 'http://localhost:8787' },
  },
  // Show the phone layout on your phone: `npm run dev -- --host`, then open the
  // Network address it prints (sign-in only works on localhost, so you'll be anonymous).
});
