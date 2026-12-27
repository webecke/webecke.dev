/**
 * The Library (docs/quest.md, "The Library"): Quest's minigames on their own, to study up
 * before a Quest. No board and nothing counts. The host's phone has the whole list (a
 * minigame that doesn't fit how many are here is greyed out, with why) and Spin the wheel;
 * the TV shows the lineup and who's here. A minigame plays as in Quest: its intro card
 * (Ready, Start, Practice; `PhaseCard`), the minigame, then its places, and the host's Play
 * again or Pick another. Practice is the whole room's, as in Quest: the minigame plays with
 * a banner on every phone (`RoomPractice`) and the TV (`TvPracticeBanner`). The rules are the `library`
 * phases in shared/quest/rules.ts.
 */
import { Button, Dialog, cn } from '@webecke/ui';
import { ArrowLeft, BookOpen, Check, Crown, Disc3, LayoutList, LogOut, Maximize, RotateCcw, Shuffle, Trophy, WifiOff } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { MINIGAMES, MINIGAME_IDS, type MinigameId } from '../../../shared/quest/minigames/index';
import { canHalve, gameFor, libraryFit, onlyDuel, type PieceView, type QuestMessage, type QuestView } from '../../../shared/quest/rules';
import { HALVES_FROM, mostFew } from '../../../shared/quest/sides';
import type { StreamPort } from '../../party/stream';
import type { useFullscreen } from '../../tv';
import { LIBRARY_ORDER } from './library-order';
import { loadMinigame, minigameIcon } from './minigames/index';
import { MinigameIntro, MomentScene, Portrait, Wheel as MomentWheel } from './moments';
import { MomentFrame, ordinal } from './moments/parts';
import { colorFor } from './props';
import { Face, MinigamePhone, MinigameTv, PhaseCard, RoomPractice, introSides, sitOutLine } from './QuestPages';
import { TvPracticeBanner } from './Practice';
import type { Sound } from './sound';
import { TvSoundButton } from '../../components/TvSoundButton';

type Send = (m: RoomMessage) => void;
const act = (send: Send, m: QuestMessage) => send({ t: 'act', m });
const colorOf = (p: PieceView | undefined) => colorFor(p?.color).hex;

/** Everyone here, each their own piece: their name, picture and color. */
function here(v: QuestView) {
  return v.pieces.flatMap((p) => p.players.map((q) => ({ ...q, color: colorOf(p) })));
}

/** How a minigame that isn't a free-for-all is played, ahead of its how. */
function sort(id: MinigameId): string {
  const shape = MINIGAMES[id].sides?.shape;
  return onlyDuel(id) ? 'A duel. ' : shape === 'few' ? '1–2 vs everyone. ' : shape === 'half' ? 'Half vs half. ' : '';
}

/** Whether the host is asked who plays (a duel's two), or who are the few against everyone. */
const asks = (id: MinigameId, n: number) => (onlyDuel(id) ? n > 2 : MINIGAMES[id].sides?.shape === 'few');

// ---------- On a phone ----------

