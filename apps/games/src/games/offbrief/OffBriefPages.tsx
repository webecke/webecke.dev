/**
 * Off Brief's pages (docs/offbrief.md). It's played only in a Webecke Party room, so:
 *
 * - /offbrief   how to play, and Start a party (it loads lazily, from src/App.tsx).
 * - In a room:  its banner, settings and phone screens here, its TV in OffBriefTv.tsx.
 *
 * A phone shows what to do now: draw your client's ad, make up a brief for each of the
 * others, vote, and see the truth with everyone else. It shows each ad too, so it plays
 * without a TV.
 */
import { Avatar, Button, ButtonLink, Container, Input, cn } from '@webecke/ui';
import { ArrowLeft, ArrowRight, Ban, Check, DollarSign, Megaphone, OctagonX, PartyPopper, RefreshCw, Send as SendIcon, Trophy, Undo2, Users, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  PACE_MS,
  PACES,
  PAY,
  PITCH_MAX,
  PLAY_MS,
  REVEAL_MS,
  payRate,
  quarterName,
  tidyPitch,
  type AdView,
  type ClientMessage,
  type GameView,
  type OptionView,
  type Pace,
  type PlayerView,
  type Settings,
} from '../../../shared/offbrief/online';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { isDrawn, type Sketch } from '../../../shared/sketch';
import { placesOf } from '../../party/beats';
import { screenNow } from '../../party/clock';
import type { StreamPort } from '../../party/stream';
import { trackPlay } from '../../plays';
import { Link } from '../../router';
import { SketchPad } from '../../sketch/SketchPad';
import { SketchView } from '../../sketch/SketchView';
import { Billboard } from './art';
import { Clock, Working, dollars, placeOf, ranked, settled, useReveal, useTimeLeft, winnerLine } from './parts';

type Send = (m: RoomMessage) => void;
type Act = (m: ClientMessage) => void;

// ---------- Pieces ----------

function Panel({ title, icon, children, className }: { title?: ReactNode; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('bg-card shadow-card flex flex-col gap-3 rounded-xl border p-4 sm:p-5', className)}>
      {title && (
        <h3 className="font-heading flex items-center gap-2 text-lg font-bold">
          {icon}
          {title}
        </h3>
      )}
      {children}
    </section>
  );
}

/** Off Brief's banner: its own page, and a Webecke Party room asking who's in. */
export function OffBriefBanner({ tv = false, children }: { tv?: boolean; children?: ReactNode }) {
  return (
    <div className={cn('ob-city ob-city-low overflow-hidden', tv ? 'rounded-[2rem]' : 'rounded-2xl')}>
      <div className={cn('grid items-center', tv ? 'grid-cols-[1fr_20rem] gap-8 p-10 pb-0' : 'gap-x-4 p-5 pb-0 sm:grid-cols-[1fr_15rem] sm:p-8 sm:pb-0')}>
        <div className={cn('flex min-w-0 flex-col gap-2', tv ? 'pb-20' : 'pb-3 sm:pb-16')}>
          <h1 className={cn('font-heading leading-none font-black', tv ? 'text-8xl' : 'text-4xl sm:text-6xl')}>Off Brief</h1>
          <p className={cn('max-w-xl opacity-90', tv ? 'text-3xl' : 'sm:text-lg')}>{children ?? 'Draw the ad, fake the brief.'}</p>
        </div>
        <Billboard className={cn('self-end', tv ? 'w-full' : 'w-40 justify-self-end sm:w-full')} />
      </div>
    </div>
  );
}

// ---------- /offbrief ----------

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-1">
      <span className="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-full text-sm font-semibold">{n}</span>
      <span className="font-bold">{title}</span>
      <span className="text-muted-foreground text-sm">{children}</span>
    </li>
  );
}

function PayRow({ children, n }: { children: ReactNode; n: number }) {
  return (
    <li className="bg-muted/60 rounded-lg px-3 py-2">
      <span className="text-xl font-bold tabular-nums">{dollars(n)}</span>
      <span className="text-muted-foreground block text-sm">{children}</span>
    </li>
  );
}

