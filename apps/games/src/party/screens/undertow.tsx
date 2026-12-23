/** Undertow's screens in a Webecke Party room (loaded when it's picked; see ../activities.tsx). */
import { undertowActivity } from '../../../shared/undertow/activity';
import { UndertowBanner, UndertowPhone, UndertowSettings, UndertowTv } from '../../games/undertow/Party';
import type { ActivityScreens } from '../activities';

const screens: ActivityScreens = {
  settings: undertowActivity.settings,
  Banner: ({ tv }) => <UndertowBanner tv={tv} />,
  Settings: UndertowSettings,
  Phone: UndertowPhone,
  Tv: UndertowTv,
};
export default screens;