export function LibraryPhone({ v, room, send, stream, disabled }: { v: QuestView; room: RoomView; send: Send; stream?: StreamPort; disabled: boolean }) {
  const host = room.you !== null && room.you === room.host;
  const people = here(v);
  const mg = v.minigame;
  const playing = v.phase === 'minigame' && mg && room.you !== null && mg.players.includes(room.you);
  let main: ReactNode;
  if (v.phase === 'library') main = host ? <Picker v={v} send={send} disabled={disabled} /> : <Waiting v={v} />;
  else if (v.phase === 'wheel')
    main = (
      <Card>
        <p className="font-heading flex items-center gap-2 text-2xl font-bold">
          <Disc3 className="text-primary size-6 animate-spin" aria-hidden /> Spinning the wheel…
        </p>
        <p className="text-muted-foreground">Watch the TV: the wheel picks the minigame.</p>
      </Card>
    );
  else if (v.phase === 'intro') main = <PhaseCard v={v} room={room} send={send} disabled={disabled} host={host} />;
  else if (playing) main = <MinigamePhone v={v} room={room} send={send} stream={stream} disabled={disabled} />;
  else if (v.phase === 'minigame')
    main = (
      <Card>
        <p className="font-heading text-2xl font-bold">{mg?.name}</p>
        <p className="text-muted-foreground">{sitOutLine(v, room.you) ?? 'Watch the TV. You’re in the next one.'}</p>
      </Card>
    );
  else if (v.phase === 'practiced') main = <PracticeResults v={v} you={room.you} />;
  else if (v.phase === 'results') main = <Results v={v} room={room} send={send} disabled={disabled} host={host} />;
  else
    main = (
      <Card>
        <p className="text-muted-foreground">Everyone has left The Library.</p>
      </Card>
    );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <RoomPractice v={v} room={room} send={send} disabled={disabled} />
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="font-heading flex items-center gap-2 text-lg font-bold">
            <BookOpen className="text-primary size-5" aria-hidden /> The Library
          </p>
          <span className="text-muted-foreground text-sm">Study up on the minigames. Nothing counts here.</span>
        </div>
        {main}
      </div>
      <aside className="flex flex-col gap-4">
        <Card>
          <p className="font-semibold">Here now · {people.length}</p>
          <ul className="flex flex-col gap-2">
            {people.map((q) => (
              <li key={q.key} className="flex min-h-9 items-center gap-2">
                <Face name={q.name} picture={q.picture} color={q.color} className="size-9" />
                <span className="min-w-0 flex-1 truncate">{q.key === room.you ? `${q.name} (you)` : q.name}</span>
                {q.key === room.host && <Crown className="text-muted-foreground size-4 shrink-0" aria-label="Host" />}
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground text-sm">People can join or leave between minigames.</p>
        </Card>
        {host && <HostTools v={v} send={send} disabled={disabled} />}
        {room.canTakeHost && v.phase !== 'intro' && (
          <Button variant="outline" onClick={() => send({ t: 'take-host' })} disabled={disabled}>
            <Crown /> {room.hostName ? `${room.hostName} is away. Take over as host` : 'Take over as host'}
          </Button>
        )}
      </aside>
    </div>
  );
}

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('bg-card flex flex-col gap-3 rounded-3xl border p-4 sm:p-5', className)}>{children}</section>;
}

/**
 * The host's way out: back to Quest's first step (to play the full Quest), or out of Quest
 * altogether. Not back to setup while a minigame is on, practice too.
 */
function HostTools({ v, send, disabled }: { v: QuestView; send: Send; disabled: boolean }) {
  const busy = v.phase === 'minigame' || v.phase === 'practiced';
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => act(send, { t: 'setup' })} disabled={disabled || busy}>
        <ArrowLeft /> Back to Quest setup
      </Button>
      <Button
        variant="ghost"
        disabled={disabled}
        onClick={() => {
          if (!confirm('Leave The Library? Everyone goes back to the party.')) return;
          send({ t: 'end' });
          send({ t: 'choose', activity: null });
        }}
      >
        <LogOut /> Leave The Library
      </Button>
    </div>
  );
}

/** Everyone but the host, while the host picks: the same list, to read up on. It doesn't say the host is picking. */
function Waiting({ v }: { v: QuestView }) {
  return (
    <Card>
      <p className="font-heading text-2xl font-bold">Every minigame</p>
      <p className="text-muted-foreground">Read up on them. Each one has a Practice on its intro card.</p>
      <MinigameList n={here(v).length} />
    </Card>
  );
}