export function OffBriefHome() {
  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link
          href="/"
          aria-label="All games"
          className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">Off Brief</h2>
      </div>
      <OffBriefBanner>
        You work at an ad agency with ridiculous clients. Draw their ads, then bluff about what they asked for. {MIN_PLAYERS} to {MAX_PLAYERS} players, each on their own phone, best with a TV.
      </OffBriefBanner>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel title="How it plays" icon={<Megaphone className="text-primary size-5" />}>
          <ol className="grid gap-4 sm:grid-cols-2">
            <Step n={1} title="Draw the ad">
              Your phone shows a secret brief, like “Umbrellas for fish”. Draw an ad for it. No words.
            </Step>
            <Step n={2} title="Fake the brief">
              The ads go up on the TV one at a time. Make up what the client asked for, and make it sound real.
            </Step>
            <Step n={3} title="Find the real one">
              Everyone but the artist votes for the brief they think is real.
            </Step>
            <Step n={4} title="Get paid">
              The truth comes out, and the money goes to whoever saw through it, and whoever fooled the room.
            </Step>
          </ol>
        </Panel>
        <Panel title="Play it" icon={<PartyPopper className="text-primary size-5" />}>
          <p className="text-muted-foreground">Off Brief is played in a Webecke Party. Start one, get everyone in with the code, and pick Off Brief from the shelf.</p>
          <ButtonLink href="/party" size="lg">
            Start a party <ArrowRight />
          </ButtonLink>
        </Panel>
      </div>
      <Panel title="What it pays" icon={<DollarSign className="text-primary size-5" />}>
        <ul className="grid gap-2 sm:grid-cols-3">
          <PayRow n={PAY.found}>You found the real brief</PayRow>
          <PayRow n={PAY.fooled}>For each person who fell for yours</PayRow>
          <PayRow n={PAY.clear}>For each person who understood your ad</PayRow>
        </ul>
        <p className="text-muted-foreground text-sm">With two quarters, the second pays double. The most money at the end gets the corner office, and a tie shares it.</p>
      </Panel>
    </Container>
  );
}

// ---------- Settings ----------

const PACE_NAMES: Record<Pace, string> = { relaxed: 'Relaxed', normal: 'Normal', quick: 'Quick' };

function Segmented<T extends string | number>({ label, value, options, onChange, disabled }: { label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label={label}>
      {options.map((o) => (
        <Button key={o.value} className="min-w-0 flex-1 px-2" disabled={disabled} variant={value === o.value ? 'default' : 'ghost'} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </Button>
      ))}
    </div>
  );
}

export function OffBriefSettings({ settings, players, onChange, disabled }: { settings: Settings; players: number; onChange: (s: Settings) => void; disabled?: boolean }) {
  const ms = PACE_MS[settings.pace];
  const ads = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, players));
  const minutes = Math.round((settings.quarters * (ms.draw + ads * (ms.pitch + ms.vote + REVEAL_MS))) / 60_000);
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Quarters</span>
        <Segmented
          label="Quarters"
          value={settings.quarters}
          options={[
            { value: 1, label: '1' },
            { value: 2, label: '2' },
          ]}
          onChange={(quarters) => onChange({ ...settings, quarters })}
          disabled={disabled}
        />
        <span className="text-muted-foreground text-sm">
          Everyone draws one ad a quarter. Up to {minutes} minutes with {ads} players.
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Pace</span>
        <Segmented label="Pace" value={settings.pace} options={PACES.map((p) => ({ value: p, label: PACE_NAMES[p] }))} onChange={(pace) => onChange({ ...settings, pace })} disabled={disabled} />
        <span className="text-muted-foreground text-sm">
          {ms.draw / 1000} seconds to draw, {ms.pitch / 1000} to make up a brief, {ms.vote / 1000} to vote.
        </span>
      </div>
    </>
  );
}

// ---------- On a phone ----------

