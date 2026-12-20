/**
 * For admins: scores by hand, games from ESPN, bracket slots, and the old
 * championship-weekend picks.
 */
import { usePeopleSearch, useUser } from '@webecke/sdk/react';
import {
  Alert,
  AlertDescription,
  Avatar,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Container,
  Dialog,
  Input,
  Label,
  NativeSelect,
} from '@webecke/ui';
import { Download, LoaderCircle, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { CONTEST_IDS, CONTESTS, roundName } from '../../shared/contests';
import { sideTeam } from '../../shared/scoring';
import type { ContestId, Game, League } from '../../shared/types';
import { api } from '../api';
import { StatusLine } from '../components/bits';
import { kickoffText, useBoard } from '../data';

/** An ISO time as the value of an <input type="datetime-local"> in this device's time zone. */
const toLocal = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocal = (v: string) => new Date(v).toISOString();

function useAction() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setMessage(null);
    try {
      const text = await fn();
      if (text) setMessage({ ok: true, text });
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const note = message && (
    <Alert variant={message.ok ? 'default' : 'destructive'}>
      <AlertDescription>{message.text}</AlertDescription>
    </Alert>
  );
  return { busy, run, note };
}

export function Admin() {
  const { board } = useBoard();
  if (!board) return null;
  if (!board.me?.admin) {
    return (
      <Container className="py-10">
        <Alert>
          <AlertDescription>Only admins can open this page.</AlertDescription>
        </Alert>
      </Container>
    );
  }
  return (
    <Container className="flex flex-col gap-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <h2 className="text-2xl font-bold">Admin</h2>
      <SyncCard />
      <GamesCard />
      <EspnCard />
      <SlotCard />
      <ImportCard />
    </Container>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">{children}</CardContent>
    </Card>
  );
}

function SyncCard() {
  const { reload } = useBoard();
  const { busy, run, note } = useAction();
  return (
    <Section title="Scores" description="ESPN is checked every five minutes on its own. Games with hand-entered scores are skipped.">
      <Button
        variant="outline"
        disabled={busy}
        onClick={() =>
          run(async () => {
            const r = await api<{ checked: number; updated: number; errors: string[] }>('/api/admin/sync', { method: 'POST' });
            await reload();
            return `Checked ${r.checked}, updated ${r.updated}.${r.errors.length ? ` Problems: ${r.errors.join('; ')}` : ''}`;
          })
        }
      >
        {busy ? <LoaderCircle className="animate-spin" /> : <RefreshCw />} Check scores now
      </Button>
      {note}
    </Section>
  );
}

function GamesCard() {
  const { games, teams, gameMap } = useBoard();
  const [editing, setEditing] = useState<Game | null>(null);
  return (
    <Section title="Games" description="Tap a game to fix its score, time or name.">
      {CONTEST_IDS.map((c) => {
        const list = games.filter((g) => g.contest === c);
        if (!list.length) return null;
        return (
          <div key={c} className="flex flex-col gap-1">
            <h3 className="text-muted-foreground text-sm font-semibold">{CONTESTS[c].name}</h3>
            <ul className="divide-y rounded-lg border">
              {list.map((g) => {
                const [a, b] = [sideTeam(g.a, gameMap), sideTeam(g.b, gameMap)];
                return (
                  <li key={g.id}>
                    <button
                      type="button"
                      className="hover:bg-accent flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left text-sm"
                      onClick={() => setEditing(g)}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {g.name}
                          {CONTESTS[c].kind === 'bracket' && g.name !== roundName(c, g.round) && (
                            <span className="text-muted-foreground"> · {roundName(c, g.round)}</span>
                          )}
                        </span>
                        <span className="text-muted-foreground block truncate">
                          {a ? teams[a]?.abbr : '?'} {g.aScore ?? ''} – {g.bScore ?? ''} {b ? teams[b]?.abbr : '?'}
                          {g.manual && ' · by hand'}
                          {!g.espnId && ' · no ESPN id'}
                        </span>
                      </span>
                      <StatusLine game={g} className="text-muted-foreground shrink-0 text-xs" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {editing && <EditGame key={editing.id} game={editing} onClose={() => setEditing(null)} />}
    </Section>
  );
}

function EditGame({ game, onClose }: { game: Game; onClose: () => void }) {
  const { reload, teams, gameMap } = useBoard();
  const { busy, run, note } = useAction();
  const [name, setName] = useState(game.name);
  const [kickoff, setKickoff] = useState(toLocal(game.kickoff));
  const [aScore, setA] = useState(game.aScore?.toString() ?? '');
  const [bScore, setB] = useState(game.bScore?.toString() ?? '');
  const [status, setStatus] = useState(game.status);
  const [manual, setManual] = useState(game.manual);
  const [espnId, setEspnId] = useState(game.espnId ?? '');
  const label = (k: 'a' | 'b') => {
    const t = sideTeam(game[k], gameMap);
    return t ? teams[t]?.name : 'TBD';
  };
  const num = (v: string) => (v.trim() === '' ? null : Number(v));

  const save = () =>
    run(async () => {
      await api(`/api/admin/games/${game.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name, kickoff: fromLocal(kickoff), aScore: num(aScore), bScore: num(bScore), status, manual, espnId: espnId.trim() || null }),
      });
      await reload();
      onClose();
    });
  const remove = () =>
    run(async () => {
      await api(`/api/admin/games/${game.id}`, { method: 'DELETE' });
      await reload();
      onClose();
    });

  return (
    <Dialog
      open
      onClose={onClose}
      title={game.name}
      footer={
        <>
          <Button variant="outline" onClick={remove} disabled={busy} aria-label="Delete game">
            <Trash2 />
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy && <LoaderCircle className="animate-spin" />} Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="Name" id="g-name">
          <Input id="g-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </Field>
        <Field label="Kickoff (your time)" id="g-kick">
          <Input id="g-kick" type="datetime-local" value={kickoff} onChange={(e) => setKickoff(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={label('a')} id="g-a">
            <Input id="g-a" inputMode="numeric" value={aScore} onChange={(e) => setA(e.target.value.replace(/\D/g, ''))} />
          </Field>
          <Field label={label('b')} id="g-b">
            <Input id="g-b" inputMode="numeric" value={bScore} onChange={(e) => setB(e.target.value.replace(/\D/g, ''))} />
          </Field>
        </div>
        <Field label="Status" id="g-status">
          <NativeSelect id="g-status" value={status} onChange={(e) => setStatus(e.target.value as Game['status'])}>
            <option value="scheduled">Not started</option>
            <option value="live">Live</option>
            <option value="final">Final</option>
          </NativeSelect>
        </Field>
        <label className="flex min-h-11 items-center gap-3">
          <Checkbox checked={manual} onChange={(e) => setManual(e.target.checked)} />
          <span>Scores set by hand (ESPN won’t change them)</span>
        </label>
        <Field label="ESPN game id" id="g-espn">
          <Input id="g-espn" inputMode="numeric" value={espnId} onChange={(e) => setEspnId(e.target.value.replace(/\D/g, ''))} />
        </Field>
        {note}
      </div>
    </Dialog>
  );
}

function Field({ label, id, children }: { label: ReactNode; id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

interface EspnEvent {
  espnId: string;
  date: string;
  title: string;
  away: { team: { name: string; abbr: string } | null };
  home: { team: { name: string; abbr: string } | null };
}

function EspnCard() {
  const { reload, games } = useBoard();
  const [league, setLeague] = useState<League>('ncaa');
  const [day, setDay] = useState('');
  const [events, setEvents] = useState<EspnEvent[] | null>(null);
  const [adding, setAdding] = useState<EspnEvent | null>(null);
  const [contest, setContest] = useState<ContestId>('bowls');
  const [round, setRound] = useState(1);
  const [aSeed, setASeed] = useState('');
  const [bSeed, setBSeed] = useState('');
  const load = useAction();
  const add = useAction();
  const have = new Set(games.map((g) => g.espnId));

  return (
    <Section title="Add a game from ESPN" description="Bowls, NFL wild-card and divisional games: find it on ESPN and add it with one tap.">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label="League" id="e-league">
          <NativeSelect id="e-league" value={league} onChange={(e) => setLeague(e.target.value as League)}>
            <option value="ncaa">College</option>
            <option value="nfl">NFL</option>
          </NativeSelect>
        </Field>
        <Field label="Day (blank: this week)" id="e-day">
          <Input id="e-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
        <Button
          variant="outline"
          disabled={load.busy}
          onClick={() =>
            load.run(async () => {
              const q = new URLSearchParams({ league, day: day.replace(/-/g, '') });
              setEvents((await api<{ events: EspnEvent[] }>(`/api/admin/espn?${q}`)).events);
            })
          }
        >
          {load.busy ? <LoaderCircle className="animate-spin" /> : <Search />} Find games
        </Button>
      </div>
      {load.note}
      {events && (
        <ul className="divide-y rounded-lg border">
          {events.length === 0 && <li className="text-muted-foreground p-3 text-sm">No games that day.</li>}
          {events.map((e) => (
            <li key={e.espnId} className="flex min-h-12 items-center gap-2 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{e.title}</span>
                <span className="text-muted-foreground block truncate">
                  {e.away.team?.name ?? 'TBD'} at {e.home.team?.name ?? 'TBD'} · {kickoffText(e.date)}
                </span>
              </span>
              {have.has(e.espnId) ? (
                <span className="text-muted-foreground text-xs">Added</span>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-11"
                  disabled={!e.away.team || !e.home.team}
                  onClick={() => {
                    setAdding(e);
                    setContest(league === 'nfl' ? 'nfl' : 'bowls');
                  }}
                >
                  <Plus /> Add
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <Dialog
          open
          onClose={() => setAdding(null)}
          title={adding.title}
          description={`${adding.away.team?.name} at ${adding.home.team?.name}`}
          footer={
            <Button
              disabled={add.busy}
              onClick={() =>
                add.run(async () => {
                  await api('/api/admin/espn', { method: 'POST', body: JSON.stringify({ espnId: adding.espnId, contest, round, aSeed, bSeed }) });
                  await reload();
                  setAdding(null);
                })
              }
            >
              {add.busy && <LoaderCircle className="animate-spin" />} Add game
            </Button>
          }
        >
          <div className="flex flex-col gap-3">
            <Field label="Contest" id="a-contest">
              <NativeSelect id="a-contest" value={contest} onChange={(e) => setContest(e.target.value as ContestId)}>
                {CONTEST_IDS.map((c) => (
                  <option key={c} value={c}>
                    {CONTESTS[c].name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Round" id="a-round">
              <NativeSelect id="a-round" value={round} onChange={(e) => setRound(Number(e.target.value))}>
                {Object.entries(CONTESTS[contest].rounds).map(([r, info]) => (
                  <option key={r} value={r}>
                    {info.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            {contest !== 'bowls' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label={`${adding.away.team?.abbr} seed`} id="a-sa">
                  <Input id="a-sa" inputMode="numeric" value={aSeed} onChange={(e) => setASeed(e.target.value.replace(/\D/g, ''))} />
                </Field>
                <Field label={`${adding.home.team?.abbr} seed`} id="a-sb">
                  <Input id="a-sb" inputMode="numeric" value={bSeed} onChange={(e) => setBSeed(e.target.value.replace(/\D/g, ''))} />
                </Field>
              </div>
            )}
            {add.note}
          </div>
        </Dialog>
      )}
    </Section>
  );
}

/** A later bracket game (NFL conference games, the Super Bowl): each side is the winner of an earlier game. */
function SlotCard() {
  const { games, reload, teams, gameMap } = useBoard();
  const [contest, setContest] = useState<ContestId>('nfl');
  const [round, setRound] = useState(3);
  const [name, setName] = useState('');
  const [kickoff, setKickoff] = useState('');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const { busy, run, note } = useAction();
  const choices = games.filter((g) => g.contest === contest);
  const describe = (g: Game) => {
    const [x, y] = [sideTeam(g.a, gameMap), sideTeam(g.b, gameMap)];
    return `${g.name}: ${x ? teams[x]?.abbr : '?'} v ${y ? teams[y]?.abbr : '?'}`;
  };
  return (
    <Section title="Add a bracket game" description="For games whose teams come from earlier ones, like the NFL conference games and the Super Bowl.">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Contest" id="s-contest">
          <NativeSelect id="s-contest" value={contest} onChange={(e) => setContest(e.target.value as ContestId)}>
            {CONTEST_IDS.map((c) => (
              <option key={c} value={c}>
                {CONTESTS[c].name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Round" id="s-round">
          <NativeSelect id="s-round" value={round} onChange={(e) => setRound(Number(e.target.value))}>
            {Object.entries(CONTESTS[contest].rounds).map(([r, info]) => (
              <option key={r} value={r}>
                {info.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field label="Name" id="s-name">
        <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="AFC Championship" maxLength={60} />
      </Field>
      <Field label="Kickoff (your time)" id="s-kick">
        <Input id="s-kick" type="datetime-local" value={kickoff} onChange={(e) => setKickoff(e.target.value)} />
      </Field>
      {(['a', 'b'] as const).map((k) => (
        <Field key={k} label={k === 'a' ? 'Top: winner of' : 'Bottom: winner of'} id={`s-${k}`}>
          <NativeSelect id={`s-${k}`} value={k === 'a' ? a : b} onChange={(e) => (k === 'a' ? setA : setB)(e.target.value)}>
            <option value="">Choose a game</option>
            {choices.map((g) => (
              <option key={g.id} value={g.id}>
                {describe(g)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      ))}
      <Button
        disabled={busy || !name || !kickoff || !a || !b}
        onClick={() =>
          run(async () => {
            await api('/api/admin/games', {
              method: 'POST',
              body: JSON.stringify({ contest, round, name, kickoff: fromLocal(kickoff), a: { from: a }, b: { from: b } }),
            });
            await reload();
            setName('');
            return 'Added.';
          })
        }
      >
        {busy && <LoaderCircle className="animate-spin" />} Add bracket game
      </Button>
      {note}
    </Section>
  );
}

function ImportCard() {
  const { board, reload } = useBoard();
  const { busy, run, note } = useAction();
  const guests = (board?.players ?? []).filter((p) => p.guestName);
  return (
    <Section
      title="Championship weekend picks"
      description="Copies the picks from webecke.dev/football in, under the names people typed. Then match each one to their account."
    >
      <Button
        variant="outline"
        disabled={busy}
        onClick={() =>
          run(async () => {
            const r = await api<{ imported: number }>('/api/admin/import', { method: 'POST' });
            await reload();
            return r.imported ? `Brought in ${r.imported}.` : 'Nothing new to bring in.';
          })
        }
      >
        {busy ? <LoaderCircle className="animate-spin" /> : <Download />} Import picks
      </Button>
      {note}
      {guests.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {guests.map((g) => (
            <GuestRow key={g.id} id={g.id} name={g.guestName!} />
          ))}
        </ul>
      )}
    </Section>
  );
}

function GuestRow({ id, name }: { id: string; name: string }) {
  const { reload } = useBoard();
  const { user } = useUser();
  const [query, setQuery] = useState('');
  const { people, loading } = usePeopleSearch(query);
  const { busy, run, note } = useAction();
  const claim = (userId: string) =>
    run(async () => {
      await api(`/api/admin/guests/${id.slice('guest:'.length)}/claim`, { method: 'POST', body: JSON.stringify({ userId }) });
      await reload();
    });
  return (
    <li className="flex flex-col gap-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">“{name}”</p>
        {/* Search never finds yourself, so your own picks get their own button. */}
        {user && (
          <Button variant="outline" disabled={busy} onClick={() => claim(user.id)}>
            <Avatar name={user.name} src={user.picture} className="size-5" /> This is me
          </Button>
        )}
      </div>
      <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find their account by name" aria-label={`Find the account for ${name}`} />
      {loading && <LoaderCircle className="text-muted-foreground size-4 animate-spin" />}
      {people.map((p) => (
        <Button key={p.id} variant="outline" className="justify-start" disabled={busy} onClick={() => claim(p.id)}>
          <Avatar name={p.name} src={p.picture} className="size-6" /> This is {p.name}
        </Button>
      ))}
      {note}
    </li>
  );
}
