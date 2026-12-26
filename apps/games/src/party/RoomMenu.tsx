/**
 * The room's own things, during any game: a menu button in the room's header (beside This
 * screen is the TV) with Leave the party, and End the party for the host. The lobby has
 * the same two under who's here; a game that opens early (Quest's pick step and The
 * Library) replaces the lobby, so this is how the host ends the party from there, or from
 * the middle of any game. Both ask first, with the same words wherever they are.
 */
import { Button, Dialog } from '@webecke/ui';
import { EllipsisVertical, LogOut, OctagonX } from 'lucide-react';
import { useState } from 'react';
import type { ClientMessage, SeatView } from '../../shared/party/online';
import { navigate } from '../router';
import { forgetLastRoom } from './storage';

type Send = (m: ClientMessage) => void;

/** Asks, then leaves the room and goes to the front page. */
export function askLeave(you: SeatView, send: Send) {
  if (!confirm(`Leave the party? ${you.wins ? 'Your wins go with you.' : ''}`)) return;
  send({ t: 'leave' });
  forgetLastRoom();
  navigate('/');
}

/** The host: asks, then ends the party for everyone. `gameOn`: a game is still being played. */
export function askEndParty(send: Send, gameOn = false) {
  const game = gameOn ? ' The game on ends with no winner.' : '';
  if (confirm(`End the party for everyone? Every phone and TV leaves the room, and the code stops working.${game}`)) send({ t: 'end-party' });
}

/** The menu button, for someone seated, while a game is on. */
export function RoomMenu({ you, gameOn, send, disabled }: { you: SeatView; gameOn: boolean; send: Send; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button variant="ghost" size="icon" aria-label="Party menu" title="Party menu" onClick={() => setOpen(true)}>
        <EllipsisVertical />
      </Button>
      <Dialog open={open} onClose={close} title="The party" description={you.host ? 'You’re the host.' : undefined}>
        <div className="flex flex-col gap-2 pb-1">
          <Button
            size="lg"
            variant="outline"
            disabled={disabled}
            onClick={() => {
              close();
              askLeave(you, send);
            }}
          >
            <LogOut /> Leave the party
          </Button>
          {you.host && (
            <>
              <Button
                size="lg"
                variant="outline"
                className="text-destructive hover:text-destructive"
                disabled={disabled}
                onClick={() => {
                  close();
                  askEndParty(send, gameOn);
                }}
              >
                <OctagonX /> End the party
              </Button>
              <p className="text-muted-foreground text-sm">
                Ending it tells every phone and TV the party’s over{gameOn ? ', and the game on ends with no winner' : ''}. Wins already won stay counted.
              </p>
            </>
          )}
        </div>
      </Dialog>
    </>
  );
}