export function OffBriefPhone({ g, room, send, stream, disabled }: { g: GameView; room: RoomView; send: Send; stream: StreamPort; disabled: boolean }) {
  const left = useTimeLeft(g);
  const { shown, out } = useReveal(g, left);
  const act: Act = (m) => send({ t: 'act', m });
  // The room page counts this play too, with the same key, so it's counted once.
  const game = room.activity?.game;
  useEffect(() => {
    if (g.playing && game) trackPlay('offbrief', `party:${room.code}:${game}`);
  }, [g.playing, room.code, game]);
  const ad = g.ad;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-3">
        {g.phase !== 'over' && !(g.phase === 'draw' && g.mine && !g.mine.sent) && (
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 font-semibold">
              <span className="ob-stamp">{quarterName(g.quarter, g.quarters)}</span>
              {ad && `Ad ${ad.n} of ${ad.of}`}
              {payRate(g.quarter, g.quarters) > 1 && <span className="text-muted-foreground text-sm">Double pay</span>}
            </p>
            {g.phase !== 'reveal' && <Clock left={left} />}
          </div>
        )}
        {g.phase === 'draw' &&
          (g.mine && !g.mine.sent ? (
            <Draw key={`${g.quarter}:${g.mine.brief}`} mine={g.mine} left={left} host={g.host} act={act} stream={stream} disabled={disabled} />
          ) : (
            <Panel title={g.mine ? 'Your ad is in' : 'The agency is drawing'} icon={g.mine && <Check className="text-primary size-5" />}>
              {g.mine ? (
                <>
                  <SketchView sketch={g.mine.sketch} label="Your ad" className="max-w-60 self-center border" />
                  <p className="text-muted-foreground">For “{g.mine.brief}”. Don’t tell anyone.</p>
                </>
              ) : (
                <p className="text-muted-foreground">You’ll vote on the ads with the audience.</p>
              )}
              <Working g={g} />
            </Panel>
          ))}
        {ad && (
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <figure className={cn('mx-auto flex w-full flex-col gap-2 sm:max-w-none', room.tvs > 0 ? 'max-w-40' : 'max-w-64')}>
              <div className="ob-frame">
                <SketchView key={`${g.quarter}:${ad.n}`} sketch={ad.sketch} label={`${ad.artist.name}’s ad`} playMs={PLAY_MS} now={screenNow} className="rounded-none" />
              </div>
              <figcaption className="flex items-center justify-center gap-2 text-sm font-semibold">
                <Avatar name={ad.artist.name} src={ad.artist.picture} className="size-6" /> {ad.yours ? 'Your ad' : `An ad by ${ad.artist.name}`}
              </figcaption>
            </figure>
            <div className="flex min-w-0 flex-col gap-3">
              {g.phase === 'pitch' && <Pitch key={ad.n} g={g} ad={ad} act={act} disabled={disabled} />}
              {ad.options && <Options g={g} ad={ad} room={room} act={act} shown={shown} out={out} disabled={disabled} />}
              {g.host && (
                <div className="flex flex-wrap gap-2">
                  {g.phase === 'reveal' && (
                    <Button size="lg" onClick={() => act({ t: 'next' })} disabled={disabled}>
                      Next <ArrowRight />
                    </Button>
                  )}
                  {g.phase !== 'reveal' && <SureButton icon={<Ban />} label="Pull this ad" sure="Tap again to pull it" onSure={() => act({ t: 'pull' })} disabled={disabled} />}
                </div>
              )}
            </div>
          </div>
        )}
        {g.phase === 'report' && (
          <Panel title="Quarterly report" icon={<Trophy className="text-primary size-5" />}>
            <p>{quarterName(g.quarter + 1, g.quarters)} is next. New clients, and everything pays double.</p>
            {g.host && (
              <Button size="lg" className="self-start" onClick={() => act({ t: 'next' })} disabled={disabled}>
                Start {quarterName(g.quarter + 1, g.quarters)} <ArrowRight />
              </Button>
            )}
          </Panel>
        )}
        {g.phase === 'over' && <Over g={g} you={room.you} />}
      </div>
      <aside className="flex flex-col gap-4">
        <Panel title={g.phase === 'over' ? 'Final billings' : 'Billings'} icon={<Users className="text-primary size-5" />}>
          <ScoreList players={settled(g, out)} you={room.you} />
        </Panel>
        {g.host && g.phase !== 'over' && <SureButton icon={<OctagonX />} label="End the game" sure="Tap again to end it" onSure={() => send({ t: 'end' })} disabled={disabled} />}
      </aside>
    </div>
  );
}

function SureButton({ icon, label, sure, onSure, disabled }: { icon: ReactNode; label: string; sure: string; onSure: () => void; disabled: boolean }) {
  const [asked, setAsked] = useState(false);
  return (
    <Button
      variant={asked ? 'destructive' : 'outline'}
      onClick={() => {
        if (asked) onSure();
        setAsked(!asked);
      }}
      onBlur={() => setAsked(false)}
      disabled={disabled}
      className="self-start"
    >
      {icon} {asked ? sure : label}
    </Button>
  );
}

/** How often the pad is sent while you draw, so a phone that dies still has an ad. */
const DRAFT_MS = 3000;

