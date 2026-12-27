/**
 * Marble Jar on the phones and the TV (shared/quest/minigames/marblejar.ts).
 *
 * - **Phone:** a big keypad (or the number keys). A guess is saved as it's typed, so time running
 *   out never loses it, and it can change until then. A sharp eye's phone has the picture too, a
 *   little longer than the TV. Nobody's phone says how a round went until the TV has shown it.
 * - **TV:** the picture between the two sides, then a cloth over it and who has guessed. At the
 *   reveal every guess lands on a number line, each side's answer steps forward, then how many
 *   there were (`revealAt` has when what happens).
 *
 * The reveal goes by how long it's been on the screens' clock (src/party/clock.ts), so it holds
 * while the party's paused and a TV that opens late is where the others are.
 */
import { Avatar, cn } from '@webecke/ui';
import { Check, Delete } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { JAR_MAX, JAR_REVEAL_MS, JAR_TO_WIN, type JarView } from '../../../../shared/quest/minigames/marblejar';
import { screenNow, useScreenNow } from '../../../party/clock';
import { playNote } from '../sound';
import { BACKDROP, CoveredScene, JarScene } from './marblejar-art';
import { nameOf, useClockBeeps, useSecondsLeft, type MinigameProps, type MinigameScreens } from './types';

/** When each part of the reveal happens, in ms from its start. */
export const revealAt = { land: 300, landed: 1_600, crowd: 2_300, eyes: 3_500, count: 5_000, told: 5_700 };

const EYES = '#c2410c';
const CROWD = '#1d4ed8';
const GOLD = '#ffd36a';
const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const eyesName = (v: JarView, p: MinigameProps) => (v.eyes.length === 1 ? nameOf(p, v.eyes[0]!) : 'The sharp eyes');
const winLine = (v: JarView, p: MinigameProps) => (v.winner === 'a' ? `${eyesName(v, p)} ${v.eyes.length === 1 ? 'wins' : 'win'}!` : 'The crowd wins!');

/** How long the reveal has been going (null when it isn't on), kept from its first view so later ones don't nudge it. */
function useReveal(v: JarView): number | null {
  const on = v.phase === 'reveal';
  const start = useRef<{ round: number; at: number } | null>(null);
  const now = useScreenNow(on, 100);
  if (!on) return null;
  if (start.current?.round !== v.round) start.current = { round: v.round, at: screenNow() - Math.max(0, JAR_REVEAL_MS - v.endsIn) };
  return Math.max(0, Math.max(now, screenNow()) - start.current.at);
}

/** How a round went, in a line. */
function roundLine(v: JarView, p: MinigameProps): string {
  const s = v.shown!;
  if (s.won === 'a') return `${eyesName(v, p)} ${v.eyes.length === 1 ? 'was' : 'were'} closer!`;
  if (s.won === 'b') return 'The crowd was closer!';
  return s.a === null && s.b === null ? 'Nobody guessed!' : 'Just as close! Nobody takes it.';
}

function Face({ p, k, className, children }: { p: MinigameProps; k: string; className?: string; children?: ReactNode }) {
  return (
    <span className={cn('relative inline-block shrink-0 rounded-full p-[0.2rem]', className)} style={{ background: p.colors?.[k] ?? '#94a3b8' }}>
      <Avatar name={nameOf(p, k)} src={p.people[k]?.picture ?? null} className="size-full" />
      {children}
    </span>
  );
}

function Seconds({ v, className }: { v: JarView; className?: string }) {
  const left = useSecondsLeft(v.phase === 'guess' ? v.endsIn : null);
  if (left === null) return null;
  return (
    <span className={cn('font-heading font-bold tabular-nums', left <= 5 && 'motion-safe:animate-pulse', className)} role="timer" aria-label={`${left} seconds to guess`}>
      {left}
    </span>
  );
}

// ---------- The TV ----------