/** The host's list: Spin the wheel, then every minigame. A duel with more than two here asks who plays; one or two against everyone asks who they are. */
function Picker({ v, send, disabled }: { v: QuestView; send: Send; disabled: boolean }) {
  const n = here(v).length;
  const [asking, setAsking] = useState<MinigameId | null>(null);
  const [two, setTwo] = useState(false);
  const halves = two && n >= HALVES_FROM;
  const play = (id: MinigameId) => {
    if (halves) act(send, { t: 'play', id, halves: true });
    else if (asks(id, n)) setAsking(id);
    else act(send, { t: 'play', id });
  };
  return (
    <Card>
      <p className="font-heading text-2xl font-bold">Pick a minigame</p>
      <Button size="lg" className="h-14 self-stretch text-lg sm:self-start" onClick={() => act(send, { t: 'spin' })} disabled={disabled}>
        <Disc3 /> Spin the wheel
      </Button>
      <p className="text-muted-foreground text-sm">The wheel picks one nobody’s played yet, till you’ve played them all. Or pick one below.</p>
      {n >= HALVES_FROM && (
        <div className="flex flex-col gap-2">
          <div role="group" aria-label="How to play it" className="bg-muted grid grid-cols-2 gap-1 rounded-xl p-1">
            {[false, true].map((on) => (
              <button
                key={String(on)}
                type="button"
                aria-pressed={halves === on}
                onClick={() => setTwo(on)}
                className={cn('focus-visible:ring-ring min-h-11 rounded-lg px-3 font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none', halves === on ? 'bg-primary text-primary-foreground' : 'hover:bg-background/60')}
              >
                {on ? 'Two sides' : 'As usual'}
              </button>
            ))}
          </div>
          {halves && <p className="text-muted-foreground text-sm">Red against Blue, split at random, for the minigames played one on one.</p>}
        </div>
      )}
      <MinigameList n={n} halves={halves} onPick={play} disabled={disabled} />
      <WhoPicker v={v} id={asking} onClose={() => setAsking(null)} send={send} disabled={disabled} />
    </Card>
  );
}


