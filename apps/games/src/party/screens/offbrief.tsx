/** Off Brief's screens in a Webecke Party room (loaded when it's picked; see ../activities.tsx). */
import { offbriefActivity } from '../../../shared/offbrief/activity';
import type { GameView, Settings } from '../../../shared/offbrief/online';
import { OffBriefBanner, OffBriefPhone, OffBriefSettings, offBriefFinal } from '../../games/offbrief/OffBriefPages';
import { OffBriefTv } from '../../games/offbrief/OffBriefTv';
import type { ActivityScreens } from '../activities';
import { finaleHoldMs } from '../beats';

const screens: ActivityScreens = {
  settings: offbriefActivity.settings,
  Banner: ({ tv }) => <OffBriefBanner tv={tv} />,
  Settings: ({ settings, players, onChange, disabled }) => <OffBriefSettings settings={settings as Settings} players={players} onChange={onChange} disabled={disabled} />,
  Phone: ({ view, room, send, stream, disabled }) => <OffBriefPhone g={view as GameView} room={room} send={send} stream={stream} disabled={disabled} />,
  Tv: ({ view, room, connected, corner }) => <OffBriefTv g={view as GameView} room={room} connected={connected} corner={corner} />,
  finaleMs: (view) => {
    const { places, crowned } = offBriefFinal(view as GameView);
    return finaleHoldMs(places, crowned);
  },
};
export default screens;
