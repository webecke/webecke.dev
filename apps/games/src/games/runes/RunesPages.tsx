/**
 * Rune Duel's pages (they load lazily):
 *
 * - /runes: the front page: play the computer, friends on this phone, or online.
 * - /runes/<CODE>: a table online, live over a WebSocket.
 * - /runes/play/computer/<foes>/<level>: against 1 to 3 computer wizards, on this phone.
 * - /runes/play/friends/<n>: 2 to 4 people passing one phone; picks are hidden by a curtain.
 *
 * The rules are shared/runes.ts; the table around them (seats, lobby, records) is shared/table/.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, ButtonLink, Input, Label } from '@webecke/ui';
import { Bot, BookOpen, Droplet, Play, Swords, Users } from 'lucide-react';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { CLOCKS, RUNES, RUNE_IDS, type Clock, type Options, type Pick, type View } from '../../../shared/runes';
import type { BotLevel } from '../../../shared/table/rules';
import { navigate } from '../../router';
import { Curtain, GameOver, Lobby, OnlinePanel, Panel, RecordCard, Segmented, TableBar, TableMissing, TablePage, YourTables, LEVEL_NAMES } from '../../table/parts';
import { startLocal, useLocalTable, useOnlineTable, type LocalSeat } from '../../table/useTable';
import { Arena } from './Arena';
import { RuneGlyph, RunesIcon, Sigil } from './art';

const NAME = 'Rune Duel';
const HOME = '/runes';

export function RunesHome() {
  const [foes, setFoes] = useState(1);
  const [level, setLevel] = useState<BotLevel>('medium');
  const [friends, setFriends] = useState(2);
  return (
    <TablePage title={NAME} back="/" backLabel="All games">
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_30%_20%,rgb(168_67_27/0.45),transparent_60%),radial-gradient(ellipse_at_80%_80%,rgb(106_168_255/0.25),transparent_60%)] p-5 sm:p-8">
        <Sigil className="text-primary/20 absolute -top-10 -right-16 size-80 sm:size-[26rem]" />
        <div className="relative flex flex-col gap-3 sm:max-w-lg">
          <RunesIcon className="size-16" />
          <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">A duel of wizards</p>
          <h1 className="font-heading text-5xl leading-none font-bold sm:text-6xl">Rune Duel</h1>
          <p className="text-muted-foreground sm:text-lg">
            Every wizard picks a rune in secret. Then they all go off at once. Bluff, block, throw a Storm back in their face. Two wizards duel; three or four fight
            a melee.
          </p>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <Panel title="Play the computer" icon={<Bot className="text-primary size-5" />}>
          <Label>Computer wizards</Label>
          <Segmented label="How many computer wizards" value={foes} onChange={setFoes} options={[1, 2, 3].map((n) => ({ value: n, label: n === 1 ? 'Duel' : `${n}` }))} />
          <Label>Level</Label>
          <Segmented label="Level" value={level} onChange={setLevel} options={(['easy', 'medium', 'hard'] as const).map((l) => ({ value: l, label: LEVEL_NAMES[l] }))} />
          <Button size="lg" onClick={() => navigate(`/runes/play/computer/${foes}/${level}`)}>
            <Play /> {foes === 1 ? 'Start a duel' : 'Start a melee'}
          </Button>
        </Panel>
        <Panel title="Friends on this phone" icon={<Users className="text-primary size-5" />}>
          <p className="text-muted-foreground">Pass the phone round. Each pick is hidden until everyone’s in.</p>
          <Segmented label="How many wizards" value={friends} onChange={setFriends} options={[2, 3, 4].map((n) => ({ value: n, label: `${n} players` }))} />
          <Button size="lg" onClick={() => navigate(`/runes/play/friends/${friends}`)}>
            <Play /> Start
          </Button>
        </Panel>
        <OnlinePanel game="runes" blurb="Open a table, send the code, and duel anyone signed in. 2 to 4 wizards; fill empty seats with computer players." />
      </div>

      <YourTables game="runes" />
      <RecordCard game="runes" />
      <HowToPlay />
    </TablePage>
  );
}

function HowToPlay({ narrow }: { narrow?: boolean }) {
  return (
    <Panel title="How to play" icon={<BookOpen className="text-primary size-5" />}>
      <p className="text-muted-foreground">
        Everyone starts with 20 health and 3 mana, and gains 2 mana a round (up to 10). Each round, pick one rune; aim attacks at a wizard. When every pick is in,
        they all go off together. Last wizard standing wins. From round 12 the arena bites everyone, harder each round, so nobody can hide forever.
      </p>
      <ul className={narrow ? 'grid gap-2' : 'grid gap-2 sm:grid-cols-2 lg:grid-cols-4'}>
        {RUNE_IDS.map((r) => (
          <li key={r} className="bg-muted/40 flex gap-2 rounded-xl border p-2">
            <RuneGlyph rune={r} className="size-9 shrink-0" />
            <span className="flex min-w-0 flex-col">
              <span className="flex items-center gap-1 font-bold">
                {RUNES[r].name}
                <span className="flex items-center text-sm text-(--mana)">
                  {RUNES[r].cost}
                  <Droplet className="size-3.5" />
                </span>
              </span>
              <span className="text-muted-foreground text-sm">{RUNES[r].text}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground text-sm">
        The trick: Ward beats Sparks and Frost, a Storm breaks a Ward, and a Mirror throws a Storm back. Focus to build mana when you think they’ll defend.
      </p>
    </Panel>
  );
}

/** A table online. */
export function RunesTable({ code }: { code: string }) {
  const { user, loading } = useUser();
  const h = useOnlineTable<View, Options>('runes', code, loading ? undefined : (user?.id ?? ''));
  const t = h.table;
  const stamp = useMemo(() => (t ? Date.now() : 0), [t]);
  if (!t) return <TableMissing gone={h.gone} code={code} home={HOME} name={NAME} />;
  return (
    <TablePage title={`${NAME} · ${code}`} back={HOME} backLabel={`Back to ${NAME}`}>
      {h.error && <Alert variant="destructive">{h.error}</Alert>}
      {t.phase === 'cancelled' && (
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <p className="text-lg">{t.hostName} closed this table.</p>
          <ButtonLink href={HOME}>Back to {NAME}</ButtonLink>
        </div>
      )}
      {t.phase === 'lobby' && (
        <Lobby
          t={t}
          send={h.send}
          game="runes"
          settings={<ClockSetting value={t.options.clock} onChange={t.host ? (clock) => h.send({ t: 'options', options: { clock } }) : undefined} />}
          rules={<HowToPlay narrow />}
        />
      )}
      {(t.phase === 'playing' || t.phase === 'over') && t.state && (
        <>
          <TableBar t={t} connected={h.connected} send={h.send}>
            {t.round > 1 && <span className="text-muted-foreground text-sm">Game {t.round}</span>}
          </TableBar>
          {t.phase === 'over' && <GameOver t={t} send={h.send} />}
          <Arena t={t} stamp={stamp} onCast={t.phase === 'playing' ? (p) => h.send({ t: 'move', move: p }) : undefined} />
        </>
      )}
    </TablePage>
  );
}

