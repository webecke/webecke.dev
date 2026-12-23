/** Sol & Nox's screens in a Webecke Party room (loaded when it's picked; see ../activities.tsx). */
import { solnoxActivity } from '../../../shared/solnox/activity';
import { SolnoxBanner, SolnoxPartyPhone, SolnoxPartySettings, SolnoxPartyTv } from '../../games/solnox/SolnoxParty';
import type { ActivityScreens } from '../activities';

const screens: ActivityScreens = {
  settings: solnoxActivity.settings,
  Banner: SolnoxBanner,
  Settings: SolnoxPartySettings,
  Phone: SolnoxPartyPhone,
  Tv: SolnoxPartyTv,
};
export default screens;
