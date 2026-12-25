/**
 * The race kits' screens (shared/quest/kits/race.ts). A game brings only the thing you play
 * (`ScoreRun` for a score race, `PuzzlePlay` for a puzzle race), made from the seed so
 * everyone gets the same; the kit runs the countdown, the clock and the reports, and shows
 * the race.
 *
 * - **Phone:** the game, with the time left and your score, a 3, 2, 1 over it before GO,
 *   and your place once you're done.
 * - **TV:** everyone's faces in a race, bars growing as scores come in, reordering as the
 *   lead changes; then the winner crowned.
 */
import { Avatar, cn } from '@webecke/ui';
import { Check, Crown } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import type { RaceView } from '../../../../shared/quest/kits/race';
import { nameOf, type MinigameProps, type MinigameScreens } from '../minigames/types';

export interface ScoreRunProps {
  seed: number;
  /** Between GO and time's up (and not out yet). Before GO it shows, waiting. */
  playing: boolean;
  onScore(score: number): void;
  /** The run's over before time (out of hearts). */
  onOut(): void;
}

export interface PuzzlePlayProps {
  seed: number;
  playing: boolean;
  /** How far along, 0 to 1 (shown on the TV; never whether it's right). */
  onProgress(p: number): void;
  /** Solved, as far as this phone can tell: the server checks. */
  onSolve(answer: unknown): void;
}

/** How often a phone sends its score or progress while it changes. */
const REPORT_MS = 1_000;

/** GO and time's up on this phone's clock, from the last view. */
function useRaceClock(v: RaceView) {
  return useMemo(() => {
    const now = Date.now();
    // Once GO has gone, it's in the past: not "now", which the page's clock (up to a tick
    // behind) would read as still to come, stopping play for a moment at every new view.
    return { goAt: v.goIn > 0 ? now + v.goIn : 0, endAt: now + v.endsIn };
    // A new view brings fresh times; only they matter.
  }, [v]);
}

function useNow(on: boolean, every = 100) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [on, every]);
  return now;
}

/** Plays a race on a phone: sends what the game reports, now and then and once more at the end. */
function useRace(p: MinigameProps, kind: 'score' | 'puzzle') {
  const v = p.view as RaceView;
  const { goAt, endAt } = useRaceClock(v);
  const running = v.phase === 'count' || v.phase === 'play';
  const now = useNow(running);
  const [out, setOut] = useState(false);
  const value = useRef(0);
  const sent = useRef(-1);
  const send = useRef(p.send);
  send.current = p.send;
  const done = out || !!v.you?.finished || !running;
  const playing = !done && now >= goAt && now < endAt;
  const timeUp = running && now >= endAt;

  // Now and then while it changes…
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      if (value.current === sent.current) return;
      sent.current = value.current;
      send.current(kind === 'score' ? { t: 'score', score: value.current } : { t: 'progress', p: value.current });
    }, REPORT_MS);
    return () => clearInterval(id);
  }, [playing, kind]);

  // …and once more when time's up, for a score race.
  const finalSent = useRef(false);
  useEffect(() => {
    if (kind !== 'score' || finalSent.current || !(timeUp || out) || v.you?.finished) return;
    finalSent.current = true;
    send.current({ t: 'score', score: value.current, out: true });
  }, [kind, timeUp, out, v.you?.finished]);

  return {
    v,
    playing,
    done,
    secondsToGo: Math.max(0, Math.ceil((goAt - now) / 1000)),
    secondsLeft: Math.max(0, Math.ceil((endAt - now) / 1000)),
    kind,
    report: (n: number) => void (value.current = n),
    finish: () => setOut(true),
  };
}

export function scoreRaceScreens({ Run, unit = 'points' }: { Run: ComponentType<ScoreRunProps>; unit?: string }): MinigameScreens {
  function Phone(p: MinigameProps) {
    const r = useRace(p, 'score');
    const [score, setScore] = useState(0);
    if (!r.v.you) return <p className="text-muted-foreground text-center text-lg">Watch the TV!</p>;
    return (
      <div className="flex flex-col gap-3">
        <Bar left={r.v.phase === 'count' ? `GO in ${r.secondsToGo}` : `${r.secondsLeft}s left`} right={`${score} ${unit}`} />
        <div className="relative">
          <Run
            seed={r.v.seed}
            playing={r.playing}
            onScore={(s) => {
              r.report(s);
              setScore(s);
            }}
            onOut={r.finish}
          />
          <Cover r={r} done={`${score} ${unit}`} p={p} />
        </div>
      </div>
    );
  }
  return { Phone, Tv: (p) => <RaceTv p={p} show={(row) => `${row.score}`} fraction={(row, top) => (top > 0 ? row.score / top : 0)} better={(a, b) => b.score - a.score} /> };
}

export function puzzleRaceScreens({ Play }: { Play: ComponentType<PuzzlePlayProps> }): MinigameScreens {
  function Phone(p: MinigameProps) {
    const r = useRace(p, 'puzzle');
    if (!r.v.you) return <p className="text-muted-foreground text-center text-lg">Watch the TV!</p>;
    return (
      <div className="flex flex-col gap-3">
        <Bar left={r.v.phase === 'count' ? `GO in ${r.secondsToGo}` : `${r.secondsLeft}s left`} right={`${r.v.scores.filter((s) => s.finished !== null).length} solved`} />
        <div className="relative">
          <Play seed={r.v.seed} playing={r.playing} onProgress={r.report} onSolve={(answer) => p.send({ t: 'solve', answer })} />
          <Cover r={r} done="Solved!" p={p} />
        </div>
      </div>
    );
  }
  return {
    Phone,
    Tv: (p) => <RaceTv p={p} show={(row) => (row.finished !== null ? clockOf(row.finished) : `${Math.round(row.score * 100)}%`)} fraction={(row) => row.score} better={bySolve} />,
  };
}