function Pips({ n, color, label }: { n: number; color: string; label: string }) {
  return (
    <span className="flex gap-[0.4rem]" role="img" aria-label={`${label}: ${n} of ${JAR_TO_WIN} rounds`}>
      {Array.from({ length: JAR_TO_WIN }, (_, i) => (
        <span key={i} className="size-[1.4rem] rounded-full border-[0.2rem] border-white" style={{ background: i < n ? color : 'transparent' }} />
      ))}
    </span>
  );
}

/** One side of the stage: who's on it, and who has guessed. */
function SidePanel({ p, v, side, score }: { p: MinigameProps; v: JarView; side: 'a' | 'b'; score: number }) {
  const who = side === 'a' ? v.eyes : v.crowd;
  const many = who.length > 8;
  const named = who.length <= 8;
  const title = side === 'a' ? (who.length > 1 ? 'Sharp Eyes' : 'Sharp Eye') : 'The Crowd';
  return (
    <div className="flex w-[19.5rem] shrink-0 flex-col items-center gap-[0.9rem] rounded-[1.6rem] px-[0.8rem] py-[1rem]" style={{ background: side === 'a' ? EYES : CROWD }}>
      <p className="font-heading text-[2.1rem] leading-none font-bold">{title}</p>
      <Pips n={score} color={GOLD} label={title} />
      <div className={cn('flex min-h-0 flex-1 flex-wrap content-center items-start justify-center', many ? 'gap-[0.45rem]' : 'gap-x-[0.7rem] gap-y-[0.6rem]')}>
        {who.map((k) => (
          <span key={k} className={cn('flex flex-col items-center', named && 'w-[8.6rem]')}>
            <Face p={p} k={k} className={many ? 'size-[3.7rem]' : who.length > 4 ? 'size-[3.9rem]' : 'size-[5.2rem]'}>
              {v.guessed.includes(k) && (
                <span className="absolute -right-[0.35rem] -bottom-[0.25rem] flex size-[1.7rem] items-center justify-center rounded-full bg-[#16a34a] ring-[0.15rem] ring-white">
                  <Check className="size-[1.1rem]" strokeWidth={4} aria-label="Guessed" />
                </span>
              )}
            </Face>
            {named && <span className="w-full truncate text-center text-[1.35rem] leading-tight font-semibold">{nameOf(p, k)}</span>}
          </span>
        ))}
      </div>
    </div>
  );
}

const LINE_W = 1600;
const LINE_H = 640;
/** The line; under it a band for its numbers and the answer, so nobody's face is covered; then the sharp eyes' side. */
const AXIS = 304;
const BAND = 112;

/** The number line's ends: round tens round every guess, though one wild one doesn't squash the rest. */
export function lineEnds(n: number, guesses: number[]): { lo: number; hi: number } {
  const most = Math.max(n * 2, 40);
  const seen = [n, ...guesses.map((g) => Math.min(g, most))];
  const lo = Math.floor((Math.min(...seen) - 3) / 10) * 10;
  const hi = Math.ceil((Math.max(...seen) + 3) / 10) * 10;
  return { lo: Math.max(0, lo), hi: Math.max(hi, Math.max(0, lo) + 30) };
}

/** Where each guess stands: over its number, on top of any it would cover. `r` is a face's radius. */
export function stack(guesses: [string, number][], x: (n: number) => number, r: number): { k: string; n: number; x: number; row: number }[] {
  const rows: number[][] = [];
  return [...guesses]
    .sort((a, b) => a[1] - b[1])
    .map(([k, n]) => {
      const at = x(n);
      let row = 0;
      while (rows[row]?.some((o) => Math.abs(o - at) < r * 2 + 2)) row++;
      (rows[row] ??= []).push(at);
      return { k, n, x: at, row };
    });
}

