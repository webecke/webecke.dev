/** Con Artists' screens in a Webecke Party room (loaded when it's picked; see ../activities.tsx). */
import { conartistsActivity } from '../../../shared/conartists/activity';
import type { GameView, Settings } from '../../../shared/conartists/online';
import { ConArtistsBanner, ConArtistsPhone, ConArtistsSettings, conArtistsFinal } from '../../games/conartists/ConArtistsPages';
import { ConArtistsTv } from '../../games/conartists/ConArtistsTv';
import type { ActivityScreens } from '../activities';
import { finaleHoldMs } from '../beats';

const screens: ActivityScreens = {
  settings: conartistsActivity.settings,
  Banner: ({ tv }) => <ConArtistsBanner tv={tv} />,
  Settings: ({ settings, players, onChange, disabled }) => <ConArtistsSettings settings={settings as Settings} players={players} onChange={onChange} disabled={disabled} />,
  Phone: ({ view, room, send, stream, disabled }) => <ConArtistsPhone g={view as GameView} room={room} send={send} stream={stream} disabled={disabled} />,
  Tv: ({ view, room, connected, corner }) => <ConArtistsTv g={view as GameView} room={room} connected={connected} corner={corner} />,
  finaleMs: (view) => {
    const { places, crowned } = conArtistsFinal(view as GameView);
    return finaleHoldMs(places, crowned);
  },
};
export default screens;
