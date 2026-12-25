/**
 * Starting a table game, one step at a time, each step its own address (so Back works):
 *
 *   /<game>/new            1. who against: the computer, friends on this phone, or online
 *   /<game>/new/computer   2. how many computer players (if it can be more than one); tap a level to start
 *   /<game>/new/friends    2. how many are playing, and their names
 *   /<game>/new/online     2. play someone you know, with the game's settings, or open a table with a code
 */
import { useUser } from '@webecke/sdk/react';
import { Button, Input, Label } from '@webecke/ui';
import { Bot, ChevronDown, LoaderCircle, LogIn, Play, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import type { BotLevel } from '../../shared/table/rules';
import { rulesFor } from '../../shared/table/games';
import { api } from '../api';
import { PlayWith, type Invitee } from '../components/PlayWith';
import { ChoiceTile, SetupStep, TilePicture, WhoTiles } from '../components/Setup';
import { navigate } from '../router';
import { NAME_LENGTH, loadNames, namesFor, saveNames, seatLabel } from './names';
import type { TableGameUi } from './pages';
import { HostButton, LEVEL_NAMES, Panel, Segmented, TablePage } from './parts';
import type { SetupStepId } from './paths';

type StepProps<V, O> = { ui: TableGameUi<V, O> };

const TITLES: Record<SetupStepId, string> = {
  who: 'Who are you playing?',
  computer: 'How good is the computer?',
  friends: 'Who’s playing?',
  online: 'Play someone online',
};

export function TableSetup<V, O>({ ui, step }: StepProps<V, O> & { step: SetupStepId }) {
  const first = step === 'who';
  return (
    <TablePage title={`New game of ${ui.name}`} back={first ? `/${ui.game}` : `/${ui.game}/new`} backLabel="Back">
      <SetupStep at={first ? 1 : 2} of={2} title={TITLES[step]}>
        {step === 'who' && <Who ui={ui} />}
        {step === 'computer' && <Computer ui={ui} />}
        {step === 'friends' && <Friends ui={ui} />}
        {step === 'online' && <Online ui={ui} />}
      </SetupStep>
    </TablePage>
  );
}

function Who<V, O>({ ui }: StepProps<V, O>) {
  const { user, loading } = useUser();
  const at = `/${ui.game}/new`;
  return (
    <WhoTiles
      computer={{ href: `${at}/computer`, picture: <Bot className="size-9" />, detail: 'Easy, medium or hard. No sign-in needed.' }}
      friends={{ href: `${at}/friends`, title: ui.seats[1] > 2 ? 'Friends, here' : 'A friend, here', detail: passing(ui) }}
      online={{ href: `${at}/online`, detail: `Pick someone you know, or send a code.${user || loading ? '' : ' You’ll need to sign in.'}` }}
    />
  );
}

function passing<V, O>(ui: TableGameUi<V, O>): string {
  const how = ui.secret ? 'Pass the phone round. What’s secret stays hidden between turns.' : 'Pass the phone back and forth.';
  return ui.computers ? `${how} Computer players take the other seats.` : how;
}

const LEVEL_BLURBS: Record<BotLevel, string> = { easy: 'Relaxed, and makes mistakes.', medium: 'Plays a fair game.', hard: 'Doesn’t let much slip.' };

function Computer<V, O>({ ui }: StepProps<V, O>) {
  const [foes, setFoes] = useState(ui.computers ?? 1);
  const most = ui.seats[1] - 1;
  return (
    <>
      {ui.computers ? (
        <p className="text-muted-foreground">You and {ui.computers} computer players.</p>
      ) : (
        most > 1 && (
          <div className="flex flex-col gap-1.5">
            <Label>Computer {ui.player}s</Label>
            <Segmented label={`How many computer ${ui.player}s`} value={foes} onChange={setFoes} options={Array.from({ length: most }, (_, i) => ({ value: i + 1, label: `${i + 1}` }))} />
          </div>
        )
      )}
      {(['easy', 'medium', 'hard'] as const).map((l, i) => (
        <ChoiceTile
          key={l}
          href={`/${ui.game}/play/computer/${foes}/${l}`}
          picture={
            <TilePicture>
              <LevelBars filled={i + 1} />
            </TilePicture>
          }
          title={LEVEL_NAMES[l]}
          detail={LEVEL_BLURBS[l]}
        />
      ))}
    </>
  );
}

/** A level as one, two or three bars. */
function LevelBars({ filled }: { filled: number }) {
  return (
    <span className="flex items-end gap-1" aria-hidden>
      {['h-4', 'h-6', 'h-8'].map((h, i) => (
        <span key={h} className={`${h} w-2.5 rounded-sm ${i < filled ? 'bg-primary' : 'bg-foreground/15'}`} />
      ))}
    </span>
  );
}

function Friends<V, O>({ ui }: StepProps<V, O>) {
  const [min, max] = ui.seats;
  const [players, setPlayers] = useState(min);
  const [names, setNames] = useState(loadNames);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        saveNames(names);
        navigate(`/${ui.game}/play/friends/${players}`);
      }}
    >
      <p className="text-muted-foreground">{passing(ui)}</p>
      {max > min && <Segmented label="How many players" value={players} onChange={setPlayers} options={Array.from({ length: max - min + 1 }, (_, i) => ({ value: min + i, label: `${min + i} players` }))} />}
      <div className="grid gap-3 sm:grid-cols-2">
        {names.slice(0, players).map((n, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Label htmlFor={`p${i}`}>Player {i + 1}</Label>
            <Input id={`p${i}`} value={n} maxLength={NAME_LENGTH} autoComplete="off" placeholder={seatLabel(ui.player, i)} onChange={(e) => setNames(names.map((x, k) => (k === i ? e.target.value : x)))} />
          </div>
        ))}
      </div>
      <Button size="lg" type="submit" className="sm:self-start sm:px-10">
        <Play /> Start
      </Button>
    </form>
  );
}