function ClockSetting({ value, onChange }: { value: Clock; onChange?: (c: Clock) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>Round clock</Label>
      {onChange ? (
        <Segmented label="Round clock" value={value} onChange={onChange} options={CLOCKS.map((c) => ({ value: c, label: c ? `${c}s` : 'None' }))} />
      ) : (
        <p>{value ? `${value} seconds to pick each round` : 'No clock'}</p>
      )}
      <p className="text-muted-foreground text-sm">When the clock runs out, anyone who hasn’t picked Focuses.</p>
    </div>
  );
}

/** Against computer wizards, on this phone. */
export function RunesComputer({ foes, level }: { foes: number; level: BotLevel }) {
  const make = useCallback(() => startLocal('runes', [{ person: 'You' }, ...Array.from({ length: foes }, (): LocalSeat => ({ bot: level }))]), [foes, level]);
  const local = useLocalTable<View, Options>(make);
  const t = local.viewAs(0);
  const [error, setError] = useState<string | null>(null);
  const stamp = useMemo(() => Date.now(), [local.data]);
  const send = (p: Pick) => setError(local.sendAs(0, { t: 'move', move: p }));
  return (
    <TablePage title={foes === 1 ? `${NAME} · a duel` : `${NAME} · a melee`} back={HOME} backLabel={`Back to ${NAME}`}>
      {error && <Alert variant="destructive">{error}</Alert>}
      <TableBar t={t} connected send={(m) => setError(local.sendAs(0, m))}>
        <span className="text-muted-foreground text-sm">Against the computer · {LEVEL_NAMES[level]}</span>
      </TableBar>
      {t.phase === 'over' && <GameOver t={t} onAgain={local.restart} />}
      <Arena t={t} stamp={stamp} onCast={t.phase === 'playing' ? send : undefined} />
    </TablePage>
  );
}

