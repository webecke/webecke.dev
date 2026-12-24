/**
 * The page: a builder's requests, a new request, and one request's conversation with
 * the bot. The gate lets in only the builders group (app.json) and webecke admins.
 */
import { useUser } from '@webecke/sdk/react';
import { Container } from '@webecke/ui';
import { Header } from './components/Header';
import { NewRequest } from './pages/NewRequest';
import { RequestList } from './pages/RequestList';
import { Thread } from './pages/Thread';
import { usePath } from './router';

export function App() {
  const { user, loading } = useUser();
  const path = usePath();
  const thread = path.match(/^\/r\/([0-9a-f-]{36})\/?$/);

  let page;
  if (loading || !user) page = <p className="text-muted-foreground py-10">booting<span className="cursor" aria-hidden="true" /></p>;
  else if (path === '/new') page = <NewRequest />;
  else if (thread) page = <Thread id={thread[1]} />;
  else if (path === '/') page = <RequestList isAdmin={user.role === 'admin'} />;
  else page = <p className="py-10">bash: {path}: no such file or directory</p>;

  return (
    <div className="flex min-h-svh flex-col">
      <Header />
      <Container wide className="flex flex-1 flex-col gap-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-6 sm:py-10">
        {page}
      </Container>
    </div>
  );
}