function Flag({ x, up, color, title, n, show }: { x: number; up: boolean; color: string; title: string; n: number | null; show: boolean }) {
  if (n === null) return null;
  const at = Math.max(190, Math.min(LINE_W - 190, x));
  const y = up ? 8 : LINE_H - 88;
  return (
    <div className="absolute inset-0 transition-opacity duration-300" style={{ opacity: show ? 1 : 0 }}>
      <span className="absolute w-[0.45%] -translate-x-1/2" style={{ left: `${(x / LINE_W) * 100}%`, background: color, top: `${((up ? y + 70 : AXIS + BAND) / LINE_H) * 100}%`, height: `${((up ? AXIS - y - 70 : y - AXIS - BAND) / LINE_H) * 100}%` }} />
      <span className="font-heading absolute -translate-x-1/2 rounded-full border-[0.25rem] border-white px-[1.4rem] py-[0.2rem] text-[2.2rem] leading-tight font-bold whitespace-nowrap shadow-lg" style={{ left: `${(at / LINE_W) * 100}%`, top: `${(y / LINE_H) * 100}%`, background: color }}>
        {title}: {n}
      </span>
    </div>
  );
}

/** The reveal: the crowd's guesses over the line, the sharp eyes' under it. */
function NumberLine({ p, v, at }: { p: MinigameProps; v: JarView; at: number }) {
  const s = v.shown!;
  const guesses = Object.entries(s.guesses);
  const { lo, hi } = lineEnds(s.n, guesses.map(([, n]) => n));
  const x = (n: number) => 90 + ((Math.max(lo, Math.min(hi, n)) - lo) / (hi - lo)) * (LINE_W - 180);
  const eyes = guesses.filter(([k]) => v.eyes.includes(k));
  const crowd = guesses.filter(([k]) => !v.eyes.includes(k));
  // As big as fits: a pile of the same guess shrinks them all.
  const fit = (list: [string, number][], room: number, most: number) => {
    for (let r = most; ; r -= 2) {
      const at = stack(list, x, r);
      if (r <= 12 || at.every((o) => (o.row + 1) * (r * 2 + 3) + 8 <= room)) return { r, at };
    }
  };
  const up = fit(crowd, 215, 44);
  const down = fit(eyes, 130, 46);
  const every = (hi - lo) / 10 > 12 ? 20 : 10;
  const ticks = Array.from({ length: Math.floor((hi - lo) / every) + 1 }, (_, i) => lo + i * every);
  const all = [...up.at.map((o) => ({ ...o, r: up.r, side: -1 })), ...down.at.map((o) => ({ ...o, r: down.r, side: 1 }))];
  const still = reduceMotion();
  const counted = at >= revealAt.count;
  return (
    <div className="flex h-full items-center justify-center p-[0.8rem]">
      <div className="relative max-h-full w-full" style={{ aspectRatio: `${LINE_W} / ${LINE_H}`, maxWidth: 'calc((100vh - 13rem) * 2.2)' }}>
        <span className="absolute h-[1.2%] -translate-y-1/2 rounded-full bg-white" style={{ left: '3%', right: '3%', top: `${(AXIS / LINE_H) * 100}%` }} />
        <span className="absolute w-[0.8%] -translate-x-1/2 rounded-full transition-opacity duration-500" style={{ left: `${(x(s.n) / LINE_W) * 100}%`, background: GOLD, top: '14%', height: '71%', opacity: counted ? 0.85 : 0 }} />
        <Flag x={x(s.b ?? 0)} up color={CROWD} title="The crowd" n={s.b} show={at >= revealAt.crowd} />
        <Flag x={x(s.a ?? 0)} up={false} color={EYES} title={v.eyes.length === 1 ? nameOf(p, v.eyes[0]!) : 'Sharp eyes'} n={s.a} show={at >= revealAt.eyes} />
        {ticks.map((n) => (
          <span key={n} className="absolute text-[1.35rem] leading-none font-semibold text-white/75 tabular-nums" style={{ left: `${(x(n) / LINE_W) * 100}%`, top: `${((AXIS + 38) / LINE_H) * 100}%`, transform: 'translateX(-50%)', opacity: counted && Math.abs(x(n) - x(s.n)) < 110 ? 0 : 1 }}>
            {n}
          </span>
        ))}
        {all.map((o, i) => {
          const landed = at >= revealAt.land + ((revealAt.landed - revealAt.land) * i) / Math.max(1, all.length);
          const y = AXIS + o.side * ((o.side > 0 ? BAND : 10) + o.r + o.row * (o.r * 2 + 3));
          return (
            <span
              key={o.k}
              className={cn('absolute', !still && 'transition-all duration-500 ease-out')}
              style={{ left: `${(o.x / LINE_W) * 100}%`, top: `${(y / LINE_H) * 100}%`, width: `${((o.r * 2) / LINE_W) * 100}%`, opacity: landed ? 1 : 0, transform: `translate(-50%, -50%)${landed || still ? '' : ` translateY(${o.side * 9}rem)`}` }}
            >
              <Face p={p} k={o.k} className="aspect-square w-full p-[7%]!" />
              {o.r >= 34 && (
                <span className="absolute -bottom-[0.55rem] left-1/2 -translate-x-1/2 rounded-full bg-[#1b1530] px-[0.5rem] text-[1.15rem] leading-tight font-bold tabular-nums" aria-label={`${nameOf(p, o.k)} said ${o.n}`}>
                  {o.n}
                </span>
              )}
            </span>
          );
        })}
        <div className={cn('absolute inset-0', !still && 'transition-all duration-500')} style={{ opacity: counted ? 1 : 0, transform: counted || still ? undefined : 'translateY(-6rem)' }}>
          <span className="font-heading absolute flex min-w-[7rem] -translate-x-1/2 -translate-y-1/2 justify-center rounded-[1.2rem] border-[0.35rem] border-[#1b1530] px-[1rem] text-[4rem] leading-[1.1] font-bold text-[#1b1530] tabular-nums shadow-2xl" style={{ left: `${(x(s.n) / LINE_W) * 100}%`, top: `${((AXIS + BAND / 2 + 3) / LINE_H) * 100}%`, background: GOLD }}>
            {s.n}
          </span>
        </div>
      </div>
    </div>
  );
}

