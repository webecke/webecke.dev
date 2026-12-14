/** Which of a table game's pages a path is (see pages.tsx), or Not found. */
import { ButtonLink, Container } from '@webecke/ui';
import type { ReactNode } from 'react';
import { ComputerTable, FriendsTable, OnlineTable, tableRoute, type TableGameUi } from './pages';

export function TablePages<V, O>({ ui, path, home }: { ui: TableGameUi<V, O>; path: string; home: ReactNode }) {
  const r = tableRoute(path, ui.game);
  if (!r)
    return (
      <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
        <p className="text-lg">There’s no page here.</p>
        <ButtonLink href={`/${ui.game}`}>Back to {ui.name}</ButtonLink>
      </Container>
    );
  if (r.kind === 'home') return <>{home}</>;
  if (r.kind === 'table') return <OnlineTable key={r.code} ui={ui} code={r.code} />;
  if (r.kind === 'computer') return <ComputerTable key={path} ui={ui} foes={Math.min(r.foes, ui.seats[1] - 1)} level={r.level} />;
  return <FriendsTable key={path} ui={ui} players={Math.min(Math.max(r.players, ui.seats[0]), ui.seats[1])} />;
}
