/**
 * Mafia in a Webecke Party room (shared/mafia/activity.ts): its own screens, fed by the
 * room. The phone shows the game's stage, your part and the town (`GameBody`), sending its
 * moves as the room's `act`; Play again and ending the game are the room's. The TV is
 * Mafia's TV mode (`TvBoard`), from what someone watching may see. The settings are the
 * lobby's setup (`SetupFields`), with the suggested roles for however many play.
 */
import { Alert, AlertDescription, cn } from '@webecke/ui';
import { useCallback, useMemo, type ReactNode } from 'react';
import type { PartyMafiaView, PartySettings } from '../../../shared/mafia/activity';
import type { ClientMessage as MafiaMessage, GameView, PlayerView } from '../../../shared/mafia/online';
import { MIN_PLAYERS, setupProblem, suggestRoles, type Settings } from '../../../shared/mafia/roles';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { Scene } from './art';
import { SetupFields } from './Lobby';
import { GameBody, HostTools, LeaveButton } from './MafiaGame';
import { Segmented, SoundSwitches } from './parts';
import { TvBoard } from './TvGame';

/** Mafia's banner, as on its front page: shown while people opt in. */
export function MafiaBanner({ tv = false }: { tv?: boolean }) {
  return (
    <Scene time="night" seed={11} className={cn('border', tv ? 'min-h-72 rounded-[2rem]' : 'min-h-48 rounded-3xl sm:min-h-64')}>
      <div
        className={cn('flex h-full flex-col justify-end gap-2 bg-linear-to-t from-black/85 via-black/40 to-transparent', tv ? 'min-h-72 p-10' : 'min-h-48 p-5 sm:min-h-64 sm:p-8')}
      >
        <p className={cn('text-(--gold) font-semibold tracking-[0.3em] uppercase', tv ? 'text-xl' : 'text-sm')}>A party game of lies</p>
        <h1 className={cn('font-heading leading-none font-bold text-white italic', tv ? 'text-8xl' : 'text-5xl sm:text-7xl')}>Mafia</h1>
        <p className={cn('max-w-md text-white/85', tv ? 'max-w-2xl text-3xl' : 'sm:text-lg')}>The town sleeps. Someone in this room is a killer.</p>
      </div>
    </Scene>
  );
}

/** The host's setup for the room's next game of Mafia. `players` is how many are here (the narrator among them). */
export function PartyMafiaSettings({
  settings,
  players,
  onChange,
  disabled,
}: {
  settings: PartySettings;
  players: number;
  onChange: (s: PartySettings) => void;
  disabled?: boolean;
}) {
  const s = settings;
  const n = Math.max(1, s.hostPlays ? players : players - 1);
  const set = (patch: Partial<PartySettings>) => onChange({ ...s, ...patch });
  const problem = !s.suggested && n >= MIN_PLAYERS ? setupProblem(s, n) : null;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Roles</span>
        <Segmented
          label="Roles"
          value={s.suggested ? 'suggested' : 'own'}
          disabled={disabled}
          onChange={(v) => set(v === 'suggested' ? { suggested: true } : { suggested: false, roles: suggestRoles(n) })}
          options={[
            { value: 'suggested', label: 'Suggested' },
            { value: 'own', label: 'Pick my own' },
          ]}
        />
        <p className="text-muted-foreground text-sm">
          {s.suggested ? 'The best mix for however many play, set as the game starts.' : 'If these don’t fit everyone who plays, the game uses the suggested roles.'}
        </p>
      </div>
      {problem && (
        <Alert>
          <AlertDescription>{problem} As it is, the game would use the suggested roles.</AlertDescription>
        </Alert>
      )}
      <SetupFields s={s.suggested ? { ...s, roles: suggestRoles(n) } : s} n={n} set={(patch: Partial<Settings>) => set(patch)} disabled={disabled} rolesFixed={s.suggested} />
    </div>
  );
}

/** Mafia's own messages, to the room: the game's go through, and the room does Play again, ending and removing people. */
export const mafiaToRoom =
  (send: (m: RoomMessage) => void) =>
  (m: MafiaMessage): void => {
    if (m.t === 'again') send({ t: 'again' });
    else if (m.t === 'cancel') send({ t: 'end' });
    else if (m.t === 'kick') send({ t: 'kick', seat: m.key });
    else if (m.t === 'join' || m.t === 'settings' || m.t === 'start')
      return; // the room's lobby does these
    else send({ t: 'act', m });
  };

function useWho(g: GameView) {
  const byKey = useMemo(() => new Map(g.players.map((p) => [p.key, p])), [g]);
  return useCallback((key: string): PlayerView | undefined => byKey.get(key), [byKey]);
}

export function MafiaPhone({ view, send, disabled }: { view: unknown; room: RoomView; send: (m: RoomMessage) => void; disabled: boolean }) {
  const g = view as PartyMafiaView;
  // When each state arrived, so the clock counts from then.
  const stamp = useMemo(() => Date.now(), [g]);
  const who = useWho(g);
  const toRoom = useMemo(() => mafiaToRoom(send), [send]);
  const connected = !disabled;
  const on = g.phase !== 'over' && g.phase !== 'cancelled';
  const notice: ReactNode =
    g.fellBack && g.phase === 'roles' ? (
      <Alert>
        <AlertDescription>The roles picked didn’t fit {g.players.length} players, so this game uses the suggested ones.</AlertDescription>
      </Alert>
    ) : null;
  return (
    <GameBody
      g={g}
      send={toRoom}
      connected={connected}
      who={who}
      stamp={stamp}
      inRoom
      stageCorner={<SoundSwitches />}
      notice={notice}
      aside={
        <>
          {g.host && <HostTools g={g} send={toRoom} connected={connected} />}
          {g.you?.alive && on && <LeaveButton send={toRoom} connected={connected} />}
        </>
      }
    />
  );
}

export function MafiaTv({ view, room, connected, corner }: { view: unknown; room: RoomView; connected: boolean; corner: ReactNode }) {
  return <TvBoard g={view as GameView} code={room.code} connected={connected} corner={corner} />;
}
