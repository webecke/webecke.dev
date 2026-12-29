/**
 * Hiding in the Herd's screens (shared/quest/minigames/herd.ts), on the live kit: the TV draws
 * the meadow and says nowhere which goat is whose, until one's splashed or has been to every
 * flag (then it glows gold, named: safe). A hunter's phone is a
 * crosshair and a Throw button. A sneak's phone shows which goat is theirs before GO, then
 * about where they are, worked out on the phone from its own stick (`meAt`, `stride`).
 */
import { Avatar, cn } from '@webecke/ui';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { LIVE_HZ, type LiveView } from '../../../../shared/quest/kits/live';
import { ALL_FLAGS, FLAG_R, HERD_H, HERD_W, SPLASH_R, herdSim, isDone, lineup, meAt, sneakBonus, sneaksNeeded, stride, wayOf, type HerdHud, type HerdState, type Me } from '../../../../shared/quest/minigames/herd';
import { screenNow } from '../../../party/clock';
import { liveScreens, type LiveDraw } from '../kits/live';
import { playNote } from '../sound';
import { FlagMark, FLAG_COLORS, FLAG_NAMES, drawCrosshair, drawFlag, drawGoat, drawMeadow, drawSplash } from './herd-art';
import { nameOf, useSecondsLeft, type MinigameProps, type MinigameScreens } from './types';

/** The hunters' colors: neither is a flag's. */
const HUNTER = ['#ff8a1f', '#ffe14d'];
const SNEAK = '#2f7d4f';
/** The strip along the top of the TV, in rem. */
const STRIP = 6;

const flagsIn = (n: number) => [0, 1, 2].filter((i) => n & (1 << i)).length;
const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function label(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string) {
  c.font = `700 ${size}px "Space Grotesk", sans-serif`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.strokeStyle = '#1f2430';
  c.lineWidth = size * 0.28;
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
}

