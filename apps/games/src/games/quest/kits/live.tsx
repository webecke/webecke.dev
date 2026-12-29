/**
 * The live kit's screens (shared/quest/kits/live.ts): the TV steps the game and draws it on a
 * canvas, and each phone is a stick and a button.
 *
 * - **The TV** starts the game from the view's seed at GO and steps it to the screens' clock,
 *   so it holds while the party's paused. Phones' sticks come on the stream. The lead TV
 *   (`run`) tells the rules what happened: the hud when it changes, and who won. Any other TV
 *   plays along from the same seed and sticks, puts right by the lead's word on where everyone
 *   is (once a second, on the stream), and shows who the rules say won.
 * - **A phone** is `LivePad` (kits/live-pad.tsx), or what the game says for someone who's out.
 */
import { cn } from '@webecke/ui';
import { useEffect, useRef, type ReactNode } from 'react';
import { LIVE_HZ, countPresses, parsePad, parseSpots, type LiveSim, type LiveSpots, type LiveView, type PadInput, type PressCount } from '../../../../shared/quest/kits/live';
import { screenNow, useScreenNow } from '../../../party/clock';
import { useClockBeeps, type MinigameProps, type MinigameScreens } from '../minigames/types';
import { heardGo, roomToDraw, shouldTell, type GoAt } from './live-clock';
import { LivePad } from './live-pad';

/** A phone that's said nothing this long has let go of its stick. */
const QUIET_MS = 1_500;
/** How often the lead TV says where everyone is. */
const SPOTS_MS = 1_000;

export interface LiveDraw {
  ctx: CanvasRenderingContext2D;
  /** The canvas, in CSS pixels (it's scaled for the screen already). */
  w: number;
  h: number;
  /** Seconds since the last frame, 0 while paused, and since the page opened, for effects. */
  dt: number;
  time: number;
  /** 1rem, in pixels: size words by it, so they fit any TV. */
  rem: number;
  p: MinigameProps;
}

export interface LiveScreens<S, H> {
  sim: LiveSim<S, PadInput, H>;
  /** Draws a frame. `s` stands at step 0 until GO. Keep effects of your own in a closure, or on `s`. */
  draw(s: S, d: LiveDraw): void;
  /** After each step on the TV: sounds. Not called for the steps a late TV catches up on. */
  after?(s: S): void;
  /** Words over the TV's stage, from the view (scores, who's out). The countdown, clock and winner are the kit's. */
  Over?(props: { v: LiveView<H>; p: MinigameProps }): ReactNode;
  /** A phone's pad: its button's words (no button without), and what's above it. `hold` is one big button instead of a stick: held, the stick is pushed right; let go, it's let go. `ways` is a stick for a maze (kits/steer.ts). */
  pad(v: LiveView<H>, p: MinigameProps): { button?: string | null; disabled?: boolean; hold?: { up: string; down: string } | null; ways?: boolean; top: ReactNode; hint: string; color: string };
  /** Instead of the pad, for someone who's out, or null while they're in. */
  Out(v: LiveView<H>, p: MinigameProps): ReactNode | null;
  /** What each side's winning says: "The UFOs win!". */
  wins: { a(v: LiveView<H>): string; b(v: LiveView<H>): string };
}

