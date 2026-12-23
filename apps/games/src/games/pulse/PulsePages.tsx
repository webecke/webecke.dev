/**
 * Pulse's pages: /pulse (pick a song and a level, and your settings), /pulse/play/<song>/
 * <level> (the ring), and /pulse/timing (tap along to a beat, to set your timing offset).
 *
 * Timing: the song plays from one buffer on the AudioContext's clock, and each tap or key
 * is placed on that clock by its event time (audio.ts heardAt), less your offset. So a
 * slow frame never moves a note, and a phone's speaker delay is taken out.
 */
import { Button, ButtonLink, cn } from '@webecke/ui';
import { ArrowLeft, Check, Gauge, Headphones, Keyboard, LoaderCircle, Minus, Music, Pause, Play, Plus, RotateCcw, Timer, Trophy, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { DIFFICULTIES, DIFFICULTY_INFO, LANES, makeChart, type Chart, type Difficulty } from '../../../shared/pulse/chart';
import { HOLD_GRACE, finished, liveAccuracy, median, newRun, press, release, resultOf, tick, type Judged, type Result, type Run } from '../../../shared/pulse/play';
import { SONGS, compose, songById, songSeconds, type Score, type Song } from '../../../shared/pulse/songs';
import { FullScreenButton, Fit, PlayFrame, useFullScreenPlay } from '../../components/PlayFrame';
import { Link, navigate } from '../../router';
import { Panel, TablePage } from '../../table/parts';
import { PulseIcon } from './art';
import { audioContext, click, heardAt, playSong, songBuffer, stopSong, type Playback } from './audio';
import { drawScene, laneAt, type Effect } from './draw';
import { OFFSETS, SPEEDS, approachFor, bestOf, loadPick, loadSettings, recordPlay, savePick, saveSettings, type Best, type Settings } from './storage';
import { trackPlay } from '../../plays';

const NAME = 'Pulse';

/** The keys for the pads, top then clockwise: the letters around S on a keyboard, and the number pad around 5. */
const KEY_LANES: Record<string, number> = {
  KeyW: 0, KeyE: 1, KeyD: 2, KeyC: 3, KeyX: 4, KeyZ: 5, KeyA: 6, KeyQ: 7,
  Numpad8: 0, Numpad9: 1, Numpad6: 2, Numpad3: 3, Numpad2: 4, Numpad1: 5, Numpad4: 6, Numpad7: 7,
};
const KEY_LABELS = ['W', 'E', 'D', 'C', 'X', 'Z', 'A', 'Q'];

/** Seconds of quiet before the first beat, with 3, 2, 1 on the ring. */
const LEAD_IN = 3.2;
/** Carrying on after a pause starts this far back, so you can find the beat again. */
const REWIND = 3;

const scores = new Map<string, Score>();
const scoreOf = (song: Song) => {
  let s = scores.get(song.id);
  if (!s) scores.set(song.id, (s = compose(song)));
  return s;
};
const charts = new Map<string, Chart>();
function chartOf(song: Song, d: Difficulty): Chart {
  const k = `${song.id}:${d}`;
  let c = charts.get(k);
  if (!c) charts.set(k, (c = makeChart(song, d, scoreOf(song))));
  return c;
}

const minutes = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
const isTouch = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

/* ---------------------------------------------------------------------------------- */
/* /pulse                                                                              */
/* ---------------------------------------------------------------------------------- */

export function PulseHome() {
  const [pick, setPick] = useState(loadPick);
  const [settings, setSettings] = useState(loadSettings);
  const song = songById(pick.song) ?? SONGS[0]!;

  const choose = (next: Partial<typeof pick>) => {
    const p = { ...pick, ...next };
    setPick(p);
    savePick(p);
  };
  const change = (next: Partial<Settings>) => {
    const s = { ...settings, ...next };
    setSettings(s);
    saveSettings(s);
  };

  return (
    <TablePage title={NAME} back="/" backLabel="All games">
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_50%_120%,var(--highlight),transparent_70%)] p-5 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <PulseIcon className="size-24 shrink-0 sm:size-36" />
          <div className="flex flex-col gap-2">
            <p className="text-primary text-sm font-semibold tracking-[0.3em] uppercase">Tap to the beat</p>
            <h1 className="font-heading text-5xl leading-none font-bold">{NAME}</h1>
            <p className="text-muted-foreground max-w-lg sm:text-lg">
              Notes fly out from the middle to a ring of eight pads. Tap each pad as its note reaches it, hold the long ones, and hit the gold pairs together. Every song was written for this game.
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Panel title="Pick a song" icon={<Music className="text-primary size-5" />}>
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {SONGS.map((s) => {
              const best = bestOf(s.id, pick.difficulty);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={s.id === song.id}
                  onClick={() => choose({ song: s.id })}
                  className={cn(
                    'focus-visible:ring-ring flex min-h-11 flex-col gap-1 rounded-xl border-2 p-3 text-left focus-visible:ring-2 focus-visible:outline-none',
                    s.id === song.id ? 'border-primary bg-highlight' : 'hover:bg-muted bg-muted/60 border-transparent',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span className="size-3 shrink-0 rounded-full" style={{ background: `linear-gradient(135deg, ${s.color}, ${s.glow})` }} aria-hidden />
                    <span className="font-heading truncate text-lg font-bold">{s.name}</span>
                  </span>
                  <span className="text-muted-foreground text-sm">{s.mood}</span>
                  <span className="text-muted-foreground flex items-center gap-2 text-xs tabular-nums">
                    {s.bpm} BPM · {minutes(songSeconds(scoreOf(s)))}
                    {best ? <BestBadge best={best} /> : null}
                  </span>
                </button>
              );
            })}
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-semibold">Level</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {DIFFICULTIES.map((d) => {
                const info = DIFFICULTY_INFO[d];
                const chart = chartOf(song, d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={pick.difficulty === d}
                    onClick={() => choose({ difficulty: d })}
                    className={cn(
                      'focus-visible:ring-ring flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl border-2 p-2 focus-visible:ring-2 focus-visible:outline-none',
                      pick.difficulty === d ? 'bg-highlight' : 'hover:bg-muted bg-muted/60 border-transparent',
                    )}
                    style={pick.difficulty === d ? { borderColor: info.color } : undefined}
                  >
                    <span className="font-bold" style={{ color: info.color }}>
                      {info.name}
                    </span>
                    <span className="font-heading text-2xl font-bold tabular-nums">{chart.level}</span>
                    <span className="text-muted-foreground text-xs tabular-nums">{chart.notes.length} notes</span>
                  </button>
                );
              })}
            </div>
            <p className="text-muted-foreground text-sm">{DIFFICULTY_INFO[pick.difficulty].blurb}</p>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3">
            <ButtonLink href={`/pulse/play/${song.id}/${pick.difficulty}`} size="lg">
              <Play /> Play {song.name}
            </ButtonLink>
            <BestLine best={bestOf(song.id, pick.difficulty)} />
          </div>
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel title="Settings" icon={<Gauge className="text-primary size-5" />}>
            <Stepper
              label="Note speed"
              hint="Faster notes are easier to read when there are lots of them."
              value={String(settings.speed)}
              onLess={settings.speed > SPEEDS.min ? () => change({ speed: settings.speed - 1 }) : undefined}
              onMore={settings.speed < SPEEDS.max ? () => change({ speed: settings.speed + 1 }) : undefined}
            />
            <Stepper
              label="Timing"
              hint={
                <>
                  Raise it if you keep getting SLOW on notes you hit on the beat.{' '}
                  <Link href="/pulse/timing" className="text-primary font-medium underline underline-offset-2">
                    Check my timing
                  </Link>
                </>
              }
              value={`${settings.offset > 0 ? '+' : ''}${settings.offset} ms`}
              onLess={settings.offset > OFFSETS.min ? () => change({ offset: Math.max(OFFSETS.min, settings.offset - 5) }) : undefined}
              onMore={settings.offset < OFFSETS.max ? () => change({ offset: Math.min(OFFSETS.max, settings.offset + 5) }) : undefined}
            />
            <label className="bg-muted flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2">
              <span className="font-medium">A click on every hit</span>
              <input
                ref={(el) => el?.setAttribute('switch', '')}
                type="checkbox"
                checked={settings.hitSounds}
                onChange={(e) => change({ hitSounds: e.target.checked })}
                className="accent-primary size-6 shrink-0 cursor-pointer"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="flex items-center gap-2 font-medium">
                <Volume2 className="size-4" /> Music volume
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(settings.volume * 100)}
                onChange={(e) => change({ volume: Number(e.target.value) / 100 })}
                className="accent-primary h-11 w-full cursor-pointer"
              />
            </label>
          </Panel>

          <Panel title="How to play" icon={<Keyboard className="text-primary size-5" />}>
            <ul className="text-muted-foreground flex list-disc flex-col gap-1 pl-5">
              <li>Tap a pad as its note touches the ring. Slide your finger from pad to pad, and use more than one finger for pairs.</li>
              <li>Diamonds are holds: keep the pad down until the tail reaches the ring.</li>
              <li>
                On a keyboard the pads are <Kbd>W</Kbd> <Kbd>E</Kbd> <Kbd>D</Kbd> <Kbd>C</Kbd> <Kbd>X</Kbd> <Kbd>Z</Kbd> <Kbd>A</Kbd> <Kbd>Q</Kbd>, the keys around S, starting at the top. The number pad works too. Space pauses.
              </li>
              <li>Headphones help: Bluetooth ones add a delay, so check your timing with them on.</li>
            </ul>
          </Panel>
        </div>
      </div>
    </TablePage>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="bg-muted text-foreground rounded border px-1.5 py-0.5 font-mono text-xs">{children}</kbd>;
}

