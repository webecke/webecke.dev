/**
 * Tiles' page: four lanes of piano keys on a canvas, drawn every frame. The rules are in
 * shared/tiles.ts; this runs the clock, draws, plays a note for every tile, and passes
 * your taps in.
 *
 * Tap a lane anywhere on the board, or use D F J K (or the arrow keys, ← ↓ ↑ →, or 1–4).
 * The run starts when you tap the first tile. The clock stops while the page is hidden
 * and on Pause (Escape or P). Pick a song above the keys; each tile plays the next note.
 */
import { Button, NativeSelect } from '@webecke/ui';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { newSeed } from '../../../shared/arcade';
import { LANES, newRun, step, tap, type TilesEvent, type TilesState } from '../../../shared/tiles';
import { draw, freshFx, type Fx } from './draw';
import { Fit } from '../../components/PlayFrame';
import { ArcadePage, Overlay, OverlayButton, RunOver, RunStatus, finishRun, useKeys, type FinishedRun } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
import { notes } from './notes';
import { SONGS, loadSongId, saveSongId, songById } from './songs';
import { trackPlay } from '../../plays';

const KEYS: Record<string, number> = { d: 0, f: 1, j: 2, k: 3, D: 0, F: 1, J: 2, K: 3, '1': 0, '2': 1, '3': 2, '4': 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };

