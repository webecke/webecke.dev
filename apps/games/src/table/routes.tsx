/** Which of a table game's pages a path is (see pages.tsx), or Not found. */
import { ButtonLink, Container } from '@webecke/ui';
import type { ReactNode } from 'react';
import { ComputerTable, FriendsTable, OnlineTable, TableHome, type TableGameUi } from './pages';
import { tableRoute } from './paths';
import { TableSetup } from './setup';

export function TablePages<V, O>({ ui, path, hero }: { ui: TableGameUi<V, O>; path: string; hero: ReactNode }) {
  const r = tableRoute(path, ui.game);
  if (!r)
    return (
      <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
        <p className="text-lg">There’s no page here.</p>
        <ButtonLink href={`/${ui.game}`}>Back to {ui.name}</ButtonLink>
      </Container>
    );
  if (r.kind === 'home') return <TableHome ui={ui} hero={hero} />;
  if (r.kind === 'new') return <TableSetup key={path} ui={ui} step={r.step} />;
  if (r.kind === 'table') return <OnlineTable key={r.code} ui={ui} code={r.code} />;
  if (r.kind === 'computer') return <ComputerTable key={path} ui={ui} foes={Math.min(r.foes, ui.seats[1] - 1)} level={r.level} />;
  return <FriendsTable key={path} ui={ui} players={Math.min(Math.max(r.players, ui.seats[0]), ui.seats[1])} />;
}
