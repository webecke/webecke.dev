/**
 * Watching someone's Skull King score (/skullking/<CODE>): the round being played, the
 * standings with everyone's bid and last round, and the scorecard, live. After the last
 * round, the final standings, until the score keeper starts another game.
 */
import { useUser } from '@webecke/sdk/react';
import { Button, ButtonLink, cn } from '@webecke/ui';
import { Crown, Layers, LoaderCircle, Pencil, Play } from 'lucide-react';
import { useState } from 'react';
import { history, isOver, standings, type Ledger } from '../../../shared/skullking';
import type { RoomMessage, RoomView } from '../../../shared/skullking-room';
import { Panel, TablePage } from '../../table/parts';
import { useWakeLock } from '../../tv';
import { useLiveSocket } from '../../useLiveSocket';
import { CardsDialog } from './Cards';
import { Face, FinalStandings, RoundBanner, Scorecard, pointsClass, signed } from './SkullKingPages';
import { roomSocket } from './room';
import { loadRoom } from './storage';

export function SkullKingWatch({ code }: { code: string }) {
  const { user, loading } = useUser();
  const { game: room, gone, connected } = useLiveSocket<RoomView, RoomMessage>(roomSocket(code), loading ? undefined : (user?.id ?? ''));
  const [cards, setCards] = useState(false);
  const closed = gone || (room?.ended ?? false);
  const game = room?.ledger ?? null;
  useWakeLock(!closed && !!game && !isOver(game));

  const note = closed ? 'The room is closed.' : !connected && room ? 'Reconnecting…' : null;
  return (
    <TablePage
      title={room ? `${room.host}’s game` : `Room ${code}`}
      back="/skullking"
      backLabel="Skull King"
      action={
        room?.yours && !closed && loadRoom() === code ? (
          <ButtonLink href="/skullking/play">
            <Play /> Keep scoring
          </ButtonLink>
        ) : (
          room && !closed && <span className="text-muted-foreground text-sm font-semibold tracking-wider">{code}</span>
        )
      }
    >
      {note && room && (
        <p role="status" className="bg-muted rounded-xl p-3 text-center font-semibold">
          {note}
        </p>
      )}
      {game ? (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <div className="flex min-w-0 flex-col gap-4">
            {isOver(game) ? (
              <FinalStandings game={game} />
            ) : (
              <>
                <RoundBanner game={game} />
                <LiveStandings game={game} />
              </>
            )}
          </div>
          <Panel title="Scorecard" icon={<Pencil className="text-primary size-5" />} className="min-w-0">
            <Scorecard game={game} />
          </Panel>
          <Button variant="outline" className="self-start justify-self-start" onClick={() => setCards(true)}>
            <Layers /> How the cards work
          </Button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
          {closed ? (
            <>
              <p className="text-lg">There’s no open room with the code {code}.</p>
              <ButtonLink href="/skullking">Back to Skull King</ButtonLink>
            </>
          ) : (
            <p className="text-muted-foreground flex items-center gap-2" role="status">
              <LoaderCircle className="size-4 animate-spin" /> {room ? 'Waiting for the score…' : 'Joining the room…'}
            </p>
          )}
        </div>
      )}
      <CardsDialog sets={game?.rules.sets} open={cards} onClose={() => setCards(false)} />
    </TablePage>
  );
}

function LiveStandings({ game }: { game: Ledger }) {
  const last = history(game).at(-1)?.scores;
  // While bids go in they're half entered, so they show once they're all in.
  const bids = game.draft?.stage === 'tricks' ? game.draft.round : null;
  return (
    <Panel title="Standings" icon={<Crown className="text-skullking-gold size-5" />} action={<span className="text-muted-foreground text-sm">{bids ? 'Bids are in' : 'Waiting for bids'}</span>}>
      <ol className="flex flex-col gap-1.5">
        {standings(game).map(({ seat, total, place }) => (
          <li key={seat} className={cn('flex items-center gap-3 rounded-xl p-2', place === 1 && last ? 'bg-highlight text-highlight-foreground' : 'bg-muted/50')}>
            <span className="w-5 text-center font-semibold tabular-nums">{last ? place : '–'}</span>
            <Face seat={seat} name={game.names[seat]} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{game.names[seat]}</span>
              {last && (
                <span className="block text-sm">
                  <span className={cn('font-semibold tabular-nums', pointsClass(last[seat].total))}>{signed(last[seat].total)}</span> last round
                </span>
              )}
            </span>
            {bids && (
              <span className="bg-card text-foreground rounded-lg border px-2 py-1 text-sm font-semibold tabular-nums">
                Bid {bids.bids[seat]}
                {game.rules.cannonball && bids.cannon[seat] && ' · Cannonball'}
              </span>
            )}
            <span className="font-heading w-14 text-right text-2xl font-bold tabular-nums">{total}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
