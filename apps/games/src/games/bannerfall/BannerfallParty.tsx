/**
 * Bannerfall in a Webecke Party room (shared/bannerfall/activity.ts): the seats step, the
 * troops step, then the battle on each phone and on the TV. These load lazily (src/party/screens/bannerfall.tsx).
 *
 * One player's page is the room's runner (`room.runner`): it runs the battle with the
 * game's own engine (engine.ts), plays its own seat on it, hears the others' asks from the
 * stream and sends a snap to everyone ten times a second. Every other page (players, the
 * TV, anyone watching) draws those snaps, as an online battle's pages do. A runner that
 * goes stops the battle; the next runner starts it again.
 */
import { Avatar, Button, cn } from '@webecke/ui';
import { ArrowRight, Bot, Castle, Check, Coins, Home, LoaderCircle, RotateCcw, Swords, Timer, User, Users } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BOT_IDS, BOT_LEVELS, type BotLevel } from '../../../shared/bannerfall/ai';
import { PARTY_SETTINGS, parsePartySettings, partySetup, type PartySettings, type PartyView } from '../../../shared/bannerfall/activity';
import { SIDE_NAMES, type Side } from '../../../shared/bannerfall/game';
import { mapById } from '../../../shared/bannerfall/maps';
import { parseAsk, parseSnap, playerOfSeat, seatSide, seatsInPlay, type Scene } from '../../../shared/bannerfall/online';
import { finishOther, setDeck } from '../../../shared/bannerfall/save';
import { FIGHTERS, type Fighter } from '../../../shared/bannerfall/troops';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { useFullScreenPlay } from '../../components/PlayFrame';
import { PartyTvSound } from '../../components/TvSoundButton';
import { useTimerBeeps } from '../../party/beeps';
import { screenNow, useScreenNow } from '../../party/clock';
import type { StreamPort } from '../../party/stream';
import { BannerfallIcon, CatapultArt, HornArt, TroopArt } from './art';
import { Battle, type Human } from './Battle';
import { BattlePlay, EndButtons, FocusedButton, LoadoutDialog, MapPicker, Overlay, TroopRow, clock } from './BannerfallPages';
import { SIDE_COLORS } from './draw';
import { LocalEngine, RemoteEngine, type Engine } from './engine';
import { loadProgress, saveProgress } from './storage';

type Send = (m: RoomMessage) => void;

// ---------- the banner and settings ----------

export function BannerfallPartyBanner({ tv }: { tv?: boolean }) {
  return (
    <section className={cn('bannerfall-sky flex items-center overflow-hidden text-white', tv ? 'gap-8 rounded-[2rem] p-10' : 'gap-4 rounded-3xl p-5 sm:p-8')}>
      <BannerfallIcon className={cn('shrink-0 shadow-md', tv ? 'size-40' : 'size-20 sm:size-28')} />
      <div className="flex flex-col gap-2">
        <h2 className={cn('leading-none font-bold', tv ? 'text-8xl' : 'text-4xl sm:text-5xl')}>Bannerfall</h2>
        <p className={cn('opacity-90', tv ? 'max-w-2xl text-3xl' : 'max-w-lg sm:text-lg')}>
          Two keeps and a river between. Drag your troops onto your side, storm the bridges and bring down the other banner.
        </p>
      </div>
    </section>
  );
}

