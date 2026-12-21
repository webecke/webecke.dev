/**
 * TV mode's big moments: each time the game moves on (roles dealt, night falls, dawn, the
 * vote, the Hunter's shot, the Mayor standing up, the end), the whole screen shows what
 * just happened for 5 to 10 seconds, as a transition: who died and how, who the Doctor
 * saved, then everyone who's dead so far. It's green when it's good news for the town (a
 * save, a quiet night, a killer gone, the town wins), red when it's bad (anyone else dies,
 * the town loses), and gold when it's neither (night falls, nobody voted out). A tap, a
 * click or Escape closes it early. It shows only what the TV already has, which is only
 * what the whole room may know.
 *
 * Only what's new is shown: the items in this batch of news that weren't in the last one
 * (the Mayor standing up mid-day doesn't replay the dawn). Moments that come close
 * together wait their turn, so a death before the Hunter's shot isn't cut short.
 */
import { Button, cn } from '@webecke/ui';
import { Crosshair, DoorOpen, Gavel, Landmark, Moon, ShieldCheck, Skull, Sun, Trophy, Wine, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { DeathCause, GameView, NewsItem, PlayerView } from '../../../shared/mafia/online';
import { RoleBadge, TeamBadge } from './art';
import { Face } from './parts';
import { WINNER_WORDS, listNames, newsLine, whoTheyWere } from './words';

export interface Moment {
  id: number;
  /** The game as it was when the moment happened. */
  g: GameView;
  /** What's new in this batch of news. */
  fresh: NewsItem[];
}

type Died = Extract<NewsItem, { k: 'died' }>;
const isDied = (n: NewsItem): n is Died => n.k === 'died';

/** The moments to show, one at a time: the first, and how to move on to the next. */
export function useMoments(g: GameView | null): {
  moment: Moment | null;
  next: () => void;
} {
  const last = useRef<GameView | null>(null);
  const count = useRef(0);
  const [queue, setQueue] = useState<Moment[]>([]);
  useEffect(() => {
    if (!g) return;
    const prev = last.current;
    last.current = g;
    // Nothing on first sight: the screen already shows where the game is.
    if (!prev || (prev.newsId === g.newsId && prev.phase === g.phase)) return;
    if (g.phase === 'lobby') return setQueue([]);
    const sameGame = prev.round === g.round && prev.phase !== 'lobby';
    const seen = new Set(sameGame ? prev.news.map((n) => JSON.stringify(n)) : []);
    const fresh = g.news.filter((n) => !seen.has(JSON.stringify(n)));
    if (!fresh.length && prev.phase === g.phase) return;
    const id = ++count.current;
    // Keep it from piling up if the TV was asleep through a lot.
    setQueue((q) => [...q, { id, g, fresh }].slice(-4));
  }, [g]);
  const next = useCallback(() => setQueue((q) => q.slice(1)), []);
  return { moment: queue[0] ?? null, next };
}

/** How long a moment stays up: a few seconds, a little longer when more happened. */
function durationOf({ g, fresh }: Moment): number {
  if (g.phase === 'roles') return 5000;
  const people = fresh.filter((n) => n.k === 'died' || n.k === 'survived').length;
  const ms = 6000 + Math.max(0, people - 1) * 2000 + (fresh.some((n) => n.k === 'drink') ? 1000 : 0) + (g.phase === 'over' ? 3000 : 0);
  return Math.min(ms, 10000);
}

/** Good news for the town is green, bad news red; gold only for what's neither (night falls). */
type Tone = 'good' | 'bad' | 'calm';

/** A death is good news only when everyone who died is known to be a killer. */
const deathTone = (deaths: Died[]): Tone => (deaths.every((d) => d.team === 'mafia' || d.role === 'killer') ? 'good' : 'bad');

/** The moment's headline: a small line above, a big one, and its color. */
function headline({ g, fresh }: Moment, name: (key: string) => string): { kicker: string; title: string; tone: Tone } {
  const has = (k: NewsItem['k']) => fresh.some((n) => n.k === k);
  const deaths = fresh.filter(isDied);
  const by = (how: DeathCause) => deaths.filter((d) => d.how === how);
  if (g.phase === 'over') {
    const w = WINNER_WORDS[g.winner!.side];
    return { kicker: 'Game over', title: w.title, tone: g.winner!.side === 'town' ? 'good' : 'bad' };
  }
  if (g.phase === 'cancelled')
    return {
      kicker: 'Game over',
      title: `${g.hostName} ended the game`,
      tone: 'calm',
    };
  if (g.phase === 'roles')
    return {
      kicker: g.round > 1 ? `Game ${g.round}` : 'A new game',
      title: 'The roles are dealt',
      tone: 'calm',
    };
  if (g.phase === 'hunter') {
    const aim = fresh.find((n): n is Extract<NewsItem, { k: 'aim' }> => n.k === 'aim');
    return {
      kicker: has('dawn') ? `Dawn · day ${g.day}` : 'The town has voted',
      title: `${aim ? name(aim.who) : 'The Hunter'} takes aim…`,
      tone: 'bad',
    };
  }
  if (has('dawn')) {
    const night = by('night').length;
    return {
      kicker: `Dawn · day ${g.day}`,
      title: night ? (night === 1 ? 'Dead by morning' : `${night} dead by morning`) : has('survived') ? 'Saved in the night' : 'A quiet night',
      tone: night ? deathTone(by('night')) : 'good',
    };
  }
  if (by('hunter').length)
    return {
      kicker: 'The Hunter’s last shot',
      title: 'The Hunter fires',
      tone: deathTone(by('hunter')),
    };
  if (has('held'))
    return {
      kicker: 'The Hunter’s last shot',
      title: 'The Hunter holds their fire',
      tone: 'good',
    };
  if (by('vote').length)
    return {
      kicker: 'The town has voted',
      title: 'Run out of town',
      tone: deathTone(by('vote')),
    };
  if (has('spared'))
    return {
      kicker: 'The town has voted',
      title: 'Nobody leaves town',
      tone: 'calm',
    };
  if (has('mayor'))
    return {
      kicker: `Day ${g.day}`,
      title: 'The Mayor stands up',
      tone: 'good',
    };
  if (by('left').length)
    return {
      kicker: g.phase === 'night' ? `Night ${g.day}` : `Day ${g.day}`,
      title: `${listNames(by('left').map((d) => name(d.who)))} left town`,
      tone: 'calm',
    };
  if (g.phase === 'night') return { kicker: `Night ${g.day}`, title: 'Night falls', tone: 'calm' };
  return { kicker: `Day ${g.day}`, title: 'The sun rises', tone: 'calm' };
}

/** What to do now, under the news. */
function nextStep(g: GameView): string | null {
  switch (g.phase) {
    case 'roles':
      return 'Look at your own phone, and don’t let anyone see it.';
    case 'night':
      return `Night ${g.day} falls. Close your eyes… and make your move on your phone.`;
    case 'day':
      return 'Talk it over. Then vote on your phone.';
    case 'hunter':
      return 'Everyone hold very still.';
    case 'over':
      return WINNER_WORDS[g.winner!.side].line;
    default:
      return null;
  }
}

const TONES: Record<Tone, string> = {
  bad: 'var(--mafia)',
  good: 'var(--town)',
  calm: 'var(--gold)',
};
const DEATH_ICONS: Record<DeathCause, typeof Skull> = {
  night: Skull,
  vote: Gavel,
  hunter: Crosshair,
  left: DoorOpen,
};

/** The full-screen card for the moment in front, if there is one. */
export function Curtain({ moment, next }: { moment: Moment | null; next: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!moment) return;
    const t = setTimeout(next, durationOf(moment));
    const key = (e: KeyboardEvent) => e.key === 'Escape' && next();
    window.addEventListener('keydown', key);
    close.current?.focus({ preventScroll: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', key);
    };
  }, [moment, next]);
  if (!moment) return null;

  const { g, fresh } = moment;
  const byKey = new Map(g.players.map((p) => [p.key, p]));
  const name = (key: string) => byKey.get(key)?.name ?? 'Someone';
  const head = headline(moment, name);
  const deaths = fresh.filter(isDied);
  const saved = fresh.flatMap((n) => (n.k === 'survived' ? (n.who ?? []) : []));
  const drink = fresh.find((n) => n.k === 'drink');
  const lines = fresh.filter((n) => n.k === 'spared' || n.k === 'mayor' || n.k === 'held' || (n.k === 'survived' && !n.who?.length));
  const dead = g.players.filter((p) => !p.alive && p.died).sort((a, b) => a.died!.day - b.died!.day);
  const alive = g.players.length - dead.length;
  const step = nextStep(g);
  const winners = g.phase === 'over' ? g.players.filter((p) => g.winner!.keys.includes(p.key)) : [];

  return (
    <div
      key={moment.id}
      className="curtain fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center-safe gap-5 overflow-y-auto bg-black/90 p-6 text-center text-white backdrop-blur-md lg:gap-6 lg:p-10"
      style={
        {
          '--tone': TONES[head.tone],
          backgroundImage:
            'radial-gradient(70% 60% at 50% 40%, color-mix(in oklab, var(--tone) 38%, transparent), transparent 80%), linear-gradient(to top, color-mix(in oklab, var(--tone) 30%, transparent), transparent 45%)',
          boxShadow: 'inset 0 0 0 0.5rem var(--tone), inset 0 0 10rem color-mix(in oklab, var(--tone) 45%, transparent)',
          animationDuration: `${durationOf(moment)}ms`,
        } as CSSProperties
      }
      role="dialog"
      aria-modal="true"
      aria-label={head.title}
      onClick={next}
    >
      <Button
        ref={close}
        variant="ghost"
        size="icon"
        className="absolute top-4 right-4 text-white hover:bg-white/10 hover:text-white"
        aria-label="Close"
        onClick={(e) => {
          // The backdrop's click would move on a second time.
          e.stopPropagation();
          next();
        }}
      >
        <X />
      </Button>

      <header className="reveal flex flex-col items-center gap-2">
        <p className="flex items-center gap-2 text-xl tracking-[0.2em] text-(--tone) uppercase lg:text-2xl">
          <KickerIcon g={g} fresh={fresh} />
          {head.kicker}
        </p>
        <h2 className="font-heading text-5xl font-bold italic drop-shadow-lg sm:text-6xl xl:text-7xl">{head.title}</h2>
      </header>

      {(deaths.length > 0 || saved.length > 0) && (
        <ul className="flex max-w-full flex-wrap items-start justify-center gap-6 lg:gap-10">
          {deaths.map((d, i) => (
            <Person key={d.who} p={byKey.get(d.who)} delay={0.15 + i * 0.25} tone={TONES[deathTone([d])]} icon={DEATH_ICONS[d.how]} line={newsLine(d, g, name)} wide={deaths.length + saved.length === 1}>
              {d.role ? (
                <RoleBadge role={d.role} className="px-4 py-1.5 text-xl [&>svg]:size-6" />
              ) : d.team ? (
                <TeamBadge team={d.team} className="px-4 py-1.5 text-xl" />
              ) : (
                <span className="text-xl text-white/70">{whoTheyWere(d, name(d.who))}</span>
              )}
            </Person>
          ))}
          {saved.map((key, i) => (
            <Person
              key={key}
              p={byKey.get(key)}
              delay={0.15 + (deaths.length + i) * 0.25}
              tone="var(--town)"
              icon={ShieldCheck}
              line={`The Doctor saved ${name(key)}.`}
              wide={deaths.length + saved.length === 1}
            />
          ))}
        </ul>
      )}

      {lines.map((n, i) => (
        <p key={i} className="reveal font-heading max-w-4xl text-3xl leading-snug lg:text-5xl" style={{ animationDelay: `${0.15 + i * 0.2}s` }}>
          {newsLine(n, g, name)}
        </p>
      ))}

      {drink && (
        <p className="reveal flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-lg text-white/85 lg:text-xl" style={{ animationDelay: '0.35s' }}>
          <Wine className="size-5 shrink-0 text-(--gold)" aria-hidden />
          {newsLine(drink, g, name)}
        </p>
      )}

      {winners.length > 0 && (
        <ul className="reveal flex max-w-5xl flex-wrap justify-center gap-4" style={{ animationDelay: '0.3s' }} aria-label="The winners">
          {winners.map((p) => (
            <li key={p.key} className="flex flex-col items-center gap-1">
              <Face p={p} className="size-20 lg:size-24" />
              <span className="text-xl font-semibold">{p.name}</span>
            </li>
          ))}
        </ul>
      )}

      {step && (
        <p className="reveal max-w-4xl text-xl text-white/80 lg:text-2xl" style={{ animationDelay: '0.4s' }}>
          {step}
        </p>
      )}

      {g.phase !== 'roles' && g.phase !== 'over' && (
        <footer className="reveal flex max-w-full flex-col items-center gap-3 border-t border-white/15 pt-5" style={{ animationDelay: '0.5s' }}>
          <p className="text-lg text-white/70 lg:text-xl">
            {alive} alive · {dead.length ? `${dead.length} dead` : 'nobody dead yet'}
          </p>
          {dead.length > 0 && (
            <ul className="flex max-w-6xl flex-wrap justify-center gap-x-5 gap-y-3" aria-label="The dead">
              {dead.map((p) => (
                <li key={p.key} className="flex flex-col items-center gap-1">
                  <Face p={p} className="size-12 lg:size-14" />
                  <span className="text-base text-white/70 line-through decoration-2 lg:text-lg">{p.name}</span>
                  {p.role ? <RoleBadge role={p.role} /> : p.team ? <TeamBadge team={p.team} /> : null}
                </li>
              ))}
            </ul>
          )}
        </footer>
      )}

      {/* How long until it goes. */}
      <span className="curtain-drain absolute inset-x-0 bottom-0 h-1.5 bg-(--tone)" style={{ animationDuration: `${durationOf(moment)}ms` }} aria-hidden />
    </div>
  );
}