const SOUND_KEY = 'games:tiles:v1:sound';
function loadSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function TilesPlay() {
  const sim = useRef<TilesState>(newRun(newSeed()));
  const fx = useRef<Fx>(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState(loadSound);
  const [songId, setSongId] = useState(loadSongId);
  const [, setTick] = useState(0);
  const [over, setOver] = useState<{ run: FinishedRun; newBest: boolean } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [best, setBest] = useState(() => loadBest('tiles'));
  const piano = useRef(notes(loadSongId()));
  const song = songById(songId);
  const rerender = () => setTick((n) => n + 1);
  const s = sim.current;
  const running = !paused && s.phase === 'play';

  function show(events: TilesEvent[]) {
    if (!events.length) return;
    const f = fx.current;
    for (const e of events) {
      if (e.type === 'hit') {
        f.hitAt.set(e.row, performance.now());
        if (sound) piano.current.play();
      }
      if (e.type === 'wrong') {
        f.flashes.push({ lane: e.lane, row: e.row, life: 1, color: '229 72 77' });
        f.shake = 1;
        if (sound) piano.current.clunk();
        haptic(sim.current.phase === 'dead' ? 'buzz' : 'tick');
      }
      if (e.type === 'missed') {
        f.shake = 1;
        haptic(sim.current.phase === 'dead' ? 'buzz' : 'tick');
      }
      if (e.type === 'heal') f.heal = 1;
    }
    rerender();
  }

  function press(lane: number, x?: number, y?: number) {
    if (paused || over || s.phase === 'dead') return;
    const now = performance.now();
    if (s.phase === 'play' && last.current !== null) step(s, Math.min(50, now - last.current));
    last.current = now;
    const before = s.events;
    const wasReady = s.phase === 'ready';
    tap(s, lane);
    // The first right tap starts the run, and the go.
    if (wasReady && s.phase === 'play') trackPlay('tiles');
    if (x !== undefined && y !== undefined) fx.current.ripples.push({ x, y, life: 1 });
    show([...before, ...s.events]);
  }

  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    const frame = (now: number) => {
      const s = sim.current;
      const ms = prev === null ? 0 : Math.min(50, now - prev);
      prev = now;
      if (running && last.current !== null) {
        step(s, Math.min(50, now - last.current));
        show(s.events);
      }
      last.current = now;
      draw(canvas.current, s, fx.current, ms, now);
      raf = requestAnimationFrame(frame);
    };
    last.current = null;
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  useEffect(() => {
    const hide = () => {
      if (document.hidden && sim.current.phase === 'play') setPaused(true);
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  useEffect(() => {
    if (s.phase !== 'dead' || over) return;
    const run = { score: s.score, reached: s.tiles, seconds: s.t / 1000 };
    const newBest = finishRun('tiles', run);
    setOver({ run, newBest });
    setBest(loadBest('tiles'));
    setRefresh((n) => n + 1);
  });

  function again() {
    sim.current = newRun(newSeed());
    fx.current = freshFx();
    piano.current.reset();
    setOver(null);
    setPaused(false);
  }

  function toggleSound() {
    const on = !sound;
    setSound(on);
    try {
      localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
    } catch {
      // It just won't remember.
    }
  }

  function chooseSong(id: string) {
    const next = songById(id);
    setSongId(next.id);
    piano.current.setSong(next.id);
    saveSongId(next.id);
  }

  useKeys((e) => {
    if (over) return;
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (s.phase === 'play') setPaused(!paused);
      return;
    }
    const lane = KEYS[e.key];
    if (lane !== undefined && !e.repeat) {
      e.preventDefault();
      press(lane);
    }
  });

  function down(e: PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    press(Math.min(LANES - 1, Math.max(0, Math.floor((x / box.width) * LANES))), x, y);
  }

  return (
    <ArcadePage
      game="tiles"
      best={best}
      refresh={refresh}
      status={
        <RunStatus
          hearts={s.hearts}
          maxHearts={3}
          score={s.score}
          detail={`${s.tiles} ${s.tiles === 1 ? 'tile' : 'tiles'}`}
          extra={
            <>
              <Button variant="ghost" size="icon" className="-my-2" aria-label={sound ? 'Turn sound off' : 'Turn sound on'} aria-pressed={sound} onClick={toggleSound}>
                {sound ? <Volume2 /> : <VolumeX />}
              </Button>
              {s.phase === 'play' && (
                <Button variant="ghost" size="icon" className="-my-2 -ml-2" aria-label={paused ? 'Carry on' : 'Pause'} onClick={() => setPaused(!paused)}>
                  {paused ? <Play /> : <Pause />}
                </Button>
              )}
            </>
          }
        />
      }
      stage={
        <>
          <div className="flex min-w-0 items-center gap-2">
            <label htmlFor="tiles-song" className="text-muted-foreground shrink-0 text-sm font-medium">
              Song
            </label>
            <NativeSelect
              id="tiles-song"
              className="min-w-0 w-full flex-1"
              value={song.id}
              onChange={(e) => {
                chooseSong(e.target.value);
                e.currentTarget.blur();
              }}
              aria-label={`Song: ${song.title}`}
            >
              {SONGS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </NativeSelect>
          </div>
          <Fit ratio={2 / 3} reserve="16.5rem" minWidth="15rem">
            <canvas
              ref={canvas}
              className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
              onPointerDown={down}
              role="img"
              aria-label="Four lanes of piano keys. Tap the lane of each dark tile, lowest first, or use D, F, J and K."
            />
            {paused && s.phase === 'play' && !over && (
              <Overlay>
                <p className="text-lg font-bold text-white">Paused</p>
                <OverlayButton onClick={() => setPaused(false)}>
                  <Play /> Carry on
                </OverlayButton>
              </Overlay>
            )}
            {over && <RunOver game="tiles" run={over.run} newBest={over.newBest} onAgain={again} />}
          </Fit>
        </>
      }
      howTo={
        <>
          <p>
            Piano keys scroll down four lanes. Tap the lane of each <b>dark tile</b>, always the lowest first, before it scrolls off the bottom. Tap anywhere in the lane, or use <kbd>D</kbd> <kbd>F</kbd> <kbd>J</kbd> <kbd>K</kbd>.
          </p>
          <p>
            Tap the first tile to start. Every tile makes the keys a little <b>faster</b>. A tap in the wrong lane, or a tile that gets away, costs a heart.
          </p>
          <p>Every tile is worth your level, which goes up every 25 tiles. Every 50 tiles gives a heart back.</p>
          <p>
            Pick a <b>song</b> above the keys. Every dark tile you tap plays the next note of that song, and the tune starts again when it ends. You can change songs before a run, during a run, or between runs; the new song starts from its first note.
          </p>
        </>
      }
    />
  );
}
