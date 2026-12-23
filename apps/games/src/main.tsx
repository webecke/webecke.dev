import { registerOffline } from '@webecke/sdk/offline';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// The service worker keeps the app's own files, so it opens with no signal (webeckeOffline()
// in vite.config.ts). Built app only: in dev there isn't one.
if (import.meta.env.PROD) registerOffline();
