/** Rang Riot's screens in a Webecke Party room (loaded when it's picked; see ../activities.tsx). */
import { riotActivity, type RiotSettings } from '../../../shared/rangriot/activity';
import { RiotBanner, RiotPhone, RiotSettingsForm, RiotTv } from '../../games/rangriot/RiotParty';
import type { ActivityScreens } from '../activities';

const screens: ActivityScreens = {
  settings: riotActivity.settings,
  Banner: ({ tv }) => <RiotBanner tv={tv} />,
  Settings: ({ settings, players, onChange, disabled }) => <RiotSettingsForm settings={settings as RiotSettings} players={players} onChange={onChange} disabled={disabled} />,
  Phone: RiotPhone,
  Tv: RiotTv,
};
export default screens;