/** Friends passing one phone: name the wizards, then take turns picking behind a curtain. */
export function RunesFriends({ players }: { players: number }) {
  const [names, setNames] = useState<string[] | null>(null);
  if (!names) return <NameWizards players={players} onStart={setNames} />;
  return <FriendsGame key={names.join('|')} names={names} onNew={() => setNames(null)} />;
}

function NameWizards({ players, onStart }: { players: number; onStart: (names: string[]) => void }) {
  const [names, setNames] = useState(() => Array.from({ length: players }, (_, i) => `Wizard ${i + 1}`));
  return (
    <TablePage title={`${NAME} · on this phone`} back={HOME} backLabel={`Back to ${NAME}`}>
      <Panel title="Who’s playing?" className="mx-auto w-full max-w-md">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            onStart(names.map((n, i) => n.trim().slice(0, 20) || `Wizard ${i + 1}`));
          }}
        >
          {names.map((n, i) => (
            <div key={i} className="flex flex-col gap-1">
              <Label htmlFor={`wiz${i}`}>Player {i + 1}</Label>
              <Input id={`wiz${i}`} value={n} maxLength={20} onChange={(e) => setNames(names.map((x, k) => (k === i ? e.target.value : x)))} />
            </div>
          ))}
          <Button size="lg" type="submit">
            <Swords /> Begin the duel
          </Button>
        </form>
      </Panel>
    </TablePage>
  );
}

function FriendsGame({ names, onNew }: { names: string[]; onNew: () => void }) {
  const make = useCallback(() => startLocal('runes', names.map((person): LocalSeat => ({ person }))), [names]);
  const local = useLocalTable<View, Options>(make);
  const everyone = { ...local.viewAs(0), you: null };
  const next = everyone.seats.findIndex((s) => s.toAct);
  // Who has said they're holding the phone, and how many rounds everyone has watched go off.
  const [holding, setHolding] = useState<number | null>(null);
  const [watched, setWatched] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const stamp = useMemo(() => Date.now(), [local.data]);
  const log = everyone.state!.log;
  const page = (body: ReactNode) => (
    <TablePage title={`${NAME} · on this phone`} back={HOME} backLabel={`Back to ${NAME}`}>
      {error && <Alert variant="destructive">{error}</Alert>}
      {body}
    </TablePage>
  );
  if (everyone.phase === 'over')
    return page(
      <>
        <GameOver t={everyone} onAgain={() => (local.restart(), setWatched(0), setHolding(null))} />
        <Button variant="ghost" onClick={onNew}>
          Change who’s playing
        </Button>
        <Arena t={everyone} stamp={stamp} fresh={log.length > watched} />
      </>,
    );
  // A round just went off: everyone watches it together before the phone goes round again.
  if (log.length > watched)
    return page(
      <>
        <Button size="lg" onClick={() => (setWatched(log.length), setHolding(null))}>
          <Play /> Next round: pass to {names[next]}
        </Button>
        <Arena t={everyone} stamp={stamp} fresh />
      </>,
    );
  if (holding !== next) return page(<Curtain name={names[next]!} onReady={() => setHolding(next)}>
    <p className="text-muted-foreground text-sm">Round {everyone.state!.round}</p>
  </Curtain>);
  return page(<Arena t={local.viewAs(next)} stamp={stamp} onCast={(p) => (setError(local.sendAs(next, { t: 'move', move: p })), setHolding(null))} />);
}
