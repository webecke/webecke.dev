/** Mafia's screens in a Webecke Party room (loaded when it's picked; see ../activities.tsx). */
import { mafiaActivity, type PartySettings as MafiaSettings } from '../../../shared/mafia/activity';
import { MafiaBanner, MafiaPhone, MafiaTv, PartyMafiaSettings } from '../../games/mafia/PartyMafia';
import type { ActivityScreens } from '../activities';

const screens: ActivityScreens = {
  settings: mafiaActivity.settings,
  Banner: ({ tv }) => <MafiaBanner tv={tv} />,
  Settings: ({ settings, players, onChange, disabled }) => <PartyMafiaSettings settings={settings as MafiaSettings} players={players} onChange={onChange} disabled={disabled} />,
  Phone: MafiaPhone,
  Tv: MafiaTv,
};
export default screens;
