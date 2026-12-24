/**
 * Mafia's setup: how many of each role (Villagers fill the rest), or the suggested setup
 * for the players there, and the rules. A Webecke Party room's settings for Mafia use the
 * controls (PartyMafia.tsx); its TV shows what's in play (TvGame.tsx).
 */
import { Button, Checkbox, Label, NativeSelect, cn } from '@webecke/ui';
import { Minus, Plus } from 'lucide-react';
import type { GameView } from '../../../shared/mafia/online';
import {
  DAY_TIMERS,
  NIGHT_TIMERS,
  ROLES,
  SPECIAL_ROLES,
  specialCount,
  type DayTimer,
  type NightTimer,
  type Settings,
  type SpecialRole,
  type Team,
} from '../../../shared/mafia/roles';
import { RoleIcon, TEAM_NAMES } from './art';
import { Panel, Segmented } from './parts';

const TEAMS: Team[] = ['town', 'mafia', 'neutral'];
const minutes = (s: number) => (s === 0 ? 'No timer' : s < 120 ? `${s} seconds` : `${s / 60} minutes`);
// Without a timer a day lasts until everyone has voted, a night until everyone has moved
// (or the host hurries it on).

/**
 * The setup's controls: how many of each role (Villagers fill the rest of `n` players)
 * and the rules, for a Webecke Party room's settings;
 * `rolesFixed` shows the roles in play as chips instead of counters.
 */
