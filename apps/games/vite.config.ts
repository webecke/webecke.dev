import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { webeckeOffline } from '@webecke/sdk/vite';
import { webeckeIcons } from '@webecke/ui/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  // webeckeIcons(): the tab icon, home-screen icon and manifest, all from icon.svg.
  // webeckeOffline(): dist/sw.js, which keeps this build's files so the app opens with no signal.
  plugins: [react(), tailwindcss(), webeckeIcons(), webeckeOffline()],
  server: {
    // `npm run dev` runs this app's Worker on :8787 next to Vite. The page calls its own
    // origin and Vite passes these on, so the Worker sees same-site requests.
    // ws: Tack's online games use WebSockets.
    proxy: { '/api': { target: 'http://localhost:8787', ws: true }, '/_webecke': 'http://localhost:8787' },
  },
  // Show the phone layout on your phone: `npm run dev -- --host`, then open the
  // Network address it prints (sign-in only works on localhost, so you'll be anonymous).
});