/** Solved first, quickest first; then furthest along. */
const bySolve = (a: Row, b: Row) => (a.finished ?? 1e12) - (b.finished ?? 1e12) || b.score - a.score;

const clockOf = (ms: number) => {
  const s = Math.round(ms / 100) / 10;
  return s < 60 ? `${s.toFixed(1)}s` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

function Bar({ left, right }: { left: string; right: string }) {
  return (
    <div className="flex items-center justify-between gap-3 font-semibold tabular-nums" role="status">
      <span>{left}</span>
      <span>{right}</span>
    </div>
  );
}

/** Over the game: the 3, 2, 1 before GO, and your place once you're done. */
function Cover({ r, done, p }: { r: ReturnType<typeof useRace>; done: string; p: MinigameProps }) {
  if (r.v.phase === 'count')
    return (
      <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/45 text-white">
        <span key={r.secondsToGo} className="quest-qd-pop font-heading text-8xl font-bold">
          {r.secondsToGo || 'GO!'}
        </span>
      </div>
    );
  if (!r.done) return null;
  const order = [...r.v.scores].sort(r.kind === 'score' ? (a, b) => b.score - a.score : bySolve);
  const place = order.findIndex((s) => s.seat === p.you) + 1;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-2xl bg-black/60 p-4 text-center text-white">
      {/* A puzzle not solved by time's up wasn't solved. */}
      <span className="font-heading text-4xl font-bold">{r.kind === 'puzzle' && !r.v.you?.finished ? 'Time’s up' : done}</span>
      <span className="text-lg opacity-90">{r.v.phase === 'play' ? 'Waiting for everyone else…' : place ? `You came ${ordinal(place)}` : ''}</span>
    </div>
  );
}

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;

type Row = RaceView['scores'][number];

/** The race on the TV: a row for each player, its bar growing, the rows sliding as places change. */
function RaceTv({ p, show, fraction, better }: { p: MinigameProps; show: (row: Row) => string; fraction: (row: Row, top: number) => number; better: (a: Row, b: Row) => number }) {
  const v = p.view as RaceView;
  const now = useNow(v.phase === 'count' || v.phase === 'play', 250);
  const { goAt, endAt } = useRaceClock(v);
  const over = v.phase === 'shown' || v.phase === 'done';
  const order = [...v.scores].sort(better);
  const rank = new Map(order.map((r, i) => [r.seat, i]));
  const top = Math.max(0, ...v.scores.map((r) => r.score));
  const winner = over && order[0] && (order[0].score > 0 || order[0].finished !== null) ? order[0].seat : null;
  const n = v.scores.length;
  const rowH = n <= 3 ? 6 : n <= 5 ? 4.5 : n <= 8 ? 3.4 : n <= 12 ? 2.4 : 1.7;
  const gap = n <= 8 ? 0.6 : 0.3;
  const left = Math.max(0, Math.ceil((endAt - now) / 1000));
  const title = over
    ? winner
      ? `${nameOf(p, winner)} wins!`
      : 'Nobody scored!'
    : v.phase === 'count'
      ? `${Math.max(1, Math.ceil((goAt - now) / 1000))}…`
      : left >= 60
        ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
        : `${left}s`;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 px-16 pt-16 pb-8">
      <p className={cn('font-heading text-7xl font-bold tabular-nums', !over && v.phase === 'play' && endAt - now < 5_000 && 'text-rose-400')} role="status">
        {title}
      </p>
      <ol className="relative w-full max-w-5xl" style={{ height: `${n * (rowH + gap)}rem` }}>
        {v.scores.map((row) => {
          const k = row.seat;
          const i = rank.get(k)!;
          const color = p.colors?.[k] ?? '#64748b';
          const won = k === winner;
          return (
            <li
              key={k}
              className={cn('absolute inset-x-0 flex items-center gap-4 transition-transform duration-500', over && !won && 'opacity-60')}
              style={{ height: `${rowH}rem`, transform: `translateY(${i * (rowH + gap)}rem)` }}
            >
              <span className="w-10 text-right text-2xl font-bold tabular-nums opacity-70">{i + 1}</span>
              <span className="relative shrink-0">
                {won && <Crown className="text-(--brand-accent) absolute top-1/2 -left-12 size-9 -translate-y-1/2" aria-hidden />}
                <span className="block rounded-full p-1" style={{ background: color, width: `${rowH}rem`, height: `${rowH}rem` }}>
                  <Avatar name={nameOf(p, k)} src={p.people[k]?.picture ?? null} className="size-full" />
                </span>
              </span>
              <span className={cn('font-heading w-48 shrink-0 truncate font-bold', rowH >= 4 ? 'text-3xl' : rowH >= 2.4 ? 'text-2xl' : 'text-lg')}>{nameOf(p, k)}</span>
              <span className="relative h-1/2 flex-1 overflow-hidden rounded-full bg-white/10">
                <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700" style={{ width: `${Math.max(2, fraction(row, top) * 100)}%`, background: color }} />
              </span>
              <span className={cn('flex w-36 shrink-0 items-center justify-end gap-2 font-bold tabular-nums', rowH >= 4 ? 'text-3xl' : rowH >= 2.4 ? 'text-2xl' : 'text-lg')}>
                {row.finished !== null && <Check className="size-6 text-emerald-400" aria-hidden />}
                {show(row)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
