import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // `npm run dev` runs this app's Worker on :8787 next to Vite. The page calls its own
    // origin and Vite passes these on, so the Worker sees same-site requests.
    proxy: { '/api': 'http://localhost:8787', '/_webecke': 'http://localhost:8787' },
  },
  // Show the phone layout on your phone: `npm run dev -- --host`, then open the
  // Network address it prints (sign-in only works on localhost, so you'll be anonymous).
});