function JarTv(p: MinigameProps) {
  const v = p.view as JarView;
  const endAt = useMemo(() => (v.phase === 'guess' ? screenNow() + v.endsIn : null), [v]);
  useClockBeeps(endAt, `jar-${v.round}`);
  const at = useReveal(v);
  const told = at === null || at >= revealAt.told;
  // The numbers' sounds, once each, and none for what a late TV missed.
  const heard = useRef<{ round: number; at: number } | null>(null);
  useEffect(() => {
    if (at === null) return;
    const from = heard.current?.round === v.round ? heard.current.at : at;
    heard.current = { round: v.round, at };
    const passed = (t: number) => from < t && at >= t;
    if (passed(revealAt.crowd)) playNote(392, 0.25);
    if (passed(revealAt.eyes)) playNote(494, 0.25);
    if (passed(revealAt.count)) [523, 659, 784].forEach((f, i) => playNote(f, 0.35, { inMs: i * 90 }));
  }, [at, v.round]);
  const ended = v.phase === 'end' || v.phase === 'done';
  // Until the TV has said who was closer, the score is as it was.
  const s = v.shown;
  const score = told || !s?.won ? v.score : { ...v.score, [s.won]: v.score[s.won] - 1 };
  const line = v.phase === 'show' ? `How many ${v.kind}?` : v.phase === 'look' ? `Sharp ${v.eyes.length > 1 ? 'eyes get' : 'eye gets'} a longer look…` : v.phase === 'guess' ? `So, how many ${v.kind}?` : !s ? '' : told ? roundLine(v, p) : `How many ${v.kind} were there?`;
  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-[#1b1530] text-white">
      <header className="flex h-[6.6rem] shrink-0 items-center gap-[1.6rem] px-[1.8rem]">
        <p className="font-heading min-w-0 flex-1 truncate text-[3rem] leading-tight font-bold" role="status">
          {ended ? winLine(v, p) : line}
        </p>
        {v.phase === 'reveal' && (
          <span className="flex shrink-0 flex-col items-end gap-[0.4rem] text-[1.4rem] leading-none font-semibold">
            <span className="flex items-center gap-[0.7rem]">
              {v.eyes.length > 1 ? 'Sharp Eyes' : 'Sharp Eye'} <Pips n={score.a} color={EYES} label="Sharp Eyes" />
            </span>
            <span className="flex items-center gap-[0.7rem]">
              The Crowd <Pips n={score.b} color={CROWD} label="The Crowd" />
            </span>
          </span>
        )}
        <span className="shrink-0 text-[1.7rem] font-semibold text-[#ffd36a]">Round {v.round + 1}</span>
        <Seconds v={v} className="w-[5rem] shrink-0 text-right text-[4.4rem] leading-none" />
      </header>
      <div className="min-h-0 flex-1">
        {v.phase === 'reveal' && s ? (
          <NumberLine p={p} v={v} at={at ?? 0} />
        ) : (
          <div className="flex h-full gap-[1rem] px-[1rem] pb-[1rem]">
            {/* While it's up, the picture has the stage to itself. */}
            {v.phase !== 'show' && <SidePanel p={p} v={v} side="a" score={score.a} />}
            <div className="relative min-w-0 flex-1 overflow-hidden rounded-[1.6rem]" style={{ background: BACKDROP[v.kind] }}>
              {v.picture ? <JarScene picture={v.picture} className="absolute inset-0 size-full" /> : <CoveredScene kind={v.kind} className="absolute inset-0 size-full" />}
            </div>
            {v.phase !== 'show' && <SidePanel p={p} v={v} side="b" score={score.b} />}
          </div>
        )}
      </div>
      {ended && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-[1.6rem] bg-black/65 px-[3rem] text-center">
          <p className="quest-title-in font-heading text-[6.5rem] leading-none font-bold [text-shadow:0_0.3rem_0_rgb(0_0_0/0.5)]">{winLine(v, p)}</p>
          <div className="flex max-w-[60rem] flex-wrap justify-center gap-[0.8rem]">
            {(v.winner === 'a' ? v.eyes : v.crowd).map((k) => (
              <Face key={k} p={p} k={k} className={cn('quest-rise', v.crowd.length > 12 && v.winner === 'b' ? 'size-[4.4rem]' : 'size-[6rem]')} />
            ))}
          </div>
          <p className="text-[2.2rem]">{v.score.a === v.score.b ? 'Level on rounds, but closer overall.' : `${Math.max(v.score.a, v.score.b)} rounds to ${Math.min(v.score.a, v.score.b)}.`}</p>
        </div>
      )}
    </div>
  );
}

