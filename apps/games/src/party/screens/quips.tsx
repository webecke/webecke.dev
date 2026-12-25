/** Clash of Quips' screens in a Webecke Party room (loaded when it's picked; see ../activities.tsx). */
import { quipsActivity } from '../../../shared/quips/activity';
import type { GameView, Settings as QuipsSettingsValue } from '../../../shared/quips/online';
import { QuipsBanner, QuipsPhone, QuipsSettings, QuipsTv, quipsFinal } from '../../games/quips/QuipsPages';
import type { ActivityScreens } from '../activities';
import { finaleHoldMs } from '../beats';

const screens: ActivityScreens = {
  settings: quipsActivity.settings,
  Banner: ({ tv }) => <QuipsBanner tv={tv} />,
  Settings: ({ settings, players, onChange, disabled }) => <QuipsSettings settings={settings as QuipsSettingsValue} players={players} onChange={onChange} disabled={disabled} />,
  Phone: ({ view, room, send, disabled }) => <QuipsPhone view={view} room={room} send={send} disabled={disabled} />,
  Tv: ({ view, room, connected, corner }) => <QuipsTv view={view} room={room} connected={connected} corner={corner} />,
  finaleMs: (view) => {
    const { places, crowned } = quipsFinal(view as GameView);
    return finaleHoldMs(places, crowned);
  },
};
export default screens;
