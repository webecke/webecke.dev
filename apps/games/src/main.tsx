import { registerOffline } from '@webecke/sdk/offline';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { watchBuild } from './build';
import { BackToFullscreen } from './components/BackToFullscreen';
import { ErrorScreen } from './components/ErrorScreen';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorScreen>
      <App />
      <BackToFullscreen />
    </ErrorScreen>
  </StrictMode>,
);

// A page open across a deploy moves onto the new build (src/build.ts).
watchBuild();

// The service worker keeps the app's own files, so it opens with no signal (webeckeOffline()
// in vite.config.ts). Built app only: in dev there isn't one.
if (import.meta.env.PROD) registerOffline();