// ---------- A phone ----------

function Big({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="bg-muted flex min-h-56 flex-col items-center justify-center gap-2 rounded-3xl px-4 py-8 text-center">
      <p className="font-heading text-3xl leading-tight font-bold" role="status">
        {title}
      </p>
      {children && <p className="text-muted-foreground">{children}</p>}
    </div>
  );
}

/** What a key makes of what's typed. A digit too many starts the number again. */
export function typed(now: string, key: string): string {
  if (key === 'back') return now.slice(0, -1);
  const next = now + key;
  if (Number(next) > JAR_MAX || next.length > 3) return key === '0' ? '' : key;
  return next === '0' ? '' : next;
}

/** A pause this long after a digit saves the guess. */
const SAVE_MS = 500;

function Keypad({ p, v }: { p: MinigameProps; v: JarView }) {
  const [text, setText] = useState(v.mine === null ? '' : String(v.mine));
  const { send, disabled } = p;
  const latest = useRef({ send, disabled, text, mine: v.mine });
  latest.current = { send, disabled, text, mine: v.mine };
  const save = useRef(() => {
    const l = latest.current;
    const n = Number(l.text);
    if (n >= 1 && n !== l.mine && !l.disabled) l.send({ t: 'guess', n });
  });
  // Saved as it's typed, and again if a message was lost while reconnecting.
  useEffect(() => {
    const id = setTimeout(save.current, SAVE_MS);
    return () => clearTimeout(id);
  }, [text, disabled]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof Element && e.target.closest('input, textarea, select, [role="dialog"]'))) return;
      if (/^\d$/.test(e.key)) setText((t) => typed(t, e.key));
      else if (e.key === 'Backspace') setText((t) => typed(t, 'back'));
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const saved = text !== '' && Number(text) === v.mine;
  const key = 'font-heading focus-visible:ring-ring bg-muted hover:bg-muted/70 flex h-14 touch-manipulation items-center justify-center rounded-2xl text-2xl font-bold select-none active:scale-95 focus-visible:ring-4 focus-visible:outline-none disabled:opacity-40';
  return (
    <div className="flex flex-col gap-2">
      <div className={cn('flex h-16 items-center justify-center gap-3 rounded-2xl border-4', saved ? 'border-[#16a34a]' : 'border-border')}>
        <span className={cn('font-heading text-4xl font-bold tabular-nums', !text && 'text-muted-foreground text-xl')} aria-live="polite">
          {text || `How many ${v.kind}?`}
        </span>
        {saved && <Check className="size-7 text-[#16a34a]" strokeWidth={4} aria-label="Saved" />}
      </div>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Your guess">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
          <button key={n} type="button" className={key} disabled={disabled} onClick={() => setText((t) => typed(t, n))}>
            {n}
          </button>
        ))}
        <button type="button" className={cn(key, 'text-lg')} disabled={disabled || !text} onClick={() => setText('')}>
          Clear
        </button>
        <button type="button" className={key} disabled={disabled} onClick={() => setText((t) => typed(t, '0'))}>
          0
        </button>
        <button type="button" className={key} disabled={disabled || !text} aria-label="Take back a digit" onClick={() => setText((t) => typed(t, 'back'))}>
          <Delete className="size-7" aria-hidden />
        </button>
      </div>
      <p className="text-muted-foreground text-center">{v.mine === null ? 'It saves as you type.' : saved ? 'Saved. You can change it until time’s up.' : `Your guess is still ${v.mine}.`}</p>
    </div>
  );
}

