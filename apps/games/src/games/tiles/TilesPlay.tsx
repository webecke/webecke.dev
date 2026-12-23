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
import { LANES, VISIBLE_ROWS, level, newRun, rowBottom, speed, step, tap, type TilesEvent, type TilesState } from '../../../shared/tiles';
import { Fit } from '../../components/PlayFrame';
import { ArcadePage, Overlay, OverlayButton, RunOver, RunStatus, finishRun, useKeys, type FinishedRun } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
import { notes } from './notes';
import { SONGS, loadSongId, saveSongId, songById } from './songs';
import { trackPlay } from '../../plays';

const KEYS: Record<string, number> = { d: 0, f: 1, j: 2, k: 3, D: 0, F: 1, J: 2, K: 3, '1': 0, '2': 1, '3': 2, '4': 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };

interface Flash {
  lane: number;
  row: number;
  life: number;
  color: string;
}
interface Ripple {
  x: number;
  y: number;
  life: number;
}
interface Fx {
  flashes: Flash[];
  ripples: Ripple[];
  /** When each hit tile turned, for its fade. */
  hitAt: Map<number, number>;
  shake: number;
  heal: number;
}
const freshFx = (): Fx => ({ flashes: [], ripples: [], hitAt: new Map(), shake: 0, heal: 0 });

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

const INK = '#1d1a2b';
const IVORY = '#fbf8f1';

function draw(el: HTMLCanvasElement | null, s: TilesState, fx: Fx, ms: number, now: number) {
  if (!el) return;
  const w = el.clientWidth;
  const h = el.clientHeight;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
  }
  const c = el.getContext('2d');
  if (!c) return;
  const dt = ms / 1000;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const shake = fx.shake > 0 ? Math.sin(now / 18) * 6 * fx.shake : 0;
  fx.shake = Math.max(0, fx.shake - dt * 3);
  c.save();
  c.translate(shake, 0);

  const laneW = w / LANES;
  const rowH = h / VISIBLE_ROWS;
  // Row i's top edge on screen, from where its bottom edge is.
  const top = (i: number) => h - (rowBottom(s, i) + 1) * rowH;

  c.fillStyle = IVORY;
  c.fillRect(-10, 0, w + 20, h);
  // Faint row lines that scroll with the keys, and the lanes between them.
  c.strokeStyle = 'rgb(29 26 43 / 0.08)';
  c.lineWidth = 1;
  for (let i = Math.floor(s.y) - 1; i < s.y + VISIBLE_ROWS + 1; i++) {
    const y = top(i);
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
  }
  c.strokeStyle = 'rgb(29 26 43 / 0.18)';
  for (let l = 1; l < LANES; l++) {
    c.beginPath();
    c.moveTo(l * laneW, 0);
    c.lineTo(l * laneW, h);
    c.stroke();
  }

  // The tiles on screen.
  const from = Math.max(0, Math.floor(s.y) - 1);
  for (let i = from; i < s.rows.length; i++) {
    const y = top(i);
    if (y > h) continue;
    if (y + rowH < 0) break;
    const row = s.rows[i]!;
    const x = row.lane * laneW;
    const pad = 2;
    if (row.done === 'hit') {
      const age = (now - (fx.hitAt.get(i) ?? 0)) / 1000;
      c.fillStyle = `rgb(29 26 43 / ${Math.max(0.12, 0.9 - age * 4)})`;
      roundRect(c, x + pad, y + pad, laneW - pad * 2, rowH - pad * 2, 8);
      c.fill();
      continue;
    }
    if (row.done === 'missed') {
      c.fillStyle = '#e5484d';
      roundRect(c, x + pad, y + pad, laneW - pad * 2, rowH - pad * 2, 8);
      c.fill();
      continue;
    }
    const g = c.createLinearGradient(0, y, 0, y + rowH);
    g.addColorStop(0, '#2c2842');
    g.addColorStop(1, INK);
    c.fillStyle = g;
    roundRect(c, x + pad, y + pad, laneW - pad * 2, rowH - pad * 2, 8);
    c.fill();
    c.fillStyle = 'rgb(255 255 255 / 0.08)';
    roundRect(c, x + pad + 6, y + pad + 6, laneW - pad * 2 - 12, 10, 5);
    c.fill();
    if (s.phase === 'ready' && i === s.next) {
      c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `800 ${Math.round(laneW * 0.24)}px Inter, sans-serif`;
      c.fillText('Start', x + laneW / 2, y + rowH / 2);
    }
  }

  // A wrong tap lights up where it landed.
  for (const f of fx.flashes) {
    c.fillStyle = `rgb(${f.color} / ${0.75 * f.life})`;
    c.fillRect(f.lane * laneW, top(f.row), laneW, rowH);
    f.life -= dt * 2;
  }
  fx.flashes = fx.flashes.filter((f) => f.life > 0);
  for (const r of fx.ripples) {
    c.strokeStyle = `rgb(255 183 3 / ${r.life})`;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(r.x, r.y, (1 - r.life) * laneW * 0.6 + 6, 0, Math.PI * 2);
    c.stroke();
    r.life -= dt * 3.5;
  }
  fx.ripples = fx.ripples.filter((r) => r.life > 0);

  // The score, big and faint at the top, with the level under it.
  if (s.phase !== 'ready') {
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.font = `800 ${Math.round(w * 0.14)}px Inter, sans-serif`;
    c.lineWidth = 6;
    c.strokeStyle = 'rgb(251 248 241 / 0.9)';
    c.strokeText(String(s.score), w / 2, h * 0.12);
    c.fillStyle = '#e5484d';
    c.fillText(String(s.score), w / 2, h * 0.12);
    c.font = `700 ${Math.round(w * 0.045)}px Inter, sans-serif`;
    c.fillStyle = 'rgb(29 26 43 / 0.6)';
    c.fillText(`Level ${level(s.tiles + 1)} · ${speed(s.tiles).toFixed(1)} rows/s`, w / 2, h * 0.12 + w * 0.06);
  }
  if (fx.heal > 0) {
    c.globalAlpha = Math.min(1, fx.heal * 2);
    c.textAlign = 'center';
    c.font = `800 ${Math.round(w * 0.07)}px Inter, sans-serif`;
    c.fillStyle = '#e5484d';
    c.fillText('+1 ♥', w / 2, h * 0.3 - (1 - fx.heal) * 30);
    c.globalAlpha = 1;
    fx.heal = Math.max(0, fx.heal - dt * 0.8);
  }
  c.restore();
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
