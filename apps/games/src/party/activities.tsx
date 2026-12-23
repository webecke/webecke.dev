/**
 * Each game on a Webecke Party room's shelf, as its pages show it: its screens on a phone
 * and on the TV, and its settings. The rules are shared/party/activities.ts; a new game
 * there adds its screens here, or typecheck fails.
 */
import { useMemo, type ReactNode } from 'react';
import type { ActivityId } from '../../shared/party/activities';
import type { ClientMessage as RoomMessage, RoomView } from '../../shared/party/online';
import type { RiotSettings } from '../../shared/rangriot/activity';
import type { RoyaleSettings } from '../../shared/royale-activity';
import type { ClientMessage as TunedMessage, GameView, Settings as TunedSettingsValue } from '../../shared/tuned/online';
import type { PartySettings as MafiaSettings } from '../../shared/mafia/activity';
import { bannerfallUi } from '../games/bannerfall/party';
import { MafiaBanner, MafiaPhone, MafiaTv, PartyMafiaSettings } from '../games/mafia/PartyMafia';
import { RiotBanner, RiotPhone, RiotSettingsForm, RiotTv } from '../games/rangriot/RiotParty';
import { RoyaleBanner, RoyalePhone, RoyaleSettingsForm, RoyaleTv } from '../games/royale/RoyaleParty';
import { SolnoxBanner, SolnoxPartyPhone, SolnoxPartySettings, SolnoxPartyTv } from '../games/solnox/SolnoxParty';
import { Countdown, TunedBanner, TunedPlay, TunedSettings, TunedTvScreen } from '../games/tuned/TunedPages';
import { UndertowBanner, UndertowPhone, UndertowSettings, UndertowTv } from '../games/undertow/Party';
import type { Settings as QuipsSettingsValue } from '../../shared/quips/online';
import { QuipsBanner, QuipsPhone, QuipsSettings, QuipsTv } from '../games/quips/QuipsPages';
import type { StreamPort } from './stream';

export interface ActivityUi {
  name: string;
  /** A few words for the shelf. Its icon is the game's own (`Icon` in src/games/index.ts). */
  blurb: string;
  /** The look its screens wear (`data-theme`), like its own pages. */
  theme: string;
  /** Its banner, as on its own front page: shown while people opt in. `tv` is the big-screen size. */
  Banner(props: { tv?: boolean }): ReactNode;
  Settings(props: { settings: unknown; players: number; onChange: (s: unknown) => void; disabled?: boolean }): ReactNode;
  /**
   * The game on a phone. `room.runner` says this page runs it (a game on a page): its
   * messages go as `{ t: 'run', m }`. `stream` sends and hears stream messages.
   */
  Phone(props: { view: unknown; room: RoomView; send: (m: RoomMessage) => void; stream: StreamPort; disabled: boolean }): ReactNode;
  /** The game on the TV. The lead TV (`room.runner`) runs a game on the TV, sending `{ t: 'run', m }` and stream messages. */
  Tv(props: { view: unknown; room: RoomView; connected: boolean; corner: ReactNode; send: (m: RoomMessage) => void; stream: StreamPort }): ReactNode;
}

/** Tuned In's own messages, to the room: its round's go through, and the room does Play again, ending and removing people. */
const tunedToRoom =
  (send: (m: RoomMessage) => void) =>
  (m: TunedMessage): void => {
    if (m.t === 'again') send({ t: 'again' });
    else if (m.t === 'cancel') send({ t: 'end' });
    else if (m.t === 'kick') send({ t: 'kick', seat: m.key });
    else if (m.t === 'leave') send({ t: 'leave' });
    else send({ t: 'act', m });
  };

function TunedPhone({ view, send, disabled }: { view: unknown; send: (m: RoomMessage) => void; disabled: boolean }) {
  const g = view as GameView;
  const stamp = useMemo(() => Date.now(), [g]);
  return (
    <>
      {g.timeLeft !== null && (
        <p className="flex justify-end">
          <Countdown timeLeft={g.timeLeft} stamp={stamp} />
        </p>
      )}
      <TunedPlay g={g} send={tunedToRoom(send)} disabled={disabled} />
    </>
  );
}

export const ACTIVITY_UI: Record<ActivityId, ActivityUi> = {
  tuned: {
    name: 'Tuned In',
    blurb: 'Give a clue, everyone tunes their dial to it.',
    theme: 'tuned',
    Banner: ({ tv }) => <TunedBanner tv={tv} />,
    Settings: ({ settings, players, onChange, disabled }) => <TunedSettings settings={settings as TunedSettingsValue} players={players} onChange={onChange} disabled={disabled} />,
    Phone: TunedPhone,
    Tv: ({ view, connected, corner }) => <TunedTvScreen g={view as GameView} connected={connected} corner={corner} />,
  },
  mafia: {
    name: 'Mafia',
    blurb: 'The town sleeps. Find the killers among you.',
    theme: 'noir',
    Banner: ({ tv }) => <MafiaBanner tv={tv} />,
    Settings: ({ settings, players, onChange, disabled }) => <PartyMafiaSettings settings={settings as MafiaSettings} players={players} onChange={onChange} disabled={disabled} />,
    Phone: MafiaPhone,
    Tv: MafiaTv,
  },
  undertow: {
    name: 'Undertow',
    blurb: 'Fix the deep-sea station. Some divers aren’t divers.',
    theme: 'abyss',
    Banner: ({ tv }) => <UndertowBanner tv={tv} />,
    Settings: UndertowSettings,
    Phone: UndertowPhone,
    Tv: UndertowTv,
  },
  royale: {
    name: 'Goat Royale',
    blurb: 'Ram the other goats off a floating island. Needs a TV.',
    theme: 'skyland',
    Banner: ({ tv }) => <RoyaleBanner tv={tv} />,
    Settings: ({ settings, players, onChange, disabled }) => <RoyaleSettingsForm settings={settings as RoyaleSettings} players={players} onChange={onChange} disabled={disabled} />,
    Phone: RoyalePhone,
    Tv: RoyaleTv,
  },
  quips: {
    name: 'Clash of Quips',
    blurb: 'Two answers duel, everyone votes for the better one.',
    theme: 'quips',
    Banner: ({ tv }) => <QuipsBanner tv={tv} />,
    Settings: ({ settings, players, onChange, disabled }) => <QuipsSettings settings={settings as QuipsSettingsValue} players={players} onChange={onChange} disabled={disabled} />,
    Phone: ({ view, room, send, disabled }) => <QuipsPhone view={view} room={room} send={send} disabled={disabled} />,
    Tv: ({ view, room, connected, corner }) => <QuipsTv view={view} room={room} connected={connected} corner={corner} />,
  },
  rangriot: {
    name: 'Rang Riot',
    blurb: 'Throw your boomerang, catch it, and dodge everyone else’s. Needs a TV.',
    theme: 'riot',
    Banner: ({ tv }) => <RiotBanner tv={tv} />,
    Settings: ({ settings, players, onChange, disabled }) => <RiotSettingsForm settings={settings as RiotSettings} players={players} onChange={onChange} disabled={disabled} />,
    Phone: RiotPhone,
    Tv: RiotTv,
  },
  solnox: {
    name: 'Sol & Nox',
    blurb: 'Teams of two race through a level: Sol by day, Nox by night.',
    theme: 'solnox',
    Banner: SolnoxBanner,
    Settings: SolnoxPartySettings,
    Phone: SolnoxPartyPhone,
    Tv: SolnoxPartyTv,
  },
  bannerfall: bannerfallUi,
};