function JarPhone(p: MinigameProps) {
  const v = p.view as JarView;
  const at = useReveal(v);
  const me = p.you;
  const eye = me !== null && v.eyes.includes(me);
  const inIt = eye || (me !== null && v.crowd.includes(me));
  if (v.phase === 'end' || v.phase === 'done') return <Big title={winLine(v, p)}>{inIt && (v.winner === (eye ? 'a' : 'b') ? 'Good eyes! Your side wins.' : 'So close.')}</Big>;
  if (v.phase === 'reveal' && v.shown) {
    if (at !== null && at < revealAt.told) return <Big title="Watch the TV!">{v.mine !== null && `You said ${v.mine}.`}</Big>;
    return (
      <Big title={roundLine(v, p)}>
        There were {v.shown.n}. {v.mine !== null && (v.mine === v.shown.n ? 'You got it exactly!' : `You said ${v.mine}.`)}
      </Big>
    );
  }
  if (!inIt) return <Big title={`How many ${v.kind}?`}>Watch the TV.</Big>;
  return (
    <div className="flex flex-col gap-3">
      <p className="flex min-h-8 items-center justify-between gap-3">
        <span className="font-heading text-xl leading-tight font-bold">{v.phase === 'show' && !eye ? 'Look at the TV!' : v.picture ? 'Look! It’s here a little longer than on the TV.' : eye ? 'So, how many?' : v.phase === 'look' ? 'How many did you see?' : 'So, how many?'}</span>
        <Seconds v={v} className="text-2xl" />
      </p>
      {eye && <div className={cn('overflow-hidden rounded-2xl', !v.picture && 'mx-auto')}>{v.picture ? <JarScene picture={v.picture} className="block w-full" /> : <CoveredScene kind={v.kind} className="block h-24" />}</div>}
      <Keypad key={v.round} p={p} v={v} />
      <p className="text-center text-sm font-medium">
        {eye ? (v.eyes.length > 1 ? 'Your side’s answer is the middle of yours. Talk it over!' : 'You against the middle of everyone’s guesses.') : 'The crowd’s answer is the middle of all your guesses.'}
      </p>
    </div>
  );
}

const screens: MinigameScreens = { Phone: JarPhone, Tv: JarTv };
export default screens;