function draw(s: HerdState, { ctx: c, w, h, time, rem, p }: LiveDraw) {
  const top = STRIP * rem;
  const k = Math.min(w / HERD_W, (h - top) / HERD_H);
  const ox = (w - HERD_W * k) / 2;
  const oy = top + (h - top - HERD_H * k) / 2;
  c.translate(ox, oy);
  c.scale(k, k);
  drawMeadow(c, -ox / k, -oy / k, (w - ox) / k, (h - oy) / k);
  const still = calm();
  s.flags.forEach((f, i) => {
    c.save();
    c.translate(f.x, f.y);
    c.fillStyle = 'rgb(255 255 255 / 0.22)';
    c.strokeStyle = FLAG_COLORS[i]!;
    c.lineWidth = 0.6;
    c.setLineDash([2.2, 1.8]);
    c.beginPath();
    c.arc(0, 0, FLAG_R, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
  });
  const things: { y: number; draw: () => void }[] = s.flags.map((f, i) => ({
    y: f.y,
    draw: () => {
      const since = s.rang[i] === null ? 9 : (s.t - s.rang[i]!) / LIVE_HZ;
      const ring = Math.max(0, 1 - since / 1.2);
      c.translate(f.x, f.y);
      if (ring > 0) {
        c.strokeStyle = `rgb(255 255 255 / ${ring})`;
        c.lineWidth = 1;
        c.beginPath();
        c.arc(0, 0, FLAG_R + (1 - ring) * 6, 0, Math.PI * 2);
        c.stroke();
      }
      drawFlag(c, i, still ? 0 : time * 2.4 + i, still ? 0 : ring);
    },
  }));
  s.goats.forEach((g, i) => {
    if (g.hit === null && g.seat !== null && s.sneaks.includes(g.seat) && isDone(s, g.seat)) {
      // Been to every flag: shown to everyone, glowing, and safe.
      const seat = g.seat;
      things.push({
        y: g.y,
        draw: () => {
          c.translate(g.x, g.y);
          const pulse = still ? 0.5 : (Math.sin(time * 4) + 1) / 2;
          c.fillStyle = `rgb(255 225 77 / ${0.35 + pulse * 0.25})`;
          c.strokeStyle = '#ffe14d';
          c.lineWidth = 0.8;
          c.beginPath();
          c.ellipse(0, -3.5, 7.5, 6.5, 0, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          drawGoat(c, g);
          label(c, `${nameOf(p, seat)} · safe`, 0, g.y < 14 ? 6 : -10, 3.4, '#ffe14d');
        },
      });
      return;
    }
    if (g.hit === null) {
      things.push({ y: g.y, draw: () => (c.translate(g.x, g.y), drawGoat(c, g)) });
      return;
    }
    // Splashed where it stood: a computer goat runs off, a sneak sits there dripping, named.
    const at = s.splashes.flatMap((x) => x.goats).find((x) => x.goat === i);
    if (!at) return;
    const ago = (s.t - g.hit) / LIVE_HZ;
    const y = at.y;
    if (g.seat !== null && s.sneaks.includes(g.seat)) {
      const seat = g.seat;
      things.push({
        y,
        draw: () => {
          c.translate(at.x, y);
          if (ago > 5) c.globalAlpha = 0.6;
          drawGoat(c, { face: g.face, going: false, held: 0 }, true);
          label(c, nameOf(p, seat), 0, y < 14 ? 5 : -10, 3.4, '#ffffff');
        },
      });
    } else if (ago < 3) {
      const face = at.x < HERD_W / 2 ? -1 : 1;
      things.push({ y, draw: () => (c.translate(at.x + face * Math.max(0, ago - 0.25) * 60, y), drawGoat(c, { face, going: true, held: ago * 170 })) });
    }
  });
  for (const t of things.sort((a, b) => a.y - b.y)) {
    c.save();
    t.draw();
    c.restore();
  }
  for (const x of s.splashes) {
    c.save();
    c.translate(x.x, x.y);
    drawSplash(c, SPLASH_R, (s.t - x.at) / LIVE_HZ / 0.7, still);
    c.restore();
  }
  const hunters = (p.view as LiveView<HerdHud>).a;
  for (const g of s.hunters) {
    const i = Math.max(0, hunters.indexOf(g.seat));
    c.save();
    c.translate(g.x, g.y);
    if (g.left <= 0) c.globalAlpha = 0.4;
    drawCrosshair(c, HUNTER[i % 2]!, SPLASH_R, still ? 0 : Math.max(0, 1 - (s.t - g.threw) / 15), i === 1);
    label(c, nameOf(p, g.seat), 0, g.y < 14 ? SPLASH_R + 5.5 : -SPLASH_R - 3, 3.2, HUNTER[i % 2]!);
    c.restore();
  }
}

/** Sounds, with one splash for everything that lands together. */
function after(s: HerdState) {
  for (const e of s.events) {
    if (e.t === 'throw') playNote(620, 0.09, { gain: 0.08 });
    if (e.t === 'miss') playNote(150, 0.18, { gain: 0.12, inMs: 60 });
    if (e.t === 'splash' && e.sneak) [660, 880, 1175].forEach((f, i) => playNote(f, 0.2, { gain: 0.13, inMs: 60 + i * 90 }));
    if (e.t === 'splash' && !e.sneak) [330, 262, 311, 247].forEach((f, i) => playNote(f, 0.1, { gain: 0.11, inMs: 60 + i * 75 }));
    if (e.t === 'ring') [1047, 1319].forEach((f, i) => playNote(f + e.flag * 90, 0.35, { gain: 0.12, inMs: i * 130 }));
    if (e.t === 'safe') [784, 988, 1175, 1568].forEach((f, i) => playNote(f, 0.22, { gain: 0.12, inMs: i * 90 }));
  }
}

const Balloon = ({ className, color }: { className?: string; color: string }) => (
  <svg viewBox="0 0 20 26" className={className} aria-hidden>
    <path d="M10 1c6 0 8.5 5 8 10c-.5 5-4 9-8 10c-4-1-7.5-5-8-10c-.5-5 2-10 8-10zM10 21l-3 4h6z" fill={color} stroke="#1f2430" strokeWidth={1.8} strokeLinejoin="round" />
  </svg>
);

function Over({ v, p }: { v: LiveView<HerdHud>; p: MinigameProps }) {
  const need = sneaksNeeded(v.b.length);
  const safe = v.b.filter((k) => v.hud.got[k] === ALL_FLAGS).length;
  const names = v.b.length <= 8;
  const waiting = useSecondsLeft(Math.max(0, v.goIn));
  return (
    <>
      <div className="absolute inset-x-0 top-0 flex items-center gap-5 bg-[#1f2430]/80 pr-36 pl-5 text-white" style={{ height: `${STRIP}rem` }}>
        {v.a.map((k, i) => (
          <div key={k} className="flex shrink-0 items-center gap-2">
            <span className="size-12 rounded-full border-4" style={{ borderColor: HUNTER[i % 2] }}>
              <Avatar name={nameOf(p, k)} src={p.people[k]?.picture ?? null} className="size-full" />
            </span>
            <span className="flex flex-col">
              <span className="max-w-28 truncate text-lg leading-tight font-bold">{nameOf(p, k)}</span>
              <span className="font-heading flex items-center gap-1.5 text-2xl leading-none font-bold tabular-nums">
                <Balloon className="h-6" color={HUNTER[i % 2]!} /> {v.hud.left[k] ?? 0}
              </span>
            </span>
          </div>
        ))}
        <span className="h-14 w-0.5 shrink-0 bg-white/30" />
        <span className="flex shrink-0 flex-col items-center" role="status">
          <span className="text-lg leading-tight font-bold">Safe</span>
          <span className="font-heading text-2xl leading-none font-bold tabular-nums">
            {safe} of {need}
          </span>
        </span>
        <div className="flex min-w-0 flex-1 items-center justify-between gap-1">
          {v.b.map((k) => {
            const out = v.hud.out.includes(k);
            const got = v.hud.got[k] ?? 0;
            return (
              <div key={k} className={cn('flex min-w-0 flex-1 flex-col items-center', out && 'opacity-45')}>
                <span className={cn('relative shrink-0', names ? 'size-10' : 'size-9 max-w-full')}>
                  <Avatar name={nameOf(p, k)} src={p.people[k]?.picture ?? null} className={cn('size-full', out && 'grayscale')} />
                  {out && (
                    <svg viewBox="0 0 24 24" className="absolute inset-0 size-full" aria-hidden>
                      <path d="M4 4 20 20M20 4 4 20" stroke="#ff5a4a" strokeWidth={4} strokeLinecap="round" />
                    </svg>
                  )}
                </span>
                {names && <span className="max-w-full truncate text-sm leading-tight font-semibold">{nameOf(p, k)}</span>}
                {names ? (
                  <span className="mt-0.5 flex items-center gap-px">
                    {[0, 1, 2].map((i) => (
                      <FlagMark key={i} i={i} on={!!(got & (1 << i))} className="size-4" />
                    ))}
                    <span className="font-heading ml-1 text-sm leading-none font-bold tabular-nums">+{sneakBonus(flagsIn(got), !out)}</span>
                  </span>
                ) : (
                  <span className="font-heading text-base leading-tight font-bold tabular-nums">{flagsIn(got)}/3</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {(waiting ?? 0) > 3 && (
        <p className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-[#1f2430]/85 px-6 py-2 text-2xl font-bold whitespace-nowrap text-white">
          {need === v.b.length ? `${need === 1 ? 'The sneak has' : `All ${need} sneaks have`}` : `${need} of the ${v.b.length} sneaks have`} to be safe at all three flags. Find your goat on your phone!
        </p>
      )}
    </>
  );
}

/** What this phone's stick last said, for working out where its own goat is. */
const Stick = createContext<{ current: { x: number; y: number } }>({ current: { x: 0, y: 0 } });

/** Your goat on your own phone: where it stands before GO, and about where it is after. */
function FindMe({ v, you }: { v: LiveView<HerdHud>; you: string }) {
  const stick = useContext(Stick);
  const { cast, takes } = v.hud;
  const herd = useMemo(() => lineup({ cast, seed: v.seed }), [cast.join(), v.seed]);
  const go = useRef<number | null>(null);
  // The earliest GO any view says is the closest: the others came late.
  const says = screenNow() + v.goIn;
  go.current = go.current === null ? says : Math.min(go.current, says);
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    const key = `games:quest:herd:${v.seed}:${takes}:${you}`;
    const steps = () => Math.max(0, Math.floor(((screenNow() - go.current!) * LIVE_HZ) / 1000));
    let m = meAt({ cast, seed: v.seed }, you, takes ? steps() : 0);
    try {
      // A reloaded phone goes on from where it was: it stood still while it was away.
      const kept = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Me | null;
      if (kept && Number.isFinite(kept.x) && Number.isFinite(kept.y) && Number.isInteger(kept.t)) m = { ...kept, going: false };
    } catch {
      // Starts from the seed.
    }
    if (!m) return;
    const mine = m;
    let raf = 0;
    let shown = '';
    let kept = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const due = steps();
      // Away more than a few seconds: the TV had this stick let go.
      if (due - mine.t > LIVE_HZ * 3) mine.t = due;
      for (; mine.t < due; mine.t++) stride(mine, wayOf(stick.current));
      const text = `${mine.x.toFixed(1)},${mine.y.toFixed(1)}`;
      if (text === shown) return;
      shown = text;
      setMe({ ...mine });
      if (mine.t - kept > LIVE_HZ / 6) {
        kept = mine.t;
        try {
          sessionStorage.setItem(key, JSON.stringify(mine));
        } catch {
          // Only a reload would miss it.
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [v.seed, takes, you, stick]);

  const before = v.goIn > 0 && (me?.t ?? 0) === 0;
  const got = v.hud.got[you] ?? 0;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="font-heading text-center text-lg leading-tight font-bold" role="status">
        {before ? 'Find your goat on the TV!' : got === ALL_FLAGS ? 'All three flags! You’re safe now' : 'You’re about here'}
      </p>
      <svg viewBox={`0 0 ${HERD_W} ${HERD_H}`} className="w-full rounded-2xl border-2 border-[#1f2430]" style={{ background: '#7fb65a' }} role="img" aria-label={before ? 'The herd, with your goat ringed' : 'The field, with about where your goat is'}>
        {herd.flags.map((f, i) => (
          <g key={i} transform={`translate(${f.x} ${f.y})`}>
            <circle r={FLAG_R} fill="#fff" fillOpacity={0.25} stroke={FLAG_COLORS[i]} strokeWidth={1} strokeDasharray="2.5 2" />
            <g transform="translate(-3 -14)" color="#1f2430">
              <FlagOn i={i} on={!!(got & (1 << i))} />
            </g>
          </g>
        ))}
        {before && herd.goats.map((g, i) => <ellipse key={i} cx={g.x} cy={g.y - 3.5} rx={3.4} ry={2.7} fill="#fbf6ea" stroke="#1f2430" strokeWidth={0.7} />)}
        {me && (
          <g transform={`translate(${me.x} ${me.y - 3.5})`}>
            <circle r={8} fill="#ffe14d" fillOpacity={0.3} stroke="#1f2430" strokeWidth={2.6} />
            <circle r={8} fill="none" stroke="#ffe14d" strokeWidth={1.4} />
            <ellipse rx={3.4} ry={2.7} fill="#ffe14d" stroke="#1f2430" strokeWidth={0.9} />
          </g>
        )}
      </svg>
      <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm font-semibold">
        {[0, 1, 2].map((i) => (
          <span key={i} className="flex items-center gap-1">
            <FlagMark i={i} on={!!(got & (1 << i))} className="size-5" /> {FLAG_NAMES[i]}
          </span>
        ))}
        <span className="font-heading tabular-nums">+{sneakBonus(flagsIn(got), true)} if you stay dry</span>
      </p>
    </div>
  );
}

/** A flag on the phone's map: its color always, a check once it has rung for you. */
function FlagOn({ i, on }: { i: number; on: boolean }) {
  return (
    <>
      <path d="M3 14V0" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" />
      <path d="M3.5 0h10v7h-10z" fill={FLAG_COLORS[i]} stroke="currentColor" strokeWidth={0.8} strokeLinejoin="round" />
      {on && <path d="m5.5 3.5 2 2 4-4" fill="none" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />}
    </>
  );
}

const screens = liveScreens<HerdState, HerdHud>({
  sim: herdSim,
  draw,
  after,
  Over,
  pad(v, p) {
    if (v.a.includes(p.you ?? '')) {
      const left = v.hud.left[p.you!] ?? 0;
      const color = HUNTER[v.a.indexOf(p.you!) % 2]!;
      return {
        button: 'Throw!',
        disabled: left <= 0,
        hint: 'Drag to aim',
        // Dark enough for the button's white words.
        color: '#b4530a',
        top: (
          <div className="flex flex-col items-center gap-1 text-center">
            <p className="font-heading text-lg leading-tight font-bold">Splash every sneak before they reach all three flags</p>
            <p className="font-heading flex items-center gap-2 text-3xl font-bold tabular-nums" role="status">
              <Balloon className="h-9" color={color} /> {left} <span className="text-muted-foreground text-base font-semibold">{left === 1 ? 'balloon left' : 'balloons left'}</span>
            </p>
          </div>
        ),
      };
    }
    return { button: null, hint: 'Drag to walk. Let go to graze', color: SNEAK, top: p.you && <FindMe key={v.seed} v={v} you={p.you} /> };
  },
  Out(v, p) {
    const you = p.you ?? '';
    if (v.a.includes(you) || (v.b.includes(you) && !v.hud.out.includes(you))) return null;
    if (!v.b.includes(you)) return <p className="font-heading py-10 text-center text-2xl font-bold">Watch the TV!</p>;
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-center" role="status">
        <Balloon className="h-20" color="#7fd0ff" />
        <p className="font-heading text-3xl font-bold">Splash! You’re out</p>
        <p className="text-muted-foreground">
          {[`No flags, so no marbles of your own this time.`, 'Your flag earns you a marble.', 'Your 2 flags earn you 2 marbles.'][flagsIn(v.hud.got[you] ?? 0)] ?? ''} Cheer on the other sneaks, but don’t point at them.
        </p>
      </div>
    );
  },
  wins: { a: (v) => (v.a.length > 1 ? 'The hunters win!' : 'The hunter wins!'), b: () => 'The sneaks win!' },
});

/** The kit's phone, listening in on its own stick on the way out. */
function Phone(p: MinigameProps) {
  const stick = useRef({ x: 0, y: 0 });
  const { stream } = p;
  const heard = useMemo(
    () =>
      stream && {
        ...stream,
        send(m: unknown, ...rest: []) {
          const i = m as { x?: number; y?: number };
          stick.current = { x: i.x ?? 0, y: i.y ?? 0 };
          stream.send(m, ...rest);
        },
      },
    [stream],
  );
  return (
    <Stick.Provider value={stick}>
      <screens.Phone {...p} stream={heard} />
    </Stick.Provider>
  );
}

const herd: MinigameScreens = { Phone, Tv: screens.Tv };
export default herd;
