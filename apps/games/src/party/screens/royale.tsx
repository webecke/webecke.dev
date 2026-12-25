/** Goat Royale's screens in a Webecke Party room (loaded when it's picked; see ../activities.tsx). */
import { royaleActivity, type RoyaleSettings } from '../../../shared/royale-activity';
import { RoyaleBanner, RoyalePhone, RoyaleSettingsForm, RoyaleTv } from '../../games/royale/RoyaleParty';
import type { ActivityScreens } from '../activities';

const screens: ActivityScreens = {
  settings: royaleActivity.settings,
  Banner: ({ tv }) => <RoyaleBanner tv={tv} />,
  Settings: ({ settings, players, onChange, disabled }) => <RoyaleSettingsForm settings={settings as RoyaleSettings} players={players} onChange={onChange} disabled={disabled} />,
  Phone: RoyalePhone,
  Tv: RoyaleTv,
};
export default screens;