function Stepper({ label, hint, value, onLess, onMore }: { label: string; hint: ReactNode; value: string; onLess?: () => void; onMore?: () => void }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="flex-1 font-medium">{label}</span>
        <Button variant="outline" size="icon" aria-label={`Less ${label.toLowerCase()}`} disabled={!onLess} onClick={onLess}>
          <Minus />
        </Button>
        <span className="w-20 text-center font-semibold tabular-nums" aria-live="polite">
          {value}
        </span>
        <Button variant="outline" size="icon" aria-label={`More ${label.toLowerCase()}`} disabled={!onMore} onClick={onMore}>
          <Plus />
        </Button>
      </div>
      <p className="text-muted-foreground text-sm">{hint}</p>
    </div>
  );
}

function BestBadge({ best }: { best: Best }) {
  return (
    <span className="bg-primary/15 text-primary ml-auto rounded px-1.5 py-0.5 font-bold" title={`Best: ${best.score.toLocaleString()}`}>
      {best.grade}
      {best.allPerfect ? ' AP' : best.fullCombo ? ' FC' : ''}
    </span>
  );
}

function BestLine({ best }: { best: Best | null }) {
  if (!best) return <span className="text-muted-foreground text-sm">Not played yet</span>;
  return (
    <span className="text-muted-foreground flex items-center gap-1 text-sm tabular-nums">
      <Trophy className="size-4" /> Best {best.score.toLocaleString()} ({best.grade}
      {best.allPerfect ? ', all perfect' : best.fullCombo ? ', full combo' : ''})
    </span>
  );
}