/** Every minigame: its icon, name and how to play; greyed, with why, when it doesn't fit `n` people. */
function MinigameList({ n, halves = false, onPick, disabled }: { n: number; /** Only those that can be played half against half, that way. */ halves?: boolean; onPick?: (id: MinigameId) => void; disabled?: boolean }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2" aria-label="Minigames">
      {LIBRARY_ORDER.filter((id) => !halves || canHalve(id)).map((id) => {
        const g = gameFor(id, halves);
        const Icon = minigameIcon(id);
        const why = libraryFit(id, n, halves);
        const body = (
          <>
            <span className={cn('bg-muted flex size-12 shrink-0 items-center justify-center rounded-xl', why && 'grayscale')}>
              <Icon className="size-9" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{g.name}</span>
              <span className="text-muted-foreground line-clamp-2 text-sm">{why ?? `${halves ? '' : sort(id)}${g.how}`}</span>
            </span>
          </>
        );
        const look = cn('flex min-h-16 w-full items-center gap-3 rounded-xl border p-2 text-left', why ? 'opacity-55' : '');
        return (
          <li key={id}>
            {onPick ? (
              <button
                type="button"
                className={cn(look, 'focus-visible:ring-ring transition-colors focus-visible:ring-2 focus-visible:outline-none enabled:hover:bg-muted disabled:cursor-not-allowed')}
                disabled={disabled || !!why}
                onClick={() => onPick(id)}
                aria-describedby={why ? `why-${id}` : undefined}
              >
                {body}
                {why && (
                  <span id={`why-${id}`} className="sr-only">
                    {why}
                  </span>
                )}
              </button>
            ) : (
              <div className={look}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The host picks a duel's two, or the one or two against everyone; or leaves it to chance. */
function WhoPicker({ v, id, onClose, send, disabled }: { v: QuestView; id: MinigameId | null; onClose: () => void; send: Send; disabled: boolean }) {
  const [picked, setPicked] = useState<string[]>([]);
  const people = here(v);
  const game = id ? MINIGAMES[id] : null;
  const role = game?.sides?.a;
  // As many as may be picked, and how many must be.
  const most = role ? mostFew(people.length) : 2;
  const least = role ? 1 : 2;
  const chosen = picked.filter((k) => people.some((q) => q.key === k)).slice(-most);
  const close = () => {
    setPicked([]);
    onClose();
  };
  const go = (pick?: string[]) => {
    if (id) act(send, !pick ? { t: 'play', id } : role ? { t: 'play', id, few: pick } : { t: 'play', id, two: pick as [string, string] });
    close();
  };
  return (
    <Dialog
      open={id !== null}
      onClose={close}
      title={!game ? '' : role ? `Who’s the ${role.one}?` : `Who plays ${game.name}?`}
      description={role ? `${game!.name}: ${most > 1 ? 'pick one or two' : 'pick one'} to take on everyone else, or leave it to chance.` : 'It’s a duel: pick two, or let it pick two at random.'}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => go()} disabled={disabled}>
            <Shuffle /> {role ? 'Random' : 'Random two'}
          </Button>
          <Button onClick={() => go(chosen)} disabled={disabled || chosen.length < least}>
            <Check /> Play
          </Button>
        </div>
      }
    >
      <ul className="flex flex-col gap-2">
        {people.map((q) => {
          const on = chosen.includes(q.key);
          return (
            <li key={q.key}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => setPicked(on ? chosen.filter((k) => k !== q.key) : [...chosen, q.key].slice(-most))}
                className={cn(
                  'focus-visible:ring-ring flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left focus-visible:ring-2 focus-visible:outline-none',
                  on ? 'border-primary bg-primary/10' : 'hover:bg-muted',
                )}
              >
                <Face name={q.name} picture={q.picture} color={q.color} className="size-9" />
                <span className="min-w-0 flex-1 truncate">{q.name}</span>
                {on && <Check className="text-primary size-5" aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

/** A minigame's places, and the host's Play again or Pick another. */
function Results({ v, room, send, disabled, host }: { v: QuestView; room: RoomView; send: Send; disabled: boolean; host: boolean }) {
  const last = v.last;
  if (!last) return null;
  const Icon = minigameIcon(last.id);
  const color = (k: string) => here(v).find((q) => q.key === k)?.color ?? colorFor(null).hex;
  return (
    <Card>
      <p className="font-heading flex items-center gap-2 text-2xl font-bold">
        <Icon className="size-7" /> {last.name}
      </p>
      <Places last={last} you={room.you} color={color} />
      <p className="text-muted-foreground text-sm">Just for practice: no marbles, and no wins.</p>
      {host && (
        <div className="flex flex-wrap gap-2">
          <Button size="lg" onClick={() => act(send, { t: 'again' })} disabled={disabled} autoFocus>
            <RotateCcw /> Play again
          </Button>
          <Button size="lg" variant="outline" onClick={() => act(send, { t: 'menu' })} disabled={disabled}>
            <LayoutList /> Pick another
          </Button>
        </div>
      )}
    </Card>
  );
}

/** A practice run's places on a phone, full Quest's too: the intro card comes back by itself. */
export function PracticeResults({ v, you }: { v: QuestView; you: string | null }) {
  const last = v.last;
  if (!last) return null;
  const color = (k: string) => here(v).find((q) => q.key === k)?.color ?? colorFor(null).hex;
  return (
    <Card>
      <p className="font-heading text-2xl font-bold">{last.name}</p>
      <Places last={last} you={you} color={color} />
      <p className="text-muted-foreground text-sm">Just practice: nothing counts. Back to the start in a moment.</p>
    </Card>
  );
}

type Last = NonNullable<QuestView['last']>;

/** "The Trolls win!", for a minigame with two sides. */
export const wonLine = (last: Last): string | null => (last.sides ? `The ${last.sides.won} ${last.sides.won === last.sides.roles.a.one || last.sides.won === last.sides.roles.b.one ? 'wins' : 'win'}!` : null);

/** What someone was in a minigame with two sides ("Troll"), or null. */
const roleOf = (last: Last, k: string): string | null => (last.sides ? (last.sides.a.includes(k) ? last.sides.roles.a.one : last.sides.roles.b.one) : null);

function Places({ last, you, color }: { last: Last; you: string | null; color: (k: string) => string }) {
  let place = 1;
  const won = wonLine(last);
  return (
    <>
    {won && <p className="text-lg font-semibold">{won}</p>}
    <ol className="flex flex-col gap-2">
      {last.places.map((tie) => {
        const at = place;
        place += tie.length;
        return tie.map((q) => (
          <li key={q.key} className={cn('flex items-center gap-3 rounded-2xl px-3 py-2', at === 1 ? 'bg-(--brand-accent)/25 font-bold' : 'bg-muted/50', q.key === you && 'ring-primary ring-2')}>
            <span className="w-9 tabular-nums">{ordinal(at)}</span>
            <Face name={q.name} picture={q.picture} color={color(q.key)} className="size-9" />
            <span className="min-w-0 flex-1 truncate">{q.key === you ? `${q.name} (you)` : q.name}</span>
            {last.sides && <span className="text-muted-foreground shrink-0 text-sm font-normal">{roleOf(last, q.key)}</span>}
            {at === 1 && <Trophy className="size-5 shrink-0 text-amber-500" aria-hidden />}
          </li>
        ));
      })}
    </ol>
    </>
  );
}

// ---------- On the TV ----------

export function LibraryTv({
  v,
  connected,
  corner,
  run,
  stream,
  sound,
  full,
}: {
  v: QuestView;
  connected: boolean;
  corner: ReactNode;
  /** How the lead TV tells the rules what happened, in a minigame it runs. */
  run?: (m: unknown) => void;
  stream?: StreamPort;
  sound: Sound;
  full: ReturnType<typeof useFullscreen>;
}) {
  const people = here(v);
  const byKey = Object.fromEntries(people.map((q) => [q.key, q]));
  const mg = v.minigame;

  const tools = (
    <span className="flex items-center gap-1">
      {corner}
      <TvSoundButton sound={sound} className="text-white hover:bg-white/10 hover:text-white" />
      {full.can && (
        <Button variant="ghost" size="icon" aria-label={full.on ? 'Leave full screen' : 'Full screen'} onClick={full.toggle} className="text-white hover:bg-white/10">
          <Maximize />
        </Button>
      )}
    </span>
  );

  const playing = v.phase === 'minigame' && mg ? mg : null;
  const practice = !!mg?.practice;
  let screen: ReactNode;
  if (v.phase === 'wheel' && v.wheel) screen = <MomentWheel key={`wheel-${v.round}-${v.wheel.land}`} wheel={v.wheel} />;
  else if (v.phase === 'intro' && mg) {
    const Icon = minigameIcon(mg.id);
    void loadMinigame(mg.id).catch(() => {});
    screen = (
      <MinigameIntro
        key={`intro-${v.round}`}
        name={mg.name}
        how={mg.how}
        controls={mg.controls}
        icon={<Icon className="size-full" />}
        sides={introSides(v)}
        ready={mg.players.map((k) => ({ name: byKey[k]?.name ?? '', picture: byKey[k]?.picture ?? null, color: byKey[k]?.color, ready: mg.ready.includes(k) }))}
      />
    );
  } else
    screen = (
      <MomentFrame label="The Library" dim>
        {/* During a minigame the header is a slim bar, so the minigame gets the screen, as in Quest. */}
        <div className={cn('absolute inset-0 z-10 flex flex-col', playing ? 'px-[1.6rem] pt-[1rem] pb-[1rem]' : 'px-[3rem] pt-[2.2rem] pb-[2rem]')}>
          <header className="flex items-start gap-[2rem]">
            {practice && <TvPracticeBanner name={mg!.name} className="h-[3.4rem] flex-1 self-center" />}
            <div className={cn('quest-title-in min-w-0 flex-1', practice && 'hidden')}>
              <h2 className={cn('font-heading flex items-center gap-[1.2rem] leading-none font-bold whitespace-nowrap text-white [text-shadow:0_0.3rem_0_rgb(20_10_50/0.5)]', playing ? 'text-[2.6rem]' : 'text-[4.6rem]')}>
                <BookOpen className={cn('shrink-0 text-[#ffd36a]', playing ? 'size-[2.6rem]' : 'size-[4.4rem]')} aria-hidden /> The Library
                {playing && <span className="truncate text-white/80">· {playing.name}</span>}
              </h2>
              {v.phase !== 'minigame' && <p className="mt-[0.7rem] truncate text-[1.8rem] leading-snug text-white/85">Study up. Nothing counts here.</p>}
            </div>
            {/* The room's code is in the corner (`tools`), as on every TV screen: once is enough. */}
            <div className="shrink-0 self-start">{tools}</div>
          </header>
          {playing ? (
            <div className="quest-card relative mt-[0.8rem] min-h-0 flex-1 overflow-hidden rounded-[2rem] bg-slate-950/92 text-white">
              <MinigameTv id={playing.id} view={playing.view} people={byKey} players={playing.players} you={null} send={() => {}} run={run} stream={stream} disabled colors={Object.fromEntries(playing.players.map((k) => [k, byKey[k]?.color ?? colorFor(null).hex]))} />
            </div>
          ) : (v.phase === 'results' || v.phase === 'practiced') && v.last ? (
            <TvResults v={v} />
          ) : v.phase === 'over' ? (
            <p className="m-auto text-[3rem] text-white/85">Everyone has left The Library.</p>
          ) : (
            <TvLineup v={v} />
          )}
        </div>
      </MomentFrame>
    );

  return (
    <main className="quest-tv relative h-svh w-full overflow-hidden text-white">
      <MomentScene.Provider value={v.map}>{screen}</MomentScene.Provider>
      {!connected && (
        <p className="absolute bottom-4 left-4 z-30 flex items-center gap-2 rounded-full bg-black/50 px-4 py-2 text-lg">
          <WifiOff className="size-5" /> Reconnecting…
        </p>
      )}
    </main>
  );
}

/** The TV while the host picks: every minigame, greyed where it doesn't fit, and who's here. */
function TvLineup({ v }: { v: QuestView }) {
  const people = here(v);
  return (
    <>
      {/* Three rows, however many minigames there are. */}
      <ul className="mt-[1.4rem] grid min-h-0 flex-1 grid-rows-3 gap-[1rem]" style={{ gridTemplateColumns: `repeat(${Math.ceil(MINIGAME_IDS.length / 3)}, minmax(0, 1fr))` }} aria-label="Minigames">
        {LIBRARY_ORDER.map((id) => {
          const Icon = minigameIcon(id);
          const why = libraryFit(id, people.length);
          return (
            <li key={id} className={cn('flex min-h-0 flex-col items-center justify-center gap-[0.45rem] overflow-hidden rounded-[1.4rem] bg-[#1b0f36]/70 px-[0.6rem] py-[0.4rem] text-center ring-1 ring-white/15', why && 'opacity-45')}>
              <span className={cn('flex size-[4.8rem] shrink-0 items-center justify-center rounded-[1.2rem] bg-[linear-gradient(160deg,#ffe08a,#f2963a_60%,#cf4a2c)] text-[#2b1546] ring-[0.25rem] ring-white/85', why && 'grayscale')}>
                {/* Sized itself, not its svgs: an icon made of several (Copycat, the hands, Waddles) stays in its square. */}
                <Icon className="size-[3.4rem]" />
              </span>
              <span className={cn('font-heading shrink-0 text-[1.3rem] leading-[1.15] font-bold text-balance', why ? 'line-clamp-1' : 'line-clamp-2')}>{MINIGAMES[id].name}</span>
              {why && <span className="line-clamp-1 shrink-0 text-[1.05rem] leading-tight text-white/85">{shortWhy(id)}</span>}
            </li>
          );
        })}
      </ul>
      <footer className="mt-[1.4rem] flex items-center justify-between gap-[2rem]">
        <ul className="flex min-w-0 flex-wrap items-center gap-[1.2rem]" aria-label="Here now">
          {/* Past 5, just their faces, so it stays one line. */}
          {people.map((q) =>
            people.length > 5 ? (
              <li key={q.key} title={q.name}>
                <Portrait name={q.name} picture={q.picture} color={q.color} className="size-[3.8rem]" />
                <span className="sr-only">{q.name}</span>
              </li>
            ) : (
              <li key={q.key} className="flex items-center gap-[0.6rem] rounded-full bg-[#1b0f36]/70 py-[0.3rem] pr-[1.2rem] pl-[0.3rem] text-[1.6rem] ring-1 ring-white/15">
                <Portrait name={q.name} picture={q.picture} color={q.color} className="size-[3.6rem]" />
                {q.name}
              </li>
            ),
          )}
        </ul>
      </footer>
    </>
  );
}

/** Why a minigame doesn't fit, in a TV tile's one line. */
function shortWhy(id: MinigameId) {
  const { min, max } = MINIGAMES[id].players;
  if (MINIGAMES[id].sides) return `Needs ${min} or more`;
  return onlyDuel(id) ? 'A duel: needs 2' : `${min}–${max} players`;
}

/** The TV after a minigame that doesn't count (The Library's, or a practice run in full Quest): its places. It doesn't say what the host does next. */
export function TvResults({ v, className }: { v: QuestView; className?: string }) {
  const last = v.last!;
  const Icon = minigameIcon(last.id);
  const color = (k: string) => here(v).find((q) => q.key === k)?.color;
  let place = 1;
  const rows = last.places.flatMap((tie) => {
    const at = place;
    place += tie.length;
    return tie.map((q) => ({ ...q, at }));
  });
  const two = rows.length > 5;
  // Full Quest's teams can be 24 people: smaller rows in three columns.
  const many = rows.length > 10;
  return (
    <div className={cn('quest-card mx-auto mt-[1.6rem] flex min-h-0 w-full max-w-[90rem] flex-1 flex-col rounded-[2rem] bg-[#1b0f36]/80 px-[3rem] py-[2rem] ring-1 ring-white/20', className)}>
      <p className="font-heading flex items-center gap-[1.4rem] text-[3rem] leading-none font-bold">
        <span className="quest-icon-tile flex size-[4.2rem] items-center justify-center rounded-[1.1rem]">
          <Icon className="size-[3rem]" />
        </span>
        {last.name}
        {last.sides && <span className="ml-auto text-[2.4rem] text-[#ffd36a]">{wonLine(last)}</span>}
      </p>
      <ol className={cn('mt-[1.6rem] grid min-h-0 flex-1 content-start', many ? 'grid-cols-3 gap-[0.6rem]' : 'gap-[0.8rem]', two && !many && 'grid-cols-2')}>
        {rows.map((q) => (
          <li key={q.key} className={cn('flex items-center gap-[1.2rem] rounded-[1.4rem]', many ? 'px-[0.9rem] py-[0.3rem] text-[1.5rem]' : 'px-[1.4rem] py-[0.5rem] text-[2rem]', q.at === 1 ? 'bg-[#ffd36a]/25 font-bold' : 'bg-white/8')}>
            <span className={cn('tabular-nums', many ? 'w-[3.2rem]' : 'w-[4.5rem]')}>{ordinal(q.at)}</span>
            <Portrait name={q.name} picture={q.picture} color={color(q.key)} className={many ? 'size-[2.6rem] [--ring:0.18rem]' : 'size-[3.4rem]'} />
            <span className="min-w-0 flex-1 truncate">{q.name}</span>
            {last.sides && !many && <span className="shrink-0 text-[1.5rem] font-normal text-white/75">{roleOf(last, q.key)}</span>}
            {q.at === 1 && <Trophy className="size-[2.6rem] text-[#ffd36a]" aria-hidden />}
          </li>
        ))}
      </ol>
      <p className="mt-[1rem] text-center text-[1.7rem] text-white/80">Just for practice: nothing counts.</p>
    </div>
  );
}
