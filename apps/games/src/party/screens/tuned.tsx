/** Tuned In's screens in a Webecke Party room (loaded when it's picked; see ../activities.tsx). */
import { useEffect, useMemo } from 'react';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { tunedActivity } from '../../../shared/tuned/activity';
import type { ClientMessage as TunedMessage, GameView, Settings as TunedSettingsValue } from '../../../shared/tuned/online';
import { Countdown, TunedBanner, TunedPlay, TunedSettings, TunedTvScreen } from '../../games/tuned/TunedPages';
import { trackPlay } from '../../plays';
import type { ActivityScreens } from '../activities';
import { finaleHoldMs, placesOf } from '../beats';

/** Tuned In's own messages, to the room: its round's go through, and the room does Play again, ending and removing people. */
const tunedToRoom =
  (send: (m: RoomMessage) => void) =>
  (m: TunedMessage): void => {
    if (m.t === 'again') send({ t: 'again' });
    else if (m.t === 'cancel') send({ t: 'end' });
    else if (m.t === 'kick') send({ t: 'kick', seat: m.key });
    else if (m.t === 'leave') send({ t: 'leave' });
    else send({ t: 'act', m });
  };

function TunedPhone({ view, room, send, disabled }: { view: unknown; room: RoomView; send: (m: RoomMessage) => void; disabled: boolean }) {
  const g = view as GameView;
  const stamp = useMemo(() => Date.now(), [g]);
  // The room page counts this play too, with the same key, so it's counted once.
  const playing = !!g.you && g.phase !== 'over' && g.phase !== 'cancelled';
  const game = room.activity?.game;
  useEffect(() => {
    if (playing && game) trackPlay('tuned', `party:${room.code}:${game}`);
  }, [playing, room.code, game]);
  return (
    <>
      {g.timeLeft !== null && (
        <p className="flex justify-end">
          <Countdown timeLeft={g.timeLeft} stamp={stamp} />
        </p>
      )}
      <TunedPlay g={g} send={tunedToRoom(send)} disabled={disabled} again={false} />
    </>
  );
}

const screens: ActivityScreens = {
  settings: tunedActivity.settings,
  Banner: ({ tv }) => <TunedBanner tv={tv} />,
  Settings: ({ settings, players, onChange, disabled }) => <TunedSettings settings={settings as TunedSettingsValue} players={players} onChange={onChange} disabled={disabled} />,
  Phone: TunedPhone,
  Tv: ({ view, connected, corner }) => <TunedTvScreen g={view as GameView} connected={connected} corner={corner} />,
  finaleMs: (view) => {
    const scores = (view as GameView).players.map((p) => p.score);
    return finaleHoldMs(placesOf(scores), scores.some((s) => s > 0));
  },
};
export default screens;