/* ---------------------------------------------------------------------------------- */
/* /pulse/play/<song>/<level>                                                          */
/* ---------------------------------------------------------------------------------- */

type Phase = 'loading' | 'ready' | 'playing' | 'paused' | 'done';

export function PulsePlay({ songId, difficulty }: { songId: string; difficulty: string }) {
  const song = songById(songId);
  if (!song || !(DIFFICULTIES as readonly string[]).includes(difficulty)) {
    return (
      <TablePage title={NAME} back="/pulse" backLabel="Songs">
        <p className="text-muted-foreground">There's no such song. Pick one from the list.</p>
        <ButtonLink href="/pulse" className="self-start">
          Songs
        </ButtonLink>
      </TablePage>
    );
  }
  return <Stage key={`${song.id}:${difficulty}`} song={song} difficulty={difficulty as Difficulty} />;
}

function Stage({ song, difficulty }: { song: Song; difficulty: Difficulty }) {
  const score = useMemo(() => scoreOf(song), [song]);
  const chart = useMemo(() => chartOf(song, difficulty), [song, difficulty]);
  const settings = useMemo(loadSettings, []);
  const approach = approachFor(settings.speed);
  const play = useFullScreenPlay({ touchDefault: true });

  const [phase, setPhase] = useState<Phase>('loading');
  const [result, setResult] = useState<{ result: Result; newBest: boolean } | null>(null);
  const [failed, setFailed] = useState(false);

  const canvas = useRef<HTMLCanvasElement>(null);
  const buffer = useRef<AudioBuffer | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const playback = useRef<Playback | null>(null);
  const run = useRef<Run>(newRun(chart));
  const phaseRef = useRef<Phase>('loading');
  const pausedAt = useRef<number | null>(null);
  /** While carrying on after a pause: the song's time to count down to. */
  const resumeAt = useRef<number | null>(null);
  const pressed = useRef<boolean[]>(Array(LANES).fill(false));
  const pressedAt = useRef<number[]>(Array(LANES).fill(-1e9));
  const holders = useRef<number[]>(Array(LANES).fill(0));
  const pointers = useRef(new Map<number, number | null>());
  const effects = useRef<Effect[]>([]);
  const keys = useRef<boolean>(!isTouch());
  const hud = useRef<HTMLSpanElement>(null);
  const hudAcc = useRef<HTMLSpanElement>(null);

  const setPhaseBoth = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);

  // Make the song's sound once (a second or two), while the page shows.
  useEffect(() => {
    let live = true;
    songBuffer(score).then(
      (b) => {
        if (!live) return;
        buffer.current = b;
        setPhaseBoth('ready');
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [score, setPhaseBoth]);

  /** The song's time, in seconds, at a moment on the page's clock. */
  const songTime = useCallback(
    (perfMs: number) => {
      const p = playback.current;
      if (!p || !ctx.current) return -LEAD_IN;
      return heardAt(ctx.current, perfMs) - p.zero - settings.offset / 1000;
    },
    [settings.offset],
  );

  const start = useCallback(
    async (pausedAtTime: number | null) => {
      if (!buffer.current) return;
      // Start, Start over and Play again are a go; carrying on after a pause isn't.
      if (pausedAtTime === null) trackPlay('pulse');
      // Paused before the first beat: start again from the top.
      const from = pausedAtTime !== null && pausedAtTime > 0 ? pausedAtTime : null;
      const c = await audioContext();
      ctx.current = c;
      stopSong(playback.current);
      // From the top: quiet, then the song. After a pause: a few seconds back, so you can find the beat.
      const at = from === null ? 0 : Math.max(0, from - REWIND);
      const lead = from === null ? LEAD_IN : 0.15;
      playback.current = playSong(c, buffer.current, lead, settings.volume, at);
      resumeAt.current = from;
      setPhaseBoth('playing');
    },
    [settings.volume, setPhaseBoth],
  );

  const pause = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    const t = songTime(performance.now());
    // Holds let go when you pause; they're judged as you let them go.
    for (let l = 0; l < LANES; l++) if (run.current.holding.has(l)) release(run.current, l, t);
    pausedAt.current = Math.max(resumeAt.current ?? 0, t);
    stopSong(playback.current);
    playback.current = null;
    setPhaseBoth('paused');
  }, [songTime, setPhaseBoth]);

  const restart = useCallback(() => {
    stopSong(playback.current);
    playback.current = null;
    run.current = newRun(chart);
    effects.current = [];
    pausedAt.current = null;
    resumeAt.current = null;
    setResult(null);
    void start(null);
  }, [chart, start]);

  // Leaving the page stops the music.
  useEffect(
    () => () => {
      stopSong(playback.current);
      playback.current = null;
    },
    [],
  );

  // Switching apps or tabs pauses.
  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && pause();
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', pause);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', pause);
    };
  }, [pause]);

  const effect = useCallback((j: Pick<Judged, 'note' | 'judgement' | 'offset'>) => {
    effects.current.push({ lane: j.note.lane, judgement: j.judgement, offset: j.offset, at: performance.now(), pair: j.note.pair });
    if (effects.current.length > 24) effects.current.splice(0, effects.current.length - 24);
  }, []);

  const down = useCallback(
    (lane: number, perfMs: number) => {
      holders.current[lane]!++;
      if (holders.current[lane] !== 1) return;
      pressed.current[lane] = true;
      pressedAt.current[lane] = performance.now();
      if (phaseRef.current !== 'playing') return;
      const t = songTime(perfMs);
      const r = press(run.current, lane, t);
      if (!r) return;
      effect(r);
      if (settings.hitSounds && ctx.current && r.judgement !== 'miss') click(ctx.current, ctx.current.currentTime, r.note.pair, 0.16);
    },
    [songTime, effect, settings.hitSounds],
  );

  const up = useCallback(
    (lane: number, perfMs: number) => {
      holders.current[lane] = Math.max(0, holders.current[lane]! - 1);
      if (holders.current[lane] !== 0) return;
      pressed.current[lane] = false;
      if (phaseRef.current !== 'playing') return;
      const j = release(run.current, lane, songTime(perfMs));
      // A hold let go early shows how it ended up; one held to the end already showed.
      if (j && j.at < j.note.end - HOLD_GRACE) effect(j);
    },
    [songTime, effect],
  );

  // The frame: move the clock on, judge what's gone past, draw.
  useEffect(() => {
    let raf = 0;
    const el = canvas.current!;
    const g = el.getContext('2d')!;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const now = performance.now();
      const size = el.width;
      if (!size) return;
      const ph = phaseRef.current;
      let t = ph === 'playing' ? songTime(now) : ph === 'paused' ? (pausedAt.current ?? 0) : ph === 'done' ? chart.length + 1 : -LEAD_IN;
      if (ph === 'playing') {
        const resumeTo = resumeAt.current;
        if (resumeTo === null || t >= resumeTo) {
          if (resumeTo !== null) resumeAt.current = null;
          for (const j of tick(run.current, t)) effect(j);
        }
        if (finished(run.current) && t > chart.length + 1) {
          const r = resultOf(run.current);
          const newBest = recordPlay(song.id, difficulty, r);
          const p = playback.current;
          if (p) {
            p.gain.gain.setTargetAtTime(0, p.ctx.currentTime, 0.4);
            setTimeout(() => stopSong(p), 2500);
          }
          setResult({ result: r, newBest });
          setPhaseBoth('done');
        }
      }
      if (ph === 'ready' || ph === 'loading') t = -LEAD_IN;
      const resumeTo = resumeAt.current;
      const countdown = ph === 'playing' ? (resumeTo !== null && t < resumeTo ? Math.ceil(resumeTo - t) : t < 0 && t > -3 ? Math.ceil(-t) : null) : null;
      drawScene(g, size, {
        run: run.current,
        t,
        approach,
        pressed: pressed.current,
        pressedAt: pressedAt.current,
        effects: effects.current,
        now,
        beat: 60 / song.bpm,
        progress: Math.max(0, Math.min(1, t / chart.length)),
        color: song.color,
        glow: song.glow,
        keys: keys.current ? KEY_LABELS : null,
        countdown: countdown !== null && countdown <= 3 ? countdown : null,
      });
      if (hud.current) hud.current.textContent = resultOf(run.current).score.toLocaleString();
      if (hudAcc.current) hudAcc.current.textContent = `${liveAccuracy(run.current).toFixed(2)}%`;
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [approach, chart, difficulty, effect, setPhaseBoth, song, songTime]);

  // The canvas matches its box, in the screen's own pixels.
  useEffect(() => {
    const el = canvas.current!;
    const fit = () => {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const px = Math.round(Math.min(r.width, r.height) * dpr);
      if (px > 0 && el.width !== px) {
        el.width = px;
        el.height = px;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keys: the eight pads, and Space or Escape to pause.
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const lane = KEY_LANES[e.code];
      if (lane !== undefined) {
        e.preventDefault();
        if (e.repeat) return;
        keys.current = true;
        down(lane, e.timeStamp);
        return;
      }
      if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
        if ((e.target as HTMLElement | null)?.closest?.('button,a,input')) return;
        e.preventDefault();
        if (e.repeat) return;
        const ph = phaseRef.current;
        if (ph === 'playing') pause();
        else if (ph === 'paused' && e.code !== 'Escape') void start(pausedAt.current);
        else if (ph === 'ready' && e.code !== 'Escape') void start(null);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const lane = KEY_LANES[e.code];
      if (lane !== undefined) up(lane, e.timeStamp);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [down, up, pause, start]);

  // Fingers and the mouse: which pad is by where you touch, around the middle.
  const laneOf = (e: ReactPointerEvent, keep: number | null) => {
    const r = canvas.current!.getBoundingClientRect();
    return laneAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, keep);
  };
  const onPointerDown = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest('button,a')) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    if (e.pointerType !== 'mouse') keys.current = false;
    const lane = laneOf(e, null);
    pointers.current.set(e.pointerId, lane);
    if (lane !== null) down(lane, e.timeStamp);
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const was = pointers.current.get(e.pointerId) ?? null;
    const lane = laneOf(e, was);
    if (lane === was) return;
    pointers.current.set(e.pointerId, lane);
    if (was !== null) up(was, e.timeStamp);
    if (lane !== null) down(lane, e.timeStamp);
  };
  const onPointerUp = (e: ReactPointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const was = pointers.current.get(e.pointerId) ?? null;
    pointers.current.delete(e.pointerId);
    if (was !== null) up(was, e.timeStamp);
  };

  const info = DIFFICULTY_INFO[difficulty];
  const title = (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <span className="truncate font-bold">{song.name}</span>
      <span className="shrink-0 rounded px-1.5 py-0.5 text-xs font-bold text-white" style={{ background: info.color }}>
        {info.name} {chart.level}
      </span>
    </span>
  );
  const stats = (
    <span className="flex shrink-0 flex-col items-end leading-tight tabular-nums">
      <span ref={hud} className="font-heading text-lg font-bold">
        0
      </span>
      <span ref={hudAcc} className="text-muted-foreground text-xs">
        100.00%
      </span>
    </span>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-2 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <PlayFrame
        play={play}
        bar={
          <>
            <Link href="/pulse" aria-label="Songs" className="hover:bg-muted focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
              <ArrowLeft className="size-5" />
            </Link>
            {title}
            {stats}
          </>
        }
        className="flex-1"
      >
        {!play.on && (
          <div className="flex items-center gap-2">
            <Link href="/pulse" aria-label="Songs" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
              <ArrowLeft className="size-5" />
            </Link>
            {title}
            {stats}
          </div>
        )}
        <Fit ratio={1} reserve="12rem" minWidth="16rem">
          <div
            className="absolute inset-0 touch-none select-none [-webkit-touch-callout:none]"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onContextMenu={(e) => e.preventDefault()}
          >
            <canvas ref={canvas} className="size-full" role="img" aria-label={`${song.name}: a ring of eight pads, with notes flying out to them`} />
            {phase !== 'playing' && (
              <div className={cn('absolute inset-0 flex items-center justify-center', phase === 'done' ? 'p-1' : 'p-[12%]')}>
                {phase === 'loading' &&
                  (failed ? (
                    <p className="rounded-xl bg-black/70 p-4 text-center text-white">This browser couldn't make the music. Try another browser.</p>
                  ) : (
                    <p className="flex items-center gap-2 rounded-xl bg-black/60 px-4 py-3 text-white">
                      <LoaderCircle className="size-5 animate-spin" /> Getting the music ready…
                    </p>
                  ))}
                {phase === 'ready' && (
                  <div className="flex flex-col items-center gap-3 text-center text-white">
                    <Button size="lg" className="h-14 px-8 text-lg" onClick={() => void start(null)}>
                      <Play /> Start
                    </Button>
                    {isTouch() ? <p className="max-w-56 rounded-lg bg-black/60 px-3 py-2 text-sm">No sound? Turn off silent mode, and turn the volume up.</p> : <p className="rounded-lg bg-black/60 px-3 py-2 text-sm">Or press Space</p>}
                  </div>
                )}
                {phase === 'paused' && (
                  <div className="flex flex-col items-center gap-3">
                    <Button size="lg" className="h-14 px-8 text-lg" onClick={() => void start(pausedAt.current)}>
                      <Play /> Carry on
                    </Button>
                    <Button variant="secondary" onClick={restart}>
                      <RotateCcw /> Start over
                    </Button>
                  </div>
                )}
                {phase === 'done' && result && <Results song={song} difficulty={difficulty} result={result.result} newBest={result.newBest} onAgain={restart} />}
              </div>
            )}
          </div>
        </Fit>
        <div className="mx-auto flex w-full max-w-xl items-center justify-center gap-2">
          <Button variant="outline" size="icon" aria-label={phase === 'paused' ? 'Carry on' : 'Pause'} disabled={phase !== 'playing' && phase !== 'paused'} onClick={() => (phase === 'paused' ? void start(pausedAt.current) : pause())}>
            {phase === 'paused' ? <Play /> : <Pause />}
          </Button>
          <FullScreenButton play={play} variant="outline" />
        </div>
      </PlayFrame>
    </div>
  );
}