function Draw({ mine, left, host, act, stream, disabled }: { mine: NonNullable<GameView['mine']>; left: number | null; host: boolean; act: Act; stream: StreamPort; disabled: boolean }) {
  const timeUp = left === 0;
  // The whole pad on screen at once, under the header, however far down the page it is.
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, which React would take for a cleanup.
    void top.current?.scrollIntoView({ block: 'start' });
  }, []);
  const [sketch, setSketch] = useState<Sketch>(mine.sketch);
  const latest = useRef(sketch);
  latest.current = sketch;
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(waiting.current), []);
  const change = (s: Sketch) => {
    setSketch(s);
    waiting.current ??= setTimeout(() => {
      waiting.current = undefined;
      stream.send(latest.current);
    }, DRAFT_MS);
  };
  // Time's up: what's on the pad goes as it is.
  const sent = useRef(false);
  useEffect(() => {
    if (!timeUp || sent.current || disabled) return;
    sent.current = true;
    act({ t: 'draw', sketch: latest.current });
  });
  return (
    <div ref={top} className={cn('ob-draw mx-auto flex w-full max-w-md flex-col gap-2', host && 'ob-draw-host')}>
      <div className="ob-brief">
        <span className="flex items-center justify-between text-sm font-semibold">
          Your client wants an ad for <Clock left={left} />
        </span>
        <strong className="font-heading text-xl leading-tight font-black text-balance">{mine.brief}</strong>
      </div>
      <SketchPad value={sketch} onChange={change} disabled={disabled || timeUp} label="Your ad" />
      <div className="flex items-center justify-between gap-2">
        {mine.canSwap ? (
          <SureButton icon={<RefreshCw />} label="Drop client" sure="Start over?" onSure={() => act({ t: 'swap' })} disabled={disabled || timeUp} />
        ) : (
          <span className="text-muted-foreground text-sm">No words!</span>
        )}
        <Button size="lg" onClick={() => act({ t: 'draw', sketch })} disabled={disabled || timeUp || !isDrawn(sketch)}>
          <SendIcon /> Send it
        </Button>
      </div>
    </div>
  );
}

function Pitch({ g, ad, act, disabled }: { g: GameView; ad: AdView; act: Act; disabled: boolean }) {
  const [text, setText] = useState('');
  const left = PITCH_MAX - [...text].length;
  const ok = tidyPitch(text).length > 0;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ok && !disabled) act({ t: 'pitch', text });
  };
  if (!g.playing || ad.yours || ad.yourPitch)
    return (
      <Panel>
        <p className="text-lg font-semibold">
          {ad.yourPitch ? `You said: “${ad.yourPitch}”` : ad.yours ? 'Your ad is up. Keep a straight face while everyone makes up a brief.' : 'Everyone’s making up a brief. Then you vote.'}
        </p>
        <Working g={g} skip={ad.artist.key} />
      </Panel>
    );
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor="ob-pitch" className="font-heading text-lg leading-tight font-bold">
        What did the client ask for? Make it sound real.
      </label>
      <Input
        id="ob-pitch"
        value={text}
        onChange={(e) => setText([...e.target.value].slice(0, PITCH_MAX).join(''))}
        placeholder="An ad for…"
        autoComplete="off"
        enterKeyHint="send"
        maxLength={PITCH_MAX * 2}
        className="h-12"
      />
      <div className="flex items-center justify-between gap-3">
        <span className={cn('text-muted-foreground text-sm tabular-nums', left <= 8 && 'text-destructive')}>{left} left</span>
        <Button type="submit" size="lg" disabled={!ok || disabled}>
          <SendIcon /> Send
        </Button>
      </div>
    </form>
  );
}

