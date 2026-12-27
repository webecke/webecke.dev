/** Webecke Quest's screens in a Webecke Party room (loaded when it's picked; see ../activities.tsx). */
import { questActivity } from '../../../shared/quest/activity';
import type { QuestView, QuestSettings as Settings } from '../../../shared/quest/rules';
import { questMusic, questSoon } from '../../games/quest/music';
import { QuestBanner, QuestPhone, QuestSettings, QuestTv } from '../../games/quest/QuestPages';
import type { ActivityScreens } from '../activities';

const screens: ActivityScreens = {
  settings: questActivity.settings,
  Banner: ({ tv }) => <QuestBanner tv={tv} />,
  Settings: ({ settings, players, onChange, disabled }) => <QuestSettings settings={settings as Settings} players={players} onChange={onChange} disabled={disabled} />,
  Phone: ({ view, room, send, stream, disabled }) => <QuestPhone view={view} room={room} send={send} stream={stream} disabled={disabled} />,
  // A new one for each game: Play again goes straight to the next, whose events count from 1 again.
  Tv: ({ view, room, connected, corner, send, stream }) => <QuestTv key={room.activity?.game} view={view} room={room} connected={connected} corner={corner} send={send} stream={stream} />,
  music: (view) => ({ pick: questMusic(view as QuestView), soon: questSoon(view as QuestView) }),
};
export default screens;
