/**
 * Rows for Tack's lists of games: online games (yours, ones to join, ones to watch) and
 * games on this phone, each a whole-row link.
 */
import { Avatar, Badge, cn } from '@webecke/ui';
import { Eye, Smartphone } from 'lucide-react';
import type { ReactNode } from 'react';
import type { LobbyGame } from '../../../shared/tack/online';
import { replay } from '../../../shared/tack/rules';
import { Link } from '../../router';
import { ago } from '../chess/hooks';
import { Thumbnail } from './Board';
import { ChalkMark } from './chalk';
import { COMPUTERS, ComputerFace } from './computers';
import { VARIANT_NAMES } from './parts';
import type { SavedGame } from './storage';

function Row({ href, picture, title, detail, aside }: { href: string; picture: ReactNode; title: ReactNode; detail: ReactNode; aside?: ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        className={cn(
          'chalk-card flex min-h-16 items-center gap-3 p-3 transition-colors',
          'hover:bg-white/6 active:bg-white/10 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
        )}
      >
        {picture}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{title}</p>
          <p className="text-muted-foreground truncate text-sm">{detail}</p>
        </div>
        {aside}
      </Link>
    </li>
  );
}

/** A list of rows, or `empty` when there are none. */
export function GameList({ children, empty }: { children: ReactNode[]; empty?: ReactNode }) {
  if (children.length === 0) return empty ? <p className="text-muted-foreground py-1">{empty}</p> : null;
  return <ul className="flex flex-col gap-2">{children}</ul>;
}

/** Two goats, overlapping (or one, with an empty seat). */
function Faces({ game }: { game: LobbyGame }) {
  const seat = (p: LobbyGame['players']['X'], mark: 'X' | 'O') =>
    p ? (
      <Avatar name={p.name} src={p.picture} className="border-background size-9 border-2" />
    ) : (
      <span className="border-foreground/30 flex size-9 items-center justify-center rounded-full border-2 border-dashed">
        <ChalkMark mark={mark} className="size-5 opacity-60" />
      </span>
    );
  return (
    <span className="flex shrink-0 -space-x-3">
      {seat(game.players.X, 'X')}
      {seat(game.players.O, 'O')}
    </span>
  );
}

/** An online game: `mine` (yours), `join` (waiting for someone) or `watch` (other people's). */
export function OnlineRow({ game, kind }: { game: LobbyGame; kind: 'mine' | 'join' | 'watch' }) {
  const x = game.players.X?.name;
  const o = game.players.O?.name;
  const title = game.status === 'waiting' ? (kind === 'mine' ? 'Waiting for someone to join' : `${x ?? o} wants a game`) : `${x ?? '?'} vs ${o ?? '?'}`;
  const detail =
    game.status === 'waiting'
      ? `${VARIANT_NAMES[game.variant]} · ${kind === 'mine' ? `you go ${x ? 'first' : 'second'}` : `you’d go ${x ? 'second' : 'first'}`} · ${ago(game.createdAt)}`
      : `${VARIANT_NAMES[game.variant]} · ${game.round > 1 ? `round ${game.round} · ` : ''}${game.moves} ${game.moves === 1 ? 'move' : 'moves'} · ${ago(game.updatedAt)}`;
  let aside: ReactNode;
  if (kind === 'join') aside = <Badge>Join</Badge>;
  else if (kind === 'watch')
    aside = (
      <span className="text-muted-foreground flex items-center gap-1 text-sm">
        <Eye className="size-4" /> Watch
      </span>
    );
  else if (game.status === 'waiting') aside = <Badge variant="secondary">Invite</Badge>;
  else if (game.status === 'finished') aside = <Badge variant="secondary">Round over</Badge>;
  else aside = game.turn === game.you ? <Badge variant="highlight">Your move</Badge> : <Badge variant="secondary">Their move</Badge>;
  return <Row href={`/tack/g/${game.id}`} picture={<Faces game={game} />} title={title} detail={detail} aside={aside} />;
}

/** A game on this phone, against the computer or a friend. */
export function LocalRow({ saved }: { saved: SavedGame }) {
  const { variant, opponent, game } = saved;
  const position = replay(variant, game.moves);
  const n = game.moves.length;
  const title =
    opponent === 'friend' ? (
      <span className="flex items-center gap-1.5">
        <Smartphone className="size-4" /> Two players, this phone
      </span>
    ) : (
      <span className="flex items-center gap-1.5">
        <ComputerFace level={opponent} className="size-5" /> vs {COMPUTERS[opponent].name}
      </span>
    );
  return (
    <Row
      href={`/tack/play/${variant}/${opponent}`}
      picture={position && <Thumbnail game={position} />}
      title={title}
      detail={`${VARIANT_NAMES[variant]} · ${n} ${n === 1 ? 'move' : 'moves'}`}
      aside={<Badge variant={opponent === 'friend' ? 'secondary' : 'highlight'}>{opponent === 'friend' ? 'Continue' : 'Your move'}</Badge>}
    />
  );
}