function Options({ g, ad, room, act, shown, out, disabled }: { g: GameView; ad: AdView; room: RoomView; act: Act; shown: (i: number) => boolean; out: boolean; disabled: boolean }) {
  const reveal = g.phase === 'reveal';
  const made = room.you ? (ad.earned?.[room.you] ?? 0) : 0;
  const line = reveal
    ? !out
      ? 'The results are in…'
      : g.playing
        ? made
          ? `You made ${dollars(made)}.`
          : 'Nothing for you on this one.'
        : 'That was the real brief.'
    : ad.yours
      ? 'Your ad. Everyone else is voting.'
      : !ad.canVote
        ? 'Watch the vote.'
        : ad.yourVote === null
          ? 'Which brief is real?'
          : 'Your vote is in. You can still change it.';
  return (
    <>
      <p className="font-heading text-lg font-bold" role="status">
        {line}
        {!reveal && <span className="text-muted-foreground text-sm font-normal"> {ad.voted} voted</span>}
      </p>
      <ul className="flex flex-col gap-2">
        {ad.options!.map((o) => (
          <li key={o.i} className="flex items-center gap-1">
            <PhoneOption
              o={o}
              room={room}
              shown={shown(o.i)}
              waiting={reveal && !shown(o.i)}
              chosen={ad.yourVote === o.i}
              onVote={ad.canVote && !o.mine && !o.struck ? () => act({ t: 'vote', i: o.i }) : undefined}
              disabled={disabled}
            />
            {g.host && !reveal && (
              <Button variant="ghost" size="icon" className="text-muted-foreground size-11 shrink-0" onClick={() => act({ t: 'strike', i: o.i, on: !o.struck })} disabled={disabled} aria-label={o.struck ? `Restore “${o.text}”` : `Strike “${o.text}”`}>
                {o.struck ? <Undo2 /> : <X />}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function PhoneOption({ o, room, shown, waiting, chosen, onVote, disabled }: { o: OptionView; room: RoomView; shown: boolean; waiting: boolean; chosen: boolean; onVote?: () => void; disabled: boolean }) {
  const names = (o.voters ?? []).flatMap((k) => room.seats.find((s) => s.key === k) ?? []).map((s) => (s.key === room.you ? 'you' : s.name));
  const body = (
    <>
      <span className="flex items-center gap-2">
        <span className={cn('min-w-0 flex-1 font-bold break-words', o.struck && 'line-through opacity-60')}>{o.text}</span>
        {o.mine && <span className="shrink-0 text-sm opacity-75">Yours</span>}
        {(chosen || (shown && o.real)) && <Check className="size-5 shrink-0" aria-label={shown && o.real ? 'The real brief' : 'Your vote'} />}
      </span>
      {shown && (
        <span className="block text-sm">
          {o.real ? 'The real brief' : o.by ? `Made up by ${o.by.key === room.you ? 'you' : o.by.name}` : 'The intern’s idea'}
          {names.length > 0 && ` · ${o.real ? 'Found by' : 'Fooled'} ${names.join(', ')}`}
        </span>
      )}
    </>
  );
  const look = cn('ob-card min-h-12 min-w-0 flex-1 text-left', chosen && !shown && 'ob-card-chosen', waiting && 'opacity-60', shown && (o.real ? 'ob-card-real' : 'ob-card-fake'));
  if (!onVote) return <div className={look}>{body}</div>;
  return (
    <button type="button" className={cn(look, 'focus-visible:ring-ring cursor-pointer focus-visible:ring-4 focus-visible:outline-none active:scale-[0.99]')} onClick={onVote} disabled={disabled} aria-pressed={chosen}>
      {body}
    </button>
  );
}

function ScoreList({ players, you }: { players: PlayerView[]; you: string | null }) {
  const list = ranked(players);
  return (
    <ol className="flex flex-col gap-2">
      {list.map((p) => (
        <li key={p.key} className={cn('flex min-h-12 items-center gap-3 rounded-lg px-3 py-1.5', placeOf(list, p) === 1 && p.score > 0 ? 'bg-highlight text-highlight-foreground' : 'bg-muted/60', p.gone && 'opacity-60')}>
          <span className="w-5 text-center font-bold">{placeOf(list, p)}</span>
          <Avatar name={p.name} src={p.picture} className="size-8" />
          <span className="min-w-0 flex-1 truncate font-semibold">
            {p.name}
            {p.key === you && <span className="font-normal opacity-70"> (you)</span>}
            {p.gone && <span className="font-normal opacity-70"> (left)</span>}
          </span>
          <span className="font-bold tabular-nums">{dollars(p.score)}</span>
        </li>
      ))}
    </ol>
  );
}

function Over({ g, you }: { g: GameView; you: string | null }) {
  return (
    <>
      <div className="ob-city ob-city-low rounded-xl p-6 pb-20 text-center">
        <p className="font-heading text-3xl font-black text-balance">{winnerLine(g, you)}</p>
      </div>
      {!!g.wall?.length && (
        <Panel title="The agency’s portfolio" icon={<Megaphone className="text-primary size-5" />}>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {g.wall.map((a, i) => (
              <li key={i} className="flex min-w-0 flex-col gap-1">
                <SketchView sketch={a.sketch} label={`${a.artist.name}’s ad for “${a.brief}”`} className="border" />
                <span className="leading-tight font-bold">{a.brief}</span>
                <span className="text-muted-foreground text-sm">
                  By {a.artist.key === you ? 'you' : a.artist.name} · {a.found === 0 ? 'nobody got it' : `${a.found} got it`}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

/** Who's in the finale: everyone still playing. Nobody wins a game that ended early, or where nobody made money. */
export function offBriefFinal(g: GameView) {
  const players = g.players.filter((p) => !p.gone);
  return { players, places: placesOf(players.map((p) => p.score)), crowned: !g.ended && players.some((p) => p.score > 0) };
}