export function liveScreens<S, H>(g: LiveScreens<S, H>): MinigameScreens {
  function Tv(p: MinigameProps) {
    const v = p.view as LiveView<H>;
    const canvas = useRef<HTMLCanvasElement>(null);
    const go = useRef<GoAt>({ view: null, at: 0 });
    go.current = heardGo(go.current, v, screenNow());
    const live = useRef({ p, v });
    live.current = { p, v };
    const pads = useRef(new Map<string, { i: PadInput; at: number; count: PressCount }>());
    /** Where the lead TV last said everyone is, till it's used. */
    const spots = useRef<LiveSpots | null>(null);
    const { stream } = p;
    useEffect(
      () =>
        stream?.listen((from, raw) => {
          if (from === null) return void (spots.current = parseSpots(raw));
          const i = parsePad(raw);
          if (i) pads.current.set(from, { i, at: screenNow(), count: countPresses(pads.current.get(from)?.count, i.n) });
        }),
      [stream],
    );
    useEffect(() => {
      const el = canvas.current;
      const ctx = el?.getContext('2d');
      if (!el || !ctx) return;
      const begun = live.current.v;
      const at = Math.max(0, Math.floor(((screenNow() - go.current.at) * LIVE_HZ) / 1000));
      let s = g.sim.create({ a: begun.a, b: begun.b, seed: begun.seed, hud: begun.hud }, at);
      let steps = at;
      let here = [...begun.a, ...begun.b];
      let told = { says: '', at: 0 };
      let spotsAt = 0;
      // A TV that opens mid-game doesn't know where everyone is till the lead says.
      let knows = at === 0 || !!live.current.p.run;
      let last = screenNow();
      let raf = 0;
      const input = (seat: string): PadInput | null => {
        const heard = pads.current.get(seat);
        if (!heard) return null;
        const n = heard.count.presses;
        return screenNow() - heard.at > QUIET_MS ? { x: 0, y: 0, n } : { x: heard.i.x, y: heard.i.y, n };
      };
      // Presses count from GO: any from before it (or from practice) are nothing.
      const countAfresh = () => {
        for (const heard of pads.current.values()) heard.count.presses = 0;
      };
      countAfresh();
      let synced = '';
      const frame = () => {
        raf = requestAnimationFrame(frame);
        const now = screenNow();
        const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
        last = now;
        const { p, v } = live.current;
        const left = here.filter((k) => !v.a.includes(k) && !v.b.includes(k));
        for (const k of left) g.sim.drop(s, k);
        if (left.length) here = here.filter((k) => !left.includes(k));
        const due = Math.floor(((now - go.current.at) * LIVE_HZ) / 1000);
        if (due <= 0) countAfresh();
        if (p.run && !knows) {
          // It takes over without ever hearing where everyone is: from the hud, as a reloaded TV does.
          s = g.sim.create({ a: v.a, b: v.b, seed: v.seed, hud: v.hud }, Math.max(0, due));
          steps = Math.max(0, due);
          here = [...v.a, ...v.b];
          knows = true;
        }
        // A page that slept catches up without a sound; one that's a frame or two behind plays on.
        const behind = due - steps > LIVE_HZ;
        while (v.phase === 'play' && steps < due && g.sim.winner(s) === null) {
          g.sim.step(s, input);
          steps++;
          if (!behind) g.after?.(s);
        }
        if (!p.run && g.sim.sync) {
          // Another TV runs it: what it says of who's out goes here too.
          const text = JSON.stringify(v.hud);
          if (text !== synced || text !== JSON.stringify(g.sim.hud(s))) g.sim.sync(s, v.hud);
          synced = text;
        }
        const heard = spots.current;
        spots.current = null;
        if (heard && !p.run && heard.seed === v.seed && g.sim.place?.(s, heard.at)) knows = true;
        if (v.phase === 'play' && p.run && g.sim.spots && steps > 0 && now - spotsAt > SPOTS_MS) {
          spotsAt = now;
          p.stream?.send({ seed: v.seed, at: g.sim.spots(s) } satisfies LiveSpots);
        }
        if (v.phase === 'play' && p.run && steps > 0) {
          const hud = g.sim.hud(s);
          const winner = g.sim.winner(s);
          const text = JSON.stringify(hud);
          const says = `${winner ?? ''}${text}`;
          // The rules have it once the view says the same. A word can be lost (the connection, a pause).
          if (shouldTell(says, !winner && text === JSON.stringify(v.hud), told, now)) {
            told = { says, at: now };
            p.run(winner ? { t: 'over', winner, hud } : { t: 'hud', hud });
          }
        }
        const { clientWidth: w, clientHeight: h } = el;
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        if (!roomToDraw(w, h, rem)) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
          el.width = Math.round(w * dpr);
          el.height = Math.round(h * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.save();
        g.draw(s, { ctx, w, h, dt, time: now / 1000, rem, p });
        ctx.restore();
      };
      raf = requestAnimationFrame(frame);
      return () => cancelAnimationFrame(raf);
      // A new game (Play again, practice, then the real one) is a new seed.
    }, [v.seed]);

    return (
      <div className="relative h-full overflow-hidden">
        <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden />
        {g.Over && <g.Over v={v} p={p} />}
        {v.phase === 'play' && <Clock v={v} goAt={go.current.at} />}
        {v.phase !== 'play' && v.winner && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
            <p className="quest-title-in font-heading px-12 text-center text-8xl leading-tight font-bold text-white [text-shadow:0_0.3rem_0_rgb(0_0_0/0.5)]" role="status">
              {g.wins[v.winner](v)}
            </p>
          </div>
        )}
      </div>
    );
  }

  function Clock({ v, goAt }: { v: LiveView<H>; goAt: number }) {
    const now = useScreenNow();
    const until = (ms: number) => Math.max(0, Math.ceil((ms - now) / 1000));
    const waiting = until(goAt);
    const left = until(goAt + v.runMs);
    useClockBeeps(goAt + v.runMs, `live-${v.seed}`);
    return (
      <>
        <span className="font-heading absolute top-4 right-4 rounded-full bg-black/55 px-5 py-1 text-4xl font-bold text-white tabular-nums">{waiting ? Math.round(v.runMs / 1000) : left}</span>
        {!!waiting && waiting <= 3 && (
          <span key={waiting} className="quest-qd-pop font-heading absolute inset-0 flex items-center justify-center text-[14rem] leading-none font-bold text-white [text-shadow:0_0.5rem_0_rgb(0_0_0/0.5)]" role="status">
            {waiting}
          </span>
        )}
      </>
    );
  }

  function Phone(p: MinigameProps) {
    const v = p.view as LiveView<H>;
    if (v.phase !== 'play')
      return (
        <p className="font-heading py-10 text-center text-3xl font-bold" role="status">
          {v.winner ? g.wins[v.winner](v) : 'It’s over'}
        </p>
      );
    const out = g.Out(v, p);
    if (out) return <div className={cn('flex flex-col gap-3')}>{out}</div>;
    const pad = g.pad(v, p);
    return <LivePad {...pad} stream={p.stream} disabled={p.disabled} buttonOff={pad.disabled} />;
  }

  return { Phone, Tv };
}
