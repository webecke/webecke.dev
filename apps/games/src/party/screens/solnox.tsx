/** Sol & Nox's screens in a Webecke Party room (loaded when it's picked; see ../activities.tsx). */
import { solnoxActivity } from '../../../shared/solnox/activity';
import { SolnoxBanner, SolnoxPartyPhone, SolnoxPartySettings, SolnoxPartyTv } from '../../games/solnox/SolnoxParty';
import type { ActivityScreens } from '../activities';

const screens: ActivityScreens = {
  // The lobby starts it with only the level: the seats come from the seat step. Next level
  // and Play again, on the level card, send the seats too, to keep the teams.
  settings: {
    initial: solnoxActivity.settings.initial,
    parse: (raw) => {
      const s = solnoxActivity.settings.parse(raw);
      return s && { level: s.level };
    },
  },
  Banner: SolnoxBanner,
  Settings: SolnoxPartySettings,
  Phone: SolnoxPartyPhone,
  Tv: SolnoxPartyTv,
};
export default screens;