export function SetupFields({ s, n, set, disabled, rolesFixed }: { s: Settings; n: number; set: (patch: Partial<Settings>) => void; disabled?: boolean; rolesFixed?: boolean }) {
  if (rolesFixed)
    return (
      <>
        <RoleChips roles={s.roles} villagers={Math.max(0, n - specialCount(s.roles))} />
        <Rules s={s} set={set} disabled={disabled} />
      </>
    );
  const setRole = (r: SpecialRole, count: number) => set({ roles: { ...s.roles, [r]: Math.max(0, Math.min(ROLES[r].max, count)) } });
  const villagers = Math.max(0, n - specialCount(s.roles));

  return (
    <>
      <div className="flex flex-col gap-4">
        {TEAMS.map((team) => (
          <div key={team} className={`team-${team} flex flex-col gap-1`}>
            <h4 className="text-sm font-bold tracking-wide text-(--team) uppercase">{TEAM_NAMES[team]}</h4>
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {team === 'town' && (
                <li className="flex min-h-14 items-center gap-3">
                  <RoleIcon role="villager" className="size-5 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-semibold">Villagers</span>
                    <span className="text-muted-foreground text-xs">Everyone without a role</span>
                  </span>
                  <span className="w-[8.25rem] text-center text-lg font-bold tabular-nums">{villagers}</span>
                </li>
              )}
              {SPECIAL_ROLES.filter((r) => ROLES[r].team === team).map((r) => (
                <li key={r} className="flex min-h-14 items-center gap-3">
                  <RoleIcon role={r} className="size-5 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-semibold">{ROLES[r].name}</span>
                    <span className="text-muted-foreground line-clamp-2 text-xs">{ROLES[r].short}</span>
                  </span>
                  <span className="flex shrink-0 items-center">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setRole(r, s.roles[r] - 1)}
                      disabled={disabled || s.roles[r] === 0}
                      aria-label={`One fewer ${ROLES[r].name}`}
                    >
                      <Minus />
                    </Button>
                    <span className={cn('w-6 text-center text-lg font-bold tabular-nums', s.roles[r] === 0 && 'text-muted-foreground')}>{s.roles[r]}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setRole(r, s.roles[r] + 1)}
                      disabled={disabled || s.roles[r] >= ROLES[r].max}
                      aria-label={`One more ${ROLES[r].name}`}
                    >
                      <Plus />
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <Rules s={s} set={set} disabled={disabled} />
    </>
  );
}

/** The setup's rules: who the host is, what the dead reveal, the vote, the bullets, the timers and the two switches. */
function Rules({ s, set, disabled }: { s: Settings; set: (patch: Partial<Settings>) => void; disabled?: boolean }) {
  return (
    <div className="grid gap-4 border-t pt-4 md:grid-cols-2">
      <Field label="You">
        <Segmented
          label="You"
          value={s.hostPlays ? 'play' : 'narrate'}
          disabled={disabled}
          onChange={(v) => set({ hostPlays: v === 'play' })}
          options={[
            { value: 'play', label: 'Play' },
            { value: 'narrate', label: 'Narrate' },
          ]}
        />
        <Hint>{s.hostPlays ? 'You get a role like everyone else.' : 'You see every role and every move, and run the game. Great on a TV.'}</Hint>
      </Field>
      <Field label="When someone dies, reveal">
        <Segmented
          label="When someone dies, reveal"
          value={s.reveal}
          disabled={disabled}
          onChange={(reveal) => set({ reveal })}
          options={[
            { value: 'role', label: 'Role' },
            { value: 'team', label: 'Side' },
            { value: 'none', label: 'Nothing' },
          ]}
        />
      </Field>
      <Field label="Voting someone out takes">
        <Segmented
          label="Voting someone out takes"
          value={s.vote}
          disabled={disabled}
          onChange={(vote) => set({ vote })}
          options={[
            { value: 'majority', label: 'A majority' },
            { value: 'plurality', label: 'Most votes' },
          ]}
        />
        <Hint>{s.vote === 'majority' ? 'More than half the living must agree.' : 'Whoever has the most votes goes; a tie saves everyone.'}</Hint>
      </Field>
      <Field label="Vigilante’s bullets">
        <Segmented
          label="Vigilante’s bullets"
          value={s.bullets}
          disabled={disabled}
          onChange={(bullets) => set({ bullets })}
          options={[
            { value: 1, label: '1' },
            { value: 2, label: '2' },
            { value: 3, label: '3' },
          ]}
        />
      </Field>
      <Field label="Each day lasts" htmlFor="day-timer">
        <NativeSelect id="day-timer" value={s.dayTimer} disabled={disabled} onChange={(e) => set({ dayTimer: Number(e.target.value) as DayTimer })}>
          {DAY_TIMERS.map((t) => (
            <option key={t} value={t}>
              {minutes(t)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Each night lasts" htmlFor="night-timer">
        <NativeSelect id="night-timer" value={s.nightTimer} disabled={disabled} onChange={(e) => set({ nightTimer: Number(e.target.value) as NightTimer })}>
          {NIGHT_TIMERS.map((t) => (
            <option key={t} value={t}>
              {minutes(t)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <label className="flex min-h-11 items-center gap-3">
        <Checkbox checked={s.firstNightKill} disabled={disabled} onChange={(e) => set({ firstNightKill: e.target.checked })} />
        <span>Killing starts on the first night</span>
      </label>
      <label className="flex min-h-11 items-center gap-3">
        <Checkbox checked={s.doctorSelf} disabled={disabled} onChange={(e) => set({ doctorSelf: e.target.checked })} />
        <span>The Doctor may protect themself</span>
      </label>
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

const Hint = ({ children }: { children: React.ReactNode }) => <p className="text-muted-foreground text-sm">{children}</p>;

/** What everyone but the host sees: the roles in play and the rules. */
/** The game's setup: the roles in play (unless `roles` is false: TV mode shows them in its top bar) and the rules. */
export function SetupSummary({ g, roles = true }: { g: GameView; roles?: boolean }) {
  const s = g.settings;
  const villagers = Math.max(0, g.players.length - specialCount(s.roles));
  return (
    <Panel title={roles ? 'In this game' : 'The rules'}>
      {roles && <RoleChips roles={s.roles} villagers={villagers} />}
      <ul className="text-muted-foreground grid gap-1 text-sm sm:grid-cols-2">
        <li>{s.hostPlays ? `${g.hostName} plays too.` : `${g.hostName} narrates.`}</li>
        <li>{{ role: 'The dead’s roles are revealed.', team: 'Only the dead’s side is revealed.', none: 'The dead take their secrets with them.' }[s.reveal]}</li>
        <li>{s.vote === 'majority' ? 'Voting someone out takes a majority.' : 'The most votes sends someone out.'}</li>
        <li>
          Days: {minutes(s.dayTimer).toLowerCase()}. Nights: {minutes(s.nightTimer).toLowerCase()}.
        </li>
        {!s.firstNightKill && <li>Nobody dies on the first night.</li>}
      </ul>
    </Panel>
  );
}

/** The roles in play, a chip each, with how many. */
export function RoleChips({ roles, villagers }: { roles: Settings['roles']; villagers: number }) {
  const inPlay = SPECIAL_ROLES.filter((r) => roles[r] > 0);
  return (
    <ul className="flex flex-wrap gap-2">
      {inPlay.map((r) => (
        <li key={r} className={`team-${ROLES[r].team} flex items-center gap-1.5 rounded-full border border-(--team)/40 bg-(--team)/10 px-3 py-1`}>
          <RoleIcon role={r} className="size-4" />
          {roles[r] > 1 && <span className="font-bold tabular-nums">{roles[r]}×</span>}
          {ROLES[r].name}
        </li>
      ))}
      {villagers > 0 && (
        <li className="team-town flex items-center gap-1.5 rounded-full border border-(--team)/40 bg-(--team)/10 px-3 py-1">
          <RoleIcon role="villager" className="size-4" />
          <span className="font-bold tabular-nums">{villagers}×</span> Villager
        </li>
      )}
    </ul>
  );
}
