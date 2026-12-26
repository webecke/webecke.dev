/**
 * The jobs: little games that take a few seconds each. Every one works with a tap, a
 * mouse or the keyboard. `onDone` fires once when it's finished; the page then tells
 * the game.
 */
import { Button, cn } from '@webecke/ui';
import { X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Minigame } from '../../../shared/undertow/map';
import { screensHeld } from '../../party/clock';

export function JobDialog({ title, game, onDone, onClose }: { title: string; game: Minigame; onDone: () => void; onClose: () => void }) {
  const [finished, setFinished] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    box.current?.querySelector<HTMLElement>('button:not([aria-label="Close"])')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const done = () => {
    if (finished) return;
    setFinished(true);
    onDone();
  };
  const Game = GAMES[game];
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px]" onPointerDown={(e) => e.stopPropagation()}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} className="bg-card relative w-full max-w-sm rounded-2xl border p-4 shadow-2xl">
        <div className="mb-3 flex items-center gap-2">
          <h3 className="flex-1 text-lg font-bold">{title}</h3>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
            <X />
          </Button>
        </div>
        {finished ? <p className="text-(--glow) py-10 text-center text-xl font-bold">Done!</p> : <Game onDone={done} />}
      </div>
    </div>
  );
}

type GameProps = { onDone: () => void };

const GAMES: Record<Minigame, (p: GameProps) => ReactNode> = {
  sonar: Sonar,
  pressure: Pressure,
  cables: Cables,
  barnacles: Barnacles,
  breakers: Breakers,
  keypad: Keypad,
  valve: Valve,
};

function useFrame(fn: (dt: number) => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (t: number) => {
      // A job stands still while a party's host has the game paused.
      if (!screensHeld()) ref.current(Math.min(0.1, (t - last) / 1000));
      last = t;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground mb-3 text-sm">{children}</p>;
}

/** Ping when the sweep crosses the blip, three times. */
function Sonar({ onDone }: GameProps) {
  const [angle, setAngle] = useState(0);
  const [blip, setBlip] = useState(() => 60 + Math.random() * 240);
  const [hits, setHits] = useState(0);
  const [miss, setMiss] = useState(false);
  useFrame((dt) => setAngle((a) => (a + dt * 150) % 360));
  const ping = () => {
    const diff = Math.abs(((angle - blip + 540) % 360) - 180);
    if (diff < 24) {
      const n = hits + 1;
      setHits(n);
      if (n >= 3) return onDone();
      setBlip((angle + 90 + Math.random() * 180) % 360);
    } else {
      setMiss(true);
      setTimeout(() => setMiss(false), 300);
    }
  };
  const rad = (d: number) => ((d - 90) * Math.PI) / 180;
  return (
    <div className="flex flex-col items-center">
      <Hint>Press Ping as the sweep passes the blip. {hits}/3</Hint>
      <svg viewBox="-100 -100 200 200" className={cn('size-56 rounded-full', miss && 'abyss-shake')} aria-hidden>
        <circle r="96" fill="#04261f" stroke="#5fe3c0" strokeWidth="3" />
        {[30, 60, 90].map((r) => (
          <circle key={r} r={r} fill="none" stroke="#5fe3c0" strokeOpacity="0.25" />
        ))}
        <line x1="0" y1="0" x2={Math.cos(rad(angle)) * 96} y2={Math.sin(rad(angle)) * 96} stroke="#5fe3c0" strokeWidth="3" />
        <circle cx={Math.cos(rad(blip)) * 62} cy={Math.sin(rad(blip)) * 62} r="8" fill="#ffe066" />
      </svg>
      <Button size="lg" className="mt-4 w-40" onClick={ping}>
        Ping
      </Button>
    </div>
  );
}

/** Hold to pump, let go in the green. */
function Pressure({ onDone }: GameProps) {
  const [level, setLevel] = useState(0);
  const [holding, setHolding] = useState(false);
  const [note, setNote] = useState('Hold Pump, let go in the green.');
  useFrame((dt) => {
    if (!holding) return;
    setLevel((l) => {
      const n = l + dt * 0.45;
      if (n > 1) {
        setHolding(false);
        setNote('Too much! It blew. Try again.');
        return 0;
      }
      return n;
    });
  });
  const release = () => {
    if (!holding) return;
    setHolding(false);
    if (level >= 0.62 && level <= 0.82) onDone();
    else {
      setNote(level < 0.62 ? 'Not enough. Try again.' : 'Too much. Try again.');
      setLevel(0);
    }
  };
  return (
    <div className="flex flex-col items-center">
      <Hint>{note}</Hint>
      <div className="relative h-52 w-16 overflow-hidden rounded-xl border-2 border-[#ffb347] bg-[#2a1a08]">
        <div className="absolute inset-x-0 bg-[#3fbf5a]/45" style={{ bottom: '62%', height: '20%' }} />
        <div className="absolute inset-x-0 bottom-0 bg-[#ffb347]" style={{ height: `${level * 100}%` }} />
      </div>
      <Button
        size="lg"
        className="mt-4 w-40 touch-none select-none"
        onPointerDown={() => setHolding(true)}
        onPointerUp={release}
        onPointerLeave={release}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
            e.preventDefault();
            setHolding(true);
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') release();
        }}
      >
        Pump
      </Button>
    </div>
  );
}

