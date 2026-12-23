/** Bannerfall's screens in a Webecke Party room (loaded when it's picked; see ../activities.tsx). */
import { bannerfallActivity } from '../../../shared/bannerfall/activity';
import { BannerfallPartyBanner, BannerfallPartyPhone, BannerfallPartySettings, BannerfallPartyTv } from '../../games/bannerfall/BannerfallParty';
import type { ActivityScreens } from '../activities';

const screens: ActivityScreens = {
  settings: bannerfallActivity.settings,
  Banner: BannerfallPartyBanner,
  Settings: BannerfallPartySettings,
  Phone: BannerfallPartyPhone,
  Tv: BannerfallPartyTv,
};
export default screens;