/** The names for a game of friends here: what was typed on the step before. */
export const friendsNames = (players: number, player: string) => namesFor(loadNames(), players, player);

function Online<V, O>({ ui }: StepProps<V, O>) {
  const { user, loading, login } = useUser();
  const [options, setOptions] = useState<O>(() => rulesFor(ui.game).defaultOptions as O);
  async function startWith(invite: Invitee[]) {
    const { code } = await api<{ code: string }>(`/api/${ui.game}/tables`, { method: 'POST', body: JSON.stringify({ invite, options }) });
    navigate(`/${ui.game}/${code}`);
  }
  if (loading)
    return (
      <p className="text-muted-foreground flex items-center gap-2">
        <LoaderCircle className="size-4 animate-spin" aria-hidden /> Loading…
      </p>
    );
  if (!user)
    return (
      <Panel>
        <p>Sign in to play online. Anyone can watch a game from its link without signing in.</p>
        <Button size="lg" onClick={() => login()} className="sm:self-start">
          <LogIn /> Sign in
        </Button>
      </Panel>
    );
  return (
    <>
      <Panel title="Play someone you know">
        <PlayWith id={`play-with-${ui.game}`} max={ui.seats[1] - 1} onStart={startWith}>
          {ui.Settings && <InviteSettings ui={ui} options={options} set={setOptions} />}
        </PlayWith>
      </Panel>
      <Panel title="Or open a table with a code">
        <p className="text-muted-foreground">{ui.online}</p>
        <HostButton game={ui.game} />
      </Panel>
    </>
  );
}

/** The game's settings, folded into a line that says what they are. An invited game skips the lobby, so this is where they're picked. */
function InviteSettings<V, O>({ ui, options, set }: StepProps<V, O> & { options: O; set: (o: O) => void }) {
  const Settings = ui.Settings!;
  const { clock } = options as { clock?: unknown };
  const clockOn = !!clock && clock !== 'off';
  return (
    <details className="group rounded-lg border">
      <summary className="focus-visible:ring-ring flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-lg px-3 py-2 focus-visible:ring-2 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        <SlidersHorizontal className="size-5 shrink-0" aria-hidden />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">Settings</span>
          <span className="text-muted-foreground text-sm">{ui.brief(options)}</span>
        </span>
        <ChevronDown className="text-muted-foreground size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="flex flex-col gap-4 border-t p-3">
        <Settings options={options} set={set} inviting />
        {clockOn && !ui.clockWaits && <p className="text-sm font-semibold">The clock starts as soon as you start the game, even if they haven’t opened it yet.</p>}
      </div>
    </details>
  );
}
