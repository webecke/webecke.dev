/** Clash of Quips' screens in a Webecke Party room (loaded when it's picked; see ../activities.tsx). */
import { quipsActivity } from '../../../shared/quips/activity';
import type { Settings as QuipsSettingsValue } from '../../../shared/quips/online';
import { QuipsBanner, QuipsPhone, QuipsSettings, QuipsTv } from '../../games/quips/QuipsPages';
import type { ActivityScreens } from '../activities';

const screens: ActivityScreens = {
  settings: quipsActivity.settings,
  Banner: ({ tv }) => <QuipsBanner tv={tv} />,
  Settings: ({ settings, players, onChange, disabled }) => <QuipsSettings settings={settings as QuipsSettingsValue} players={players} onChange={onChange} disabled={disabled} />,
  Phone: ({ view, room, send, disabled }) => <QuipsPhone view={view} room={room} send={send} disabled={disabled} />,
  Tv: ({ view, room, connected, corner }) => <QuipsTv view={view} room={room} connected={connected} corner={corner} />,
};
export default screens;