const WIRE = ['#ff5d5d', '#3d7bff', '#f5d63d', '#ff7bd0'];
const WIRE_NAMES = ['red', 'blue', 'yellow', 'pink'];

/** Tap a plug, then the socket of the same color. */
function Cables({ onDone }: GameProps) {
  const right = useMemo(() => [0, 1, 2, 3].sort(() => Math.random() - 0.5), []);
  const [held, setHeld] = useState<number | null>(null);
  const [joined, setJoined] = useState<number[]>([]);
  const [wrong, setWrong] = useState(false);
  const plug = (i: number) => !joined.includes(i) && setHeld(i);
  const socket = (i: number) => {
    if (held === null || joined.includes(i)) return;
    if (held === i) {
      const n = [...joined, i];
      setJoined(n);
      setHeld(null);
      if (n.length === 4) onDone();
    } else {
      setWrong(true);
      setTimeout(() => setWrong(false), 300);
    }
  };
  return (
    <div>
      <Hint>Tap a wire, then the socket of its color.</Hint>
      <div className={cn('relative flex justify-between', wrong && 'abyss-shake')}>
        <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {joined.map((i) => (
            <line key={i} x1="18" y1={12.5 + i * 25} x2="82" y2={12.5 + right.indexOf(i) * 25} stroke={WIRE[i]} strokeWidth="3" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => plug(i)}
              aria-label={`${WIRE_NAMES[i]} wire`}
              aria-pressed={held === i}
              className={cn('focus-visible:ring-ring h-12 w-14 rounded-lg border-4 focus-visible:ring-2 focus-visible:outline-none', held === i && 'ring-foreground ring-2')}
              style={{ background: WIRE[i], borderColor: joined.includes(i) ? '#fff' : 'transparent' }}
            />
          ))}
        </div>
        <div className="flex flex-col gap-2">
          {right.map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => socket(i)}
              aria-label={`${WIRE_NAMES[i]} socket`}
              className="focus-visible:ring-ring flex h-12 w-14 items-center justify-center rounded-lg border-2 bg-black/40 focus-visible:ring-2 focus-visible:outline-none"
              style={{ borderColor: WIRE[i] }}
            >
              <span className="size-4 rounded-full" style={{ background: joined.includes(i) ? WIRE[i] : '#111' }} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Scrape off every barnacle (two taps each). */
function Barnacles({ onDone }: GameProps) {
  const spots = useMemo(
    () => Array.from({ length: 6 }, (_, i) => ({ a: (i / 6) * Math.PI * 2 + Math.random() * 0.6, r: 22 + Math.random() * 18 })),
    [],
  );
  const [left, setLeft] = useState(() => spots.map(() => 2));
  const scrape = (i: number) => {
    const n = left.map((v, j) => (j === i ? Math.max(0, v - 1) : v));
    setLeft(n);
    if (n.every((v) => v === 0)) onDone();
  };
  return (
    <div className="flex flex-col items-center">
      <Hint>Tap each barnacle until it comes off.</Hint>
      <div className="relative size-60 rounded-full border-8 border-[#c99a3e] bg-[radial-gradient(circle_at_40%_35%,#3fc3e0,#0b3a4e)]">
        {spots.map((s, i) =>
          left[i] ? (
            <button
              key={i}
              type="button"
              onClick={() => scrape(i)}
              aria-label="Barnacle"
              className={cn('focus-visible:ring-ring absolute size-12 -translate-1/2 rounded-full border-4 border-[#e9e2cf] bg-[#b9ae94] focus-visible:ring-2 focus-visible:outline-none', left[i] === 1 && 'scale-75 opacity-70')}
              style={{ left: `${50 + Math.cos(s.a) * s.r}%`, top: `${50 + Math.sin(s.a) * s.r}%` }}
            />
          ) : null,
        )}
      </div>
    </div>
  );
}

/** Flip every switch on. */
function Breakers({ onDone }: GameProps) {
  const [on, setOn] = useState(() => {
    const a = Array.from({ length: 8 }, () => Math.random() < 0.5);
    if (a.every(Boolean)) a[3] = false;
    return a;
  });
  const flip = (i: number) => {
    const n = on.map((v, j) => (j === i ? !v : v));
    setOn(n);
    if (n.every(Boolean)) onDone();
  };
  return (
    <div>
      <Hint>Flip every switch on.</Hint>
      <div className="grid grid-cols-4 gap-2">
        {on.map((v, i) => (
          <button
            key={i}
            type="button"
            onClick={() => flip(i)}
            aria-pressed={v}
            aria-label={`Switch ${i + 1}`}
            className="focus-visible:ring-ring flex h-20 flex-col items-center justify-between rounded-lg border bg-black/30 p-2 focus-visible:ring-2 focus-visible:outline-none"
          >
            <span className={cn('size-3 rounded-full', v ? 'bg-[#5fe3c0] shadow-[0_0_8px_#5fe3c0]' : 'bg-[#552]')} />
            <span className={cn('h-8 w-5 rounded-md border-2 transition-transform', v ? 'border-[#5fe3c0] bg-[#5fe3c0]/40' : 'translate-y-1 border-[#888] bg-[#333]')} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Type the code on the note. */
function Keypad({ onDone }: GameProps) {
  const code = useMemo(() => String(Math.floor(1000 + Math.random() * 9000)), []);
  const [typed, setTyped] = useState('');
  const [wrong, setWrong] = useState(false);
  const press = (k: string) => {
    if (k === 'C') return setTyped('');
    const n = (typed + k).slice(0, 4);
    setTyped(n);
    if (n.length === 4) {
      if (n === code) onDone();
      else {
        setWrong(true);
        setTimeout(() => {
          setWrong(false);
          setTyped('');
        }, 400);
      }
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      if (e.key === 'Backspace') setTyped((t) => t.slice(0, -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex w-full items-center justify-between gap-3">
        <div className="-rotate-2 rounded-md bg-[#fff6c8] px-3 py-2 font-mono text-lg font-bold text-[#3a2a00] shadow">Code: {code}</div>
        <div className={cn('flex h-12 flex-1 items-center justify-center rounded-lg bg-black/50 font-mono text-2xl tracking-[0.4em] text-[#8fd3ff]', wrong && 'abyss-shake text-red-400')} aria-live="polite">
          {typed.padEnd(4, '·')}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0'].map((k) => (
          <Button key={k} variant="outline" size="lg" className="w-16 text-xl" onClick={() => press(k)} aria-label={k === 'C' ? 'Clear' : k}>
            {k}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** Hold to turn the wheel two full turns. */
function Valve({ onDone }: GameProps) {
  const [turned, setTurned] = useState(0);
  const [holding, setHolding] = useState(false);
  useFrame((dt) => {
    if (!holding) return;
    setTurned((t) => {
      const n = t + dt * 260;
      if (n >= 720) {
        setHolding(false);
        setTimeout(onDone, 0);
      }
      return Math.min(720, n);
    });
  });
  const stop = () => setHolding(false);
  return (
    <div className="flex flex-col items-center">
      <Hint>Hold Turn until the valve is shut.</Hint>
      <svg viewBox="-60 -60 120 120" className="size-48" aria-hidden>
        <circle r="56" fill="none" stroke="#333" strokeWidth="6" />
        <circle r="56" fill="none" stroke="#ff6b6b" strokeWidth="6" strokeDasharray={`${(turned / 720) * 352} 352`} transform="rotate(-90)" />
        <g transform={`rotate(${turned})`}>
          <circle r="40" fill="none" stroke="#c99a3e" strokeWidth="8" />
          {[0, 60, 120].map((a) => (
            <line key={a} x1="-40" y1="0" x2="40" y2="0" stroke="#c99a3e" strokeWidth="6" transform={`rotate(${a})`} />
          ))}
          <circle r="9" fill="#7d5a1c" />
        </g>
      </svg>
      <Button
        size="lg"
        className="mt-3 w-40 touch-none select-none"
        onPointerDown={() => setHolding(true)}
        onPointerUp={stop}
        onPointerLeave={stop}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
            e.preventDefault();
            setHolding(true);
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') stop();
        }}
      >
        Turn
      </Button>
    </div>
  );
}