function KickerIcon({ g, fresh }: Pick<Moment, 'g' | 'fresh'>) {
  const cls = 'size-6 lg:size-7';
  if (g.phase === 'over') return <Trophy className={cls} aria-hidden />;
  if (fresh.some((n) => n.k === 'dawn')) return <Sun className={cls} aria-hidden />;
  if (fresh.some((n) => n.k === 'mayor')) return <Landmark className={cls} aria-hidden />;
  if (g.phase === 'night' || g.phase === 'roles') return <Moon className={cls} aria-hidden />;
  return null;
}

/** One person the moment is about: their face, big, and what happened to them. */
function Person({
  p,
  delay,
  tone,
  icon: Icon,
  line,
  wide,
  children,
}: {
  p: PlayerView | undefined;
  delay: number;
  tone: string;
  icon: typeof Skull;
  line: string;
  wide: boolean;
  children?: ReactNode;
}) {
  return (
    <li className={cn('jolt flex flex-col items-center gap-3', wide ? 'max-w-4xl' : 'w-72 lg:w-80')} style={{ animationDelay: `${delay}s`, '--tone': tone } as CSSProperties}>
      <span className="relative">
        {p && <Face p={{ ...p, alive: true }} className={cn('rounded-full ring-4 ring-(--tone)', wide ? 'size-32 lg:size-36' : 'size-24 lg:size-28')} />}
        <span className="absolute -right-2 -bottom-2 flex size-12 items-center justify-center rounded-full bg-(--tone) text-black">
          <Icon className="size-7" aria-hidden />
        </span>
      </span>
      <span className={cn('font-heading leading-snug font-bold', wide ? 'text-3xl lg:text-4xl' : 'text-2xl lg:text-3xl')}>{line}</span>
      {children}
    </li>
  );
}