export function BannerfallPartySettings({ settings, players, onChange, disabled }: { settings: unknown; players: number; onChange: (s: unknown) => void; disabled?: boolean }) {
  const s: PartySettings = parsePartySettings(settings) ?? PARTY_SETTINGS;
  const set = (patch: Partial<PartySettings>) => onChange({ ...s, ...patch });
  const forced = players > 2;
  const teams = s.teams || forced;
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Sides</span>
        <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label="Sides">
          {[false, true].map((t) => (
            <Button
              key={String(t)}
              className="flex-1"
              variant={teams === t ? 'default' : 'ghost'}
              aria-pressed={teams === t}
              onClick={() => set({ teams: t })}
              disabled={disabled || (forced && !t)}
            >
              {t ? <Users /> : <User />} {t ? 'Two on two' : 'One on one'}
            </Button>
          ))}
        </div>
        <span className="text-muted-foreground text-sm">
          {forced ? 'Three or four players play two on two.' : 'Everyone picks a seat before the battle.'} Computer players fill the empty seats.
        </span>
      </div>
      <label className="flex flex-col gap-2">
        <span className="font-semibold">Computer players</span>
        <select
          className="border-input bg-background h-11 rounded-md border px-2 text-base"
          value={s.bots}
          onChange={(e) => set({ bots: e.target.value as BotLevel })}
          disabled={disabled}
        >
          {BOT_IDS.map((b) => (
            <option key={b} value={b}>
              {BOT_LEVELS[b].name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Map</span>
        <MapPicker value={s.map} onChange={(map) => set({ map })} disabled={disabled} />
      </div>
    </>
  );
}

// ---------- the battle, wherever it runs ----------

interface Running {
  /** A new one for each engine, so the battle screen starts afresh. */
  key: number;
  game: number;
  run: number;
  engine: Engine;
  /** Set on the runner's page: the battle runs here. */
  local: LocalEngine | null;
}

/**
 * The battle this page runs (the runner's) or draws from the runner's snaps (everyone
 * else's), and whether a snap has come yet. Asks from other players reach the runner's
 * engine here; a player who left is played by a computer from then on.
 */
function usePartyBattle(v: PartyView, room: RoomView, stream: StreamPort, send: Send) {
  const game = room.activity?.game ?? 0;
  const runner = room.runner;
  const ref = useRef<Running | null>(null);
  const count = useRef(0);
  const latest = useRef(v);
  latest.current = v;
  const began = useRef(0);
  const [, rerender] = useState(0);
  const [ready, setReady] = useState(-1);

  // Which engine this page wants: none before the battle, the runner's own, or the snaps'.
  useEffect(() => {
    const cur = ref.current;
    if (v.phase === 'seats' || v.phase === 'troops') {
      if (cur) {
        ref.current = null;
        rerender((n) => n + 1);
      }
      return;
    }
    if (v.phase === 'over') return;
    if (runner) {
      if (cur?.local && cur.game === game) return;
      const local = new LocalEngine(partySetup(v, (Date.now() % 2147483647) | 1), (snap) => stream.send(snap));
      ref.current = { key: ++count.current, game, run: v.run, engine: local, local };
      began.current = Date.now();
      send({ t: 'run', m: { t: 'begin', seat: room.you } });
      setReady(count.current);
    } else {
      if (cur && !cur.local && cur.game === game && cur.run === v.run) return;
      ref.current = { key: ++count.current, game, run: v.run, engine: new RemoteEngine(v.map, v.teams, (a) => stream.send(a)), local: null };
      rerender((n) => n + 1);
    }
    // The rest of the view doesn't change which engine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.phase, v.run, runner, game]);

  // The runner hears asks; everyone else hears snaps.
  useEffect(
    () =>
      stream.listen((from, m) => {
        const cur = ref.current;
        const now = latest.current;
        if (!cur || now.phase !== 'battle') return;
        if (cur.local) {
          const ask = from === null ? null : parseAsk(m);
          const seat = now.seats.findIndex((s) => s !== null && s.key === from);
          if (ask && seat >= 0 && seatsInPlay(now.teams).includes(seat)) cur.local.ask(playerOfSeat(now.teams, seat), ask);
        } else if (from === null) {
          const snap = parseSnap(m);
          if (!snap) return;
          (cur.engine as RemoteEngine).take(snap, performance.now());
          setReady(cur.key);
        }
      }),
    [stream],
  );

  // On the runner's page: players who left become computer players; the end, and the start, are said until they land.
  useEffect(() => {
    const local = ref.current?.local;
    if (!local || v.phase !== 'battle') return;
    for (const i of seatsInPlay(v.teams)) {
      const p = local.game.players[playerOfSeat(v.teams, i)];
      if (!v.seats[i] && p && p.bot === null) {
        p.bot = v.bots;
        p.think = 1;
        p.name = `${BOT_LEVELS[v.bots].name} computer`;
      }
    }
    if (v.run === 0 && Date.now() - began.current > 3000) {
      began.current = Date.now();
      send({ t: 'run', m: { t: 'begin', seat: room.you } });
    } else if (v.run > 0 && local.game.winner !== null) send({ t: 'run', m: { t: 'over', winner: local.game.winner } });
  });

  const cur = ref.current && ref.current.game === game ? ref.current : null;
  return { running: cur, ready: !!cur && ready === cur.key };
}

/** A player's battle counts in their own record, once, as online battles do. */
function useRecord(v: PartyView, game: number) {
  const done = useRef(-1);
  useEffect(() => {
    if (v.phase !== 'over' || v.you === null || v.winner === null || done.current === game) return;
    done.current = game;
    saveProgress(finishOther(loadProgress(), seatSide(v.you) === v.winner));
  }, [v.phase, v.you, v.winner, game]);
}

/** Shows for a few seconds after the battle started again on another page. */
function useRestarted(run: number) {
  const [on, setOn] = useState(false);
  const seen = useRef(run);
  useEffect(() => {
    if (run > seen.current && run > 1) {
      setOn(true);
      const t = setTimeout(() => setOn(false), 6000);
      seen.current = run;
      return () => clearTimeout(t);
    }
    seen.current = run;
  }, [run]);
  return on;
}

function resultLine(v: PartyView): string {
  if (v.winner === null) return 'Nobody won this one.';
  if (v.you === null) return `${SIDE_NAMES[v.winner]} wins!`;
  return seatSide(v.you) === v.winner ? 'Victory!' : 'Your keep fell';
}

/** Seconds left, counting down between the room's updates. */
function SecondsLeft({ timeLeft, className }: { timeLeft: number | null; className?: string }) {
  // On the screens' clock: it holds while the host has the game paused.
  const got = useRef({ timeLeft, at: screenNow() });
  if (got.current.timeLeft !== timeLeft) got.current = { timeLeft, at: screenNow() };
  const now = useScreenNow(timeLeft !== null);
  if (timeLeft === null) return null;
  const secs = Math.max(0, Math.ceil((got.current.at + timeLeft - Math.max(now, got.current.at)) / 1000));
  return (
    <span className={cn('inline-flex items-center gap-1 font-bold tabular-nums', className)} role="timer" aria-label={`Starts in ${secs} seconds`}>
      <Timer className="size-[1em]" aria-hidden />
      {secs}s
    </span>
  );
}

// ---------- the phone ----------

export function BannerfallPartyPhone({ view, room, send, stream, disabled }: { view: unknown; room: RoomView; send: Send; stream: StreamPort; disabled: boolean }) {
  const v = view as PartyView;
  const battle = usePartyBattle(v, room, stream, send);
  useRecord(v, room.activity?.game ?? 0);
  if (v.phase === 'seats') return <SeatsStep v={v} room={room} send={send} disabled={disabled} />;
  if (v.phase === 'troops') return <TroopsStep v={v} room={room} send={send} disabled={disabled} />;
  return <PhoneBattle v={v} room={room} send={send} {...battle} />;
}

const HALVES = ['Left half', 'Right half'];

/** A seat's name: its side, and two on two its half. */
const seatName = (i: number, teams: boolean) => (teams ? `${SIDE_NAMES[seatSide(i)]} ${HALVES[i % 2]!.toLowerCase()}` : SIDE_NAMES[seatSide(i)]);

/** First: everyone picks a side (and two on two, a half). The host starts once everyone has a seat. */
function SeatsStep({ v, room, send, disabled }: { v: PartyView; room: RoomView; send: Send; disabled: boolean }) {
  const host = room.you !== null && room.you === room.host;
  const map = mapById(v.map);
  const act = (m: unknown) => send({ t: 'act', m });
  const waiting = v.standing.length;
  const forced = v.seats.filter(Boolean).length + waiting > 2;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="text-xl font-bold">Pick your seat</h3>
          <span className="text-muted-foreground">
            {map.name} · {v.teams ? 'Two on two' : 'One on one'}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {([0, 1] as Side[]).map((side) => (
            <div key={side} className="bg-card flex flex-col gap-2 rounded-2xl border-2 p-3" style={{ borderColor: SIDE_COLORS[side].main }}>
              <p className="flex items-center gap-2 text-lg font-bold" style={{ color: SIDE_COLORS[side].main }}>
                <span className="size-3 rounded-full" style={{ background: SIDE_COLORS[side].main }} aria-hidden />
                {SIDE_NAMES[side]}
              </p>
              {seatsInPlay(v.teams)
                .filter((i) => seatSide(i) === side)
                .map((i) => (
                  <SeatRow key={i} v={v} i={i} act={act} disabled={disabled} />
                ))}
            </div>
          ))}
        </div>
      </section>
      <aside className="bg-card flex flex-col gap-3 rounded-2xl border p-4">
        {waiting > 0 ? (
          <div className="flex flex-col gap-2">
            <h3 className="font-bold">Still picking a seat</h3>
            <ul className="flex flex-wrap gap-2">
              {v.standing.map((p) => (
                <li key={p.key} className="bg-muted flex items-center gap-2 rounded-full py-1 pr-3 pl-1">
                  <Avatar name={p.name} src={p.picture} className="size-7" />
                  <span className="font-medium">{p.key === room.you ? 'You' : p.name}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="flex items-center gap-2 font-semibold" role="status">
            <Check className="size-5 text-green-600" aria-hidden /> Everyone has a seat.
          </p>
        )}
        {host ? (
          <>
            <div className="flex flex-col gap-2">
              <span className="font-semibold">Sides</span>
              <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label="Sides">
                {[false, true].map((t) => (
                  <Button
                    key={String(t)}
                    className="flex-1"
                    variant={v.teams === t ? 'default' : 'ghost'}
                    aria-pressed={v.teams === t}
                    onClick={() => act({ t: 'teams', teams: t })}
                    disabled={disabled || (forced && !t)}
                  >
                    {t ? <Users /> : <User />} {t ? 'Two on two' : 'One on one'}
                  </Button>
                ))}
              </div>
            </div>
            {waiting > 0 && (
              <Button variant="outline" onClick={() => act({ t: 'fill' })} disabled={disabled}>
                Seat everyone still picking
              </Button>
            )}
            <Button size="lg" onClick={() => act({ t: 'start' })} disabled={disabled || waiting > 0}>
              Pick troops <ArrowRight />
            </Button>
            <p className="text-muted-foreground text-sm">
              {waiting > 0 ? 'You can start once everyone has a seat.' : 'Next, everyone picks their troops.'} Computer players ({BOT_LEVELS[v.bots].name}) take the empty seats.
            </p>
          </>
        ) : (
          <p className="text-muted-foreground text-sm">
            {v.playing ? 'Tap Sit here on the seat you want. ' : 'The players are picking their seats. '}
            Computer players take the empty seats.
          </p>
        )}
      </aside>
    </div>
  );
}

/** One seat in the seats step: who's in it, or a computer player and Sit here. */
function SeatRow({ v, i, act, disabled }: { v: PartyView; i: number; act: (m: unknown) => void; disabled: boolean }) {
  const s = v.seats[i];
  const mine = v.you === i;
  return (
    <div className={cn('flex min-h-11 items-center gap-2 rounded-xl', mine && 'bg-muted -mx-1 px-1')}>
      <span className="flex min-w-0 flex-1 flex-col">
        {v.teams && (
          <span className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
            {i % 2 === 0 ? <CatapultArt className="size-5 shrink-0" /> : <HornArt className="size-5 shrink-0" />}
            {HALVES[i % 2]} · {i % 2 === 0 ? 'catapult' : 'rally horn'}
          </span>
        )}
        {s ? (
          <span className="flex min-w-0 items-center gap-2">
            <Avatar name={s.name} src={s.picture} className="size-6 shrink-0" />
            <span className="truncate font-semibold">
              {s.name}
              {mine && ' (you)'}
            </span>
          </span>
        ) : (
          <span className="text-muted-foreground flex min-w-0 items-center gap-2">
            <Bot className="size-5 shrink-0" aria-hidden />
            <span className="truncate">{BOT_LEVELS[v.bots].name} computer</span>
          </span>
        )}
      </span>
      {mine ? (
        <Button size="sm" variant="ghost" onClick={() => act({ t: 'stand' })} disabled={disabled}>
          Stand up
        </Button>
      ) : (
        !s &&
        v.playing && (
          <Button
            size="sm"
            variant={v.you === null ? 'default' : 'outline'}
            onClick={() => act({ t: 'sit', seat: i })}
            disabled={disabled}
            aria-label={`Sit at ${seatName(i, v.teams)}`}
          >
            {v.you === null ? 'Sit here' : 'Move here'}
          </Button>
        )
      )}
    </div>
  );
}

/** Before the battle: who sits where, and each player's deck (their own saved one, sent at once). */
function TroopsStep({ v, room, send, disabled }: { v: PartyView; room: RoomView; send: Send; disabled: boolean }) {
  const game = room.activity?.game ?? 0;
  const me = v.you !== null ? v.seats[v.you] : null;
  const [picking, setPicking] = useState(false);
  const sent = useRef(-1);
  useEffect(() => {
    if (!me || me.ready || sent.current === game) return;
    sent.current = game;
    send({ t: 'act', m: { t: 'troops', troops: loadProgress().loadout } });
  }, [me, game, send]);
  const map = mapById(v.map);
  const color = v.you !== null ? SIDE_COLORS[seatSide(v.you)].main : SIDE_COLORS[0].main;
  const choose = (troops: Fighter[]) => {
    setPicking(false);
    const p = loadProgress();
    saveProgress(setDeck(p, p.deck, troops));
    send({ t: 'act', m: { t: 'troops', troops } });
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="text-xl font-bold">{map.name}</h3>
          <span className="text-muted-foreground">{v.teams ? 'Two on two' : 'One on one'}</span>
          <SecondsLeft timeLeft={v.timeLeft} className="text-muted-foreground ml-auto text-lg" />
        </div>
        <p className="text-muted-foreground text-sm">{map.blurb}</p>
        <Matchup v={v} />
      </section>
      <aside className="bg-card flex flex-col gap-3 rounded-2xl border p-4">
        {me ? (
          <>
            <div className="flex items-center gap-2">
              <h3 className="flex-1 text-lg font-bold">Your deck</h3>
              <Button variant="outline" size="sm" onClick={() => setPicking(true)} disabled={disabled || me.ready}>
                Change
              </Button>
            </div>
            <TroopRow troops={me.troops} color={color} />
            {me.ready ? (
              <p className="flex items-center gap-2 font-semibold" role="status">
                <Check className="size-5 text-green-600" aria-hidden /> Ready. The battle starts when everyone is.
              </p>
            ) : (
              <Button size="lg" onClick={() => send({ t: 'act', m: { t: 'ready' } })} disabled={disabled}>
                <Swords /> Ready
              </Button>
            )}
            <p className="text-muted-foreground text-sm">The battle starts when everyone’s ready, or when the time runs out.</p>
          </>
        ) : (
          <p className="text-muted-foreground">The players are picking their decks. You’ll see the battle here.</p>
        )}
      </aside>
      <LoadoutDialog open={picking} have={FIGHTERS} value={me?.troops ?? []} onClose={() => setPicking(false)} onSave={choose} />
    </div>
  );
}

/** Both sides' seats: who plays each, their troops, and whether they're ready. */
function Matchup({ v, tv = false }: { v: PartyView; tv?: boolean }) {
  return (
    <div className={cn('grid gap-3', tv ? 'grid-cols-2 gap-8' : 'sm:grid-cols-2')}>
      {([0, 1] as Side[]).map((side) => (
        <div key={side} className={cn('bg-card flex flex-col rounded-2xl border-2', tv ? 'gap-4 p-6' : 'gap-2 p-3')} style={{ borderColor: SIDE_COLORS[side].main }}>
          <p className={cn('flex items-center gap-2 font-bold', tv ? 'text-4xl' : 'text-lg')} style={{ color: SIDE_COLORS[side].main }}>
            <span className={cn('rounded-full', tv ? 'size-5' : 'size-3')} style={{ background: SIDE_COLORS[side].main }} aria-hidden />
            {SIDE_NAMES[side]}
          </p>
          {seatsInPlay(v.teams)
            .filter((i) => seatSide(i) === side)
            .map((i) => {
              const s = v.seats[i];
              return (
                <div key={i} className={cn('flex flex-col', tv ? 'gap-2' : 'gap-1')}>
                  <p className={cn('flex items-center gap-2', tv && 'text-3xl')}>
                    {s ? <User className="size-[1em] shrink-0" aria-hidden /> : <Bot className="size-[1em] shrink-0" aria-hidden />}
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {s ? s.name : `${BOT_LEVELS[v.bots].name} computer`}
                      {v.you === i && ' (you)'}
                    </span>
                    {v.teams && <span className="text-muted-foreground text-[0.8em]">{HALVES[i % 2]!.toLowerCase()}</span>}
                    {s &&
                      v.phase === 'troops' &&
                      (s.ready ? (
                        <Check className="size-[1.1em] shrink-0 text-green-600" aria-label="Ready" />
                      ) : (
                        <LoaderCircle className="text-muted-foreground size-[1em] shrink-0 animate-spin" aria-label="Picking troops" />
                      ))}
                  </p>
                  {s && v.phase !== 'seats' && (
                    <span className="flex flex-wrap">
                      {s.troops.map((t) => (
                        <TroopArt key={t} troop={t} color={SIDE_COLORS[side].main} className={tv ? 'size-14' : 'size-8'} />
                      ))}
                    </span>
                  )}
                </div>
              );
            })}
        </div>
      ))}
    </div>
  );
}

function PhoneBattle({ v, room, send, running, ready }: { v: PartyView; room: RoomView; send: Send; running: Running | null; ready: boolean }) {
  const play = useFullScreenPlay({ touchDefault: true });
  const [scene, setScene] = useState<Scene | null>(null);
  const restarted = useRestarted(v.run);
  const over = v.phase === 'over';
  const host = room.you === room.host;
  const mine = v.you;
  const humans: Human[] = mine !== null && !over ? [{ player: playerOfSeat(v.teams, mine), bar: 'bottom', name: v.seats[mine]?.name ?? 'You' }] : [];
  const flip = mine !== null && seatSide(mine) === 1;
  const map = mapById(v.map);
  const runnerHere = room.activity?.runnerHere ?? true;

  // Back to the lobby is over the game already, except in full screen.
  const endButtons = host && (
    <EndButtons>
      <FocusedButton onClick={() => send({ t: 'again' })}>
        <RotateCcw /> Play again
      </FocusedButton>
      {play.on && (
        <Button variant="outline" className="text-foreground" onClick={() => send({ t: 'lobby' })}>
          <Home /> Back to the lobby
        </Button>
      )}
    </EndButtons>
  );

  if (!running) {
    return (
      <section className="bg-card flex flex-col items-center gap-2 rounded-2xl border p-6 text-center">
        {over ? (
          <>
            <p className="text-3xl font-bold" style={{ color: v.winner !== null ? SIDE_COLORS[v.winner].main : undefined }}>
              {resultLine(v)}
            </p>
            {host && <div className="w-full max-w-xs">{endButtons}</div>}
          </>
        ) : (
          <p className="text-muted-foreground flex items-center gap-2">
            <LoaderCircle className="size-5 animate-spin" /> Starting the battle…
          </p>
        )}
      </section>
    );
  }

  const overlay = over ? (
    <Overlay>
      <p className="text-3xl font-bold" style={{ color: v.winner !== null ? SIDE_COLORS[v.winner].light : undefined }}>
        {resultLine(v)}
      </p>
      {scene && <p className="opacity-90">After {clock(scene.t)}.</p>}
      {endButtons}
    </Overlay>
  ) : !runnerHere ? (
    <Overlay>
      <LoaderCircle className="size-8 animate-spin" aria-hidden />
      <p className="text-xl font-bold">Waiting for a player’s phone</p>
      <p className="opacity-85">The battle runs on a player’s phone. It starts again when one is back.</p>
    </Overlay>
  ) : !ready ? (
    <Overlay>
      <LoaderCircle className="size-8 animate-spin" aria-hidden />
      <p className="text-xl font-bold">{v.runBy ? `Starting on ${v.runBy}’s phone…` : 'Starting the battle…'}</p>
    </Overlay>
  ) : null;

  return (
    <>
      <BattlePlay play={play} title={map.name} scene={scene} bars={humans.length ? 1 : 0} compact={false} overlay={overlay} above={4}>
        {(fieldMax) => (
          <Battle
            key={running.key}
            engine={running.engine}
            humans={humans}
            flip={flip}
            fieldMax={fieldMax}
            paused={over || !!room.activity?.paused}
            onScene={setScene}
            onOver={(w) => running.local && send({ t: 'run', m: { t: 'over', winner: w } })}
          />
        )}
      </BattlePlay>
      <p className="text-muted-foreground text-center text-sm" role="status">
        {restarted
          ? 'The phone running the battle went away, so it started again.'
          : running.local
            ? 'Your phone runs this battle. Keep this page open until it’s over.'
            : v.runBy
              ? `The battle runs on ${v.runBy}’s phone.`
              : null}
      </p>
    </>
  );
}

// ---------- the TV ----------

export function BannerfallPartyTv({ view, room, corner, stream, send }: { view: unknown; room: RoomView; connected: boolean; corner: ReactNode; send: Send; stream: StreamPort }) {
  const v = view as PartyView;
  const { running, ready } = usePartyBattle(v, room, stream, send);
  const [scene, setScene] = useState<Scene | null>(null);
  const restarted = useRestarted(v.run);
  const map = mapById(v.map);
  const over = v.phase === 'over';
  const runnerHere = room.activity?.runnerHere ?? true;
  // The troops step's clock; the battle's own only counts up.
  useTimerBeeps(v.timeLeft, v, `troops-${room.activity?.game ?? 0}`);

  if (v.phase === 'seats' || v.phase === 'troops' || !running) {
    return (
      <main className="flex h-svh flex-col gap-8 overflow-hidden p-10">
        <div className="flex items-start justify-between gap-8">
          {corner}
          <div className="flex items-center gap-6">
            <SecondsLeft timeLeft={v.timeLeft} className="text-5xl" />
            <PartyTvSound />
          </div>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-6">
          <p className="font-heading text-center text-6xl font-bold" style={over && v.winner !== null ? { color: SIDE_COLORS[v.winner].main } : undefined}>
            {over ? (v.winner === null ? 'Nobody won' : `${SIDE_NAMES[v.winner]} wins!`) : map.name}
          </p>
          <p className="text-muted-foreground text-center text-3xl">
            {over ? '' : `${v.teams ? 'Two on two' : 'One on one'}. ${v.phase === 'seats' ? 'Pick your seat on your phone.' : 'Pick your troops on your phone, then tap Ready.'}`}
          </p>
          <div className="mx-auto w-full max-w-6xl">
            <Matchup v={v} tv />
          </div>
          {v.phase === 'seats' && v.standing.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-4 text-3xl">
              <span className="text-muted-foreground">Still picking a seat:</span>
              {v.standing.map((p) => (
                <span key={p.key} className="bg-card flex items-center gap-3 rounded-full border py-2 pr-6 pl-2 font-semibold">
                  <Avatar name={p.name} src={p.picture} className="size-12" />
                  {p.name}
                </span>
              ))}
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="grid h-svh grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-10 overflow-hidden p-8">
      <section className="flex min-w-0 flex-col justify-between gap-6">
        <div className="flex flex-col items-start gap-3">
          {corner}
          <PartyTvSound />
        </div>
        <div className="flex flex-col gap-3">
          <p className="font-heading text-5xl font-bold">{map.name}</p>
          <p className="text-muted-foreground text-2xl">{v.teams ? 'Two on two' : 'One on one'}</p>
          {restarted && <p className="text-2xl font-semibold">The phone running the battle went away, so it started again.</p>}
          {!restarted && v.runBy && <p className="text-muted-foreground text-xl">Running on {v.runBy}’s phone.</p>}
        </div>
        <p className="font-heading text-7xl font-bold tabular-nums" aria-label="Time">
          {clock(scene?.t ?? 0)}
        </p>
      </section>
      <div className="relative flex items-center" style={{ width: 'calc((100svh - 4rem) * 0.625)' }}>
        <Battle
          key={running.key}
          engine={running.engine}
          humans={[]}
          flip={false}
          fieldMax="calc((100svh - 4rem) * 0.625)"
          paused={over || !!room.activity?.paused}
          onScene={setScene}
        />
        {(over || !runnerHere || !ready) && (
          <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-[#101626]/75 p-8 text-center text-white">
            <div className="flex flex-col items-center gap-4">
              {over ? (
                <>
                  <p className="font-heading text-6xl font-bold" style={{ color: v.winner !== null ? SIDE_COLORS[v.winner].light : undefined }}>
                    {v.winner === null ? 'Nobody won' : `${SIDE_NAMES[v.winner]} wins!`}
                  </p>
                  {scene && <p className="text-3xl opacity-90">After {clock(scene.t)}.</p>}
                </>
              ) : (
                <>
                  <LoaderCircle className="size-12 animate-spin" aria-hidden />
                  <p className="text-3xl font-bold">{runnerHere ? 'Starting the battle…' : 'Waiting for a player’s phone'}</p>
                </>
              )}
            </div>
          </div>
        )}
      </div>
      <section className="flex min-w-0 flex-col justify-between gap-6">
        <SideCard v={v} scene={scene} side={1} />
        <SideCard v={v} scene={scene} side={0} />
      </section>
    </main>
  );
}

/** One side on the TV, at its end of the field: its players and their gold. */
function SideCard({ v, scene, side }: { v: PartyView; scene: Scene | null; side: Side }) {
  const c = SIDE_COLORS[side];
  const players = scene?.players.filter((p) => p.side === side) ?? [];
  const keep = scene?.buildings.find((b) => b.kind === 'keep' && b.side === side);
  const share = keep ? Math.max(0, keep.hp / keep.max) : 1;
  return (
    <div className="bg-card flex flex-col gap-3 rounded-3xl border-4 p-6" style={{ borderColor: c.main }}>
      <p className="flex items-center gap-3 text-4xl font-bold" style={{ color: c.main }}>
        <span className="size-5 rounded-full" style={{ background: c.main }} aria-hidden />
        {SIDE_NAMES[side]}
        {v.winner === side && <span className="text-foreground ml-auto text-2xl">Winner</span>}
      </p>
      <div className="flex items-center gap-3" aria-label={`${SIDE_NAMES[side]} keep ${Math.round(share * 100)}%`}>
        <Castle className="size-8 shrink-0" style={{ color: c.main }} aria-hidden />
        <div className="bg-muted h-5 flex-1 overflow-hidden rounded-full">
          <div className="h-full rounded-full transition-[width]" style={{ width: `${share * 100}%`, background: c.main }} />
        </div>
        <span className="w-20 text-right text-2xl font-bold tabular-nums">{Math.round(share * 100)}%</span>
      </div>
      {players.map((p) => (
        <p key={p.slot} className="flex items-center gap-3 text-3xl">
          {p.bot ? <Bot className="size-7 shrink-0" aria-hidden /> : <User className="size-7 shrink-0" aria-hidden />}
          <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
          <span className="flex items-center gap-2 font-bold tabular-nums" aria-label={`${Math.floor(p.gold)} gold`}>
            <Coins className="size-7 text-[#d9a521]" aria-hidden />
            {Math.floor(p.gold)}
          </span>
        </p>
      ))}
    </div>
  );
}