function Results({ song, difficulty, result, newBest, onAgain }: { song: Song; difficulty: Difficulty; result: Result; newBest: boolean; onAgain: () => void }) {
  const { counts } = result;
  const offBy = result.early + result.late >= 8 && (result.late > 2 * result.early ? 'late' : result.early > 2 * result.late ? 'early' : null);
  return (
    <div className="bg-card/95 shadow-card pop flex w-full max-w-xs flex-col items-center gap-2 rounded-2xl border p-4 text-center backdrop-blur" role="dialog" aria-label="Your score">
      <p className="text-muted-foreground text-sm">
        {song.name} · {DIFFICULTY_INFO[difficulty].name}
      </p>
      <p className="font-heading text-primary text-5xl leading-none font-bold">{result.grade}</p>
      <p className="font-heading text-2xl font-bold tabular-nums">{result.score.toLocaleString()}</p>
      <p className="text-sm font-semibold">
        {result.allPerfect ? 'All perfect!' : result.fullCombo ? 'Full combo!' : `${result.accuracy.toFixed(2)}% · best combo ${result.maxCombo}`}
        {newBest ? <span className="text-primary"> New best</span> : null}
      </p>
      <dl className="grid w-full grid-cols-4 gap-1 text-xs tabular-nums">
        {(['perfect', 'great', 'good', 'miss'] as const).map((j) => (
          <div key={j} className="bg-muted rounded-lg px-1 py-1.5">
            <dt className="text-muted-foreground capitalize">{j}</dt>
            <dd className="font-bold">{counts[j]}</dd>
          </div>
        ))}
      </dl>
      {offBy ? (
        <p className="text-muted-foreground text-xs">
          Most of your misses were {offBy}.{' '}
          <Link href="/pulse/timing" className="text-primary underline underline-offset-2">
            Check your timing
          </Link>
        </p>
      ) : null}
      <div className="flex gap-2 pt-1">
        <Button onClick={onAgain}>
          <RotateCcw /> Again
        </Button>
        <ButtonLink href="/pulse" variant="outline">
          Songs
        </ButtonLink>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------------- */
/* /pulse/timing                                                                       */
/* ---------------------------------------------------------------------------------- */

const TIMING_BPM = 100;
const TIMING_BEATS = 24;
/** The first few beats are for finding the beat; they don't count. */
const WARM_UP = 4;

export function PulseTiming() {
  const [settings, setSettings] = useState(loadSettings);
  const [state, setState] = useState<'idle' | 'running' | 'done'>('idle');
  const [taps, setTaps] = useState<number[]>([]);
  const [saved, setSaved] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  const beats = useRef<number[]>([]);
  const counted = useRef<number[]>([]);
  const dot = useRef<HTMLDivElement>(null);

  const begin = async () => {
    const c = await audioContext();
    ctx.current = c;
    const gap = 60 / TIMING_BPM;
    const first = c.currentTime + 0.8;
    beats.current = Array.from({ length: TIMING_BEATS }, (_, i) => first + i * gap);
    beats.current.forEach((t, i) => click(c, t, i % 4 === 0, 0.4));
    counted.current = [];
    setTaps([]);
    setSaved(false);
    setState('running');
  };

  // The dot flashes on each beat as you hear it; the test ends after the last one.
  useEffect(() => {
    if (state !== 'running') return;
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const c = ctx.current;
      if (!c) return;
      const t = heardAt(c);
      const last = beats.current[beats.current.length - 1]!;
      if (t > last + 0.6) {
        setState('done');
        return;
      }
      let since = Infinity;
      for (const b of beats.current) if (b <= t) since = t - b;
      if (dot.current) dot.current.style.opacity = String(since < 0.15 ? 1 : 0.25);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [state]);

  const tap = (perfMs: number) => {
    const c = ctx.current;
    if (state !== 'running' || !c) return;
    const t = heardAt(c, perfMs);
    let nearest = 0;
    for (let i = 1; i < beats.current.length; i++) if (Math.abs(beats.current[i]! - t) < Math.abs(beats.current[nearest]! - t)) nearest = i;
    const diff = t - beats.current[nearest]!;
    if (nearest < WARM_UP || Math.abs(diff) > 0.3) return;
    counted.current.push(diff * 1000);
    setTaps([...counted.current]);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Space' || KEY_LANES[e.code] !== undefined) {
        e.preventDefault();
        if (state === 'running') tap(e.timeStamp);
        else if (e.code === 'Space') void begin();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // How late your taps land on the clicks you hear: the offset that takes that out.
  const measured = Math.round(median(taps));
  const suggest = Math.max(OFFSETS.min, Math.min(OFFSETS.max, Math.round(measured / 5) * 5));
  const enough = taps.length >= 8;

  const save = () => {
    const s = { ...settings, offset: suggest };
    saveSettings(s);
    setSettings(s);
    setSaved(true);
  };

  return (
    <TablePage title="Check your timing" back="/pulse" backLabel="Pulse">
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Tap along" icon={<Timer className="text-primary size-5" />}>
          <p className="text-muted-foreground">
            You'll hear {TIMING_BEATS} clicks. Listen to the first few, then tap the big button (or press Space) on each click, by ear. Use the headphones or speaker you play with.
          </p>
          <button
            type="button"
            className="bg-muted focus-visible:ring-ring relative flex aspect-square w-full max-w-72 touch-none items-center justify-center self-center rounded-full border-4 select-none focus-visible:ring-2 focus-visible:outline-none"
            onPointerDown={(e) => {
              e.preventDefault();
              if (state === 'running') tap(e.timeStamp);
              else void begin();
            }}
            onKeyDown={(e) => {
              if (e.code === 'Enter' && state !== 'running') void begin();
            }}
          >
            <div ref={dot} className="bg-primary absolute inset-[18%] rounded-full opacity-25 transition-opacity duration-75" aria-hidden />
            <span className="font-heading relative text-xl font-bold">{state === 'running' ? 'Tap on the click' : state === 'done' ? 'Again' : 'Start'}</span>
          </button>
          <p className="text-muted-foreground text-center text-sm tabular-nums" aria-live="polite">
            {state === 'running' ? `${taps.length} taps counted` : null}
          </p>
        </Panel>

        <Panel title="Your timing" icon={<Headphones className="text-primary size-5" />}>
          <p>
            Your offset now is{' '}
            <strong className="tabular-nums">
              {settings.offset > 0 ? '+' : ''}
              {settings.offset} ms
            </strong>
            .
          </p>
          {state === 'done' && !enough ? <p className="text-muted-foreground">Not enough taps landed near the clicks. Try again, tapping on each one.</p> : null}
          {enough ? (
            <>
              <p>
                Your taps land about{' '}
                <strong className="tabular-nums">
                  {Math.abs(measured)} ms {measured >= 0 ? 'after' : 'before'}
                </strong>{' '}
                the clicks you hear, so an offset of{' '}
                <strong className="tabular-nums">
                  {suggest > 0 ? '+' : ''}
                  {suggest} ms
                </strong>{' '}
                should fit you.
              </p>
              <TapSpread taps={taps} />
              <div className="flex flex-wrap gap-2">
                <Button onClick={save} disabled={saved || state === 'running'}>
                  {saved ? (
                    <>
                      <Check /> Saved
                    </>
                  ) : (
                    'Use this offset'
                  )}
                </Button>
                <Button variant="outline" onClick={() => navigate('/pulse')}>
                  Back to songs
                </Button>
              </div>
            </>
          ) : (
            <p className="text-muted-foreground text-sm">Most people land a little after the click on a phone's speaker, and more on Bluetooth headphones.</p>
          )}
        </Panel>
      </div>
    </TablePage>
  );
}

/** Each tap as a tick on a line from 150 ms early to 150 ms late. */
function TapSpread({ taps }: { taps: number[] }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="bg-muted relative h-8 w-full overflow-hidden rounded-lg" aria-hidden>
        <div className="bg-foreground/40 absolute inset-y-0 left-1/2 w-px" />
        {taps.map((ms, i) => (
          <div key={i} className="bg-primary absolute inset-y-1 w-1 rounded-full opacity-70" style={{ left: `calc(${50 + (Math.max(-150, Math.min(150, ms)) / 300) * 100}% - 2px)` }} />
        ))}
      </div>
      <div className="text-muted-foreground flex justify-between text-xs">
        <span>Early</span>
        <span>On the click</span>
        <span>Late</span>
      </div>
    </div>
  );
}
