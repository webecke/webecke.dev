import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { webeckeIcons } from '@webecke/ui/vite';
import { webeckeOffline } from '@webecke/sdk/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  // webeckeIcons(): the tab icon, home-screen icon and manifest, all from icon.svg.
  // webeckeOffline(): the service worker, so the app opens with no signal (dist/sw.js).
  plugins: [react(), tailwindcss(), webeckeIcons(), webeckeOffline()],
  server: {
    // `npm run dev` runs this app's Worker on :8787 next to Vite. The page calls its own
    // origin and Vite passes these on, so the Worker sees same-site requests.
    proxy: { '/api': 'http://localhost:8787', '/_webecke': 'http://localhost:8787' },
  },
  // Show the phone layout on your phone: `npm run dev -- --host`, then open the
  // Network address it prints (sign-in only works on localhost, so you'll be anonymous).
});
