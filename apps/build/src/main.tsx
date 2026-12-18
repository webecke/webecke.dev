import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { listKey, threadKey } from './keys';
import { prefetch } from './usePolling';
import './styles.css';

// Ask for the first page's data alongside the sign-in check, not after it.
const thread = location.pathname.match(/^\/r\/([0-9a-f-]{36})\/?$/);
if (thread) prefetch(threadKey(thread[1]!), `/api/requests/${thread[1]}`);
else if (location.pathname === '/') prefetch(listKey(false), '/api/requests', (body: { requests: unknown[] }) => body.requests);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
